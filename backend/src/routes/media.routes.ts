import {Router} from 'express';
import {pipeline} from 'node:stream/promises';
import {getCatalogService} from '../catalog/index.js';
import {getEnv} from '../config/env.js';
import {getPrismaClient} from '../db/prisma.js';
import {
  getMediaAssetByRelativePath,
  isUsingMemoryMediaRegistryForTests,
} from '../media/mediaAssetRegistry.js';
import {requireDatabaseUrl} from '../config/env.js';
import {AppError} from '../middlewares/errorHandler.js';
import {getStorageProvider} from '../storage/index.js';
import {
  buildContentDisposition,
  isPublicRelativePath,
  normalizeRelativeStoragePath,
} from '../storage/storagePaths.js';

export const mediaRouter = Router();

/**
 * GET /api/v1/media/public/*
 * Entrega controlada e SOMENTE LEITURA de arquivos fisicamente presentes nas zonas públicas
 * (imagens/, fotos/, previews/, musicas/).
 *
 * Nunca expõe dj-network/, documentos/, outros/, temp/, dotfiles ou arquivos marcados como
 * PRIVATE_DJ/ADMIN_ONLY no banco de dados.
 */
mediaRouter.get('/media/public/*', async (req, res, next) => {
  try {
    const rawParam = (req.params as Record<string, string | undefined>)[0] ?? '';
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawParam);
    } catch {
      throw new AppError('Caminho de mídia inválido.', {
        statusCode: 400,
        code: 'INVALID_MEDIA_PATH',
      });
    }

    let normalized: string;
    try {
      normalized = normalizeRelativeStoragePath(decoded);
    } catch {
      throw new AppError('Acesso negado: caminho de mídia inválido.', {
        statusCode: 403,
        code: 'FORBIDDEN_MEDIA_PATH',
      });
    }

    if (!isPublicRelativePath(normalized)) {
      throw new AppError('Acesso negado: zona de armazenamento privada.', {
        statusCode: 403,
        code: 'FORBIDDEN_STORAGE_ZONE',
      });
    }

    let originalName = normalized.split('/').pop() ?? 'arquivo';
    const env = getEnv();

    if (!isUsingMemoryMediaRegistryForTests()) {
      requireDatabaseUrl(env);
      const prisma = getPrismaClient();
      const record = await prisma.mediaAsset.findUnique({
        where: {relativePath: normalized},
        select: {id: true, visibility: true, originalName: true},
      });
      if (!record || record.visibility !== 'PUBLIC') {
        throw new AppError('Mídia não encontrada ou não autorizada para acesso público.', {
          statusCode: record ? 403 : 404,
          code: record ? 'FORBIDDEN_MEDIA_VISIBILITY' : 'FILE_NOT_FOUND',
        });
      }
      // Se o arquivo estiver vinculado a alguma gravação, reforça visibilidade da música/versão atual
      const linkedRecordings = await prisma.recording.findMany({
        where: {audioAssetId: record.id},
        select: {track: {select: {status: true, accessLevel: true, allowLocalPlayback: true}}},
      });
      if (
        linkedRecordings.length > 0 &&
        !linkedRecordings.some(
          (r) =>
            r.track.status === 'PUBLISHED' &&
            r.track.accessLevel === 'PUBLIC' &&
            r.track.allowLocalPlayback
        )
      ) {
        throw new AppError('Acesso negado: áudio restrito pelas permissões atuais da faixa.', {
          statusCode: 403,
          code: 'FORBIDDEN_MEDIA_VISIBILITY',
        });
      }
      originalName = record.originalName;
    } else {
      const memRecord = await getMediaAssetByRelativePath(normalized);
      if (!memRecord || memRecord.visibility !== 'PUBLIC') {
        throw new AppError('Mídia não encontrada ou não autorizada para acesso público.', {
          statusCode: memRecord ? 403 : 404,
          code: memRecord ? 'FORBIDDEN_MEDIA_VISIBILITY' : 'FILE_NOT_FOUND',
        });
      }
      const catalogService = getCatalogService();
      const recordings = await catalogService.listRecordings();
      const linked = recordings.filter((rec) => rec.audioAssetId === memRecord.id);
      if (linked.length > 0) {
        let allowed = false;
        for (const rec of linked) {
          const track = await catalogService.getTrackById(rec.trackId, false).catch(() => null);
          if (
            track &&
            track.status === 'PUBLISHED' &&
            track.accessLevel === 'PUBLIC' &&
            track.allowLocalPlayback
          ) {
            allowed = true;
            break;
          }
        }
        if (!allowed) {
          throw new AppError('Acesso negado: áudio restrito pelas permissões atuais da faixa.', {
            statusCode: 403,
            code: 'FORBIDDEN_MEDIA_VISIBILITY',
          });
        }
      }
      originalName = memRecord.originalName;
    }

    const storage = getStorageProvider();
    const fileInfo = await storage.getFileInfo(normalized);
    if (!fileInfo || fileInfo.sizeBytes <= 0) {
      throw new AppError('Arquivo de mídia não encontrado no armazenamento local.', {
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }

    const stream = await storage.openPublicReadStream(normalized);
    res.setHeader('Content-Type', fileInfo.mimeType);
    res.setHeader('Content-Length', String(fileInfo.sizeBytes));
    res.setHeader('Content-Disposition', buildContentDisposition(originalName, 'inline'));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');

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
  } catch (error) {
    next(error);
  }
});
