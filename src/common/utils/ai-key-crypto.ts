import { env } from '@/config/env';
import { decryptAes256Gcm, encryptAes256Gcm } from './aes-gcm';

const CIPHER_PREFIX = 'v1:';

/**
 * Encrypts a user-supplied AI API key using AES-256-GCM with a dedicated secret.
 */
export function encryptApiKey(plaintext: string): { encrypted: string; last4: string } {
  const trimmed = plaintext.trim();
  const payload = encryptAes256Gcm(trimmed, env.AI_KEY_ENCRYPTION_SECRET);
  const last4 = trimmed.length >= 4 ? trimmed.slice(-4) : trimmed;

  return {
    encrypted: `${CIPHER_PREFIX}${payload}`,
    last4,
  };
}

/**
 * Decrypts a stored AES-256-GCM encrypted AI API key in memory.
 */
export function decryptApiKey(stored: string): string {
  const payload = stored.startsWith(CIPHER_PREFIX) ? stored.slice(CIPHER_PREFIX.length) : stored;
  return decryptAes256Gcm(payload, env.AI_KEY_ENCRYPTION_SECRET);
}

/**
 * Redacts API keys and bearer tokens from log or error strings.
 */
export function redactSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/AQ\.[0-9A-Za-z._-]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z._-]{16,}/g, '[REDACTED_KEY]')
    .replace(/gsk_[0-9A-Za-z._-]{16,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/key=[A-Za-z0-9._-]+/gi, 'key=[REDACTED]');
}
