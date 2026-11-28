export enum AIProvider {
  GEMINI = 'GEMINI',
}

export enum AIAuthType {
  BYOK = 'BYOK',
  OAUTH = 'OAUTH',
}

export enum AIKeyStatus {
  ACTIVE = 'ACTIVE',
  INVALID = 'INVALID',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
}

export enum AuditAction {
  AI_KEY_UPDATED = 'AI_KEY_UPDATED',
  AI_MODEL_UPDATED = 'AI_MODEL_UPDATED',
  AI_KEY_DELETED = 'AI_KEY_DELETED',
}

export enum AuditResourceType {
  USER_AI_CONFIG = 'USER_AI_CONFIG',
}

export enum QuerySource {
  DASHBOARD = 'DASHBOARD',
  WIDGET = 'WIDGET',
}
