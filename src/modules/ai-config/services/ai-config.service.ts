import { UserAIConfig } from '@prisma/client';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import APIError from '@/common/errors/api-error';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import {
  AIAuthType,
  AIKeyStatus,
  AIProvider,
  AuditAction,
  AuditResourceType,
} from '@/common/enums/ai-config.enum';
import { decryptApiKey, encryptApiKey } from '@/common/utils/ai-key-crypto';
import { TTLCache } from '@/common/utils/ttl-cache';
import auditLogRepository from '@/common/repositories/audit-log.repository';
import { createGeminiEmbeddingProvider } from '@/providers/embedding/langchain-gemini-embeddings-provider';
import aiConfigRepository from '../repositories/ai-config.repository';
import {
  IAIConfigResponse,
  IResolvedAICredentials,
  IUpdateAIConfigInput,
} from '../interfaces/ai-config.interface';

const aiConfigCache = new TTLCache<string, UserAIConfig | null>(60 * 1000, 500);

function formatConfigResponse(config: UserAIConfig | null): IAIConfigResponse {
  return {
    llm_model: config?.llmModel ?? env.GEMINI_MODEL,
    embedding_model: config?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL,
    has_api_key: Boolean(config?.encryptedApiKey),
    key_last4: config?.keyLast4 ?? null,
    key_status: (config?.keyStatus as AIKeyStatus) ?? AIKeyStatus.ACTIVE,
    platform_fallback_enabled: env.ALLOW_PLATFORM_FALLBACK,
  };
}

async function getCachedConfig(userId: string): Promise<UserAIConfig | null> {
  const cached = aiConfigCache.get(userId);
  if (cached !== undefined) {
    return cached;
  }
  const config = await aiConfigRepository.findByUserId(userId);
  aiConfigCache.set(userId, config);
  return config;
}

async function getConfig(userId: string): Promise<IAIConfigResponse> {
  const config = await getCachedConfig(userId);
  return formatConfigResponse(config);
}

async function upsertConfig(
  userId: string,
  input: IUpdateAIConfigInput,
  ipAddress?: string,
): Promise<IAIConfigResponse> {
  const existing = await aiConfigRepository.findByUserId(userId);
  const llmModel = input.llm_model ?? existing?.llmModel ?? env.GEMINI_MODEL;
  const embeddingModel =
    input.embedding_model ?? existing?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL;

  let encryptedData: { encrypted: string; last4: string } | undefined;

  if (input.api_key) {
    // Live verification against Gemini before storing the encrypted key
    const embeddingProvider = createGeminiEmbeddingProvider(input.api_key, embeddingModel);
    await embeddingProvider.generateEmbedding('API key verification check');
    encryptedData = encryptApiKey(input.api_key);
  }

  const updated = await aiConfigRepository.upsertByUserId(userId, {
    provider: AIProvider.GEMINI,
    authType: AIAuthType.BYOK,
    llmModel,
    embeddingModel,
    ...(encryptedData && {
      encryptedApiKey: encryptedData.encrypted,
      keyLast4: encryptedData.last4,
      keyStatus: AIKeyStatus.ACTIVE,
      lastVerifiedAt: new Date(),
    }),
  });

  aiConfigCache.set(userId, updated);

  await auditLogRepository.create({
    userId,
    action: encryptedData ? AuditAction.AI_KEY_UPDATED : AuditAction.AI_MODEL_UPDATED,
    resourceType: AuditResourceType.USER_AI_CONFIG,
    resourceId: updated.id,
    metadata: {
      provider: updated.provider,
      llm_model: updated.llmModel,
      embedding_model: updated.embeddingModel,
      ...(encryptedData && { key_last4: encryptedData.last4 }),
    },
    ipAddress,
  });

  return formatConfigResponse(updated);
}

async function deleteKey(userId: string, ipAddress?: string): Promise<IAIConfigResponse> {
  const cleared = await aiConfigRepository.clearApiKey(userId);
  aiConfigCache.delete(userId);

  if (cleared) {
    await auditLogRepository.create({
      userId,
      action: AuditAction.AI_KEY_DELETED,
      resourceType: AuditResourceType.USER_AI_CONFIG,
      resourceId: cleared.id,
      metadata: { provider: cleared.provider },
      ipAddress,
    });
  }

  return formatConfigResponse(cleared);
}

async function resolveForUser(userId: string): Promise<IResolvedAICredentials> {
  const config = await getCachedConfig(userId);
  const llmModel = config?.llmModel ?? env.GEMINI_MODEL;
  const embeddingModel = config?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL;

  if (config?.encryptedApiKey) {
    return {
      apiKey: decryptApiKey(config.encryptedApiKey),
      llmModel,
      embeddingModel,
      isByok: true,
    };
  }

  if (env.ALLOW_PLATFORM_FALLBACK && env.GEMINI_API_KEY) {
    return {
      apiKey: env.GEMINI_API_KEY,
      llmModel,
      embeddingModel,
      isByok: false,
    };
  }

  throw new APIError(
    ErrMessages.aiKeyRequired,
    httpStatus.BAD_REQUEST as number,
    true,
    ErrorCodes.AI_KEY_REQUIRED,
  );
}

async function markKeyStatus(userId: string, status: AIKeyStatus): Promise<void> {
  const existing = await getCachedConfig(userId);
  if (!existing?.encryptedApiKey) return;

  const updated = await aiConfigRepository.upsertByUserId(userId, { keyStatus: status });
  aiConfigCache.set(userId, updated);
}

export default {
  getConfig,
  upsertConfig,
  deleteKey,
  resolveForUser,
  markKeyStatus,
};
