import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { store } from '../db/store';
import type { AuthRequest, JwtTokenPayload } from './auth';
import { hashApiKey, hasRequiredScope } from '../services/security';
import type { ApiClientRecord, ApiScope } from '../types';
import { ApiError } from '../utils/ApiError';

export interface PlatformRequest extends AuthRequest {
  apiClient?: ApiClientRecord;
  tenantId?: string;
  requestId?: string;
}

// Per-client in-memory sliding window rate limit buckets (keyed by clientId)
const rateBuckets = new Map<string, { windowStart: number; count: number }>();

/**
 * Attaches X-Request-Id and records structured ApiRequestLog entries for /api/v1/* routes.
 */
export function attachRequestIdAndLogger(req: PlatformRequest, res: Response, next: NextFunction) {
  const requestId = `req_${crypto.randomBytes(8).toString('hex')}`;
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  const start = Date.now();

  res.on('finish', () => {
    const latencyMs = Math.max(1, Date.now() - start);
    const tenantId = req.apiClient?.tenantId || req.user?.tenantId || req.tenantId || 'public';
    if (req.originalUrl.startsWith('/api/v1/')) {
      store
        .createApiRequestLog({
          tenantId,
          clientId: req.apiClient?._id,
          clientName: req.apiClient?.clientName || req.user?.email || 'Public Caller',
          method: req.method,
          route: req.originalUrl.split('?')[0],
          statusCode: res.statusCode,
          latencyMs,
          requestId,
        })
        .catch(() => {});
    }
  });

  next();
}

function extractApiKey(req: PlatformRequest): string | null {
  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('ApiKey ')) {
    return auth.slice(7).trim();
  }
  return null;
}

/**
 * Optionally resolves caller identity (either API Key or JWT Bearer) without blocking anonymous public requests.
 * Tenant identity is ALWAYS derived from verified credentials on the server, never from client body/query.
 */
export async function optionalResolveIdentity(
  req: PlatformRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const rawKey = extractApiKey(req);
    if (rawKey) {
      const hashed = hashApiKey(rawKey);
      const client = await store.findApiClientByHash(hashed);
      if (!client || client.status !== 'active') {
        return next(new ApiError(401, 'Invalid or revoked API key.'));
      }

      // Per-client rate limit check (requests per minute)
      const now = Date.now();
      const bucket = rateBuckets.get(client._id);
      if (!bucket || now - bucket.windowStart > 60_000) {
        rateBuckets.set(client._id, { windowStart: now, count: 1 });
      } else {
        bucket.count += 1;
        if (bucket.count > client.rateLimitPerMin) {
          return next(
            new ApiError(429, `API rate limit exceeded (${client.rateLimitPerMin} requests/min).`)
          );
        }
      }

      if (client.requestCount >= client.monthlyQuota) {
        return next(new ApiError(429, 'Monthly API quota exceeded for this client.'));
      }

      req.apiClient = client;
      req.tenantId = client.tenantId;
      store
        .updateApiClient(client._id, {
          requestCount: client.requestCount + 1,
          lastUsedAt: new Date().toISOString(),
        })
        .catch(() => {});
      return next();
    }

    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      let token = authHeader.slice(7).trim();
      token = token.replace(/^[<"']|[>"']$/g, '').trim();
      try {
        const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtTokenPayload;
        if (decoded.type === 'access') {
          const user = await store.findUserById(decoded.sub);
          if (user && !user.isBlocked) {
            req.user = user;
            req.tenantId = user.tenantId;
          }
        }
      } catch {
        // Ignore invalid optional bearer on public routes
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Requires either a valid API Key (with the specified scope) OR an authenticated JWT User.
 */
export function requireApiKeyOrUser(requiredScope: ApiScope) {
  return async (req: PlatformRequest, res: Response, next: NextFunction) => {
    await optionalResolveIdentity(req, res, (err?: unknown) => {
      if (err) return next(err);
      if (req.apiClient) {
        if (!hasRequiredScope(req.apiClient.scopes, requiredScope)) {
          return next(
            new ApiError(
              403,
              `API key lacks required scope "${requiredScope}".`
            )
          );
        }
        return next();
      }
      if (req.user) {
        return next();
      }
      return next(
        new ApiError(401, 'Authentication required. Provide X-API-Key or Authorization: Bearer token.')
      );
    });
  };
}
