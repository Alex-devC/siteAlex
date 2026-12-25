/**
 * Launcher exclusivo para ambiente integrado de preview (porta única 3000).
 *
 * Em desenvolvimento local independente ou produção no servidor próprio:
 *   - Frontend: npm run dev:frontend (ou build estático servido por Nginx)
 *   - Backend:  npm run dev:backend  (ou npm run start:backend)
 *
 * Este script apenas conecta a Express app do backend/ com o middleware Vite do frontend/
 * sem acoplar os dois projetos entre si.
 */
import path from 'node:path';
import {createServer as createViteServer} from 'vite';
import {createApp} from '../backend/src/app.js';
import {loadEnv} from '../backend/src/config/env.js';
import {errorHandler} from '../backend/src/middlewares/errorHandler.js';
import {LocalStorageProvider} from '../backend/src/storage/LocalStorageProvider.js';

async function startPreview(): Promise<void> {
  const previewPort = Number(process.env.PREVIEW_PORT || 3000);
  const env = loadEnv({
    ...process.env,
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: String(previewPort),
    HOST: '0.0.0.0',
    FRONTEND_ORIGIN:
      process.env.FRONTEND_ORIGIN ||
      `http://localhost:${previewPort},http://127.0.0.1:${previewPort}`,
  });

  const storage = new LocalStorageProvider(env.storageRootAbsolute);
  await storage.ensureStructure();

  const app = createApp(env, {mountNotFound: false});

  const vite = await createViteServer({
    configFile: path.resolve(process.cwd(), 'frontend/vite.config.ts'),
    server: {
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    appType: 'spa',
  });

  app.use(vite.middlewares);
  app.use(errorHandler);

  app.listen(env.PORT, env.HOST, () => {
    console.log(
      `[Preview] ALEX FABIANO LONGO — Frontend + API REST ativos em http://${env.HOST}:${env.PORT}`
    );
  });
}

startPreview().catch((error) => {
  console.error('[Preview] Falha ao iniciar:', error);
  process.exit(1);
});
