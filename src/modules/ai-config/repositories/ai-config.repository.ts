import { UserAIConfig } from '@prisma/client';
import { prisma } from '@/database/client';
import { AIAuthType, AIKeyStatus, AIProvider } from '@/common/enums/ai-config.enum';
import { IUpsertUserAIConfigRepoInput } from '../interfaces/ai-config.interface';

async function findByUserId(userId: string): Promise<UserAIConfig | null> {
  return await prisma.userAIConfig.findUnique({
    where: { userId },
  });
}

async function upsertByUserId(
  userId: string,
  data: IUpsertUserAIConfigRepoInput,
): Promise<UserAIConfig> {
  return await prisma.userAIConfig.upsert({
    where: { userId },
    create: {
      userId,
      provider: data.provider ?? AIProvider.GEMINI,
      authType: data.authType ?? AIAuthType.BYOK,
      llmModel: data.llmModel ?? 'gemini-2.5-flash',
      embeddingModel: data.embeddingModel ?? 'gemini-embedding-001',
      encryptedApiKey: data.encryptedApiKey ?? null,
      keyLast4: data.keyLast4 ?? null,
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
      keyStatus: AIKeyStatus.ACTIVE,
      lastVerifiedAt: null,
    },
  });
}

export default {
  findByUserId,
  upsertByUserId,
  clearApiKey,
};
