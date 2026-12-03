import crypto from 'crypto';
import httpStatus from 'http-status';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import {
  AIAuthType,
  AIEmbeddingProvider,
  AIKeyStatus,
  AIProvider,
  AuditAction,
  AuditResourceType,
} from '@/common/enums/ai-config.enum';
import { encryptApiKey, redactSecrets } from '@/common/utils/ai-key-crypto';
import { TTLCache } from '@/common/utils/ttl-cache';
import auditLogRepository from '@/common/repositories/audit-log.repository';
import { getProviderCapabilities } from '@/providers/ai-provider-factory';
import aiConfigRepository from '../repositories/ai-config.repository';
import aiConfigService from './ai-config.service';

interface IPKCESession {
  userId: string;
  codeVerifier: string;
  feReturnUrl: string;
}

const pkceSessionCache = new TTLCache<string, IPKCESession>(10 * 60 * 1000, 500);

function createOpenRouterAuthorizeUrl(
  userId: string,
  backendOrigin: string,
  feOrigin: string,
): string {
  const state = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  const feReturnUrl = `${feOrigin.replace(/\/+$/, '')}/ai-settings`;
  pkceSessionCache.set(state, { userId, codeVerifier, feReturnUrl });

  const callbackUrl = `${backendOrigin.replace(/\/+$/, '')}/api/ai-config/oauth/openrouter/callback?state=${encodeURIComponent(state)}`;
  return (
    `${env.OPENROUTER_AUTH_URL}` +
    `?callback_url=${encodeURIComponent(callbackUrl)}` +
    `&code_challenge=${encodeURIComponent(codeChallenge)}` +
    `&code_challenge_method=S256`
  );
}

async function handleOpenRouterCallback(
  code: string,
  state: string,
  ipAddress?: string,
): Promise<{ redirectUrl: string }> {
  const session = pkceSessionCache.get(state);
  if (!session) {
    throw new APIError(
      ErrMessages.invalidOAuthState,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.VALIDATION_ERROR,
    );
  }
  pkceSessionCache.delete(state);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${env.OPENROUTER_API_BASE_URL}/auth/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: session.codeVerifier,
        code_challenge_method: 'S256',
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = redactSecrets(await res.text().catch(() => ''));
      logger.error(`OpenRouter OAuth exchange failed (${res.status}): ${errText}`);
      return { redirectUrl: `${session.feReturnUrl}?oauth=error` };
    }

    const json = (await res.json()) as { key?: string };
    if (!json.key) {
      return { redirectUrl: `${session.feReturnUrl}?oauth=error` };
    }

    const { encrypted, last4 } = encryptApiKey(json.key);
    const existing = await aiConfigRepository.findByUserId(session.userId);
    const llmModel =
      existing?.provider === AIProvider.OPENROUTER && existing.llmModel
        ? existing.llmModel
        : getProviderCapabilities(AIProvider.OPENROUTER).default_llm_model;

    const updated = await aiConfigRepository.upsertByUserId(session.userId, {
      provider: AIProvider.OPENROUTER,
      authType: AIAuthType.OAUTH,
      llmModel,
      fallbackLlmModel: existing?.fallbackLlmModel ?? null,
      embeddingProvider:
        (existing?.embeddingProvider as AIEmbeddingProvider) ?? AIEmbeddingProvider.GEMINI,
      embeddingModel: existing?.embeddingModel ?? env.GEMINI_EMBEDDING_MODEL,
      encryptedApiKey: encrypted,
      keyLast4: last4,
      keyStatus: AIKeyStatus.ACTIVE,
      lastVerifiedAt: new Date(),
    });

    aiConfigService.invalidateCache(session.userId);

    await auditLogRepository.create({
      userId: session.userId,
      action: AuditAction.AI_OAUTH_CONNECTED,
      resourceType: AuditResourceType.USER_AI_CONFIG,
      resourceId: updated.id,
      metadata: { provider: AIProvider.OPENROUTER, key_last4: last4 },
      ipAddress,
    });

    return { redirectUrl: `${session.feReturnUrl}?oauth=success` };
  } catch (error: unknown) {
    logger.error(
      `OpenRouter OAuth error: ${redactSecrets(error instanceof Error ? error.message : ErrMessages.aiGenerationFailed)}`,
    );
    return { redirectUrl: `${session.feReturnUrl}?oauth=error` };
  } finally {
    clearTimeout(timer);
  }
}

export default {
  createOpenRouterAuthorizeUrl,
  handleOpenRouterCallback,
};
