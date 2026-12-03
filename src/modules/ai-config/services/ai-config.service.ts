import { UserAIConfig } from '@prisma/client';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import { prisma } from '@/database/client';
import APIError from '@/common/errors/api-error';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import {
  AIAuthType,
  AIEmbeddingProvider,
  AIKeyStatus,
  AIOperationType,
  AIProvider,
  AuditAction,
  AuditResourceType,
} from '@/common/enums/ai-config.enum';
import { DocumentStatus } from '@/common/enums/document-status.enum';
import { decryptApiKey, encryptApiKey } from '@/common/utils/ai-key-crypto';
import { TTLCache } from '@/common/utils/ttl-cache';
import auditLogRepository from '@/common/repositories/audit-log.repository';
import {
  createEmbeddingProvider,
  createLLMProvider,
  getProviderCapabilities,
} from '@/providers/ai-provider-factory';
import {
  discoverModelsForProvider,
  IProviderModelCatalog,
} from '@/providers/ai-model-discovery.service';
import aiConfigRepository from '../repositories/ai-config.repository';
import {
  IAIConfigResponse,
  IAIUsageSummaryResponse,
  IReindexResponse,
  IResolvedAICredentials,
  IUpdateAIConfigInput,
} from '../interfaces/ai-config.interface';

const aiConfigCache = new TTLCache<string, UserAIConfig | null>(60 * 1000, 500);

async function getCachedConfig(userId: string): Promise<UserAIConfig | null> {
  const cached = aiConfigCache.get(userId);
  if (cached !== undefined) {
    return cached;
  }
  const config = await aiConfigRepository.findByUserId(userId);
  aiConfigCache.set(userId, config);
  return config;
}

async function formatConfigResponse(
  userId: string,
  config: UserAIConfig | null,
): Promise<IAIConfigResponse> {
  const provider = (config?.provider as AIProvider) ?? AIProvider.GEMINI;
  const embeddingProvider =
    (config?.embeddingProvider as AIEmbeddingProvider) ?? AIEmbeddingProvider.GEMINI;
  const embeddingModel = config?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL;

  const mismatchedCount = await aiConfigRepository.countMismatchedReadyDocuments(
    userId,
    embeddingProvider,
    embeddingModel,
  );

  return {
    provider,
    auth_type: (config?.authType as AIAuthType) ?? AIAuthType.BYOK,
    llm_model: config?.llmModel ?? env.GEMINI_MODEL,
    fallback_llm_model: config?.fallbackLlmModel ?? null,
    embedding_provider: embeddingProvider,
    embedding_model: embeddingModel,
    has_api_key: Boolean(config?.encryptedApiKey),
    key_last4: config?.keyLast4 ?? null,
    has_embedding_key: Boolean(config?.encryptedEmbeddingKey),
    embedding_key_last4: config?.embeddingKeyLast4 ?? null,
    key_status: (config?.keyStatus as AIKeyStatus) ?? AIKeyStatus.ACTIVE,
    needs_reindex: mismatchedCount > 0,
    platform_fallback_enabled: false,
  };
}

async function getConfig(userId: string): Promise<IAIConfigResponse> {
  const config = await getCachedConfig(userId);
  return await formatConfigResponse(userId, config);
}

async function getModels(userId: string, provider: AIProvider): Promise<IProviderModelCatalog> {
  const config = await getCachedConfig(userId);
  let apiKey: string | undefined;
  if (config?.encryptedApiKey && config.provider === provider) {
    apiKey = decryptApiKey(config.encryptedApiKey);
  }
  return await discoverModelsForProvider(provider, apiKey);
}

