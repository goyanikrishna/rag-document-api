import { AIKeyStatus } from '@/common/enums/ai-config.enum';

export interface IAIConfigResponse {
  llm_model: string;
  embedding_model: string;
  has_api_key: boolean;
  key_last4: string | null;
  key_status: AIKeyStatus;
  platform_fallback_enabled: boolean;
}

export interface IUpdateAIConfigInput {
  api_key?: string;
  llm_model?: string;
  embedding_model?: string;
}

export interface IResolvedAICredentials {
  apiKey: string;
  llmModel: string;
  embeddingModel: string;
  isByok: boolean;
}

export interface IUpsertUserAIConfigRepoInput {
  provider?: string;
  authType?: string;
  llmModel?: string;
  embeddingModel?: string;
  encryptedApiKey?: string | null;
  keyLast4?: string | null;
  keyStatus?: string;
  lastVerifiedAt?: Date | null;
}
