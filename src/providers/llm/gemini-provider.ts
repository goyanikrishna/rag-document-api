import { Content, GoogleGenerativeAI } from '@google/generative-ai';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IChatMessage, ILLMProvider, ILLMResponse } from './llm-provider.interface';

function handleGeminiError(error: unknown, operation: string): never {
  const err = error as { message?: string; status?: number };
  const safeMsg = redactSecrets(err?.message || 'Unknown Gemini error');
  logger.error(`Gemini LLM API ${operation} Error: ${safeMsg}`);

  const isInvalidKey =
    safeMsg.includes('API_KEY_INVALID') ||
    safeMsg.includes('API key not valid') ||
    safeMsg.includes('PERMISSION_DENIED') ||
    err?.status === 401 ||
    err?.status === 403;

  if (isInvalidKey) {
    throw new APIError(
      ErrMessages.invalidAiKey,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.INVALID_AI_KEY,
    );
  }

  const isRateLimit =
    safeMsg.includes('429') ||
    safeMsg.includes('Too Many Requests') ||
    safeMsg.includes('Quota exceeded') ||
    safeMsg.includes('RESOURCE_EXHAUSTED') ||
    err?.status === 429;

  if (isRateLimit) {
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

function buildSystemInstruction(systemInstruction?: string): Content | undefined {
  if (!systemInstruction) return undefined;
  return { role: 'system', parts: [{ text: systemInstruction }] };
}

/**
 * Factory creating a request-scoped Gemini LLM provider using the user's API key.
 */
export function createGeminiLLMProvider(
  apiKey: string,
  modelName: string = env.GEMINI_MODEL,
): ILLMProvider {
  const genAI = new GoogleGenerativeAI(apiKey);

  async function generateResponse(
    prompt: string,
    systemInstruction?: string,
  ): Promise<ILLMResponse> {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: buildSystemInstruction(systemInstruction),
      });

      const result = await model.generateContent(prompt);
      const text = result.response.text();

      if (!text) {
        throw new Error('Received empty response from Gemini API.');
      }

      return { text };
    } catch (error: unknown) {
      handleGeminiError(error, 'Generation');
    }
  }

  async function generateChatResponse(
    messages: IChatMessage[],
    systemInstruction?: string,
  ): Promise<ILLMResponse> {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: buildSystemInstruction(systemInstruction),
      });

      const history = messages.slice(0, -1).map((msg) => ({
        role: msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const chat = model.startChat({ history });
      const lastMessage = messages[messages.length - 1].content;
      const result = await chat.sendMessage(lastMessage);
      const text = result.response.text();

      if (!text) {
        throw new Error('Received empty chat response from Gemini API.');
      }

      return { text };
    } catch (error: unknown) {
      handleGeminiError(error, 'Chat');
    }
  }

  async function generateResponseStream(
    prompt: string,
    systemInstruction?: string,
  ): Promise<AsyncGenerator<string, void, unknown>> {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: buildSystemInstruction(systemInstruction),
      });

      const resultStream = await model.generateContentStream(prompt);

      async function* makeGenerator() {
        try {
          for await (const chunk of resultStream.stream) {
            const text = chunk.text();
            if (text) {
              yield text;
            }
          }
        } catch (streamIterError: unknown) {
          handleGeminiError(streamIterError, 'Streaming Chunk');
        }
      }

      return makeGenerator();
    } catch (error: unknown) {
      handleGeminiError(error, 'Streaming');
    }
  }

  return {
    generateResponse,
    generateChatResponse,
    generateResponseStream,
  };
}

export default createGeminiLLMProvider(env.GEMINI_API_KEY || '', env.GEMINI_MODEL);
