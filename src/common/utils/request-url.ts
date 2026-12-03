import { Request } from 'express';

/**
 * Resolves the external base URL (protocol + host) from forwarded proxy headers or Express req.
 */
export function resolveBaseUrl(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protocol =
    typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : req.protocol;
  const host = req.get('host');
  return `${protocol}://${host}`;
}
