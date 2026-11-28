import { Prisma } from '@prisma/client';
import { prisma } from '@/database/client';
import { logger } from '@/config/logger';

export interface ICreateAuditLogInput {
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

async function create(data: ICreateAuditLogInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: data.userId ?? null,
        action: data.action,
        resourceType: data.resourceType,
        resourceId: data.resourceId ?? null,
        metadata: (data.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ipAddress: data.ipAddress ?? null,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`Failed to write audit log (${data.action}): ${message}`);
  }
}

export default {
  create,
};
