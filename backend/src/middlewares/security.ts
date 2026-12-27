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

  // Origem normalizada (http/https + host sem barra final) — sem wildcard e sem reflexão arbitrária.
  const normalizeOrigin = (raw: string): string | null => {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      return `${parsed.protocol}//${parsed.host.toLowerCase()}`;
    } catch {
      return null;
    }
  };

  const allowlist = new Set(
    env.allowedOrigins.map((origin) => normalizeOrigin(origin)).filter((o): o is string => o !== null)
  );

  // Também inclui APP_PUBLIC_URL quando explicitamente configurada em produção/preview
  const appPublicOrigin = normalizeOrigin(env.APP_PUBLIC_URL);
  if (appPublicOrigin) {
    allowlist.add(appPublicOrigin);
  }

  const firstHeaderValue = (value: string | string[] | undefined): string | undefined => {
    const raw = Array.isArray(value) ? value[0] : value;
    if (!raw) return undefined;
    return raw.split(',')[0]?.trim().toLowerCase() || undefined;
  };

  const corsBaseOptions = {
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'X-File-Name',
      'X-Overwrite',
    ],
    exposedHeaders: ['Content-Disposition', 'Accept-Ranges', 'Content-Range', 'Content-Length'],
    optionsSuccessStatus: 204,
  };

  const isAllowedOrigin = (
    originHeader: string,
    req: {headers: Record<string, string | string[] | undefined>; protocol?: string}
  ): boolean => {
    const normalized = normalizeOrigin(originHeader);
    if (!normalized) return false;

    if (allowlist.has(normalized)) {
      return true;
    }

    // Em desenvolvimento/preview atrás de proxy reverso HTTPS (ex.: AI Studio),
    // navegadores ainda enviam o header Origin em POST/PATCH/DELETE same-origin.
    // Permitimos exclusivamente quando Origin coincide exatamente com protocolo + host da própria requisição.
    // Em produção, exigimos correspondência explícita em FRONTEND_ORIGIN / APP_PUBLIC_URL.
    if (env.NODE_ENV !== 'production') {
      const forwardedProto = firstHeaderValue(req.headers['x-forwarded-proto']);
      const proto =
        forwardedProto === 'https' || forwardedProto === 'http'
          ? forwardedProto
          : req.protocol;
      const host =
        firstHeaderValue(req.headers['x-forwarded-host']) ??
        firstHeaderValue(req.headers.host);
      if (host && (proto === 'http' || proto === 'https')) {
        return normalized === `${proto}://${host}`;
      }
    }

    return false;
  };

  // CORS restrito às origens configuradas em FRONTEND_ORIGIN (e same-origin exato em dev/preview)
  app.use(
    cors((req, callback) => {
      const originHeader = req.headers.origin;
      // Permite requisições server-to-server, curl e health checks sem header Origin
      if (!originHeader) {
        callback(null, {...corsBaseOptions, origin: false});
        return;
      }

      if (isAllowedOrigin(originHeader, req)) {
        callback(null, {...corsBaseOptions, origin: true});
        return;
      }

      callback(new Error('Origem não permitida pela política de CORS.'));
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
