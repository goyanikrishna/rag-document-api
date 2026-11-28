import crypto from 'crypto';
import { env } from '@/config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const CIPHER_PREFIX = 'v1:';

function getDerivedKey(): Buffer {
  return crypto.createHash('sha256').update(env.AI_KEY_ENCRYPTION_SECRET).digest();
}

/**
 * Encrypts a user-supplied AI API key using AES-256-GCM with a dedicated secret.
 */
export function encryptApiKey(plaintext: string): { encrypted: string; last4: string } {
  const trimmed = plaintext.trim();
  const key = getDerivedKey();
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const payload = Buffer.concat([iv, authTag, encrypted]).toString('base64url');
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
  const raw = Buffer.from(payload, 'base64url');

  if (raw.length <= IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted API key payload.');
  }

  const iv = raw.subarray(0, IV_LENGTH);
  const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const ciphertext = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = crypto.createDecipheriv(ALGORITHM, getDerivedKey(), iv);
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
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
