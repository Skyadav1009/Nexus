import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError';
import { env } from '../config/env';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      data: err.details ?? null,
    });
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return res.status(400).json({
      success: false,
      message: firstIssue ? `${firstIssue.path.join('.') || 'Field'}: ${firstIssue.message}` : 'Validation failed',
      data: err.issues,
    });
  }

  if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A duplicate record already exists.',
      data: null,
    });
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  if (env.NODE_ENV !== 'test') {
    console.error('Unhandled API Error:', err);
  }
  return res.status(500).json({
    success: false,
    message: env.NODE_ENV === 'production' ? 'Something went wrong. Please try again.' : message,
    data: null,
  });
}
