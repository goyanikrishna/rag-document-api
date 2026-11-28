import { EmbedContentRequest, GoogleGenerativeAI } from '@google/generative-ai';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IEmbeddingProvider } from './embedding-provider.interface';

type IEmbedRequestWithDims = EmbedContentRequest & { outputDimensionality?: number };

function handleEmbeddingError(error: unknown, operation: string): never {
  const err = error as { message?: string; status?: number };
  const safeMsg = redactSecrets(err?.message || 'Unknown embedding error');
  logger.error(`Embedding Provider ${operation} Error: ${safeMsg}`);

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
      ErrMessages.embeddingRateLimitExceeded,
      httpStatus.TOO_MANY_REQUESTS as number,
      true,
      ErrorCodes.TOO_MANY_REQUESTS,
    );
  }

  throw new APIError(
    ErrMessages.embeddingGenerationFailed,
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
      const request: IEmbedRequestWithDims = {
        content: { role: 'user', parts: [{ text }] },
        outputDimensionality: 768,
      };
      const result = await model.embedContent(request);

      if (!result.embedding || !result.embedding.values) {
        throw new Error('Received empty embedding values from Gemini API.');
      }

      return result.embedding.values;
    } catch (error: unknown) {
      handleEmbeddingError(error, 'Single');
    }
  }

  async function generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });

      const requests: IEmbedRequestWithDims[] = texts.map((text) => ({
        content: { role: 'user', parts: [{ text }] },
        outputDimensionality: 768,
      }));
      const batchResult = await model.batchEmbedContents({ requests });

      if (!batchResult.embeddings) {
        throw new Error('Received empty batch embedding values from Gemini API.');
      }

      return batchResult.embeddings.map((emb) => emb.values);
    } catch (error: unknown) {
      handleEmbeddingError(error, 'Batch');
    }
  }

  return {
    generateEmbedding,
    generateEmbeddings,
  };
}

export default createGeminiEmbeddingProvider(
  env.GEMINI_API_KEY || '',
  env.GEMINI_EMBEDDING_MODEL,
);
