import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IChatMessage, ILLMProvider, ILLMResponse } from './llm-provider.interface';

interface IAnthropicResponse {
  content?: Array<{ type: string; text?: string }>;
}

interface IAnthropicStreamEvent {
  type?: string;
  delta?: { type?: string; text?: string };
}

function throwClassifiedAnthropicError(status: number, rawBody: string): never {
  const safeMsg = redactSecrets(rawBody || `HTTP ${status}`);
  logger.error(`Anthropic API Error (${status}): ${safeMsg}`);

  if (status === 401 || status === 403) {
    throw new APIError(
      ErrMessages.invalidAiKey,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.INVALID_AI_KEY,
    );
  }
  if (status === 404) {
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
 * Anthropic Claude Messages API adapter implementing ILLMProvider.
 */
export function createAnthropicLLMProvider(apiKey: string, model: string): ILLMProvider {
  const endpoint = `${env.ANTHROPIC_API_BASE_URL}/messages`;

  async function callAnthropic(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    stream: boolean,
    systemInstruction?: string,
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
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          ...(systemInstruction ? { system: systemInstruction } : {}),
          messages,
          stream,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        throwClassifiedAnthropicError(res.status, bodyText);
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
    const res = await callAnthropic([{ role: 'user', content: prompt }], false, systemInstruction);
    const json = (await res.json()) as IAnthropicResponse;
    const text = json.content?.find((c) => c.type === 'text')?.text?.trim();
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
      role: (m.role === 'model' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.content,
    }));
    const res = await callAnthropic(formatted, false, systemInstruction);
    const json = (await res.json()) as IAnthropicResponse;
    const text = json.content?.find((c) => c.type === 'text')?.text?.trim();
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
    const res = await callAnthropic(
      [{ role: 'user', content: prompt }],
      true,
      systemInstruction,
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
            if (!dataStr) continue;
            try {
              const parsed = JSON.parse(dataStr) as IAnthropicStreamEvent;
              if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                yield parsed.delta.text;
              }
            } catch {
              // Ignore partial JSON lines
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
    }

    return streamGenerator();
  }

  return {
    generateResponse,
    generateChatResponse,
    generateResponseStream,
  };
}