async function upsertConfig(
  userId: string,
  input: IUpdateAIConfigInput,
  ipAddress?: string,
): Promise<IAIConfigResponse> {
  const existing = await aiConfigRepository.findByUserId(userId);
  const provider = input.provider ?? (existing?.provider as AIProvider) ?? AIProvider.GEMINI;
  const caps = getProviderCapabilities(provider);

  const llmModel =
    input.llm_model ??
    (input.provider && input.provider !== existing?.provider
      ? caps.default_llm_model
      : (existing?.llmModel ?? caps.default_llm_model));

  const fallbackLlmModel =
    input.fallback_llm_model !== undefined
      ? input.fallback_llm_model || null
      : (existing?.fallbackLlmModel ?? null);

  const embeddingProvider =
    input.embedding_provider ??
    (caps.supports_embeddings
      ? (provider as unknown as AIEmbeddingProvider)
      : !input.embedding_api_key && !existing?.encryptedEmbeddingKey
        ? AIEmbeddingProvider.GEMINI
        : ((existing?.embeddingProvider as AIEmbeddingProvider) ?? AIEmbeddingProvider.GEMINI));

  const embeddingModel =
    input.embedding_model ??
    (embeddingProvider !== existing?.embeddingProvider
      ? (getProviderCapabilities(embeddingProvider as unknown as AIProvider)
          .default_embedding_model ?? env.GEMINI_EMBEDDING_MODEL)
      : (existing?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL));

  let encryptedData: { encrypted: string; last4: string } | undefined;
  let encryptedEmbData: { encrypted: string; last4: string } | undefined;

  if (input.api_key) {
    const llm = createLLMProvider(provider, input.api_key, llmModel);
    await llm.generateResponse('Reply with OK');
    encryptedData = encryptApiKey(input.api_key);
  }

  if (input.embedding_api_key) {
    const emb = createEmbeddingProvider(embeddingProvider, input.embedding_api_key, embeddingModel);
    await emb.generateEmbedding('API key verification check');
    encryptedEmbData = encryptApiKey(input.embedding_api_key);
  }

  const isSwitchingProvider = Boolean(
    input.provider && existing?.provider && input.provider !== existing.provider,
  );
  const hasPrimaryKey =
    Boolean(encryptedData) || (!isSwitchingProvider && Boolean(existing?.encryptedApiKey));

  if (!hasPrimaryKey) {
    throw new APIError(
      ErrMessages.aiKeyRequired,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.AI_KEY_REQUIRED,
    );
  }

  const hasAnyEmbeddingKey =
    Boolean(encryptedEmbData) ||
    Boolean(existing?.encryptedEmbeddingKey) ||
    (caps.supports_embeddings && hasPrimaryKey);

  if (!hasAnyEmbeddingKey && !caps.supports_embeddings) {
    throw new APIError(
      ErrMessages.embeddingKeyRequired,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.EMBEDDING_KEY_REQUIRED,
    );
  }

  const updated = await aiConfigRepository.upsertByUserId(userId, {
    provider,
    authType: AIAuthType.BYOK,
    llmModel,
    fallbackLlmModel,
    embeddingProvider,
    embeddingModel,
    ...(encryptedData && {
      encryptedApiKey: encryptedData.encrypted,
      keyLast4: encryptedData.last4,
      keyStatus: AIKeyStatus.ACTIVE,
      lastVerifiedAt: new Date(),
    }),
    ...(encryptedEmbData && {
      encryptedEmbeddingKey: encryptedEmbData.encrypted,
      embeddingKeyLast4: encryptedEmbData.last4,
    }),
  });

  aiConfigCache.set(userId, updated);

  await auditLogRepository.create({
    userId,
    action:
      encryptedData || encryptedEmbData ? AuditAction.AI_KEY_UPDATED : AuditAction.AI_MODEL_UPDATED,
    resourceType: AuditResourceType.USER_AI_CONFIG,
    resourceId: updated.id,
    metadata: {
      provider: updated.provider,
      llm_model: updated.llmModel,
      embedding_provider: updated.embeddingProvider,
      embedding_model: updated.embeddingModel,
      ...(encryptedData && { key_last4: encryptedData.last4 }),
    },
    ipAddress,
  });

  return await formatConfigResponse(userId, updated);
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

  return await formatConfigResponse(userId, cleared);
}

