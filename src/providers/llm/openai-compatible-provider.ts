import httpStatus from 'http-status';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IChatMessage, ILLMProvider, ILLMResponse } from './llm-provider.interface';

interface IOpenAICompatibleOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  providerLabel: string;
  extraHeaders?: Record<string, string>;
}

interface IOpenAIResponsePayload {
  choices?: Array<{
    message?: { content?: string };
    delta?: { content?: string };
  }>;
  error?: { message?: string; code?: string };
}

function throwClassifiedOpenAIError(status: number, rawBody: string, label: string): never {
  const safeMsg = redactSecrets(rawBody || `HTTP ${status}`);
  logger.error(`${label} API Error (${status}): ${safeMsg}`);

  if (status === 401 || status === 403) {
    throw new APIError(
      ErrMessages.invalidAiKey,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.INVALID_AI_KEY,
    );
  }
  if (status === 404 || safeMsg.includes('model_not_found')) {
    throw new APIError(
      ErrMessages.aiModelUnavailable,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.MODEL_UNAVAILABLE,
    );
  }
  if (status === 429 || status === 402) {
    throw new APIError(
      ErrMessages.aiRateLimitExceeded,
      httpStatus.TOO_MANY_REQUESTS as number,
      true,
      ErrorCodes.TOO_MANY_REQUESTS,
    );
  }

  throw new APIError(
    ErrMessages.aiGenerationFailed,
    httpStatus.BAD_GATEWAY as number,
    true,
    ErrorCodes.INTERNAL_SERVER_ERROR,
  );
}

/**
 * Unified adapter for OpenAI, Groq, and OpenRouter chat completion APIs.
 * Automatically handles models that disallow `system` role or `stream: true`.
 */
export function createOpenAICompatibleLLMProvider(options: IOpenAICompatibleOptions): ILLMProvider {
  const endpoint = `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  function buildMessages(
    messages: Array<{ role: string; content: string }>,
    systemInstruction?: string,
    mergeSystemIntoUser = false,
  ): Array<{ role: string; content: string }> {
    if (!systemInstruction) return messages;
    if (mergeSystemIntoUser && messages.length > 0) {
      const copy = [...messages];
      copy[0] = {
        ...copy[0],
        content: `${systemInstruction}\n\n${copy[0].content}`,
      };
      return copy;
    }
    return [{ role: 'system', content: systemInstruction }, ...messages];
  }

  async function callChatCompletion(
    messages: Array<{ role: string; content: string }>,
    stream: boolean,
    systemInstruction?: string,
    mergeSystem = false,
    externalSignal?: AbortSignal,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    const onExternalAbort = () => controller.abort();

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.apiKey}`,
          ...(options.extraHeaders ?? {}),
        },
        body: JSON.stringify({
          model: options.model,
          messages: buildMessages(messages, systemInstruction, mergeSystem),
          stream,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        if (
          res.status === 400 &&
          !mergeSystem &&
          systemInstruction &&
          bodyText.toLowerCase().includes('system')
        ) {
          return await callChatCompletion(messages, stream, systemInstruction, true, externalSignal);
        }
        throwClassifiedOpenAIError(res.status, bodyText, options.providerLabel);
      }

      return res;
    } finally {
      clearTimeout(timer);
      if (!stream) {
        externalSignal?.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async function generateResponse(
    prompt: string,
    systemInstruction?: string,
  ): Promise<ILLMResponse> {
    const res = await callChatCompletion(
      [{ role: 'user', content: prompt }],
      false,
      systemInstruction,
    );
    const json = (await res.json()) as IOpenAIResponsePayload;
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new APIError(
        ErrMessages.aiGenerationFailed,
        httpStatus.BAD_GATEWAY as number,
        true,
        ErrorCodes.INTERNAL_SERVER_ERROR,
      );
    }
    return { text };
  }

  async function generateChatResponse(
    messages: IChatMessage[],
    systemInstruction?: string,
  ): Promise<ILLMResponse> {
    const formatted = messages.map((m) => ({
      role: m.role === 'model' ? 'assistant' : m.role,
      content: m.content,
    }));
    const res = await callChatCompletion(formatted, false, systemInstruction);
    const json = (await res.json()) as IOpenAIResponsePayload;
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new APIError(
        ErrMessages.aiGenerationFailed,
        httpStatus.BAD_GATEWAY as number,
        true,
        ErrorCodes.INTERNAL_SERVER_ERROR,
      );
    }
    return { text };
  }

  async function generateResponseStream(
    prompt: string,
    systemInstruction?: string,
    signal?: AbortSignal,
  ): Promise<AsyncGenerator<string, void, unknown>> {
    try {
      const res = await callChatCompletion(
        [{ role: 'user', content: prompt }],
        true,
        systemInstruction,
        false,
        signal,
      );

      if (!res.body) {
        const fallback = await generateResponse(prompt, systemInstruction);
        async function* singleChunk() {
          yield fallback.text;
        }
        return singleChunk();
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      async function* streamGenerator(): AsyncGenerator<string, void, unknown> {
        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const dataStr = trimmed.slice(5).trim();
              if (!dataStr || dataStr === '[DONE]') continue;
              try {
                const parsed = JSON.parse(dataStr) as IOpenAIResponsePayload;
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) yield delta;
              } catch {
                // Ignore partial/keepalive JSON lines
              }
            }
          }
        } finally {
          await reader.cancel().catch(() => {});
        }
      }

      return streamGenerator();
    } catch (error: unknown) {
      // Fallback to non-streaming if model rejects stream: true
      if (error instanceof APIError && error.errorCode === ErrorCodes.INTERNAL_SERVER_ERROR) {
        const fallback = await generateResponse(prompt, systemInstruction);
        async function* singleChunk() {
          yield fallback.text;
        }
        return singleChunk();
      }
      throw error;
    }
  }

  return {
    generateResponse,
    generateChatResponse,
    generateResponseStream,
  };
}
