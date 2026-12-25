/**
 * Endpoints REST do Catálogo Musical — Etapa 2.1.
 *
 * Rotas públicas (/api/v1/catalog/public/*):
 *   - Retornam exclusivamente músicas/versões PUBLISHED + PUBLIC.
 *   - Aplicam allowLocalPlayback e allowDownload no backend.
 *   - Nunca expõem faixas DJ_ONLY, RESTRICTED, rascunhos ou arquivadas.
 *
 * Rotas de gestão (/api/v1/catalog/*):
 *   - Autenticação e RBAC completos serão acoplados na etapa de autenticação (/config).
 *   - Em produção (NODE_ENV=production), permanecem bloqueadas (fail-closed, 403)
 *     até que o middleware de sessão/RBAC administrativo seja ativado.
 */
import {Router, type NextFunction, type Request, type Response} from 'express';
import {
  addContributorSchema,
  contentAccessLevelEnum,
  createArtistSchema,
  createExternalPlatformSchema,
  createExternalPublicationSchema,
  createMusicalWorkSchema,
  createRecordingSchema,
  createReleaseSchema,
  createTrackSchema,
  createVersionTypeSchema,
  linkReleaseRecordingSchema,
  publicationStatusEnum,
  recordingStatusEnum,
  releaseStatusEnum,
  trackStatusEnum,
  trackTypeEnum,
  updateArtistSchema,
  updateExternalPlatformSchema,
  updateExternalPublicationSchema,
  updateMusicalWorkSchema,
  updateRecordingSchema,
  updateReleaseSchema,
  updateTrackSchema,
  updateVersionTypeSchema,
} from '../catalog/catalog.schemas.js';
import {getCatalogService} from '../catalog/index.js';
import {getEnv} from '../config/env.js';
import {AppError} from '../middlewares/errorHandler.js';

export const catalogRouter = Router();

function queryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function queryBoolean(value: unknown): boolean {
  return value === 'true' || value === '1';
}

function requireNonProductionUntilAuthStage(_req: Request, _res: Response, next: NextFunction): void {
  if (getEnv().NODE_ENV === 'production') {
    next(
      new AppError(
        'Rotas administrativas do catálogo estão desabilitadas em produção até a ativação da autenticação/RBAC.',
        {statusCode: 403, code: 'ADMIN_AUTH_NOT_CONFIGURED'}
      )
    );
    return;
  }
  next();
}

// -----------------------------------------------------------------------------
// ROTAS PÚBLICAS (permissões aplicadas estritamente pelo backend)
// -----------------------------------------------------------------------------

