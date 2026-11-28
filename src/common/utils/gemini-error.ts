import httpStatus from 'http-status';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import { redactSecrets } from '@/common/utils/ai-key-crypto';

/**
 * Shared error classifier for Gemini LLM & Embedding providers.
 * Redacts secrets from logs and maps provider errors to safe APIErrors.
 */
export function handleGeminiProviderError(
  error: unknown,
  operation: string,
  rateLimitMessage: string,
  fallbackMessage: string,
  logPrefix: string,
): never {
  const err = error as { message?: string; status?: number };
  const safeMsg = redactSecrets(err?.message || 'Unknown Gemini error');
  logger.error(`${logPrefix} ${operation} Error: ${safeMsg}`);

  const isInvalidKey =
    safeMsg.includes('API_KEY_INVALID') ||
    safeMsg.includes('API key not valid') ||
    safeMsg.includes('PERMISSION_DENIED') ||
    err?.status === 401 ||
    err?.status === 403;

  if (isInvalidKey) {
    throw new APIError(
      ErrMessages.invalidAiKey,
      httpStatus.BAD_REQUEST as number,
      true,
      ErrorCodes.INVALID_AI_KEY,
    );
  }

  const isRateLimit =
    safeMsg.includes('429') ||
    safeMsg.includes('Too Many Requests') ||
    safeMsg.includes('Quota exceeded') ||
    safeMsg.includes('RESOURCE_EXHAUSTED') ||
    err?.status === 429;

  if (isRateLimit) {
    throw new APIError(
      rateLimitMessage,
      httpStatus.TOO_MANY_REQUESTS as number,
      true,
      ErrorCodes.TOO_MANY_REQUESTS,
    );
  }

  throw new APIError(
    fallbackMessage,
    httpStatus.BAD_GATEWAY as number,
    true,
    ErrorCodes.INTERNAL_SERVER_ERROR,
  );
}
