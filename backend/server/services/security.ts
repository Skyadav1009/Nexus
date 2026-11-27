import crypto from 'node:crypto';
import type { ApiScope } from '../types';

export const ALL_API_SCOPES: ApiScope[] = [
  'events:read',
  'events:write',
  'registrations:write',
  'recommendations:read',
  'behavior:write',
  'attendance:write',
  'analytics:read',
  'webhooks:write',
];

/**
 * Generates an API credential pair. Only hashedSecret and keyPrefix are stored;
 * rawKey is shown to the developer once upon creation or rotation.
 */
export function generateApiKeyPair(environment: 'production' | 'sandbox' = 'production'): {
  rawKey: string;
  keyPrefix: string;
  hashedSecret: string;
} {
  const prefixTag = environment === 'sandbox' ? 'nxs_test' : 'nxs_live';
  const randomPart = crypto.randomBytes(24).toString('base64url');
  const rawKey = `${prefixTag}_${randomPart}`;
  const keyPrefix = rawKey.slice(0, 16);
  const hashedSecret = hashApiKey(rawKey);
  return { rawKey, keyPrefix, hashedSecret };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function verifyApiKeyHash(rawKey: string, storedHash: string): boolean {
  const computed = hashApiKey(rawKey);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Checks whether an API client holds the required scope.
 */
export function hasRequiredScope(clientScopes: ApiScope[], required: ApiScope): boolean {
  return clientScopes.includes(required);
}

/**
 * Enforces tenant isolation on server-side resource access.
 * Superadmins may cross tenants; all other actors must match resourceTenantId.
 */
export function assertSameTenant(params: {
  actorTenantId: string;
  resourceTenantId: string;
  actorRole?: 'student' | 'admin' | 'superadmin' | 'api_client';
}): { allowed: boolean; reason?: string } {
  if (params.actorRole === 'superadmin') {
    return { allowed: true };
  }
  if (!params.actorTenantId || !params.resourceTenantId) {
    return { allowed: false, reason: 'Tenant context is required for this resource.' };
  }
  if (params.actorTenantId !== params.resourceTenantId) {
    return { allowed: false, reason: 'Cross-tenant access denied.' };
  }
  return { allowed: true };
}

/**
 * Generates an HMAC-SHA256 webhook signature header with timestamp for replay defense.
 * Format: `t=<unix_seconds>,v1=<hex_hmac>`
 */
export function signWebhookPayload(
  payload: string,
  secret: string,
  timestampSec: number = Math.floor(Date.now() / 1000)
): { header: string; signature: string; timestamp: number } {
  const signedContent = `${timestampSec}.${payload}`;
  const signature = crypto.createHmac('sha256', secret).update(signedContent).digest('hex');
  return {
    header: `t=${timestampSec},v1=${signature}`,
    signature,
    timestamp: timestampSec,
  };
}

/**
 * Verifies an incoming webhook signature header and rejects replayed timestamps
 * older or newer than toleranceSec (default 300s = 5 minutes).
 */
export function verifyWebhookSignature(
  payload: string,
  header: string,
  secret: string,
  options?: { nowSec?: number; toleranceSec?: number }
): { valid: boolean; reason?: string } {
  const toleranceSec = options?.toleranceSec ?? 300;
  const nowSec = options?.nowSec ?? Math.floor(Date.now() / 1000);

  const parts = Object.fromEntries(
    header
      .split(',')
      .map((kv) => kv.trim().split('='))
      .filter(([k, v]) => Boolean(k) && Boolean(v))
  );
  const ts = Number.parseInt(parts.t || '', 10);
  const sig = parts.v1 || '';

  if (!Number.isFinite(ts) || !sig) {
    return { valid: false, reason: 'Malformed webhook signature header.' };
  }
  if (Math.abs(nowSec - ts) > toleranceSec) {
    return { valid: false, reason: 'Webhook timestamp outside replay tolerance window.' };
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${payload}`)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Invalid webhook HMAC signature.' };
  }

  return { valid: true };
}

/**
 * Validates outbound webhook URLs against SSRF (blocks non-HTTP(S), loopback,
 * link-local metadata endpoints, and private RFC1918 networks).
 */
export function validateWebhookUrl(rawUrl: string): { valid: boolean; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, reason: 'Webhook URL must use https:// or http://.' };
    }
    const host = parsed.hostname.toLowerCase();
    const blockedHosts = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]', '169.254.169.254']);
    if (blockedHosts.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
      return { valid: false, reason: 'Loopback and internal hosts are blocked for webhook delivery.' };
    }
    if (
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { valid: false, reason: 'Private network IP ranges are blocked for webhook delivery.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Invalid webhook URL format.' };
  }
}
