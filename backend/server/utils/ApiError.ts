export class ApiError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
}

export function sendResponse<T>(
  res: import('express').Response,
  statusCode: number,
  message: string,
  data: T
) {
  return res.status(statusCode).json({
    success: statusCode >= 200 && statusCode < 300,
    message,
    data,
  });
}
