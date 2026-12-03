import { env } from '@/config/env';
import { AIEmbeddingProvider, AIProvider } from '@/common/enums/ai-config.enum';
import { TTLCache } from '@/common/utils/ttl-cache';

export interface IDiscoveredModel {
  id: string;
  label: string;
}

export interface IProviderModelCatalog {
  llm_models: IDiscoveredModel[];
  embedding_models: IDiscoveredModel[];
  supports_embeddings: boolean;
}

const modelDiscoveryCache = new TTLCache<string, IDiscoveredModel[]>(6 * 60 * 60 * 1000, 100);

const FALLBACK_LLM_MODELS: Record<AIProvider, IDiscoveredModel[]> = {
  [AIProvider.GEMINI]: [
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
  ],
  [AIProvider.OPENAI]: [
    { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { id: 'gpt-4o', label: 'GPT-4o' },
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
  ],
  [AIProvider.ANTHROPIC]: [
    { id: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet' },
    { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku' },
    { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
  ],
  [AIProvider.GROQ]: [
    { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
    { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
    { id: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B' },
  ],
  [AIProvider.OPENROUTER]: [
    { id: 'openai/gpt-4o-mini', label: 'OpenAI: GPT-4o Mini' },
    { id: 'anthropic/claude-3.5-sonnet', label: 'Anthropic: Claude 3.5 Sonnet' },
    { id: 'google/gemini-2.5-flash', label: 'Google: Gemini 2.5 Flash' },
  ],
};

const FALLBACK_EMBEDDING_MODELS: Record<AIEmbeddingProvider, IDiscoveredModel[]> = {
  [AIEmbeddingProvider.GEMINI]: [
    { id: 'gemini-embedding-001', label: 'Gemini Embedding 001 (768d)' },
  ],
  [AIEmbeddingProvider.OPENAI]: [
    { id: 'text-embedding-3-small', label: 'OpenAI Text Embedding 3 Small (768d)' },
    { id: 'text-embedding-3-large', label: 'OpenAI Text Embedding 3 Large (768d)' },
  ],
};

async function fetchLiveModels(provider: AIProvider, apiKey: string): Promise<IDiscoveredModel[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    if (provider === AIProvider.GEMINI) {
      const res = await fetch(
        `${env.GEMINI_API_BASE_URL}/models?key=${encodeURIComponent(apiKey)}`,
        { signal: controller.signal },
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        models?: Array<{
          name: string;
          displayName?: string;
          supportedGenerationMethods?: string[];
        }>;
      };
      return (json.models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => ({
          id: m.name.replace(/^models\//, ''),
          label: m.displayName || m.name.replace(/^models\//, ''),
        }))
        .slice(0, 30);
    }

    if (provider === AIProvider.ANTHROPIC) {
      const res = await fetch(`${env.ANTHROPIC_API_BASE_URL}/models`, {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: Array<{ id: string; display_name?: string }> };
      return (json.data ?? [])
        .map((m) => ({ id: m.id, label: m.display_name || m.id }))
        .slice(0, 30);
    }

    const baseMap: Record<string, string> = {
      [AIProvider.OPENAI]: `${env.OPENAI_API_BASE_URL}/models`,
      [AIProvider.GROQ]: `${env.GROQ_API_BASE_URL}/models`,
      [AIProvider.OPENROUTER]: `${env.OPENROUTER_API_BASE_URL}/models`,
    };

    const res = await fetch(baseMap[provider], {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Array<{ id: string; name?: string }> };
    return (json.data ?? [])
      .filter(
        (m) => !m.id.includes('embedding') && !m.id.includes('whisper') && !m.id.includes('tts'),
      )
      .map((m) => ({ id: m.id, label: m.name || m.id }))
      .slice(0, 40);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverModelsForProvider(
  provider: AIProvider,
  apiKey?: string,
): Promise<IProviderModelCatalog> {
  const cacheKey = `${provider}:${apiKey ? 'auth' : 'anon'}`;
  let llmModels = modelDiscoveryCache.get(cacheKey);

  if (!llmModels) {
    const live = apiKey ? await fetchLiveModels(provider, apiKey) : [];
    const fallback = FALLBACK_LLM_MODELS[provider] ?? [];
    const mergedMap = new Map<string, IDiscoveredModel>();
    for (const m of [...live, ...fallback]) {
      if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
    }
    llmModels = Array.from(mergedMap.values());
    modelDiscoveryCache.set(cacheKey, llmModels);
  }

  const supportsEmbeddings = provider === AIProvider.GEMINI || provider === AIProvider.OPENAI;
  const embeddingModels = supportsEmbeddings
    ? (FALLBACK_EMBEDDING_MODELS[provider as unknown as AIEmbeddingProvider] ?? [])
    : [];

  return {
    llm_models: llmModels,
    embedding_models: embeddingModels,
    supports_embeddings: supportsEmbeddings,
  };
}
