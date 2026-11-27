import crypto from 'crypto';
import { env } from '@/config/env';

const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey(): Buffer {
  return crypto.createHash('sha256').update(env.JWT_SECRET).digest();
}

/**
 * Generates an AES-256-GCM encrypted, URL-safe widget key bound to the admin user.
 * Format: wk_<base64url(iv + authTag + ciphertext)>
 */
export function generateEncryptedWidgetKey(userId: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = JSON.stringify({ uid: userId, nonce, ts: Date.now() });

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const token = Buffer.concat([iv, authTag, encrypted]).toString('base64url');
  return `wk_${token}`;
}
