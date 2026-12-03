import { UserAIConfig } from '@prisma/client';
import { env } from '@/config/env';
import { prisma } from '@/database/client';
import { getProviderCapabilities } from '@/providers/ai-provider-factory';
import {
  AIAuthType,
  AIEmbeddingProvider,
  AIKeyStatus,
  AIOperationType,
  AIProvider,
} from '@/common/enums/ai-config.enum';
import { DocumentStatus } from '@/common/enums/document-status.enum';
import {
  IAIUsageSummaryResponse,
  IUpsertUserAIConfigRepoInput,
} from '../interfaces/ai-config.interface';

async function findByUserId(userId: string): Promise<UserAIConfig | null> {
  return await prisma.userAIConfig.findUnique({
    where: { userId },
  });
}

async function upsertByUserId(
  userId: string,
  data: IUpsertUserAIConfigRepoInput,
): Promise<UserAIConfig> {
  const defaultProvider = (data.provider as AIProvider) ?? AIProvider.GEMINI;
  const defaultCaps = getProviderCapabilities(defaultProvider);

  return await prisma.userAIConfig.upsert({
    where: { userId },
    create: {
      userId,
      provider: defaultProvider,
      authType: data.authType ?? AIAuthType.BYOK,
      llmModel: data.llmModel ?? defaultCaps.default_llm_model,
      fallbackLlmModel: data.fallbackLlmModel ?? null,
      embeddingProvider: data.embeddingProvider ?? AIEmbeddingProvider.GEMINI,
      embeddingModel: data.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL,
      encryptedApiKey: data.encryptedApiKey ?? null,
      keyLast4: data.keyLast4 ?? null,
      encryptedEmbeddingKey: data.encryptedEmbeddingKey ?? null,
      embeddingKeyLast4: data.embeddingKeyLast4 ?? null,
      keyStatus: data.keyStatus ?? AIKeyStatus.ACTIVE,
      lastVerifiedAt: data.lastVerifiedAt ?? null,
    },
    update: data,
  });
}

async function clearApiKey(userId: string): Promise<UserAIConfig | null> {
  const existing = await findByUserId(userId);
  if (!existing) return null;

  return await prisma.userAIConfig.update({
    where: { userId },
    data: {
      encryptedApiKey: null,
      keyLast4: null,
      encryptedEmbeddingKey: null,
      embeddingKeyLast4: null,
      keyStatus: AIKeyStatus.ACTIVE,
      lastVerifiedAt: null,
    },
  });
}

async function countMismatchedReadyDocuments(
  userId: string,
  embeddingProvider: string,
  embeddingModel: string,
): Promise<number> {
  return await prisma.document.count({
    where: {
      userId,
      status: DocumentStatus.READY,
      OR: [
        { embeddingProvider: { not: embeddingProvider } },
        { embeddingModel: { not: embeddingModel } },
      ],
    },
  });
}

async function createUsageLog(data: {
  userId: string;
  source: string;
  provider: string;
  model: string;
  operation: AIOperationType;
  latencyMs: number;
}): Promise<void> {
  await prisma.aIUsageLog.create({
    data: {
      userId: data.userId,
      source: data.source,
      provider: data.provider,
      model: data.model,
      operation: data.operation,
      latencyMs: data.latencyMs,
    },
  });
}

async function getUsageSummary(userId: string): Promise<IAIUsageSummaryResponse> {
  const [totalRequests, chatRequests, embeddingRequests, avgAgg] = await Promise.all([
    prisma.aIUsageLog.count({ where: { userId } }),
    prisma.aIUsageLog.count({ where: { userId, operation: AIOperationType.CHAT } }),
    prisma.aIUsageLog.count({ where: { userId, operation: AIOperationType.EMBEDDING } }),
    prisma.aIUsageLog.aggregate({
      where: { userId },
      _avg: { latencyMs: true },
    }),
  ]);

  return {
    total_requests: totalRequests,
    chat_requests: chatRequests,
    embedding_requests: embeddingRequests,
    avg_latency_ms: Math.round(avgAgg._avg.latencyMs ?? 0),
  };
}

export default {
  findByUserId,
  upsertByUserId,
  clearApiKey,
  countMismatchedReadyDocuments,
  createUsageLog,
  getUsageSummary,
};
