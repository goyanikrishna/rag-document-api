import { env } from '@/config/env';
import { AIEmbeddingProvider, AIProvider } from '@/common/enums/ai-config.enum';
import { ILLMProvider } from './llm/llm-provider.interface';
import { IEmbeddingProvider } from './embedding/embedding-provider.interface';
import { createGeminiLLMProvider } from './llm/gemini-provider';
import { createOpenAICompatibleLLMProvider } from './llm/openai-compatible-provider';
import { createAnthropicLLMProvider } from './llm/anthropic-provider';
import { createGeminiEmbeddingProvider } from './embedding/langchain-gemini-embeddings-provider';
import { createOpenAIEmbeddingProvider } from './embedding/openai-embedding-provider';

export interface IProviderCapabilities {
  supports_embeddings: boolean;
  default_llm_model: string;
  default_embedding_model?: string;
}

const PROVIDER_CAPABILITIES: Record<AIProvider, IProviderCapabilities> = {
  [AIProvider.GEMINI]: {
    supports_embeddings: true,
    default_llm_model: env.GEMINI_MODEL,
    default_embedding_model: env.GEMINI_EMBEDDING_MODEL,
  },
  [AIProvider.OPENAI]: {
    supports_embeddings: true,
    default_llm_model: 'gpt-4o-mini',
    default_embedding_model: 'text-embedding-3-small',
  },
  [AIProvider.ANTHROPIC]: {
    supports_embeddings: false,
    default_llm_model: 'claude-3-5-sonnet-latest',
  },
  [AIProvider.GROQ]: {
    supports_embeddings: false,
    default_llm_model: 'llama-3.3-70b-versatile',
  },
  [AIProvider.OPENROUTER]: {
    supports_embeddings: false,
    default_llm_model: 'openai/gpt-4o-mini',
  },
};

export function getProviderCapabilities(provider: AIProvider): IProviderCapabilities {
  return PROVIDER_CAPABILITIES[provider];
}

export function createLLMProvider(
  provider: AIProvider,
  apiKey: string,
  model: string,
): ILLMProvider {
  switch (provider) {
    case AIProvider.OPENAI:
      return createOpenAICompatibleLLMProvider({
        baseUrl: env.OPENAI_API_BASE_URL,
        apiKey,
        model,
        providerLabel: 'OpenAI',
      });
    case AIProvider.GROQ:
      return createOpenAICompatibleLLMProvider({
        baseUrl: env.GROQ_API_BASE_URL,
        apiKey,
        model,
        providerLabel: 'Groq',
      });
    case AIProvider.OPENROUTER:
      return createOpenAICompatibleLLMProvider({
        baseUrl: env.OPENROUTER_API_BASE_URL,
        apiKey,
        model,
        providerLabel: 'OpenRouter',
      });
    case AIProvider.ANTHROPIC:
      return createAnthropicLLMProvider(apiKey, model);
    case AIProvider.GEMINI:
    default:
      return createGeminiLLMProvider(apiKey, model);
  }
}

export function createEmbeddingProvider(
  provider: AIEmbeddingProvider,
  apiKey: string,
  model: string,
): IEmbeddingProvider {
  switch (provider) {
    case AIEmbeddingProvider.OPENAI:
      return createOpenAIEmbeddingProvider(apiKey, model);
    case AIEmbeddingProvider.GEMINI:
    default:
      return createGeminiEmbeddingProvider(apiKey, model);
  }
}
