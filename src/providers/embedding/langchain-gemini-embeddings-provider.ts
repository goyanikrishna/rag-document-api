import { EmbedContentRequest, GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '@/config/env';
import { ErrMessages } from '@/common/constants/app-messages';
import { handleGeminiProviderError } from '@/common/utils/gemini-error';
import { IEmbeddingProvider } from './embedding-provider.interface';

type IEmbedRequestWithDims = EmbedContentRequest & { outputDimensionality?: number };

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
      handleGeminiProviderError(
        error,
        'Single',
        ErrMessages.embeddingRateLimitExceeded,
        ErrMessages.embeddingGenerationFailed,
        'Embedding Provider',
      );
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
      handleGeminiProviderError(
        error,
        'Batch',
        ErrMessages.embeddingRateLimitExceeded,
        ErrMessages.embeddingGenerationFailed,
        'Embedding Provider',
      );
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
