import express, {type Express} from 'express';
import {getEnv, type AppEnv} from './config/env.js';
import {errorHandler, notFoundHandler} from './middlewares/errorHandler.js';
import {applySecurityMiddlewares} from './middlewares/security.js';
import {apiV1Router} from './routes/index.js';

export interface CreateAppOptions {
  /**
   * Quando true (padrão no backend standalone), registra 404 global e error handler.
   * No launcher integrado de preview (scripts/dev-preview.ts), o 404 JSON é aplicado
   * apenas em /api/* para permitir que o Vite responda pelas rotas SPA.
   */
  mountNotFound?: boolean;
}

export function createApp(env: AppEnv = getEnv(), options: CreateAppOptions = {}): Express {
  const {mountNotFound = true} = options;
  const app = express();

  app.disable('x-powered-by');
  app.locals.env = env;
  applySecurityMiddlewares(app, env);

  app.use(express.json({limit: '2mb'}));
  app.use(express.urlencoded({extended: true, limit: '2mb'}));

  app.use('/api/v1', apiV1Router);

  if (mountNotFound) {
    app.use(notFoundHandler);
    app.use(errorHandler);
  } else {
    app.use('/api', notFoundHandler);
  }

  return app;
}
