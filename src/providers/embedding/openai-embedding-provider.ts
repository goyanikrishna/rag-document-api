import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';
import { IEmbeddingProvider } from './embedding-provider.interface';

interface IOpenAIEmbeddingResponse {
  data?: Array<{ index: number; embedding: number[] }>;
}

const TARGET_DIMENSIONS = 768;

/**
 * OpenAI Embedding adapter standardized to 768 dimensions for pgvector compatibility.
 */
export function createOpenAIEmbeddingProvider(
  apiKey: string,
  model: string = 'text-embedding-3-small',
): IEmbeddingProvider {
  const endpoint = `${env.OPENAI_API_BASE_URL}/embeddings`;

  async function requestEmbeddings(input: string | string[]): Promise<number[][]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          input,
          dimensions: TARGET_DIMENSIONS,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const rawBody = redactSecrets(await res.text().catch(() => ''));
        logger.error(`OpenAI Embedding Error (${res.status}): ${rawBody}`);
        if (res.status === 401 || res.status === 403) {
          throw new APIError(
            ErrMessages.invalidAiKey,
            httpStatus.BAD_REQUEST as number,
            true,
            ErrorCodes.INVALID_AI_KEY,
          );
        }
        if (res.status === 429 || res.status === 402) {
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

      const json = (await res.json()) as IOpenAIEmbeddingResponse;
      const vectors = (json.data ?? [])
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding);

      if (vectors.length === 0 || vectors[0].length !== TARGET_DIMENSIONS) {
        throw new APIError(
          ErrMessages.embeddingGenerationFailed,
          httpStatus.BAD_REQUEST as number,
          true,
          ErrorCodes.INTERNAL_SERVER_ERROR,
        );
      }

      return vectors;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async generateEmbedding(text: string): Promise<number[]> {
      const vectors = await requestEmbeddings(text);
      return vectors[0];
    },
    async generateEmbeddings(texts: string[]): Promise<number[][]> {
      return await requestEmbeddings(texts);
    },
  };
}
