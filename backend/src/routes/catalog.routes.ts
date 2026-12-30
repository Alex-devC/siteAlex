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
import fs from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {Router, type NextFunction, type Request, type Response} from 'express';
import {
  addContributorSchema,
  applyDurationSchema,
  contentAccessLevelEnum,
  createArtistSchema,
  createExternalPlatformSchema,
  createExternalPublicationSchema,
  createMusicalWorkSchema,
  createRecordingSchema,
  createReleaseSchema,
  createTrackSchema,
  createVersionTypeSchema,
  extractCoverSchema,
  extractSmartlinkSchema,
  importSmartlinkPublicationsSchema,
  integratedPublishSchema,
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
import {
  cleanPlatformDestinationUrl,
  extractSmartlinkPlatforms,
  findPlatformRuleBySlugOrName,
  isNonDestinationUrl,
} from '../catalog/smartlinkExtractor.service.js';
import {getCatalogService} from '../catalog/index.js';
import {
  analyzeRecordingAudio,
  applyAnalyzedDuration,
  checkDestinationFileExists,
  executeIntegratedPublish,
  extractCoverFromRecordingAudio,
  getTrackAudioVisibilityStatus,
  reclassifyTrackAudioVisibility,
  resolveRecordingAudioDestination,
  saveReleaseCoverBuffer,
} from '../catalog/integratedWorkflow.service.js';
import {getEnv} from '../config/env.js';
import {extractAudioMetadataFromFile} from '../media/audioMetadata.js';
import {
  ALLOWED_AUDIO_EXTENSIONS,
  AUDIO_MIME_BY_EXTENSION,
  createValidatedAudioReadable,
  getAudioExtension,
  parseByteRangeHeader,
} from '../media/audioValidation.js';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  MAX_COVER_SIZE_BYTES,
  validateCoverImageBuffer,
} from '../media/imageValidation.js';
import {
  deleteMediaAssetMetadata,
  getMediaAssetById,
  listPublicImageAssets,
  upsertMediaAssetMetadata,
} from '../media/mediaAssetRegistry.js';
import {
  createStagedAudioFile,
  createStagedCover,
  getStagedAudioRecord,
  getStagedCoverRecord,
  removeRawTempFile,
  removeStagedEntry,
  saveStagedAudioRecord,
  type StagedAudioRecord,
} from '../media/stagingStore.js';
import {AppError} from '../middlewares/errorHandler.js';
import {getStorageProvider} from '../storage/index.js';
import {
  assertContainedRealPath,
  buildContentDisposition,
  isPublicRelativePath,
  resolveSafeStoragePath,
  sanitizeStorageFileName,
} from '../storage/storagePaths.js';

export const catalogRouter = Router();

function queryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function queryBoolean(value: unknown): boolean {
  return value === 'true' || value === '1';
}

function getRequestEnv(req: Request) {
  return (req.app.locals?.env as ReturnType<typeof getEnv> | undefined) ?? getEnv();
}

