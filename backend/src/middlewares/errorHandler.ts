import type {NextFunction, Request, Response} from 'express';
import {ZodError} from 'zod';
import {DatabaseNotConfiguredError, getEnv} from '../config/env.js';
import {isTransientDbConnectionError} from '../db/prisma.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    options: {statusCode?: number; code?: string; details?: unknown; cause?: unknown} = {}
  ) {
    super(message, options.cause ? {cause: options.cause} : undefined);
    this.name = 'AppError';
    this.statusCode = options.statusCode ?? 500;
    this.code = options.code ?? 'INTERNAL_ERROR';
    this.details = options.details;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Rota não encontrada: ${req.method} ${req.path}`,
    },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const errCodeRaw =
    err && typeof err === 'object' && 'code' in err ? String((err as {code?: unknown}).code) : '';
  const isClientAbort =
    (errCodeRaw === 'ERR_STREAM_PREMATURE_CLOSE' ||
      errCodeRaw === 'ECONNRESET' ||
      errCodeRaw === 'EPIPE') &&
    (res.headersSent || req.aborted || res.destroyed);

  if (isClientAbort) {
    if (!res.writableEnded) {
      res.destroy();
    }
    return;
  }

  if (res.headersSent) {
    next(err);
    return;
  }

  const isProd = (() => {
    try {
      return getEnv().NODE_ENV === 'production';
    } catch {
      return process.env.NODE_ENV === 'production';
    }
  })();

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? {details: err.details} : {}),
      },
    });
    return;
  }

  if (err instanceof DatabaseNotConfiguredError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  const errName = err instanceof Error ? err.name : '';
  const errCode =
    err && typeof err === 'object' && 'code' in err ? String((err as {code?: unknown}).code) : '';
  if (
    errName === 'PrismaClientInitializationError' ||
    ['P1000', 'P1001', 'P1002', 'P1003', 'P1008', 'P1017'].includes(errCode) ||
    isTransientDbConnectionError(err)
  ) {
    console.error('[API Error] Banco de dados indisponível:', errName || errCode || 'CONNECTION_RESET');
    res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Banco de dados PostgreSQL indisponível. Verifique a conexão e tente novamente.',
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Os dados enviados são inválidos.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as {status?: number}).status === 400) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Corpo JSON inválido.',
      },
    });
    return;
  }

  if (err instanceof Error && err.message === 'Origem não permitida pela política de CORS.') {
    res.status(403).json({
      error: {
        code: 'CORS_FORBIDDEN',
        message: err.message,
      },
    });
    return;
  }

  if (!isProd) {
    console.error('[API Error]', err);
  } else {
    console.error('[API Error]', err instanceof Error ? err.message : 'Unknown error');
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Ocorreu um erro interno no servidor.',
    },
  });
}
