import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import {z} from 'zod';

/**
 * Raiz real do repositório, independente do diretório de execução (cwd).
 * Este arquivo reside em:
 *   - dev:  <repo>/backend/src/config/env.ts
 *   - prod: <repo>/backend/dist/config/env.js
 * Em ambos os casos, três níveis acima correspondem à raiz do monorepo.
 */
const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(CURRENT_DIR, '..', '..', '..');

let envFilesLoaded = false;

function loadDotEnvFilesOnce(): void {
  if (envFilesLoaded) {
    return;
  }
  envFilesLoaded = true;

  // Prioridade: variáveis já definidas em process.env > backend/.env > .env raiz.
  // override: false garante que variáveis fornecidas pelo processo nunca sejam sobrescritas.
  const candidates = [
    path.join(REPO_ROOT, 'backend', '.env'),
    path.join(REPO_ROOT, '.env'),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({path: envPath, override: false, quiet: true});
    }
  }
}

loadDotEnvFilesOnce();

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3333),
    HOST: z.string().min(1).default('0.0.0.0'),
    FRONTEND_ORIGIN: z.string().min(1).default('http://localhost:3000'),
    DATABASE_URL: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    SESSION_SECRET: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    SESSION_COOKIE_NAME: z.string().min(1).default('afl_session'),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
    COOKIE_SECURE: booleanString,
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(300),
    STORAGE_ROOT: z.string().min(1).default('./storage'),
    MAX_UPLOAD_SIZE_MB: z.coerce.number().int().min(1).max(2048).default(250),
    APP_PUBLIC_URL: z.string().url().default('http://localhost:3000'),
    MAIL_PROVIDER: z.enum(['disabled', 'smtp']).default('disabled'),
    MAIL_FROM_NAME: z.string().min(1).default('ALEX FABIANO LONGO — Music Collective'),
    MAIL_FROM_ADDRESS: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    MAIL_REPLY_TO: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    SMTP_HOST: z.string().min(1).default('smtp.gmail.com'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    SMTP_USER: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
    SMTP_PASS: z
      .string()
      .optional()
      .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.SESSION_SECRET || data.SESSION_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SESSION_SECRET'],
          message:
            'SESSION_SECRET é obrigatório em produção e deve possuir pelo menos 32 caracteres.',
        });
      }
      if (!data.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL é obrigatório em produção.',
        });
      }
      if (data.COOKIE_SAMESITE === 'none' && !data.COOKIE_SECURE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE deve ser true quando COOKIE_SAMESITE=none.',
        });
      }
    }

    if (data.DATABASE_URL) {
      const hasValidProtocol =
        data.DATABASE_URL.startsWith('postgresql://') ||
        data.DATABASE_URL.startsWith('postgres://') ||
        data.DATABASE_URL.startsWith('mysql://');
      if (!hasValidProtocol) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message:
            'DATABASE_URL deve iniciar com postgresql://, postgres:// ou mysql://.',
        });
      }
    }
  });

export type AppEnv = Omit<z.infer<typeof envSchema>, 'FRONTEND_ORIGIN' | 'STORAGE_ROOT'> & {
  allowedOrigins: string[];
  storageRootAbsolute: string;
};

let cachedEnv: AppEnv | null = null;

export function resolveStorageRoot(configuredRoot: string): string {
  const trimmed = configuredRoot.trim();
  return path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(REPO_ROOT, trimmed);
}

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuração de ambiente inválida:\n${details}`);
  }

  const allowedOrigins = parsed.data.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);

  return {
    NODE_ENV: parsed.data.NODE_ENV,
    PORT: parsed.data.PORT,
    HOST: parsed.data.HOST,
    DATABASE_URL: parsed.data.DATABASE_URL,
    SESSION_SECRET: parsed.data.SESSION_SECRET,
    SESSION_COOKIE_NAME: parsed.data.SESSION_COOKIE_NAME,
    SESSION_TTL_HOURS: parsed.data.SESSION_TTL_HOURS,
    COOKIE_SECURE: parsed.data.COOKIE_SECURE,
    COOKIE_SAMESITE: parsed.data.COOKIE_SAMESITE,
    RATE_LIMIT_WINDOW_MS: parsed.data.RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_MAX_REQUESTS: parsed.data.RATE_LIMIT_MAX_REQUESTS,
    MAX_UPLOAD_SIZE_MB: parsed.data.MAX_UPLOAD_SIZE_MB,
    APP_PUBLIC_URL: parsed.data.APP_PUBLIC_URL,
    MAIL_PROVIDER: parsed.data.MAIL_PROVIDER,
    MAIL_FROM_NAME: parsed.data.MAIL_FROM_NAME,
    MAIL_FROM_ADDRESS: parsed.data.MAIL_FROM_ADDRESS,
    MAIL_REPLY_TO: parsed.data.MAIL_REPLY_TO,
    SMTP_HOST: parsed.data.SMTP_HOST,
    SMTP_PORT: parsed.data.SMTP_PORT,
    SMTP_SECURE: parsed.data.SMTP_SECURE,
    SMTP_USER: parsed.data.SMTP_USER,
    SMTP_PASS: parsed.data.SMTP_PASS,
    allowedOrigins,
    storageRootAbsolute: resolveStorageRoot(parsed.data.STORAGE_ROOT),
  };
}

export class DatabaseNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = 'DATABASE_NOT_CONFIGURED';

  constructor(
    message = 'Banco de dados não configurado. Defina DATABASE_URL em backend/.env para conectar ao PostgreSQL.'
  ) {
    super(message);
    this.name = 'DatabaseNotConfiguredError';
  }
}

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }
  return cachedEnv;
}

export function resetEnvCacheForTests(): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('resetEnvCacheForTests() só pode ser usado com NODE_ENV=test.');
  }
  cachedEnv = null;
}

export function requireDatabaseUrl(env: AppEnv = getEnv()): string {
  if (!env.DATABASE_URL) {
    throw new DatabaseNotConfiguredError();
  }
  return env.DATABASE_URL;
}
