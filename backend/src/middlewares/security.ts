import cookieParser from 'cookie-parser';
import cors from 'cors';
import type {Express} from 'express';
import {rateLimit} from 'express-rate-limit';
import helmet from 'helmet';
import type {AppEnv} from '../config/env.js';

export function applySecurityMiddlewares(app: Express, env: AppEnv): void {
  // Necessário para resolução correta de IP quando atrás de proxy reverso (ex.: Nginx)
  app.set('trust proxy', 1);

  // Cabeçalhos de segurança HTTP (sem bloquear streams de áudio/imagem servidos pela API)
  app.use(
    helmet({
      crossOriginResourcePolicy: {policy: 'cross-origin'},
      contentSecurityPolicy: false,
    })
  );

  // CORS restrito às origens configuradas em FRONTEND_ORIGIN
  app.use(
    cors({
      origin(origin, callback) {
        // Permite requisições server-to-server, curl e health checks sem header Origin
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origem não permitida pela política de CORS.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(cookieParser());

  // Rate limiting global para proteção básica da API REST
  app.use(
    '/api',
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Muitas requisições em sequência. Tente novamente em instantes.',
        },
      },
    })
  );
}
