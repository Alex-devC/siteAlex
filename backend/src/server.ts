import {createApp} from './app.js';
import {getEnv} from './config/env.js';
import {disconnectPrisma, startPrismaKeepAlive} from './db/prisma.js';
import {LocalStorageProvider} from './storage/LocalStorageProvider.js';

async function bootstrap(): Promise<void> {
  const env = getEnv();

  // Garante que a estrutura física local storage/ exista fora da raiz pública do frontend
  const storage = new LocalStorageProvider(env.storageRootAbsolute);
  await storage.ensureStructure();

  const app = createApp(env);

  startPrismaKeepAlive();

  const server = app.listen(env.PORT, env.HOST, () => {
    console.log(
      `[API] ALEX FABIANO LONGO — Music Collective API ativa em http://${env.HOST}:${env.PORT}/api/v1/health`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[API] Recebido ${signal}. Encerrando servidor...`);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

bootstrap().catch((error) => {
  console.error('[API] Falha ao iniciar servidor:', error instanceof Error ? error.message : error);
  process.exit(1);
});
