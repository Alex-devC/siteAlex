/**
 * Script seguro de verificação de conectividade PostgreSQL/MySQL via Prisma.
 *
 * Lê exclusivamente DATABASE_URL do ambiente do backend (nunca grava nem exibe credenciais).
 * Uso:
 *   DATABASE_URL="postgresql://..." npm run db:check
 *   (ou com .env / backend/.env configurados localmente)
 */
import {PrismaClient} from '@prisma/client';
import {getEnv, requireDatabaseUrl} from '../src/config/env.js';

function sanitizeErrorMessage(raw: unknown, databaseUrl?: string): string {
  let msg = raw instanceof Error ? raw.message : String(raw);
  if (databaseUrl) {
    msg = msg.replaceAll(databaseUrl, '[DATABASE_URL_REDACTED]');
    try {
      const parsed = new URL(databaseUrl);
      if (parsed.password) {
        msg = msg.replaceAll(parsed.password, '[REDACTED]');
        msg = msg.replaceAll(decodeURIComponent(parsed.password), '[REDACTED]');
      }
    } catch {
      // ignora URL inválida para sanitização extra
    }
  }
  return msg.replace(/(postgres(?:ql)?|mysql):\/\/[^@\s]+@/gi, '$1://[REDACTED]@');
}

function classifyError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('getaddrinfo') || lower.includes('enotfound')) return 'DNS';
  if (lower.includes('econnrefused') || lower.includes('etimedout') || lower.includes("can't reach database server")) {
    return 'TCP / Firewall';
  }
  if (lower.includes('ssl') || lower.includes('tls') || lower.includes('certificate')) return 'TLS / SSL';
  if (lower.includes('password') || lower.includes('authentication failed') || lower.includes('p1000')) {
    return 'Autenticação';
  }
  if (lower.includes('p1012') || lower.includes('p1013') || lower.includes('invalid')) {
    return 'Configuração Prisma';
  }
  return 'Outro / Rede';
}

async function main(): Promise<void> {
  const env = getEnv();
  const databaseUrl = requireDatabaseUrl(env);

  const prisma = new PrismaClient({
    datasources: {db: {url: databaseUrl}},
    log: ['error'],
  });

  try {
    const ping = await prisma.$queryRawUnsafe<Array<{ok: number}>>('SELECT 1 AS ok');
    const info = await prisma.$queryRawUnsafe<
      Array<{
        version: string;
        database_name: string;
        user_name: string;
        ssl_active: boolean | null;
      }>
    >(
      `SELECT
        version() AS version,
        current_database() AS database_name,
        current_user AS user_name,
        (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS ssl_active`
    );
    const tables = await prisma.$queryRawUnsafe<Array<{table_name: string}>>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`
    );

    const row = info[0];
    console.log('[DB Check] Conexão estabelecida com sucesso.');
    console.log(`[DB Check] SELECT 1: ${ping[0]?.ok === 1 ? 'OK' : 'INESPERADO'}`);
    console.log(`[DB Check] Versão: ${row?.version ?? 'desconhecida'}`);
    console.log(`[DB Check] Banco: ${row?.database_name ?? 'desconhecido'}`);
    console.log(`[DB Check] Usuário: ${row?.user_name ?? 'desconhecido'}`);
    console.log(`[DB Check] SSL ativo: ${row?.ssl_active === true ? 'sim' : row?.ssl_active === false ? 'não' : 'indisponível'}`);
    console.log(`[DB Check] Tabelas no schema public: ${tables.length}`);
    if (tables.length > 0) {
      console.log(`[DB Check] Lista: ${tables.map((t) => t.table_name).join(', ')}`);
    }
  } catch (error) {
    const safeMessage = sanitizeErrorMessage(error, databaseUrl);
    console.error(`[DB Check] Falha na conexão (${classifyError(safeMessage)}).`);
    console.error(`[DB Check] Detalhe: ${safeMessage}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

main().catch((error) => {
  console.error('[DB Check] Erro:', sanitizeErrorMessage(error, process.env.DATABASE_URL));
  process.exit(1);
});