catalogRouter.get('/catalog/public/tracks', async (req, res, next) => {
  try {
    const data = await getCatalogService().listPublicPrimaryTracks(queryString(req.query.projectId));
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogRouter.get('/catalog/public/tracks/:id', async (req, res, next) => {
  try {
    const data = await getCatalogService().getPublicTrackById(req.params.id);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

// Bloqueia rotas de gestão do catálogo em produção enquanto auth/RBAC não estiver conectado.
const catalogAdmin = Router();
catalogAdmin.use(requireNonProductionUntilAuthStage);

// --- Projetos (leitura dinâmica dos projetos existentes) ---
catalogAdmin.get('/projects', async (_req, res, next) => {
  try {
    const data = await getCatalogService().listProjects();
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

// --- Tipos de versão (extensíveis) ---
catalogAdmin.get('/version-types', async (req, res, next) => {
  try {
    const data = await getCatalogService().listVersionTypes(queryBoolean(req.query.onlyActive));
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/version-types', async (req, res, next) => {
  try {
    const parsed = createVersionTypeSchema.parse(req.body);
    const data = await getCatalogService().createVersionType(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/version-types/:id', async (req, res, next) => {
  try {
    const parsed = updateVersionTypeSchema.parse(req.body);
    const data = await getCatalogService().updateVersionType(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/version-types/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteVersionType(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Plataformas externas (extensíveis) ---
catalogAdmin.get('/platforms', async (req, res, next) => {
  try {
    const data = await getCatalogService().listExternalPlatforms(queryBoolean(req.query.onlyActive));
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/platforms', async (req, res, next) => {
  try {
    const parsed = createExternalPlatformSchema.parse(req.body);
    const data = await getCatalogService().createExternalPlatform(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/platforms/:id', async (req, res, next) => {
  try {
    const parsed = updateExternalPlatformSchema.parse(req.body);
    const data = await getCatalogService().updateExternalPlatform(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/platforms/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteExternalPlatform(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Artistas e Colaboradores ---
catalogAdmin.get('/artists', async (req, res, next) => {
  try {
    const data = await getCatalogService().listArtists(queryString(req.query.search));
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/artists', async (req, res, next) => {
  try {
    const parsed = createArtistSchema.parse(req.body);
    const data = await getCatalogService().createArtist(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/artists/:id', async (req, res, next) => {
  try {
    const parsed = updateArtistSchema.parse(req.body);
    const data = await getCatalogService().updateArtist(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/artists/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteArtist(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Composições Musicais (MusicalWork) ---
catalogAdmin.get('/works', async (req, res, next) => {
  try {
    const data = await getCatalogService().listWorks(queryString(req.query.search));
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/works/:id', async (req, res, next) => {
  try {
    const data = await getCatalogService().getWorkById(req.params.id);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/works', async (req, res, next) => {
  try {
    const parsed = createMusicalWorkSchema.parse(req.body);
    const data = await getCatalogService().createWork(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/works/:id', async (req, res, next) => {
  try {
    const parsed = updateMusicalWorkSchema.parse(req.body);
    const data = await getCatalogService().updateWork(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/works/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteWork(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/works/:id/contributors', async (req, res, next) => {
  try {
    const parsed = addContributorSchema.parse(req.body);
    const data = await getCatalogService().addWorkContributor(req.params.id, parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/works/:id/contributors/:contributorId', async (req, res, next) => {
  try {
    await getCatalogService().removeWorkContributor(req.params.id, req.params.contributorId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Músicas Principais e Versões Derivadas (Track) ---
catalogAdmin.get('/tracks/primaries', async (req, res, next) => {
  try {
    const data = await getCatalogService().searchPrimaryTracks(
      queryString(req.query.search),
      queryString(req.query.projectId)
    );
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/tracks', async (req, res, next) => {
  try {
    const trackTypeRaw = queryString(req.query.trackType);
    const statusRaw = queryString(req.query.status);
    const accessLevelRaw = queryString(req.query.accessLevel);

    const data = await getCatalogService().listTracks(
      {
        projectId: queryString(req.query.projectId),
        trackType: trackTypeRaw ? trackTypeEnum.parse(trackTypeRaw) : undefined,
        parentTrackId: queryString(req.query.parentTrackId),
        workId: queryString(req.query.workId),
        versionTypeId: queryString(req.query.versionTypeId),
        status: statusRaw ? trackStatusEnum.parse(statusRaw) : undefined,
        accessLevel: accessLevelRaw ? contentAccessLevelEnum.parse(accessLevelRaw) : undefined,
        search: queryString(req.query.search),
      },
      {includeVersions: queryBoolean(req.query.includeVersions)}
    );
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/tracks/:id', async (req, res, next) => {
  try {
    const includeVersions = req.query.includeVersions !== 'false';
    const data = await getCatalogService().getTrackById(req.params.id, includeVersions);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/tracks', async (req, res, next) => {
  try {
    const parsed = createTrackSchema.parse(req.body);
    const data = await getCatalogService().createTrack(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/tracks/:id', async (req, res, next) => {
  try {
    const parsed = updateTrackSchema.parse(req.body);
    const data = await getCatalogService().updateTrack(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/tracks/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteTrack(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/tracks/:id/contributors', async (req, res, next) => {
  try {
    const parsed = addContributorSchema.parse(req.body);
    const data = await getCatalogService().addTrackContributor(req.params.id, parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/tracks/:id/contributors/:contributorId', async (req, res, next) => {
  try {
    await getCatalogService().removeTrackContributor(req.params.id, req.params.contributorId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/tracks/:id/publications', async (req, res, next) => {
  try {
    await getCatalogService().getTrackById(req.params.id, false);
    const data = await getCatalogService().listPublications({trackId: req.params.id});
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/tracks/:id/publications', async (req, res, next) => {
  try {
    const parsed = createExternalPublicationSchema.parse({
      ...req.body,
      trackId: req.params.id,
    });
    const data = await getCatalogService().createPublication(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

// --- Gravações / Fonogramas (Recording & ISRC) ---
catalogAdmin.get('/recordings', async (req, res, next) => {
  try {
    const statusRaw = queryString(req.query.status);
    const data = await getCatalogService().listRecordings({
      trackId: queryString(req.query.trackId),
      workId: queryString(req.query.workId),
      isrc: queryString(req.query.isrc),
      status: statusRaw ? recordingStatusEnum.parse(statusRaw) : undefined,
    });
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/recordings/:id', async (req, res, next) => {
  try {
    const data = await getCatalogService().getRecordingById(req.params.id);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/recordings', async (req, res, next) => {
  try {
    const parsed = createRecordingSchema.parse(req.body);
    const data = await getCatalogService().createRecording(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/recordings/:id', async (req, res, next) => {
  try {
    const parsed = updateRecordingSchema.parse(req.body);
    const data = await getCatalogService().updateRecording(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/recordings/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteRecording(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Lançamentos (Release & ReleaseRecording) ---
catalogAdmin.get('/releases', async (req, res, next) => {
  try {
    const statusRaw = queryString(req.query.status);
    const data = await getCatalogService().listReleases({
      projectId: queryString(req.query.projectId),
      status: statusRaw ? releaseStatusEnum.parse(statusRaw) : undefined,
    });
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/releases/:id', async (req, res, next) => {
  try {
    const data = await getCatalogService().getReleaseById(req.params.id);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/releases', async (req, res, next) => {
  try {
    const parsed = createReleaseSchema.parse(req.body);
    const data = await getCatalogService().createRelease(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/releases/:id', async (req, res, next) => {
  try {
    const parsed = updateReleaseSchema.parse(req.body);
    const data = await getCatalogService().updateRelease(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/releases/:id', async (req, res, next) => {
  try {
    await getCatalogService().deleteRelease(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/releases/:id/recordings', async (req, res, next) => {
  try {
    const parsed = linkReleaseRecordingSchema.parse(req.body);
    const data = await getCatalogService().linkReleaseRecording({
      releaseId: req.params.id,
      ...parsed,
    });
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/releases/:id/recordings/:recordingId', async (req, res, next) => {
  try {
    await getCatalogService().unlinkReleaseRecording(req.params.id, req.params.recordingId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Publicações / Distribuição em Plataformas Externas ---
catalogAdmin.get('/publications', async (req, res, next) => {
  try {
    const statusRaw = queryString(req.query.status);
    const data = await getCatalogService().listPublications({
      trackId: queryString(req.query.trackId),
      platformId: queryString(req.query.platformId),
      recordingId: queryString(req.query.recordingId),
      releaseId: queryString(req.query.releaseId),
      status: statusRaw ? publicationStatusEnum.parse(statusRaw) : undefined,
    });
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/publications', async (req, res, next) => {
  try {
    const parsed = createExternalPublicationSchema.parse(req.body);
    const data = await getCatalogService().createPublication(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.patch('/publications/:id', async (req, res, next) => {
  try {
    const parsed = updateExternalPublicationSchema.parse(req.body);
    const data = await getCatalogService().updatePublication(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/publications/:id', async (req, res, next) => {
  try {
    await getCatalogService().deletePublication(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

catalogRouter.use('/catalog', catalogAdmin);
