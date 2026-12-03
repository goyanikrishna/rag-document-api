import crypto from 'crypto';
import { env } from '@/config/env';
import { decryptAes256Gcm, encryptAes256Gcm } from './aes-gcm';

const WIDGET_KEY_PREFIX = 'wk_';

/**
 * Generates an AES-256-GCM encrypted, URL-safe widget key bound to the admin user.
 * Format: wk_<base64url(iv + authTag + ciphertext)>
 */
export function generateEncryptedWidgetKey(userId: string): string {
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = JSON.stringify({ uid: userId, nonce, ts: Date.now() });
  const token = encryptAes256Gcm(payload, env.WIDGET_KEY_ENCRYPTION_SECRET);
  return `${WIDGET_KEY_PREFIX}${token}`;
}

/**
 * Verifies an AES-256-GCM encrypted widget key and confirms it belongs to expectedUserId.
 */
export function verifyEncryptedWidgetKey(token: string, expectedUserId: string): boolean {
  try {
    if (!token.startsWith(WIDGET_KEY_PREFIX)) return false;
    const decrypted = decryptAes256Gcm(
      token.slice(WIDGET_KEY_PREFIX.length),
      env.WIDGET_KEY_ENCRYPTION_SECRET,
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
