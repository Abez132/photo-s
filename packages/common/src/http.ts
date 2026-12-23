import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { Prisma } from '@gallery/db';
import { ZodError } from 'zod';
import { AppError, isAppError } from './errors.js';
import { env } from './env.js';
import { createLogger } from './logger.js';
import './types.js';

/** Wraps an async route so rejected promises reach the error handler (Express 4). */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export interface ServiceDefinition {
  /** Component name, also used in the health payload and logs. */
  name: string;
  port: number;
  /** Routes are mounted here; the wrapper owns middleware, health and errors. */
  register: (app: Express) => void;
  /** Optional dependency probe shown by GET /health. */
  health?: () => Promise<Record<string, unknown>>;
  onStart?: () => Promise<void> | void;
  onStop?: () => Promise<void> | void;
}

export function createService(definition: ServiceDefinition) {
  const log = createLogger(definition.name);
  const app = express();
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: (origin, callback) => {
        // Same-origin/server-to-server calls have no Origin header.
        if (!origin) return callback(null, true);
        const allowed = [env.publicWebUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'];
        if (!env.isProduction || allowed.includes(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed'));
      },
      exposedHeaders: ['x-request-id'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use((req, _res, next) => {
    req.requestId = (req.headers['x-request-id'] as string) || randomUUID();
    req.startedAt = Date.now();
    next();
  });

  app.use((req, res, next) => {
    res.setHeader('x-request-id', req.requestId);
    res.on('finish', () => {
      log.info('request', {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - req.startedAt,
        requestId: req.requestId,
      });
    });
    next();
  });

  app.get('/health', asyncHandler(async (_req, res) => {
    let dependencies: Record<string, unknown> = {};
    let status = 'ok';
    if (definition.health) {
      try {
        dependencies = await definition.health();
      } catch (error) {
        status = 'degraded';
        dependencies = { error: error instanceof Error ? error.message : String(error) };
      }
    }
    res.status(status === 'ok' ? 200 : 503).json({
      status,
      component: definition.name,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      dependencies,
    });
  }));

  definition.register(app);

  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new AppError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));
  });

  const errorHandler = (error: unknown, req: Request, res: Response, _next: NextFunction) => {
    let appError: AppError;

    if (isAppError(error)) {
      appError = error;
    } else if (error instanceof ZodError) {
      appError = new AppError(422, 'VALIDATION_ERROR', 'Request body failed validation', {
        issues: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      });
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        appError = new AppError(409, 'CONFLICT', 'A record with these values already exists', {
          target: error.meta?.target,
        });
      } else if (error.code === 'P2025') {
        appError = new AppError(404, 'NOT_FOUND', 'Record not found');
      } else {
        appError = new AppError(500, 'DATABASE_ERROR', 'Database operation failed');
      }
    } else if (error instanceof Prisma.PrismaClientValidationError) {
      appError = new AppError(400, 'BAD_REQUEST', 'Invalid database query');
    } else if (isMulterError(error)) {
      appError =
        error.code === 'LIMIT_FILE_SIZE'
          ? new AppError(413, 'PAYLOAD_TOO_LARGE', 'One of the files is too large')
          : new AppError(400, 'BAD_REQUEST', `Upload rejected: ${error.message}`);
    } else {
      const message = error instanceof Error ? error.message : 'Unexpected error';
      log.error('unhandled_error', { message, requestId: req.requestId });
      appError = new AppError(500, 'INTERNAL_ERROR', 'Unexpected error');
    }

    if (appError.status >= 500) {
      log.error('request_failed', {
        code: appError.code,
        message: appError.message,
        requestId: req.requestId,
        path: req.originalUrl,
      });
    }

    res.status(appError.status).json({
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details === undefined ? {} : { details: appError.details }),
      },
      requestId: req.requestId,
    });
  };

  app.use(errorHandler);

  const server = () => app.listen(definition.port, () => {
    log.info('component_started', { port: definition.port, env: env.nodeEnv });
  });

  return {
    app,
    async start(): Promise<void> {
      if (definition.onStart) await definition.onStart();
      server();
    },
    async stop(): Promise<void> {
      if (definition.onStop) await definition.onStop();
    },
  };
}

/** Multer errors are plain Errors with a `code` property; avoid importing multer here. */
function isMulterError(error: unknown): error is { code: string; message: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string' &&
    (error as { code: string }).code.startsWith('LIMIT_')
  );
}
