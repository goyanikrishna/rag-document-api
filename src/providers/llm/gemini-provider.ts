import { GoogleGenerativeAI } from '@google/generative-ai';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IChatMessage, ILLMProvider, ILLMResponse } from './llm-provider.interface';

function handleGeminiError(error: any, operation: string): never {
  const safeMsg = redactSecrets(error?.message || 'Unknown Gemini error');
  logger.error(`Gemini LLM API ${operation} Error: ${safeMsg}`);

  const isInvalidKey =
    safeMsg.includes('API_KEY_INVALID') ||
    safeMsg.includes('API key not valid') ||
    safeMsg.includes('PERMISSION_DENIED') ||
    error?.status === 401 ||
    error?.status === 403;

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
    error?.status === 429;

  if (isRateLimit) {
    throw new APIError(
      'AI quota or rate limit exceeded. Please wait a few moments and try again.',
      httpStatus.TOO_MANY_REQUESTS as number,
      true,
      ErrorCodes.TOO_MANY_REQUESTS,
    );
  }

  throw new APIError(
    'AI generation failed. Please try again later.',
    httpStatus.BAD_GATEWAY as number,
    true,
    ErrorCodes.INTERNAL_SERVER_ERROR,
  );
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
        systemInstruction: systemInstruction
          ? ({ role: 'system', parts: [{ text: systemInstruction }] } as any)
          : undefined,
      });

      const result = await model.generateContent(prompt);
      const text = result.response.text();

      if (!text) {
        throw new Error('Received empty response from Gemini API.');
      }

      return { text };
    } catch (error: any) {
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
        systemInstruction: systemInstruction
          ? ({ role: 'system', parts: [{ text: systemInstruction }] } as any)
          : undefined,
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
    } catch (error: any) {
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
        systemInstruction: systemInstruction
          ? ({ role: 'system', parts: [{ text: systemInstruction }] } as any)
          : undefined,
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
        } catch (streamIterError: any) {
          handleGeminiError(streamIterError, 'Streaming Chunk');
        }
      }

      return makeGenerator();
    } catch (error: any) {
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
