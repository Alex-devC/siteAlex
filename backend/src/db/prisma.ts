import {PrismaClient} from '@prisma/client';
import {getEnv, requireDatabaseUrl} from '../config/env.js';

declare global {
  var __aflPrismaClient: PrismaClient | undefined;
}

/**
 * Instância preguiçosa (lazy) do Prisma Client.
 * Não abre conexão no startup do servidor — permite que /api/v1/health responda
 * mesmo antes do banco de dados estar provisionado na Etapa 1.
 */
export function getPrismaClient(): PrismaClient {
  const env = getEnv();
  requireDatabaseUrl(env);

  if (!globalThis.__aflPrismaClient) {
    globalThis.__aflPrismaClient = new PrismaClient({
      log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  return globalThis.__aflPrismaClient;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalThis.__aflPrismaClient) {
    await globalThis.__aflPrismaClient.$disconnect();
    globalThis.__aflPrismaClient = undefined;
  }
}
