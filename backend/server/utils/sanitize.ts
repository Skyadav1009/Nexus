import type { NextFunction, Request, Response } from 'express';

/**
 * Recursively strips MongoDB operator keys ($..., keys with dots) and prototype pollution keys.
 */
export function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return value;
}

export function sanitizeMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    for (const key of Object.keys(req.query)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete req.query[key];
      }
    }
  }
  next();
}

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function toPublicUser<T extends Record<string, any>>(user: T) {
  const { password: _p, resetPasswordToken: _t, resetPasswordExpire: _e, ...rest } = user;
  return rest;
}

export function toPublicApiClient<T extends Record<string, any>>(client: T) {
  const { hashedSecret: _h, ...rest } = client;
  return rest;
}

export function toPublicWebhook<T extends Record<string, any>>(webhook: T) {
  const { signingSecretHash: _h, signingSecretEnc: _s, ...rest } = webhook;
  return rest;
}

