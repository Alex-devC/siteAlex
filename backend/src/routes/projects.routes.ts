import {Router} from 'express';
import {AppError} from '../middlewares/errorHandler.js';
import {getPublicRepository} from '../repositories/index.js';

export const projectsRouter = Router();

/**
 * GET /api/v1/projects
 * Lista todos os projetos publicados.
 */
projectsRouter.get('/projects', async (_req, res, next) => {
  try {
    const repo = getPublicRepository();
    const data = await repo.listProjects();
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/projects/:slug
 * Retorna o payload dinâmico completo para renderizar a página de um projeto.
 * Nunca expõe URLs privadas da DJ Network.
 */
projectsRouter.get('/projects/:slug', async (req, res, next) => {
  try {
    const slug = req.params.slug;
    if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
      throw new AppError('Identificador de projeto inválido.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }

    const repo = getPublicRepository();
    const project = await repo.getProjectBySlug(slug);

    if (!project) {
      throw new AppError('Projeto não encontrado.', {
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
    }

    res.status(200).json({data: project});
  } catch (error) {
    next(error);
  }
});
