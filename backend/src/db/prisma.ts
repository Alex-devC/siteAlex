import {PrismaClient} from '@prisma/client';
import {getEnv, requireDatabaseUrl} from '../config/env.js';

declare global {
  var __aflPrismaClient: PrismaClient | undefined;
  var __aflPrismaKeepAliveTimer: NodeJS.Timeout | undefined;
}

const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017']);
const IDEMPOTENT_READ_OPS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
]);

const KEEP_ALIVE_INTERVAL_MS = 4 * 60 * 1000;

/**
 * Detecta erros transitórios de queda/reset de conexão TCP/PostgreSQL
 * (ex.: OS code 104 "Connection reset by peer" em conexões ociosas para OCI).
 */
export function isTransientDbConnectionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = 'code' in error ? String((error as {code?: unknown}).code ?? '') : '';
  if (TRANSIENT_PRISMA_CODES.has(code) || code === 'ECONNRESET' || code === 'ETIMEDOUT') {
    return true;
  }
  const message = 'message' in error ? String((error as {message?: unknown}).message ?? '') : '';
  return (
    message.includes('ConnectionReset') ||
    message.includes('Connection reset by peer') ||
    message.includes('code: 104') ||
    message.includes('Server has closed the connection') ||
    message.includes('Can\'t reach database server') ||
    message.includes('closed the connection unexpectedly')
  );
}

/**
 * Aplica timeouts conservadores na URL de conexão apenas se não estiverem definidos,
 * sem alterar arquivos .env e sem registrar credenciais em log.
 */
function buildDatasourceUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'postgresql:' || parsed.protocol === 'postgres:') {
      if (!parsed.searchParams.has('connect_timeout')) {
        parsed.searchParams.set('connect_timeout', '15');
      }
      if (!parsed.searchParams.has('pool_timeout')) {
        parsed.searchParams.set('pool_timeout', '20');
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createPrismaInstance(databaseUrl: string, nodeEnv: string): PrismaClient {
  const baseClient = new PrismaClient({
    datasources: {
      db: {
        url: buildDatasourceUrl(databaseUrl),
      },
    },
    log:
      nodeEnv === 'development'
        ? [
            {level: 'warn', emit: 'event'},
            {level: 'error', emit: 'event'},
          ]
        : [{level: 'error', emit: 'event'}],
  });

  baseClient.$on('error', (event) => {
    if (isTransientDbConnectionError(event)) {
      console.warn(
        '[DB] Conexão ociosa reiniciada pelo servidor PostgreSQL (ConnectionReset); reconexão automática na próxima consulta.'
      );
      return;
    }
    console.error('[DB] Erro PostgreSQL:', event.message);
  });

  if (nodeEnv === 'development') {
    baseClient.$on('warn', (event) => {
      console.warn('[DB]', event.message);
    });
  }

  // Repete automaticamente 1 vez apenas operações de leitura idempotentes
  // quando ocorrer queda transitória de conexão (ex.: OS error 104).
  const extended = baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({operation, args, query}) {
          try {
            return await query(args);
          } catch (error) {
            if (IDEMPOTENT_READ_OPS.has(operation) && isTransientDbConnectionError(error)) {
              await sleep(150);
              return query(args);
            }
            throw error;
          }
        },
      },
    },
  });

  return extended as unknown as PrismaClient;
}

/**
 * Instância preguiçosa (lazy) do Prisma Client.
 * Não abre conexão no startup do servidor — permite que /api/v1/health responda
 * mesmo antes do banco de dados estar provisionado na Etapa 1.
 */
export function getPrismaClient(): PrismaClient {
  const env = getEnv();
  const databaseUrl = requireDatabaseUrl(env);

  if (!globalThis.__aflPrismaClient) {
    globalThis.__aflPrismaClient = createPrismaInstance(databaseUrl, env.NODE_ENV);
  }

  return globalThis.__aflPrismaClient;
}

/**
 * Mantém a conexão TCP ativa contra NAT/firewall de nuvem (OCI) apenas enquanto
 * já existir um cliente Prisma inicializado. Usa unref() para nunca bloquear saída.
 */
export function startPrismaKeepAlive(): void {
  if (globalThis.__aflPrismaKeepAliveTimer) {
    return;
  }

  const timer = setInterval(() => {
    const client = globalThis.__aflPrismaClient;
    if (!client) {
      return;
    }
    void client.$queryRaw`SELECT 1`.catch((error: unknown) => {
      if (!isTransientDbConnectionError(error)) {
        console.warn('[DB] Keep-alive falhou:', error instanceof Error ? error.message : 'erro');
      }
    });
  }, KEEP_ALIVE_INTERVAL_MS);

  timer.unref();
  globalThis.__aflPrismaKeepAliveTimer = timer;
}

export function stopPrismaKeepAlive(): void {
  if (globalThis.__aflPrismaKeepAliveTimer) {
    clearInterval(globalThis.__aflPrismaKeepAliveTimer);
    globalThis.__aflPrismaKeepAliveTimer = undefined;
  }
}

export async function disconnectPrisma(): Promise<void> {
  stopPrismaKeepAlive();
  if (globalThis.__aflPrismaClient) {
    await globalThis.__aflPrismaClient.$disconnect();
    globalThis.__aflPrismaClient = undefined;
  }
}