async function resolveForUser(userId: string): Promise<IResolvedAICredentials> {
  const config = await getCachedConfig(userId);
  const llmProvider = (config?.provider as AIProvider) ?? AIProvider.GEMINI;
  const llmModel = config?.llmModel ?? env.GEMINI_MODEL;
  const fallbackLlmModel = config?.fallbackLlmModel ?? null;
  const embeddingProvider =
    (config?.embeddingProvider as AIEmbeddingProvider) ?? AIEmbeddingProvider.GEMINI;
  const embeddingModel = config?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL;

  let llmApiKey = '';
  let isByok = false;

  if (config?.encryptedApiKey) {
    llmApiKey = decryptApiKey(config.encryptedApiKey);
    isByok = true;
  } else {
    throw new APIError(
      ErrMessages.aiKeyRequired,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.AI_KEY_REQUIRED,
    );
  }

  let embeddingApiKey = '';
  if (config?.encryptedEmbeddingKey) {
    embeddingApiKey = decryptApiKey(config.encryptedEmbeddingKey);
  } else if (config?.encryptedApiKey && (llmProvider as string) === (embeddingProvider as string)) {
    embeddingApiKey = llmApiKey;
  } else {
    throw new APIError(
      ErrMessages.embeddingKeyRequired,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.EMBEDDING_KEY_REQUIRED,
    );
  }

  return {
    llmProvider,
    llmApiKey,
    llmModel,
    fallbackLlmModel,
    embeddingProvider,
    embeddingApiKey,
    embeddingModel,
    isByok,
  };
}

async function markKeyStatus(userId: string, status: AIKeyStatus): Promise<void> {
  const existing = await getCachedConfig(userId);
  if (!existing?.encryptedApiKey) return;

  const updated = await aiConfigRepository.upsertByUserId(userId, { keyStatus: status });
  aiConfigCache.set(userId, updated);
}

async function reindexDocuments(userId: string, ipAddress?: string): Promise<IReindexResponse> {
  const creds = await resolveForUser(userId);
  const embProvider = createEmbeddingProvider(
    creds.embeddingProvider,
    creds.embeddingApiKey,
    creds.embeddingModel,
  );

  const docs = await prisma.document.findMany({
    where: {
      userId,
      status: DocumentStatus.READY,
      OR: [
        { embeddingProvider: { not: creds.embeddingProvider } },
        { embeddingModel: { not: creds.embeddingModel } },
      ],
    },
    select: { id: true },
  });

  let reindexedCount = 0;
  let failedCount = 0;

  for (const doc of docs) {
    try {
      const chunks = await prisma.documentChunk.findMany({
        where: { documentId: doc.id },
        orderBy: { chunkIndex: 'asc' },
        select: { id: true, content: true },
      });

      const batchSize = 20;
      for (let i = 0; i < chunks.length; i += batchSize) {
        const batch = chunks.slice(i, i + batchSize);
        const embeddings = await embProvider.generateEmbeddings(batch.map((c) => c.content));

        await prisma.$transaction(
          batch.map(
            (chunk, idx) =>
              prisma.$executeRaw`
                UPDATE "document_chunks"
                SET "embedding" = CAST(${JSON.stringify(embeddings[idx])} AS vector)
                WHERE "id" = CAST(${chunk.id} AS uuid)
              `,
          ),
        );
      }

      await prisma.document.update({
        where: { id: doc.id },
        data: {
          embeddingProvider: creds.embeddingProvider,
          embeddingModel: creds.embeddingModel,
        },
      });
      reindexedCount++;
    } catch (error: unknown) {
      failedCount++;
      logger.error(
        `Failed to re-index document ${doc.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  await auditLogRepository.create({
    userId,
    action: AuditAction.DOCUMENTS_REINDEXED,
    resourceType: AuditResourceType.DOCUMENT,
    metadata: {
      embedding_provider: creds.embeddingProvider,
      embedding_model: creds.embeddingModel,
      reindexed_count: reindexedCount,
      failed_count: failedCount,
    },
    ipAddress,
  });

  return {
    reindexed_count: reindexedCount,
    failed_count: failedCount,
  };
}

async function recordUsage(data: {
  userId: string;
  source: string;
  provider: string;
  model: string;
  operation: AIOperationType;
  latencyMs: number;
}): Promise<void> {
  try {
    await aiConfigRepository.createUsageLog(data);
  } catch {
    // Non-blocking metrics logging
  }
}

async function getUsageSummary(userId: string): Promise<IAIUsageSummaryResponse> {
  return await aiConfigRepository.getUsageSummary(userId);
}

function invalidateCache(userId: string): void {
  aiConfigCache.delete(userId);
}

export default {
  getConfig,
  getModels,
  upsertConfig,
  deleteKey,
  resolveForUser,
  markKeyStatus,
  reindexDocuments,
  recordUsage,
  getUsageSummary,
  invalidateCache,
};
