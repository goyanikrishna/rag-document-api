import { GoogleGenerativeAI } from '@google/generative-ai';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IEmbeddingProvider } from './embedding-provider.interface';

function handleEmbeddingError(error: any, operation: string): never {
  const safeMsg = redactSecrets(error?.message || 'Unknown embedding error');
  logger.error(`Embedding Provider ${operation} Error: ${safeMsg}`);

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
      'AI rate limit or free quota exceeded for embeddings. Please wait a few moments and try again.',
      httpStatus.TOO_MANY_REQUESTS as number,
      true,
      ErrorCodes.TOO_MANY_REQUESTS,
    );
  }

  throw new APIError(
    'Embedding generation failed. Please try again later.',
    httpStatus.BAD_GATEWAY as number,
    true,
    ErrorCodes.INTERNAL_SERVER_ERROR,
  );
}

/**
 * Factory creating a request-scoped Gemini Embedding provider using the user's API key.
 */
export function createGeminiEmbeddingProvider(
  apiKey: string,
  modelName: string = env.GEMINI_EMBEDDING_MODEL,
): IEmbeddingProvider {
  const genAI = new GoogleGenerativeAI(apiKey);

  async function generateEmbedding(text: string): Promise<number[]> {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.embedContent({
        content: { role: 'user', parts: [{ text }] },
        outputDimensionality: 768,
      } as any);

      if (!result.embedding || !result.embedding.values) {
        throw new Error('Received empty embedding values from Gemini API.');
      }

      return result.embedding.values;
    } catch (error: any) {
      handleEmbeddingError(error, 'Single');
    }
  }

  async function generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });

      const batchResult = await model.batchEmbedContents({
        requests: texts.map(
          (text) =>
            ({
              content: { role: 'user', parts: [{ text }] },
              outputDimensionality: 768,
            }) as any,
        ),
      });

      if (!batchResult.embeddings) {
        throw new Error('Received empty batch embedding values from Gemini API.');
      }

      return batchResult.embeddings.map((emb) => emb.values);
    } catch (error: any) {
      handleEmbeddingError(error, 'Batch');
    }
  }

  return {
    generateEmbedding,
    generateEmbeddings,
  };
}

export default createGeminiEmbeddingProvider(env.GEMINI_API_KEY || '', env.GEMINI_EMBEDDING_MODEL);
