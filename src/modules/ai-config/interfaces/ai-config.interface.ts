export interface IAIConfigResponse {
  provider: string;
  auth_type: string;
  llm_model: string;
  embedding_model: string;
  has_api_key: boolean;
  key_last4: string | null;
  key_status: string;
  last_verified_at: Date | null;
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
