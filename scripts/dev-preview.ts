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
import {startPrismaKeepAlive} from '../backend/src/db/prisma.js';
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
      // No preview integrado (porta única 3000 atrás de proxy HTTPS), desativa o WebSocket HMR
      // para evitar erro de conexão em @vite/client (porta 24678 inacessível no cliente).
      hmr: false,
      ws: false,
      watch: null,
    },
    appType: 'spa',
  });

  // No preview integrado (HMR desativado), o Vite 8 ainda injeta /@vite/client com tentativa
  // de WebSocket para a porta 24678. Suprime apenas o connect() HMR preservando updateStyle,
  // removeStyle, injectQuery, createHotContext e ErrorOverlay intactos.
  app.get('/@vite/client', async (_req, res, next) => {
    try {
      const transformed = await vite.transformRequest('/@vite/client');
      if (!transformed?.code) {
        next();
        return;
      }
      const patched = transformed.code.replace(
        'transport.connect(createHMRHandler(handleMessage));',
        '/* HMR WebSocket desativado no preview integrado */'
      );
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(patched);
    } catch (error) {
      next(error);
    }
  });

  app.use(vite.middlewares);
  app.use(errorHandler);

  startPrismaKeepAlive();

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
