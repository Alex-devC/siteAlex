import {Router} from 'express';
import {getPublicRepository} from '../repositories/index.js';

export const collectiveRouter = Router();

/**
 * GET /api/v1/collective
 * Retorna os dados institucionais do portal e os cartões resumidos dos projetos visíveis na home.
 */
collectiveRouter.get('/collective', async (_req, res, next) => {
  try {
    const repo = getPublicRepository();
    const data = await repo.getCollective();
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});
