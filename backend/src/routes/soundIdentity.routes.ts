/**
 * Endpoints REST de Identidade Sonora e Gêneros Musicais.
 *
 * Rota pública:
 *   - GET /api/v1/projects/:slug/sound-identity (somente isPublished = true)
 *
 * Rotas administrativas (protegidas pelo mesmo mecanismo fail-closed de produção):
 *   - GET    /api/v1/admin/projects/sound-identities
 *   - GET    /api/v1/admin/projects/:projectId/sound-identity
 *   - PUT    /api/v1/admin/projects/:projectId/sound-identity
 *   - DELETE /api/v1/admin/projects/:projectId/sound-identity
 *   - GET    /api/v1/admin/sound-genres
 *   - POST   /api/v1/admin/sound-genres
 *   - PUT    /api/v1/admin/sound-genres/:id
 *   - DELETE /api/v1/admin/sound-genres/:id (?force=true para desvincular e excluir)
 */
import {Router, type NextFunction, type Request, type Response} from 'express';
import {ZodError} from 'zod';
import {getEnv} from '../config/env.js';
import {AppError} from '../middlewares/errorHandler.js';
import {getSoundIdentityService} from '../soundIdentity/index.js';
import {
  createSoundGenreSchema,
  updateSoundGenreSchema,
  upsertSoundIdentitySchema,
} from '../soundIdentity/soundIdentity.schemas.js';

export const soundIdentityRouter = Router();

function getRequestEnv(req: Request) {
  return (req.app.locals?.env as ReturnType<typeof getEnv> | undefined) ?? getEnv();
}

function requireNonProductionUntilAuthStage(req: Request, _res: Response, next: NextFunction): void {
  if (getRequestEnv(req).NODE_ENV === 'production') {
    next(
      new AppError(
        'Rotas administrativas de identidade sonora estão desabilitadas em produção até a ativação da autenticação/RBAC.',
        {statusCode: 403, code: 'ADMIN_AUTH_NOT_CONFIGURED'}
      )
    );
    return;
  }
  next();
}

function parseBody<T>(schema: {parse: (data: unknown) => T}, body: unknown): T {
  try {
    return schema.parse(body);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new AppError('Dados inválidos.', {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    throw error;
  }
}

// -----------------------------------------------------------------------------
// ROTA PÚBLICA (retorna exclusivamente identidades publicadas de projetos publicados)
// -----------------------------------------------------------------------------

soundIdentityRouter.get('/projects/:slug/sound-identity', async (req, res, next) => {
  try {
    const slug = req.params.slug;
    if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
      throw new AppError('Identificador de projeto inválido.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }
    const data = await getSoundIdentityService().getPublicByProjectSlug(slug);
    if (!data) {
      throw new AppError('Identidade sonora não encontrada ou não publicada.', {
        statusCode: 404,
        code: 'SOUND_IDENTITY_NOT_FOUND',
      });
    }
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

// -----------------------------------------------------------------------------
// ROTAS ADMINISTRATIVAS — IDENTIDADE SONORA
// -----------------------------------------------------------------------------

soundIdentityRouter.get(
  '/admin/projects/sound-identities',
  requireNonProductionUntilAuthStage,
  async (_req, res, next) => {
    try {
      const data = await getSoundIdentityService().listProjectSummaries();
      res.status(200).json({data});
    } catch (error) {
      next(error);
    }
  }
);

soundIdentityRouter.get(
  '/admin/projects/:projectId/sound-identity',
  requireNonProductionUntilAuthStage,
  async (req, res, next) => {
    try {
      const data = await getSoundIdentityService().getAdminByProjectId(req.params.projectId);
      res.status(200).json({data});
    } catch (error) {
      next(error);
    }
  }
);

soundIdentityRouter.put(
  '/admin/projects/:projectId/sound-identity',
  requireNonProductionUntilAuthStage,
  async (req, res, next) => {
    try {
      const parsed = parseBody(upsertSoundIdentitySchema, req.body);
      const data = await getSoundIdentityService().upsertByProjectId(req.params.projectId, parsed);
      res.status(200).json({data});
    } catch (error) {
      next(error);
    }
  }
);

soundIdentityRouter.delete(
  '/admin/projects/:projectId/sound-identity',
  requireNonProductionUntilAuthStage,
  async (req, res, next) => {
    try {
      await getSoundIdentityService().deleteByProjectId(req.params.projectId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

// -----------------------------------------------------------------------------
// ROTAS ADMINISTRATIVAS — GÊNEROS MUSICAIS
// -----------------------------------------------------------------------------

soundIdentityRouter.get(
  '/admin/sound-genres',
  requireNonProductionUntilAuthStage,
  async (_req, res, next) => {
    try {
      const data = await getSoundIdentityService().listGenres();
      res.status(200).json({data});
    } catch (error) {
      next(error);
    }
  }
);

soundIdentityRouter.post(
  '/admin/sound-genres',
  requireNonProductionUntilAuthStage,
  async (req, res, next) => {
    try {
      const parsed = parseBody(createSoundGenreSchema, req.body);
      const data = await getSoundIdentityService().createGenre(parsed);
      res.status(201).json({data});
    } catch (error) {
      next(error);
    }
  }
);

soundIdentityRouter.put(
  '/admin/sound-genres/:id',
  requireNonProductionUntilAuthStage,
  async (req, res, next) => {
    try {
      const parsed = parseBody(updateSoundGenreSchema, req.body);
      const data = await getSoundIdentityService().updateGenre(req.params.id, parsed);
      res.status(200).json({data});
    } catch (error) {
      next(error);
    }
  }
);

soundIdentityRouter.delete(
  '/admin/sound-genres/:id',
  requireNonProductionUntilAuthStage,
  async (req, res, next) => {
    try {
      const force = req.query.force === 'true' || req.query.force === '1';
      await getSoundIdentityService().deleteGenre(req.params.id, force);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);
