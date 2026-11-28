export enum AIProvider {
  GEMINI = 'GEMINI',
  OPENAI = 'OPENAI',
  ANTHROPIC = 'ANTHROPIC',
  GROQ = 'GROQ',
  OPENROUTER = 'OPENROUTER',
}

export enum AIEmbeddingProvider {
  GEMINI = 'GEMINI',
  OPENAI = 'OPENAI',
}

export enum AIAuthType {
  BYOK = 'BYOK',
  OAUTH = 'OAUTH',
}

export enum AIKeyStatus {
  ACTIVE = 'ACTIVE',
  INVALID = 'INVALID',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
  MODEL_UNAVAILABLE = 'MODEL_UNAVAILABLE',
}

export enum AuditAction {
  AI_KEY_UPDATED = 'AI_KEY_UPDATED',
  AI_MODEL_UPDATED = 'AI_MODEL_UPDATED',
  AI_KEY_DELETED = 'AI_KEY_DELETED',
  AI_OAUTH_CONNECTED = 'AI_OAUTH_CONNECTED',
  DOCUMENTS_REINDEXED = 'DOCUMENTS_REINDEXED',
}

export enum AuditResourceType {
  USER_AI_CONFIG = 'USER_AI_CONFIG',
  DOCUMENT = 'DOCUMENT',
}

export enum QuerySource {
  DASHBOARD = 'DASHBOARD',
  WIDGET = 'WIDGET',
}

export enum AIOperationType {
  CHAT = 'CHAT',
  EMBEDDING = 'EMBEDDING',
}