function requireNonProductionUntilAuthStage(req: Request, _res: Response, next: NextFunction): void {
  if (getRequestEnv(req).NODE_ENV === 'production') {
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

async function resolveExistingContainedPath(
  storageRoot: string,
  relativePath: string
): Promise<string> {
  const absolutePath = resolveSafeStoragePath(storageRoot, relativePath);
  try {
    return await assertContainedRealPath(storageRoot, absolutePath);
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as {code?: unknown}).code)
        : '';
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new AppError('Arquivo de áudio não encontrado no armazenamento local.', {
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }
    throw error;
  }
}

async function streamAudioWithRange(
  req: Request,
  res: Response,
  asset: {relativePath: string; originalName: string; mimeType: string; extension?: string},
  disposition: 'inline' | 'attachment' = 'inline'
): Promise<void> {
  const storageRoot = getEnv().storageRootAbsolute;
  const realPath = await resolveExistingContainedPath(storageRoot, asset.relativePath);
  const ext = (asset.extension ?? asset.relativePath.slice(asset.relativePath.lastIndexOf('.'))).toLowerCase();
  const safeMime =
    ext === '.mp3' ? 'audio/mpeg' : asset.mimeType || 'application/octet-stream';
  await streamAbsoluteFileWithRange(req, res, realPath, asset.originalName, safeMime, disposition);
}

function readFileNameHeader(req: Request): string {
  const rawFileNameHeader = req.headers['x-file-name'];
  const rawHeaderValue = Array.isArray(rawFileNameHeader)
    ? rawFileNameHeader[0]
    : rawFileNameHeader;
  if (!rawHeaderValue || !rawHeaderValue.trim()) {
    throw new AppError('Informe o nome do arquivo no cabeçalho X-File-Name.', {
      statusCode: 400,
      code: 'MISSING_FILE_NAME',
    });
  }
  let decodedName: string;
  try {
    decodedName = decodeURIComponent(rawHeaderValue.trim());
  } catch {
    throw new AppError('Nome de arquivo inválido.', {
      statusCode: 400,
      code: 'INVALID_FILE_NAME',
    });
  }
  try {
    return sanitizeStorageFileName(decodedName);
  } catch (err) {
    throw new AppError(
      err instanceof Error ? err.message : 'Nome de arquivo inválido.',
      {statusCode: 400, code: 'INVALID_FILE_NAME'}
    );
  }
}

async function readBoundedRequestBuffer(req: Request, maxBytes: number): Promise<Buffer> {
  const declaredLengthRaw = req.headers['content-length'];
  if (declaredLengthRaw !== undefined) {
    const declaredLength = Number(declaredLengthRaw);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      throw new AppError(`O arquivo excede o limite máximo de ${limitMb} MB.`, {
        statusCode: 413,
        code: 'COVER_TOO_LARGE',
        details: {maxBytes},
      });
    }
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      throw new AppError(`O arquivo excede o limite máximo de ${limitMb} MB.`, {
        statusCode: 413,
        code: 'COVER_TOO_LARGE',
        details: {maxBytes},
      });
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function streamAbsoluteFileWithRange(
  req: Request,
  res: Response,
  realPath: string,
  originalName: string,
  mimeType: string,
  disposition: 'inline' | 'attachment' = 'inline'
): Promise<void> {
  const stats = await fs.promises.stat(realPath);
  if (!stats.isFile() || stats.size <= 0) {
    throw new AppError('Arquivo de áudio não encontrado no armazenamento.', {
      statusCode: 404,
      code: 'FILE_NOT_FOUND',
    });
  }

  const parsedRange = parseByteRangeHeader(req.headers.range, stats.size);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', buildContentDisposition(originalName, disposition));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');

  if (parsedRange === 'invalid') {
    res.setHeader('Content-Range', `bytes */${stats.size}`);
    res.status(416).end();
    return;
  }

  const pipeAudio = async (stream: fs.ReadStream): Promise<void> => {
    try {
      await pipeline(stream, res);
    } catch (streamError) {
      const code =
        streamError && typeof streamError === 'object' && 'code' in streamError
          ? String((streamError as {code?: unknown}).code)
          : '';
      if (
        (code === 'ERR_STREAM_PREMATURE_CLOSE' || code === 'ECONNRESET' || code === 'EPIPE') &&
        (req.aborted || res.destroyed || res.headersSent)
      ) {
        stream.destroy();
        return;
      }
      throw streamError;
    }
  };

  if (parsedRange) {
    const chunkSize = parsedRange.end - parsedRange.start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${stats.size}`);
    res.setHeader('Content-Length', String(chunkSize));
    await pipeAudio(fs.createReadStream(realPath, {start: parsedRange.start, end: parsedRange.end}));
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(stats.size));
  await pipeAudio(fs.createReadStream(realPath));
}

async function cleanupOrphanAudioAsset(assetId: string, ignoredRecordingId: string): Promise<void> {
  const recordings = await getCatalogService().listRecordings();
  const stillReferenced = recordings.some(
    (rec) => rec.id !== ignoredRecordingId && rec.audioAssetId === assetId
  );
  if (stillReferenced) return;

  const removed = await deleteMediaAssetMetadata(assetId);
  if (removed) {
    await getStorageProvider()
      .delete(removed.relativePath)
      .catch(() => undefined);
  }
}

catalogRouter.get('/catalog/public/tracks/:id', async (req, res, next) => {
  try {
    const data = await getCatalogService().getPublicTrackById(req.params.id);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

// Streaming público controlado: somente PUBLISHED + PUBLIC + allowLocalPlayback === true.
catalogRouter.get('/catalog/public/tracks/:id/audio', async (req, res, next) => {
  try {
    const track = await getCatalogService().getTrackById(req.params.id, false);
    if (track.status !== 'PUBLISHED' || track.accessLevel !== 'PUBLIC') {
      throw new AppError('Áudio não encontrado.', {
        statusCode: 404,
        code: 'TRACK_NOT_FOUND',
      });
    }
    if (!track.allowLocalPlayback) {
      throw new AppError('Reprodução local não autorizada para esta música/versão.', {
        statusCode: 403,
        code: 'PLAYBACK_FORBIDDEN',
      });
    }
    const requestedRecordingId = queryString(req.query.recordingId);
    const recordingWithAudio = requestedRecordingId
      ? track.recordings.find((r) => r.id === requestedRecordingId && Boolean(r.audioAssetId))
      : track.recordings.find((r) => Boolean(r.audioAssetId));
    if (!recordingWithAudio?.audioAssetId) {
      throw new AppError('Nenhum áudio disponível para esta música/versão.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    const asset = await getMediaAssetById(recordingWithAudio.audioAssetId);
    if (!asset || asset.visibility !== 'PUBLIC' || !isPublicRelativePath(asset.relativePath)) {
      throw new AppError('Áudio não autorizado para reprodução pública.', {
        statusCode: 403,
        code: 'PLAYBACK_FORBIDDEN',
      });
    }
    await streamAudioWithRange(req, res, asset, 'inline');
  } catch (error) {
    next(error);
  }
});

// Streaming público por gravação exata (evita mistura entre versões/gravações).
catalogRouter.get('/catalog/public/recordings/:id/audio', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    const track = await getCatalogService().getTrackById(recording.trackId, false);
    if (track.status !== 'PUBLISHED' || track.accessLevel !== 'PUBLIC') {
      throw new AppError('Áudio não encontrado.', {
        statusCode: 404,
        code: 'TRACK_NOT_FOUND',
      });
    }
    if (!track.allowLocalPlayback) {
      throw new AppError('Reprodução local não autorizada para esta gravação.', {
        statusCode: 403,
        code: 'PLAYBACK_FORBIDDEN',
      });
    }
    if (!recording.audioAssetId) {
      throw new AppError('Nenhum áudio disponível para esta gravação.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    const asset = await getMediaAssetById(recording.audioAssetId);
    if (!asset || asset.visibility !== 'PUBLIC' || !isPublicRelativePath(asset.relativePath)) {
      throw new AppError('Áudio não autorizado para reprodução pública.', {
        statusCode: 403,
        code: 'PLAYBACK_FORBIDDEN',
      });
    }
    await streamAudioWithRange(req, res, asset, 'inline');
  } catch (error) {
    next(error);
  }
});

// Capa pública de fallback por gravação: (1) APIC/ID3 do próprio MP3 público, (2) Track.coverAssetId público.
catalogRouter.get('/catalog/public/recordings/:id/cover', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    const track = await getCatalogService().getTrackById(recording.trackId, false);
    if (track.status !== 'PUBLISHED' || track.accessLevel !== 'PUBLIC') {
      throw new AppError('Capa não encontrada.', {
        statusCode: 404,
        code: 'COVER_NOT_FOUND',
      });
    }

    const storageRoot = getEnv().storageRootAbsolute;

    // 1. Tenta ler a capa incorporada (APIC/ID3) do próprio MP3 público (somente leitura).
    if (recording.audioAssetId) {
      const audioAsset = await getMediaAssetById(recording.audioAssetId);
      if (
        audioAsset &&
        audioAsset.visibility === 'PUBLIC' &&
        isPublicRelativePath(audioAsset.relativePath)
      ) {
        try {
          const realPath = await resolveExistingContainedPath(storageRoot, audioAsset.relativePath);
          const extracted = await extractAudioMetadataFromFile(realPath);
          if (extracted.embeddedCover) {
            res.setHeader('Content-Type', extracted.embeddedCover.mimeType);
            res.setHeader('Content-Length', String(extracted.embeddedCover.data.length));
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'public, max-age=300');
            res.status(200).send(extracted.embeddedCover.data);
            return;
          }
        } catch {
          // Segue para o fallback Track.coverAssetId se o MP3 estiver ausente ou sem APIC.
        }
      }
    }

    // 2. Fallback: Track.coverAssetId público, se existir.
    if (track.coverAssetId) {
      const trackCover = await getMediaAssetById(track.coverAssetId);
      if (
        trackCover &&
        trackCover.visibility === 'PUBLIC' &&
        isPublicRelativePath(trackCover.relativePath)
      ) {
        const realPath = await resolveExistingContainedPath(storageRoot, trackCover.relativePath);
        const stats = await fs.promises.stat(realPath);
        res.setHeader('Content-Type', trackCover.mimeType || 'image/jpeg');
        res.setHeader('Content-Length', String(stats.size));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=300');
        await pipeline(fs.createReadStream(realPath), res);
        return;
      }
    }

    throw new AppError('Capa não encontrada para esta gravação.', {
      statusCode: 404,
      code: 'COVER_NOT_FOUND',
    });
  } catch (error) {
    next(error);
  }
});

// Download público controlado por gravação exata: exige PUBLISHED + PUBLIC + allowDownload === true.
catalogRouter.get('/catalog/public/recordings/:id/download', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    const track = await getCatalogService().getTrackById(recording.trackId, false);
    if (track.status !== 'PUBLISHED' || track.accessLevel !== 'PUBLIC') {
      throw new AppError('Download não encontrado.', {
        statusCode: 404,
        code: 'TRACK_NOT_FOUND',
      });
    }
    if (!track.allowDownload) {
      throw new AppError('Download não autorizado para esta gravação.', {
        statusCode: 403,
        code: 'DOWNLOAD_FORBIDDEN',
      });
    }
    if (!recording.audioAssetId) {
      throw new AppError('Nenhum arquivo disponível para download nesta gravação.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    const asset = await getMediaAssetById(recording.audioAssetId);
    if (!asset || asset.visibility !== 'PUBLIC' || !isPublicRelativePath(asset.relativePath)) {
      throw new AppError('Arquivo não autorizado para download público.', {
        statusCode: 403,
        code: 'DOWNLOAD_FORBIDDEN',
      });
    }
    await streamAudioWithRange(req, res, asset, 'attachment');
  } catch (error) {
    next(error);
  }
});

// Download público controlado por música: exige PUBLISHED + PUBLIC + allowDownload === true.
catalogRouter.get('/catalog/public/tracks/:id/download', async (req, res, next) => {
  try {
    const track = await getCatalogService().getTrackById(req.params.id, false);
    if (track.status !== 'PUBLISHED' || track.accessLevel !== 'PUBLIC') {
      throw new AppError('Download não encontrado.', {
        statusCode: 404,
        code: 'TRACK_NOT_FOUND',
      });
    }
    if (!track.allowDownload) {
      throw new AppError('Download não autorizado para esta música/versão.', {
        statusCode: 403,
        code: 'DOWNLOAD_FORBIDDEN',
      });
    }
    const requestedRecordingId = queryString(req.query.recordingId);
    const targetAssetId = requestedRecordingId
      ? (track.recordings.find((r) => r.id === requestedRecordingId)?.audioAssetId ?? null)
      : (track.publicDownloadAssetId ??
          track.recordings.find((r) => Boolean(r.audioAssetId))?.audioAssetId ??
          null);
    if (!targetAssetId) {
      throw new AppError('Nenhum arquivo disponível para download nesta música/versão.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    const asset = await getMediaAssetById(targetAssetId);
    if (!asset || asset.visibility !== 'PUBLIC' || !isPublicRelativePath(asset.relativePath)) {
      throw new AppError('Arquivo não autorizado para download público.', {
        statusCode: 403,
        code: 'DOWNLOAD_FORBIDDEN',
      });
    }
    await streamAudioWithRange(req, res, asset, 'attachment');
  } catch (error) {
    next(error);
  }
});

// Bloqueia rotas de gestão do catálogo em produção enquanto auth/RBAC não estiver conectado.
const catalogAdmin = Router();
catalogAdmin.use(requireNonProductionUntilAuthStage);

// Limites reais de upload configurados no servidor (sem valores hardcoded no frontend)
catalogAdmin.get('/upload-limits', (req, res) => {
  const env = getRequestEnv(req);
  res.status(200).json({
    data: {
      maxUploadSizeMb: env.MAX_UPLOAD_SIZE_MB,
      maxUploadSizeBytes: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
      maxCoverSizeBytes: MAX_COVER_SIZE_BYTES,
      maxCoverSizeMb: Math.round((MAX_COVER_SIZE_BYTES / (1024 * 1024)) * 10) / 10,
      allowedAudioExtensions: [...ALLOWED_AUDIO_EXTENSIONS],
      allowedImageExtensions: [...ALLOWED_IMAGE_EXTENSIONS],
    },
  });
});

// --- Biblioteca de imagens públicas (para seleção de capa) ---
catalogAdmin.get('/media/images', async (req, res, next) => {
  try {
    const data = await listPublicImageAssets(queryString(req.query.projectId));
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

// --- Fluxo integrado: Staging temporário de áudio e capa + publicação atômica ---
catalogAdmin.post('/wizard/stage-audio', async (req, res, next) => {
  let stagedFilePath: string | null = null;
  let embeddedCoverId: string | null = null;
  const storageRoot = getEnv().storageRootAbsolute;
  try {
    const safeOriginalName = readFileNameHeader(req);
    const extension = getAudioExtension(safeOriginalName);
    if (!extension) {
      throw new AppError(
        `Formato de áudio não suportado. Utilize: ${ALLOWED_AUDIO_EXTENSIONS.join(', ')}.`,
        {statusCode: 400, code: 'UNSUPPORTED_AUDIO_FORMAT'}
      );
    }

    const reqEnv = getRequestEnv(req);
    const maxBytes = reqEnv.MAX_UPLOAD_SIZE_MB * 1024 * 1024;
    const declaredLengthRaw = req.headers['content-length'];
    if (declaredLengthRaw !== undefined) {
      const declaredLength = Number(declaredLengthRaw);
      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        throw new AppError(
          `O arquivo excede o limite máximo configurado de ${reqEnv.MAX_UPLOAD_SIZE_MB} MB.`,
          {statusCode: 413, code: 'FILE_TOO_LARGE', details: {maxBytes}}
        );
      }
      if (Number.isFinite(declaredLength) && declaredLength === 0) {
        throw new AppError('O arquivo de áudio enviado está vazio.', {
          statusCode: 400,
          code: 'EMPTY_AUDIO_FILE',
        });
      }
    }

    const mimeType = AUDIO_MIME_BY_EXTENSION[extension];
    const validatedContent = createValidatedAudioReadable({
      source: req,
      extension,
      maxBytes,
    });

    const staged = await createStagedAudioFile({
      storageRootAbsolute: storageRoot,
      originalName: safeOriginalName,
      extension,
      mimeType,
      content: validatedContent,
    });
    stagedFilePath = staged.absolutePath;

    let extracted;
    try {
      extracted = await extractAudioMetadataFromFile(staged.absolutePath);
    } catch {
      extracted = {
        container: null,
        codec: null,
        durationSeconds: null,
        durationExactSeconds: null,
        bitrateKbps: null,
        sampleRateHz: null,
        channels: null,
        lossless: null,
        tags: {
          title: null,
          artist: null,
          album: null,
          year: null,
          genre: [],
          bpm: null,
          comment: null,
        },
        embeddedCover: null,
        embeddedCoverIssue: 'Não foi possível ler os metadados deste arquivo.',
      };
    }

    let embeddedCoverDto = null;
    if (extracted.embeddedCover) {
      const stagedCover = await createStagedCover({
        storageRootAbsolute: storageRoot,
        source: 'embedded',
        originalName: `capa-extraida${extracted.embeddedCover.extension}`,
        extension: extracted.embeddedCover.extension,
        mimeType: extracted.embeddedCover.mimeType,
        width: extracted.embeddedCover.width,
        height: extracted.embeddedCover.height,
        data: extracted.embeddedCover.data,
      });
      embeddedCoverId = stagedCover.id;
      embeddedCoverDto = {
        stagingId: stagedCover.id,
        source: 'embedded' as const,
        originalName: stagedCover.originalName,
        mimeType: stagedCover.mimeType,
        extension: stagedCover.extension,
        sizeBytes: stagedCover.sizeBytes,
        width: stagedCover.width,
        height: stagedCover.height,
        description: extracted.embeddedCover.description,
        pictureType: extracted.embeddedCover.pictureType,
        previewUrl: `/api/v1/catalog/wizard/staging/${stagedCover.id}/cover`,
      };
    }

    const {embeddedCover: _ignored, ...metadataWithoutBuffer} = extracted;
    const record: StagedAudioRecord = {
      id: staged.id,
      kind: 'audio',
      originalName: safeOriginalName,
      extension,
      mimeType,
      sizeBytes: staged.sizeBytes,
      storedFileName: staged.storedFileName,
      metadata: metadataWithoutBuffer,
      embeddedCoverStagingId: embeddedCoverId,
      createdAt: new Date().toISOString(),
    };
    await saveStagedAudioRecord(storageRoot, record);

    // Verifica conflito de nome caso o projeto/acesso tenham sido informados via query
    let destinationConflict: {exists: boolean; relativePath: string; fileName: string} | null =
      null;
    const projectIdParam = queryString(req.query.projectId);
    const accessLevelParam = queryString(req.query.accessLevel);
    const allowLocalPlaybackParam = queryBoolean(req.query.allowLocalPlayback);
    if (projectIdParam) {
      const projects = await getCatalogService().listProjects();
      const project = projects.find((p) => p.id === projectIdParam);
      if (project) {
        const parsedAccess =
          accessLevelParam === 'PUBLIC' ||
          accessLevelParam === 'DJ_ONLY' ||
          accessLevelParam === 'RESTRICTED'
            ? accessLevelParam
            : 'RESTRICTED';
        const target = resolveRecordingAudioDestination({
          accessLevel: parsedAccess,
          allowLocalPlayback: allowLocalPlaybackParam,
          projectSlug: project.slug,
        });
        destinationConflict = await checkDestinationFileExists(
          target.destination,
          safeOriginalName
        );
      }
    }

    res.status(201).json({
      data: {
        stagingId: record.id,
        originalName: record.originalName,
        extension: record.extension,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        metadata: record.metadata,
        embeddedCover: embeddedCoverDto,
        audioPreviewUrl: `/api/v1/catalog/wizard/staging/${record.id}/audio`,
        destinationConflict,
      },
    });
  } catch (error) {
    if (embeddedCoverId) {
      await removeStagedEntry(storageRoot, embeddedCoverId, false).catch(() => undefined);
    }
    if (stagedFilePath) {
      await removeRawTempFile(stagedFilePath);
    }
    next(error);
  }
});

catalogAdmin.post('/wizard/stage-cover', async (req, res, next) => {
  try {
    const safeOriginalName = readFileNameHeader(req);
    const buffer = await readBoundedRequestBuffer(req, MAX_COVER_SIZE_BYTES);
    const info = validateCoverImageBuffer(buffer, MAX_COVER_SIZE_BYTES);

    const storageRoot = getEnv().storageRootAbsolute;
    const stagedCover = await createStagedCover({
      storageRootAbsolute: storageRoot,
      source: 'upload',
      originalName: safeOriginalName,
      extension: info.extension,
      mimeType: info.mimeType,
      width: info.width,
      height: info.height,
      data: buffer,
    });

    res.status(201).json({
      data: {
        stagingId: stagedCover.id,
        source: stagedCover.source,
        originalName: stagedCover.originalName,
        mimeType: stagedCover.mimeType,
        extension: stagedCover.extension,
        sizeBytes: stagedCover.sizeBytes,
        width: stagedCover.width,
        height: stagedCover.height,
        previewUrl: `/api/v1/catalog/wizard/staging/${stagedCover.id}/cover`,
      },
    });
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/wizard/staging/:id/cover', async (req, res, next) => {
  try {
    const storageRoot = getEnv().storageRootAbsolute;
    const staged = await getStagedCoverRecord(storageRoot, req.params.id);
    if (!staged) {
      throw new AppError('Imagem temporária não encontrada ou expirada.', {
        statusCode: 404,
        code: 'STAGED_COVER_NOT_FOUND',
      });
    }
    res.setHeader('Content-Type', staged.record.mimeType);
    res.setHeader('Content-Length', String(staged.record.sizeBytes));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    await pipeline(fs.createReadStream(staged.absolutePath), res);
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/wizard/staging/:id/audio', async (req, res, next) => {
  try {
    const storageRoot = getEnv().storageRootAbsolute;
    const staged = await getStagedAudioRecord(storageRoot, req.params.id);
    if (!staged) {
      throw new AppError('Áudio temporário não encontrado ou expirado.', {
        statusCode: 404,
        code: 'STAGED_AUDIO_NOT_FOUND',
      });
    }
    await streamAbsoluteFileWithRange(
      req,
      res,
      staged.absolutePath,
      staged.record.originalName,
      staged.record.mimeType
    );
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/wizard/staging/:id', async (req, res, next) => {
  try {
    const storageRoot = getEnv().storageRootAbsolute;
    await removeStagedEntry(storageRoot, req.params.id, true);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/wizard/publish', async (req, res, next) => {
  try {
    const parsed = integratedPublishSchema.parse(req.body);
    const data = await executeIntegratedPublish(parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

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

catalogAdmin.get('/tracks/:id/audio-visibility', async (req, res, next) => {
  try {
    const data = await getTrackAudioVisibilityStatus(req.params.id);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/tracks/:id/audio-visibility/sync', async (req, res, next) => {
  try {
    const data = await reclassifyTrackAudioVisibility(req.params.id);
    res.status(200).json({data});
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
    const existing = await getCatalogService().getRecordingById(req.params.id);
    await getCatalogService().deleteRecording(req.params.id);
    if (existing.audioAssetId) {
      await cleanupOrphanAudioAsset(existing.audioAssetId, existing.id);
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// --- Áudio da Gravação (upload em stream, metadados, preview Range e remoção) ---
catalogAdmin.get('/recordings/:id/audio/meta', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    const asset = recording.audioAssetId
      ? await getMediaAssetById(recording.audioAssetId)
      : null;
    res.status(200).json({data: asset});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.get('/recordings/:id/audio', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    if (!recording.audioAssetId) {
      throw new AppError('Nenhum arquivo de áudio vinculado a esta gravação.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    const asset = await getMediaAssetById(recording.audioAssetId);
    if (!asset) {
      throw new AppError('Metadados do arquivo de áudio não encontrados.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    await streamAudioWithRange(req, res, asset, 'inline');
  } catch (error) {
    next(error);
  }
});

// Download administrativo autorizado (inclui arquivos PRIVATE_DJ e ADMIN_ONLY; bloqueado em produção até auth/RBAC).
catalogAdmin.get('/recordings/:id/download', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    if (!recording.audioAssetId) {
      throw new AppError('Nenhum arquivo de áudio vinculado a esta gravação.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    const asset = await getMediaAssetById(recording.audioAssetId);
    if (!asset) {
      throw new AppError('Metadados do arquivo de áudio não encontrados.', {
        statusCode: 404,
        code: 'AUDIO_NOT_FOUND',
      });
    }
    await streamAudioWithRange(req, res, asset, 'attachment');
  } catch (error) {
    next(error);
  }
});

// --- Análise, preenchimento de duração e extração de capa de áudio já armazenado ---
catalogAdmin.get('/recordings/:id/analyze', async (req, res, next) => {
  try {
    const data = await analyzeRecordingAudio(req.params.id, {
      stageEmbeddedCover: queryBoolean(req.query.stageCover),
    });
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/recordings/:id/apply-duration', async (req, res, next) => {
  try {
    const parsed = applyDurationSchema.parse(req.body ?? {});
    const data = await applyAnalyzedDuration(req.params.id, parsed);
    res.status(200).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/recordings/:id/extract-cover', async (req, res, next) => {
  try {
    const parsed = extractCoverSchema.parse(req.body ?? {});
    const data = await extractCoverFromRecordingAudio(req.params.id, parsed);
    res.status(201).json({data});
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/recordings/:id/audio', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    const track = await getCatalogService().getTrackById(recording.trackId, false);

    const safeOriginalName = readFileNameHeader(req);
    const extension = getAudioExtension(safeOriginalName);
    if (!extension) {
      throw new AppError(
        `Formato de áudio não suportado. Utilize: ${ALLOWED_AUDIO_EXTENSIONS.join(', ')}.`,
        {statusCode: 400, code: 'UNSUPPORTED_AUDIO_FORMAT'}
      );
    }

    const reqEnv = getRequestEnv(req);
    const maxBytes = reqEnv.MAX_UPLOAD_SIZE_MB * 1024 * 1024;
    const declaredLengthRaw = req.headers['content-length'];
    if (declaredLengthRaw !== undefined) {
      const declaredLength = Number(declaredLengthRaw);
      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        throw new AppError(
          `O arquivo excede o limite máximo configurado de ${reqEnv.MAX_UPLOAD_SIZE_MB} MB.`,
          {statusCode: 413, code: 'FILE_TOO_LARGE', details: {maxBytes}}
        );
      }
      if (Number.isFinite(declaredLength) && declaredLength === 0) {
        throw new AppError('O arquivo de áudio enviado está vazio.', {
          statusCode: 400,
          code: 'EMPTY_AUDIO_FILE',
        });
      }
    }

    const overwriteHeader = req.headers['x-overwrite'];
    const overwrite =
      (Array.isArray(overwriteHeader) ? overwriteHeader[0] : overwriteHeader)?.toLowerCase() ===
      'true';

    const target = resolveRecordingAudioDestination({
      accessLevel: track.accessLevel,
      allowLocalPlayback: track.allowLocalPlayback,
      projectSlug: track.project?.slug ?? null,
    });
    const mimeType = AUDIO_MIME_BY_EXTENSION[extension];

    const validatedContent = createValidatedAudioReadable({
      source: req,
      extension,
      maxBytes,
    });

    const previousAssetId = recording.audioAssetId;
    const stored = await getStorageProvider().save({
      destination: target.destination,
      originalName: safeOriginalName,
      content: validatedContent,
      mimeType,
      visibility: target.visibility,
      overwrite,
    });

    // Extrai duração real e detecta capa APIC do arquivo recém-salvo (somente leitura)
    let detectedDurationSeconds: number | null = null;
    let hasEmbeddedCover = false;
    try {
      const storageRoot = getEnv().storageRootAbsolute;
      const absPath = resolveSafeStoragePath(storageRoot, stored.relativePath);
      const realPath = await assertContainedRealPath(storageRoot, absPath);
      const extracted = await extractAudioMetadataFromFile(realPath);
      detectedDurationSeconds = extracted.durationSeconds;
      hasEmbeddedCover = Boolean(extracted.embeddedCover);
    } catch {
      detectedDurationSeconds = null;
      hasEmbeddedCover = false;
    }

    let asset;
    let updatedRecording;
    try {
      asset = await upsertMediaAssetMetadata({
        originalName: safeOriginalName,
        storedFileName: stored.storedFileName,
        category: stored.category,
        djSubcategory: target.djSubcategory ?? null,
        projectId: track.projectId,
        relativePath: stored.relativePath,
        extension: stored.extension,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        durationSeconds: detectedDurationSeconds,
        visibility: stored.visibility,
      });

      updatedRecording = await getCatalogService().updateRecording(recording.id, {
        audioAssetId: asset.id,
        ...(detectedDurationSeconds !== null && recording.durationSeconds === null
          ? {durationSeconds: detectedDurationSeconds}
          : {}),
      });

      if (detectedDurationSeconds !== null && track.durationSeconds === null) {
        await getCatalogService()
          .updateTrack(track.id, {durationSeconds: detectedDurationSeconds})
          .catch(() => undefined);
      }

      // Se o MP3 tiver capa APIC e houver lançamento vinculado sem capa explícita, extrai e associa automaticamente (sem sobrescrever).
      if (hasEmbeddedCover && recording.releaseLinks.length > 0) {
        try {
          const linkedRelease = await getCatalogService().getReleaseById(
            recording.releaseLinks[0].releaseId
          );
          if (!linkedRelease.coverAssetId) {
            await extractCoverFromRecordingAudio(recording.id, {
              releaseId: linkedRelease.id,
              overwrite: false,
            });
          }
        } catch {
          // Extração automática de capa nunca deve falhar o upload do áudio.
        }
      }
    } catch (dbError) {
      if (!overwrite) {
        await getStorageProvider()
          .delete(stored.relativePath)
          .catch(() => undefined);
      }
      throw dbError;
    }

    if (previousAssetId && previousAssetId !== asset.id) {
      await cleanupOrphanAudioAsset(previousAssetId, recording.id);
    }

    res.status(overwrite ? 200 : 201).json({
      data: {
        recording: updatedRecording,
        audioAsset: asset,
        detectedDurationSeconds,
      },
    });
  } catch (error) {
    next(error);
  }
});

catalogAdmin.delete('/recordings/:id/audio', async (req, res, next) => {
  try {
    const recording = await getCatalogService().getRecordingById(req.params.id);
    if (!recording.audioAssetId) {
      res.status(204).send();
      return;
    }
    const previousAssetId = recording.audioAssetId;
    await getCatalogService().updateRecording(recording.id, {audioAssetId: null});
    await cleanupOrphanAudioAsset(previousAssetId, recording.id);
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

catalogAdmin.post('/releases/:id/cover', async (req, res, next) => {
  try {
    const safeOriginalName = readFileNameHeader(req);
    const buffer = await readBoundedRequestBuffer(req, MAX_COVER_SIZE_BYTES);
    const overwriteHeader = req.headers['x-overwrite'];
    const overwrite =
      (Array.isArray(overwriteHeader) ? overwriteHeader[0] : overwriteHeader)?.toLowerCase() ===
      'true';
    const data = await saveReleaseCoverBuffer(req.params.id, buffer, safeOriginalName, {overwrite});
    res.status(200).json({data});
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

// --- Extração segura e importação confirmada de plataformas a partir de Smartlink ---
function normalizePlatformKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

catalogAdmin.post('/releases/:id/smartlink/extract', async (req, res, next) => {
  try {
    const parsed = extractSmartlinkSchema.parse(req.body ?? {});
    const service = getCatalogService();
    const release = await service.getReleaseById(req.params.id);
    const targetUrl = (parsed.url ?? release.smartlinkUrl ?? '').trim();

    if (!targetUrl) {
      throw new AppError(
        'Cadastre uma URL de Smartlink no lançamento ou informe o endereço antes de extrair.',
        {statusCode: 400, code: 'SMARTLINK_MISSING'}
      );
    }

    const extracted = await extractSmartlinkPlatforms(targetUrl);
    const [existingPlatforms, releasePublications] = await Promise.all([
      service.listExternalPlatforms(false),
      service.listPublications({releaseId: release.id}),
    ]);

    const linkedTrackIds = new Set(release.recordings.map((rr) => rr.recording.trackId));
    const trackOptionsMap = new Map<
      string,
      {trackId: string; title: string; recordingId: string | null; isrc: string | null}
    >();
    for (const rr of release.recordings) {
      if (!trackOptionsMap.has(rr.recording.trackId)) {
        trackOptionsMap.set(rr.recording.trackId, {
          trackId: rr.recording.trackId,
          title: rr.recording.title,
          recordingId: rr.recordingId,
          isrc: rr.recording.isrc,
        });
      }
    }
    const trackOptions = [...trackOptionsMap.values()];
    const suggestedTrackId = trackOptions.length === 1 ? trackOptions[0].trackId : (trackOptions[0]?.trackId ?? null);

    // Também verifica publicações vinculadas às faixas do lançamento (mesmo se releaseId estiver nulo).
    const trackPubArrays = await Promise.all(
      [...linkedTrackIds].map((trackId) => service.listPublications({trackId}))
    );
    const relevantPublicationsMap = new Map<string, (typeof releasePublications)[number]>();
    for (const pub of [...releasePublications, ...trackPubArrays.flat()]) {
      if (pub.releaseId === release.id || !pub.releaseId) {
        relevantPublicationsMap.set(pub.id, pub);
      }
    }
    const relevantPublications = [...relevantPublicationsMap.values()];

    const findMatchingPlatform = (slug: string, name: string) => {
      const targetSlug = slug.trim().toLowerCase();
      const targetNameKey = normalizePlatformKey(name);
      return (
        existingPlatforms.find((p) => p.slug.toLowerCase() === targetSlug) ??
        existingPlatforms.find((p) => normalizePlatformKey(p.name) === targetNameKey) ??
        null
      );
    };

    const results = extracted.platforms.map((item) => {
      const matchedPlatform = findMatchingPlatform(item.platformSlug, item.platformName);
      const existingPub = matchedPlatform
        ? (relevantPublications.find(
            (pub) => pub.platformId === matchedPlatform.id && pub.releaseId === release.id
          ) ??
            relevantPublications.find(
              (pub) => pub.platformId === matchedPlatform.id && !pub.releaseId
            ) ??
            null)
        : null;

      let action: 'create' | 'update' | 'unchanged' = 'create';
      if (existingPub) {
        action =
          (existingPub.externalUrl ?? '').trim() === item.externalUrl.trim() &&
          existingPub.status === 'PUBLISHED' &&
          existingPub.releaseId === release.id
            ? 'unchanged'
            : 'update';
      }

      return {
        platformId: matchedPlatform?.id ?? null,
        platformSlug: matchedPlatform?.slug ?? item.platformSlug,
        platformName: matchedPlatform?.name ?? item.platformName,
        platformExists: matchedPlatform !== null,
        category: matchedPlatform?.category ?? item.category,
        sortOrder: matchedPlatform?.sortOrder ?? item.sortOrder,
        serviceName: item.serviceName,
        externalUrl: item.externalUrl,
        source: item.source,
        rank: item.rank,
        existingPublicationId: existingPub?.id ?? null,
        existingUrl: existingPub?.externalUrl ?? null,
        existingStatus: existingPub?.status ?? null,
        action,
      };
    });

    res.status(200).json({
      data: {
        releaseId: release.id,
        sourceUrl: extracted.sourceUrl,
        finalUrl: extracted.finalUrl,
        redirectCount: extracted.redirectCount,
        extractionMethod: extracted.extractionMethod,
        sourceTitle: extracted.sourceTitle,
        distributorName: extracted.distributorName ?? release.distributorName,
        detectedUpcs: extracted.detectedUpcs,
        requiresJavaScript: extracted.requiresJavaScript,
        warnings: extracted.warnings,
        ignored: extracted.ignored,
        suggestedTrackId,
        trackOptions,
        results,
      },
    });
  } catch (error) {
    next(error);
  }
});

catalogAdmin.post('/releases/:id/smartlink/import', async (req, res, next) => {
  try {
    const parsed = importSmartlinkPublicationsSchema.parse(req.body ?? {});
    const service = getCatalogService();
    const release = await service.getReleaseById(req.params.id);

    const linkedTrackIds = new Set(release.recordings.map((rr) => rr.recording.trackId));
    let targetTrackId = parsed.trackId ?? null;
    if (!targetTrackId) {
      if (linkedTrackIds.size === 1) {
        targetTrackId = [...linkedTrackIds][0];
      } else if (linkedTrackIds.size === 0) {
        throw new AppError(
          'Este lançamento ainda não possui nenhuma gravação/música vinculada para receber as publicações.',
          {statusCode: 400, code: 'RELEASE_TRACK_REQUIRED'}
        );
      } else {
        throw new AppError(
          'Selecione qual música do lançamento receberá as publicações extraídas.',
          {statusCode: 400, code: 'TRACK_SELECTION_REQUIRED'}
        );
      }
    }

    const targetTrack = await service.getTrackById(targetTrackId, false);
    if (targetTrack.projectId !== release.projectId) {
      throw new AppError('A música selecionada não pertence ao projeto deste lançamento.', {
        statusCode: 400,
        code: 'TRACK_PROJECT_MISMATCH',
      });
    }

    let targetRecordingId: string | null = parsed.recordingId ?? null;
    if (!targetRecordingId) {
      const matchingLinks = release.recordings.filter(
        (rr) => rr.recording.trackId === targetTrackId
      );
      if (matchingLinks.length === 1) {
        targetRecordingId = matchingLinks[0].recordingId;
      }
    }

    const existingPlatforms = await service.listExternalPlatforms(false);
    const existingPubsForRelease = await service.listPublications({releaseId: release.id});
    const existingPubsForTrack = await service.listPublications({trackId: targetTrackId});
    const pubById = new Map<string, (typeof existingPubsForRelease)[number]>();
    for (const p of [...existingPubsForRelease, ...existingPubsForTrack]) {
      pubById.set(p.id, p);
    }

    const savedPublications: Awaited<ReturnType<typeof service.createPublication>>[] = [];
    let createdCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;

    for (const item of parsed.items) {
      const cleanedUrl = cleanPlatformDestinationUrl(item.externalUrl) ?? item.externalUrl.trim();
      const parsedUrl = new URL(cleanedUrl);
      const nonDestReason = isNonDestinationUrl(parsedUrl);
      if (nonDestReason) {
        throw new AppError(`URL inválida para "${item.platformName}": ${nonDestReason}`, {
          statusCode: 400,
          code: 'INVALID_DESTINATION_URL',
        });
      }

      // Garante ExternalPlatform existente sem duplicar registros.
      const normSlug = item.platformSlug.trim().toLowerCase();
      const normNameKey = normalizePlatformKey(item.platformName);
      let platform =
        (item.platformId ? existingPlatforms.find((p) => p.id === item.platformId) : undefined) ??
        existingPlatforms.find((p) => p.slug.toLowerCase() === normSlug) ??
        existingPlatforms.find((p) => normalizePlatformKey(p.name) === normNameKey) ??
        null;

      if (!platform) {
        const rule = findPlatformRuleBySlugOrName(normSlug, item.platformName);
        platform = await service.createExternalPlatform({
          slug: rule?.slug ?? normSlug,
          name: rule?.name ?? item.platformName,
          category: rule?.category ?? item.category ?? 'STREAMING',
          sortOrder: rule?.sortOrder ?? item.sortOrder ?? 99,
          isActive: true,
        });
        existingPlatforms.push(platform);
      }

      const explicitExisting = item.existingPublicationId
        ? pubById.get(item.existingPublicationId) ?? null
        : null;
      const matchedExisting =
        explicitExisting &&
        (explicitExisting.releaseId === release.id || explicitExisting.trackId === targetTrackId)
          ? explicitExisting
          : ([...pubById.values()].find(
              (p) => p.platformId === platform.id && p.releaseId === release.id
            ) ??
              [...pubById.values()].find(
                (p) =>
                  p.platformId === platform.id && p.trackId === targetTrackId && !p.releaseId
              ) ??
              null);

      if (matchedExisting) {
        if (
          (matchedExisting.externalUrl ?? '').trim() === cleanedUrl &&
          matchedExisting.status === item.status &&
          matchedExisting.releaseId === release.id
        ) {
          unchangedCount += 1;
          savedPublications.push(matchedExisting);
          continue;
        }
        const updated = await service.updatePublication(matchedExisting.id, {
          platformId: platform.id,
          releaseId: release.id,
          externalUrl: cleanedUrl,
          status: item.status,
          publicationType: 'STREAMING',
          ...(matchedExisting.distributorName
            ? {}
            : parsed.distributorName || release.distributorName
              ? {distributorName: parsed.distributorName ?? release.distributorName}
              : {}),
        });
        pubById.set(updated.id, updated);
        updatedCount += 1;
        savedPublications.push(updated);
      } else {
        const created = await service.createPublication({
          trackId: targetTrackId,
          recordingId: targetRecordingId,
          releaseId: release.id,
          platformId: platform.id,
          distributorName: parsed.distributorName ?? release.distributorName ?? null,
          publicationType: 'STREAMING',
          externalUrl: cleanedUrl,
          status: item.status,
          publishedAt: release.releaseDate,
        });
        pubById.set(created.id, created);
        createdCount += 1;
        savedPublications.push(created);
      }
    }

    res.status(200).json({
      data: {
        releaseId: release.id,
        trackId: targetTrackId,
        createdCount,
        updatedCount,
        unchangedCount,
        publications: savedPublications,
      },
    });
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
