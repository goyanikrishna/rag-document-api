import {
  AIAuthType,
  AIEmbeddingProvider,
  AIKeyStatus,
  AIProvider,
} from '@/common/enums/ai-config.enum';

export interface IAIConfigResponse {
  provider: AIProvider;
  auth_type: AIAuthType;
  llm_model: string;
  fallback_llm_model: string | null;
  embedding_provider: AIEmbeddingProvider;
  embedding_model: string;
  has_api_key: boolean;
  key_last4: string | null;
  has_embedding_key: boolean;
  embedding_key_last4: string | null;
  key_status: AIKeyStatus;
  needs_reindex: boolean;
  platform_fallback_enabled: boolean;
}

export interface IUpdateAIConfigInput {
  provider?: AIProvider;
  api_key?: string;
  llm_model?: string;
  fallback_llm_model?: string | null;
  embedding_provider?: AIEmbeddingProvider;
  embedding_model?: string;
  embedding_api_key?: string;
}

export interface IResolvedAICredentials {
  llmProvider: AIProvider;
  llmApiKey: string;
  llmModel: string;
  fallbackLlmModel: string | null;
  embeddingProvider: AIEmbeddingProvider;
  embeddingApiKey: string;
  embeddingModel: string;
  isByok: boolean;
}

export interface IUpsertUserAIConfigRepoInput {
  provider?: string;
  authType?: string;
  llmModel?: string;
  fallbackLlmModel?: string | null;
  embeddingProvider?: string;
  embeddingModel?: string;
  encryptedApiKey?: string | null;
  keyLast4?: string | null;
  encryptedEmbeddingKey?: string | null;
  embeddingKeyLast4?: string | null;
  keyStatus?: string;
  lastVerifiedAt?: Date | null;
}

export interface IReindexResponse {
  reindexed_count: number;
  failed_count: number;
}

export interface IAIUsageSummaryResponse {
  total_requests: number;
  chat_requests: number;
  embedding_requests: number;
  avg_latency_ms: number;
}

export interface IOAuthAuthorizeResponse {
  authorize_url: string;
}
