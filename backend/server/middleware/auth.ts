import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { UserRecord, UserRole } from '../types';
import { ApiError } from '../utils/ApiError';
import { store } from '../db/store';

export interface AuthRequest extends Request {
  user?: UserRecord;
}

export interface JwtTokenPayload {
  sub: string;
  role: UserRole;
  type: 'access' | 'refresh';
}

export function signAccessToken(user: Pick<UserRecord, '_id' | 'role'>): string {
  return jwt.sign({ sub: user._id, role: user.role, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

export function signRefreshToken(user: Pick<UserRecord, '_id' | 'role'>): string {
  return jwt.sign({ sub: user._id, role: user.role, type: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: '7d',
  });
}

export function setRefreshCookie(res: Response, token: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('nexus_refresh', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

export function clearRefreshCookie(res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie('nexus_refresh', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/auth',
  });
}

/**
 * Verifies the Bearer access token and attaches the user record to req.user.
 */
export async function protect(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    let token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (token) {
      token = token.replace(/^[<"']|[>"']$/g, '').trim();
    }
    if (!token) {
      return next(new ApiError(401, 'Authentication required. Please sign in.'));
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtTokenPayload;
    if (decoded.type !== 'access') {
      return next(new ApiError(401, 'Invalid token type.'));
    }

    const user = await store.findUserById(decoded.sub);
    if (!user) {
      return next(new ApiError(401, 'Account no longer exists.'));
    }
    if (user.isBlocked) {
      return next(new ApiError(403, 'Your account has been suspended by an administrator.'));
    }

    req.user = user;
    next();
  } catch {
    next(new ApiError(401, 'Session expired or invalid token.'));
  }
}

/**
 * Restricts route access to one or more specified user roles.
 */
export function authorizeRoles(...roles: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }
    next();
  };
}

/**
 * Ensures admin accounts have been approved by a Super Admin before creating or managing events.
 */
export function checkApproved(req: AuthRequest, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }
  if (req.user.role === 'admin' && !req.user.isApproved) {
    return next(
      new ApiError(
        403,
        'Your organizer account is pending Super Admin approval. You will be notified once approved.'
      )
    );
  }
  next();
}
