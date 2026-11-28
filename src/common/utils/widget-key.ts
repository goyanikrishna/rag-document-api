import crypto from 'crypto';
import { env } from '@/config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function getEncryptionKey(): Buffer {
  return crypto.createHash('sha256').update(env.JWT_SECRET).digest();
}

/**
 * Generates an AES-256-GCM encrypted, URL-safe widget key bound to the admin user.
 * Format: wk_<base64url(iv + authTag + ciphertext)>
 */
export function generateEncryptedWidgetKey(userId: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = JSON.stringify({ uid: userId, nonce, ts: Date.now() });

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const token = Buffer.concat([iv, authTag, encrypted]).toString('base64url');
  return `wk_${token}`;
}

/**
 * Verifies an AES-256-GCM encrypted widget key and confirms it belongs to expectedUserId.
 */
export function verifyEncryptedWidgetKey(token: string, expectedUserId: string): boolean {
  try {
    if (!token.startsWith('wk_')) return false;
    const raw = Buffer.from(token.slice(3), 'base64url');
    if (raw.length <= IV_LENGTH + AUTH_TAG_LENGTH) return false;

    const iv = raw.subarray(0, IV_LENGTH);
    const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const ciphertext = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

    const decipher = crypto.createDecipheriv(ALGORITHM, getEncryptionKey(), iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8',
    );
    const parsed = JSON.parse(decrypted) as { uid?: string };

    if (!parsed.uid || parsed.uid.length !== expectedUserId.length) {
      return false;
    }

    return crypto.timingSafeEqual(Buffer.from(parsed.uid), Buffer.from(expectedUserId));
  } catch {
    return false;
  }
}
