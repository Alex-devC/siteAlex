import {Router} from 'express';
import {getEnv} from '../config/env.js';

export const healthRouter = Router();

/**
 * GET /api/v1/health
 * Verifica disponibilidade da API REST sem expor segredos, credenciais ou detalhes internos.
 */
healthRouter.get('/health', (_req, res) => {
  const env = getEnv();

  res.status(200).json({
    status: 'ok',
    service: 'alex-fabiano-longo-api',
    version: '0.1.0',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});
