import { UserAIConfig } from '@prisma/client';
import { prisma } from '@/database/client';

async function findByUserId(userId: string): Promise<UserAIConfig | null> {
  return await prisma.userAIConfig.findUnique({
    where: { userId },
  });
}

async function upsertByUserId(
  userId: string,
  data: {
    provider?: string;
    authType?: string;
    llmModel?: string;
    embeddingModel?: string;
    encryptedApiKey?: string | null;
    keyLast4?: string | null;
    keyStatus?: string;
    lastVerifiedAt?: Date | null;
  },
): Promise<UserAIConfig> {
  return await prisma.userAIConfig.upsert({
    where: { userId },
    create: {
      userId,
      provider: data.provider ?? 'GEMINI',
      authType: data.authType ?? 'BYOK',
      llmModel: data.llmModel ?? 'gemini-2.5-flash',
      embeddingModel: data.embeddingModel ?? 'gemini-embedding-001',
      encryptedApiKey: data.encryptedApiKey ?? null,
      keyLast4: data.keyLast4 ?? null,
      keyStatus: data.keyStatus ?? 'ACTIVE',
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
      keyStatus: 'ACTIVE',
      lastVerifiedAt: null,
    },
  });
}

export default {
  findByUserId,
  upsertByUserId,
  clearApiKey,
};
