/**
 * Orquestração do fluxo integrado "Cadastrar e publicar música",
 * análise de áudio armazenado, preenchimento de duração e extração/upload de capa.
 *
 * Regras invioláveis:
 * - Nunca gera nem herda ISRC automaticamente.
 * - Nunca modifica o arquivo de áudio original durante análise ou extração de capa.
 * - Capa do lançamento pertence a Release.coverAssetId (nunca sobrescreve Track.coverAssetId).
 * - Transação atômica no Prisma ({maxWait: 10000, timeout: 30000}) com limpeza de
 *   arquivos recém-gravados caso ocorra erro de banco.
 * - Nunca confia em duração enviada pelo frontend: sempre deriva via music-metadata.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import {Prisma, type MediaCategory as PrismaMediaCategory} from '@prisma/client';
import {getEnv} from '../config/env.js';
import {getPrismaClient} from '../db/prisma.js';
import {
  extractAudioMetadataFromFile,
  type ExtractedAudioMetadata,
} from '../media/audioMetadata.js';
import {
  MAX_COVER_SIZE_BYTES,
  validateCoverImageBuffer,
} from '../media/imageValidation.js';
import {
  getMediaAssetById,
  isUsingMemoryMediaRegistryForTests,
  resolvePublicAssetUrl,
  updateMediaAssetTechnicalMetadata,
  upsertMediaAssetMetadata,
  type MediaAssetDTO,
} from '../media/mediaAssetRegistry.js';
import {
  createStagedCover,
  getStagedAudioRecord,
  getStagedCoverRecord,
  removeStagedEntry,
} from '../media/stagingStore.js';
import {AppError} from '../middlewares/errorHandler.js';
import {getStorageProvider} from '../storage/index.js';
import {
  assertContainedRealPath,
  resolveRelativeDirectory,
  resolveSafeStoragePath,
  sanitizeStorageFileName,
  type DjStorageSubcategory,
  type MediaVisibility,
  type StorageCategory,
  type StorageDestination,
} from '../storage/storagePaths.js';
import type {IntegratedPublishInput} from './catalog.schemas.js';
import {
  isValidIsrc,
  normalizeIsrc,
  slugifyCatalogName,
  type RecordingDTO,
  type ReleaseDTO,
  type TrackDTO,
} from './catalog.types.js';
import {getCatalogService} from './index.js';

const PRISMA_CATEGORY_MAP: Record<StorageCategory, PrismaMediaCategory> = {
  imagens: 'IMAGENS',
  fotos: 'FOTOS',
  musicas: 'MUSICAS',
  previews: 'PREVIEWS',
  'dj-network': 'DJ_NETWORK',
  documentos: 'DOCUMENTOS',
  outros: 'OUTROS',
};

export function resolveRecordingAudioDestination(track: {
  accessLevel: 'PUBLIC' | 'DJ_ONLY' | 'RESTRICTED';
  allowLocalPlayback: boolean;
  projectSlug: string | null;
}): {
  destination: StorageDestination;
  visibility: MediaVisibility;
  djSubcategory?: DjStorageSubcategory;
} {
  if (track.accessLevel === 'PUBLIC' && track.allowLocalPlayback && track.projectSlug) {
    return {
      destination: {category: 'musicas', projectSlug: track.projectSlug},
      visibility: 'PUBLIC',
    };
  }
  if (track.accessLevel === 'DJ_ONLY') {
    return {
      destination: {category: 'dj-network', djSubcategory: 'promocionais'},
      visibility: 'PRIVATE_DJ',
      djSubcategory: 'promocionais',
    };
  }
  return {
    destination: {category: 'outros'},
    visibility: 'ADMIN_ONLY',
  };
}

export async function checkDestinationFileExists(
  destination: StorageDestination,
  rawOriginalName: string
): Promise<{exists: boolean; relativePath: string; fileName: string}> {
  const safeName = sanitizeStorageFileName(rawOriginalName);
  const relDir = resolveRelativeDirectory(destination);
  const relativePath = `${relDir}/${safeName}`;
  const storageRoot = getEnv().storageRootAbsolute;
  const absolutePath = resolveSafeStoragePath(storageRoot, relativePath);
  try {
    const stat = await fsp.stat(absolutePath);
    return {exists: stat.isFile(), relativePath, fileName: safeName};
  } catch {
    return {exists: false, relativePath, fileName: safeName};
  }
}

async function resolveUniqueImageFileName(
  projectSlug: string,
  baseName: string,
  extension: '.jpg' | '.png' | '.webp',
  overwrite: boolean
): Promise<string> {
  const destination: StorageDestination = {
    category: 'imagens',
    imageScope: 'projetos',
    projectSlug,
  };
  const safeBase =
    slugifyCatalogName(baseName.replace(/\.[^.]+$/, '')) || 'capa-lancamento';
  const candidate = `${safeBase}${extension}`;

  if (overwrite) {
    return candidate;
  }

  const checkFirst = await checkDestinationFileExists(destination, candidate);
  if (!checkFirst.exists) {
    return candidate;
  }

  for (let idx = 2; idx <= 99; idx += 1) {
    const numbered = `${safeBase}-${idx}${extension}`;
    const check = await checkDestinationFileExists(destination, numbered);
    if (!check.exists) {
      return numbered;
    }
  }
  return `${safeBase}-${Date.now()}${extension}`;
}

export interface IntegratedPublishResult {
  track: TrackDTO;
  recording: RecordingDTO | null;
  audioAsset: MediaAssetDTO | null;
  coverAsset: MediaAssetDTO | null;
  release: ReleaseDTO | null;
  durationAppliedSeconds: number | null;
}

function parseOptionalIsoDate(raw: string | null | undefined): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Data inválida.', {statusCode: 400, code: 'INVALID_DATE'});
  }
  return parsed;
}

function mapPrismaKnownError(error: unknown): never {
  if (error instanceof AppError) throw error;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe um registro com este identificador único (ISRC, UPC ou slug).', {
        statusCode: 409,
        code: 'UNIQUE_CONFLICT',
        details: error.meta?.target,
      });
    }
    if (error.code === 'P2003') {
      throw new AppError('Operação bloqueada por integridade referencial.', {
        statusCode: 409,
        code: 'REFERENCE_CONFLICT',
      });
    }
    if (error.code === 'P2025') {
      throw new AppError('Registro não encontrado.', {
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }
  }
  throw error;
}

/**
 * Executa o fluxo completo "Cadastrar e publicar música" em uma única operação atômica.
 */
export async function executeIntegratedPublish(
  input: IntegratedPublishInput
): Promise<IntegratedPublishResult> {
  const catalog = getCatalogService();
  const storageRoot = getEnv().storageRootAbsolute;
  const storage = getStorageProvider();

  // 1. Resolver projeto e validar referências principais antes de gravar qualquer arquivo final.
  let projectId: string;
  let projectSlug: string;
  let trackAccessLevel: 'PUBLIC' | 'DJ_ONLY' | 'RESTRICTED';
  let trackAllowLocalPlayback: boolean;
  let trackWorkId: string | null = null;
  let trackExisting: TrackDTO | null = null;

  if (input.track.mode === 'existing') {
    trackExisting = await catalog.getTrackById(input.track.trackId, false);
    projectId = trackExisting.projectId;
    projectSlug = trackExisting.project?.slug ?? '';
    trackAccessLevel = input.track.accessLevel ?? trackExisting.accessLevel;
    trackAllowLocalPlayback =
      input.track.allowLocalPlayback ?? trackExisting.allowLocalPlayback;
    trackWorkId = trackExisting.workId;
    if (!projectSlug) {
      const projects = await catalog.listProjects();
      const found = projects.find((p) => p.id === projectId);
      if (!found) {
        throw new AppError('Projeto musical vinculado não encontrado.', {
          statusCode: 404,
          code: 'PROJECT_NOT_FOUND',
        });
      }
      projectSlug = found.slug;
    }
  } else {
    const requestedProjectId = input.track.projectId;
    const projects = await catalog.listProjects();
    const project = projects.find((p) => p.id === requestedProjectId);
    if (!project) {
      throw new AppError('Projeto musical não encontrado.', {
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
    }
    projectId = project.id;
    projectSlug = project.slug;
    trackAccessLevel = input.track.accessLevel;
    trackAllowLocalPlayback = input.track.allowLocalPlayback;
    trackWorkId = input.track.workId ?? null;

    if (input.track.trackType === 'DERIVED') {
      if (!input.track.parentTrackId) {
        throw new AppError('Uma versão derivada exige selecionar uma música principal.', {
          statusCode: 400,
          code: 'DERIVED_REQUIRES_PARENT',
        });
      }
      const parent = await catalog.getTrackById(input.track.parentTrackId, false);
      if (parent.trackType !== 'PRIMARY') {
        throw new AppError('A música de origem deve ser uma música principal (PRIMARY).', {
          statusCode: 400,
          code: 'PARENT_MUST_BE_PRIMARY',
        });
      }
      if (parent.projectId !== projectId) {
        throw new AppError('A versão derivada deve pertencer ao mesmo projeto da música principal.', {
          statusCode: 400,
          code: 'DERIVED_PROJECT_MISMATCH',
        });
      }
    } else if (input.track.parentTrackId) {
      throw new AppError('Uma música principal não pode possuir música-mãe.', {
        statusCode: 400,
        code: 'PRIMARY_CANNOT_HAVE_PARENT',
      });
    }

    if (input.track.versionTypeId) {
      const targetVersionTypeId = input.track.versionTypeId;
      const vts = await catalog.listVersionTypes(false);
      if (!vts.some((vt) => vt.id === targetVersionTypeId)) {
        throw new AppError('Tipo de versão não encontrado.', {
          statusCode: 404,
          code: 'VERSION_TYPE_NOT_FOUND',
        });
      }
    }
    if (trackWorkId) {
      await catalog.getWorkById(trackWorkId);
    }
  }

  // 2. Validar gravação existente / ISRC / coerência com áudio e lançamento
  let normalizedIsrc: string | null = null;
  let existingRecording: RecordingDTO | null = null;
  if (input.recording.mode === 'existing') {
    existingRecording = await catalog.getRecordingById(input.recording.recordingId);
    if (trackExisting && existingRecording.trackId !== trackExisting.id) {
      throw new AppError('A gravação selecionada não pertence à música informada.', {
        statusCode: 400,
        code: 'RECORDING_TRACK_MISMATCH',
      });
    }
    if (input.recording.isrc !== undefined && input.recording.isrc !== null) {
      normalizedIsrc = normalizeIsrc(input.recording.isrc);
      if (!isValidIsrc(normalizedIsrc)) {
        throw new AppError('ISRC inválido. Esperado formato ISO 3901 (ex.: BRXXX2600001).', {
          statusCode: 400,
          code: 'INVALID_ISRC',
        });
      }
      if (normalizedIsrc !== existingRecording.isrc) {
        const existingWithIsrc = await catalog.listRecordings({isrc: normalizedIsrc});
        const conflict = existingWithIsrc.find((r) => r.id !== existingRecording!.id);
        if (conflict) {
          throw new AppError(`O ISRC ${normalizedIsrc} já está associado a outra gravação.`, {
            statusCode: 409,
            code: 'DUPLICATE_ISRC',
          });
        }
      }
    }
  } else if (input.recording.mode === 'create' && input.recording.isrc) {
    normalizedIsrc = normalizeIsrc(input.recording.isrc);
    if (!isValidIsrc(normalizedIsrc)) {
      throw new AppError('ISRC inválido. Esperado formato ISO 3901 (ex.: BRXXX2600001).', {
        statusCode: 400,
        code: 'INVALID_ISRC',
      });
    }
    const existingWithIsrc = await catalog.listRecordings({isrc: normalizedIsrc});
    if (existingWithIsrc.length > 0) {
      throw new AppError(`O ISRC ${normalizedIsrc} já está associado a outra gravação.`, {
        statusCode: 409,
        code: 'DUPLICATE_ISRC',
      });
    }
  }

  if (input.audio?.stagingId && input.recording.mode === 'skip') {
    throw new AppError(
      'Para vincular o arquivo de áudio enviado, selecione criar ou usar uma gravação (fonograma).',
      {statusCode: 400, code: 'AUDIO_REQUIRES_RECORDING'}
    );
  }

  if (input.release.mode === 'create' && input.recording.mode === 'skip' && (!input.release.extraRecordingIds || input.release.extraRecordingIds.length === 0)) {
    // Permitido criar rascunho/lançamento sem gravação vinculada se o usuário confirmar; não bloqueamos.
  }

  // Validar lançamento existente e gravações extras
  let existingRelease: ReleaseDTO | null = null;
  if (input.release.mode === 'existing') {
    existingRelease = await catalog.getReleaseById(input.release.releaseId);
    if (existingRelease.projectId !== projectId) {
      throw new AppError('O lançamento selecionado pertence a outro projeto musical.', {
        statusCode: 400,
        code: 'RELEASE_PROJECT_MISMATCH',
      });
    }
    if (
      input.release.upc !== undefined &&
      input.release.upc !== null &&
      input.release.upc !== existingRelease.upc
    ) {
      const targetUpc = input.release.upc;
      const allReleases = await catalog.listReleases();
      if (allReleases.some((r) => r.id !== existingRelease!.id && r.upc === targetUpc)) {
        throw new AppError('Este UPC/EAN já está cadastrado em outro lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
  }

  const extraRecordingIds: string[] = [];
  if (input.release.mode === 'create' && input.release.extraRecordingIds?.length) {
    for (const rid of input.release.extraRecordingIds) {
      if (extraRecordingIds.includes(rid)) continue;
      if (input.recording.mode === 'existing' && rid === input.recording.recordingId) continue;
      await catalog.getRecordingById(rid);
      extraRecordingIds.push(rid);
    }
  }

  // 3. Validar arquivos em staging e biblioteca de capas
  const stagedAudio = input.audio?.stagingId
    ? await getStagedAudioRecord(storageRoot, input.audio.stagingId)
    : null;
  if (input.audio?.stagingId && !stagedAudio) {
    throw new AppError('O arquivo de áudio temporário expirou ou não foi encontrado. Envie novamente.', {
      statusCode: 404,
      code: 'STAGED_AUDIO_NOT_FOUND',
    });
  }

  const stagedCover =
    input.cover.mode === 'staged'
      ? await getStagedCoverRecord(storageRoot, input.cover.stagingId)
      : null;
  if (input.cover.mode === 'staged' && !stagedCover) {
    throw new AppError('A imagem de capa temporária expirou ou não foi encontrada. Selecione novamente.', {
      statusCode: 404,
      code: 'STAGED_COVER_NOT_FOUND',
    });
  }

  let libraryCoverAsset: MediaAssetDTO | null = null;
  if (input.cover.mode === 'library') {
    libraryCoverAsset = await getMediaAssetById(input.cover.mediaAssetId);
    if (
      !libraryCoverAsset ||
      libraryCoverAsset.visibility !== 'PUBLIC' ||
      (libraryCoverAsset.category !== 'imagens' && libraryCoverAsset.category !== 'fotos')
    ) {
      throw new AppError('A imagem selecionada na biblioteca não está disponível para capa.', {
        statusCode: 400,
        code: 'INVALID_LIBRARY_COVER',
      });
    }
  }

  // Duração derivada exclusivamente do backend (audio em staging ou gravação existente)
  const detectedDurationSeconds = stagedAudio?.record.metadata.durationSeconds ?? null;

  // 4. Checar conflito de nome de arquivo de áudio antes de gravar qualquer coisa
  const audioTarget = resolveRecordingAudioDestination({
    accessLevel: trackAccessLevel,
    allowLocalPlayback: trackAllowLocalPlayback,
    projectSlug,
  });
  const overwriteAudio = Boolean(input.audio?.overwrite);
  if (stagedAudio && !overwriteAudio) {
    const conflict = await checkDestinationFileExists(
      audioTarget.destination,
      stagedAudio.record.originalName
    );
    if (conflict.exists) {
      throw new AppError(
        `Já existe um arquivo com o nome "${conflict.fileName}" na pasta ${conflict.relativePath}. Confirme a substituição ou renomeie o arquivo.`,
        {statusCode: 409, code: 'FILE_ALREADY_EXISTS', details: {relativePath: conflict.relativePath}}
      );
    }
  }

  // Validar slug único de release antes de persistir arquivos
  let releaseSlug: string | null = null;
  if (input.release.mode === 'create') {
    releaseSlug = input.release.slug
      ? input.release.slug.toLowerCase()
      : slugifyCatalogName(input.release.title);
    if (!releaseSlug) {
      throw new AppError('Título inválido para geração de slug do lançamento.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }
    const existingProjectReleases = await catalog.listReleases({projectId});
    if (existingProjectReleases.some((r) => r.slug === releaseSlug)) {
      throw new AppError(
        `Já existe um lançamento com o identificador "${releaseSlug}" neste projeto.`,
        {statusCode: 409, code: 'UNIQUE_CONFLICT'}
      );
    }
    if (input.release.upc) {
      const targetUpc = input.release.upc;
      const allReleases = await catalog.listReleases();
      if (allReleases.some((r) => r.upc === targetUpc)) {
        throw new AppError('Este UPC já está cadastrado em outro lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
  }

  // 5. Persistir arquivos finais (controlando createdFinalPaths para rollback se o banco falhar)
  const createdFinalPaths: string[] = [];
  let storedAudio: Awaited<ReturnType<typeof storage.save>> | null = null;
  let storedCover: Awaited<ReturnType<typeof storage.save>> | null = null;
  let coverOriginalName = '';
  let coverDimensions: {width: number | null; height: number | null} = {width: null, height: null};

  try {
    if (stagedAudio) {
      const readStream = fs.createReadStream(stagedAudio.absolutePath);
      storedAudio = await storage.save({
        destination: audioTarget.destination,
        originalName: stagedAudio.record.originalName,
        content: readStream,
        mimeType: stagedAudio.record.mimeType,
        visibility: audioTarget.visibility,
        overwrite: overwriteAudio,
      });
      if (!overwriteAudio) {
        createdFinalPaths.push(storedAudio.relativePath);
      }
    }

    if (stagedCover) {
      const coverBaseName =
        input.release.mode === 'create'
          ? `capa-${input.release.title}`
          : existingRelease
            ? `capa-${existingRelease.title}`
            : stagedCover.record.originalName;
      const overwriteCover = input.cover.mode === 'staged' ? Boolean(input.cover.overwrite) : false;
      const targetCoverName =
        stagedCover.record.source === 'embedded'
          ? await resolveUniqueImageFileName(
              projectSlug,
              coverBaseName,
              stagedCover.record.extension,
              overwriteCover
            )
          : await resolveUniqueImageFileName(
              projectSlug,
              stagedCover.record.originalName,
              stagedCover.record.extension,
              overwriteCover
            );
      coverOriginalName =
        stagedCover.record.source === 'embedded' ? targetCoverName : stagedCover.record.originalName;
      coverDimensions = {
        width: stagedCover.record.width,
        height: stagedCover.record.height,
      };
      const coverBuffer = await fsp.readFile(stagedCover.absolutePath);
      storedCover = await storage.save({
        destination: {category: 'imagens', imageScope: 'projetos', projectSlug},
        originalName: targetCoverName,
        content: coverBuffer,
        mimeType: stagedCover.record.mimeType,
        visibility: 'PUBLIC',
        overwrite: overwriteCover,
      });
      if (!overwriteCover) {
        createdFinalPaths.push(storedCover.relativePath);
      }
    }

    // 6. Executar persistência atômica no banco (Prisma transaction ou repositório em memória em testes)
    let savedTrackId: string;
    let savedRecordingId: string | null = null;
    let savedAudioAsset: MediaAssetDTO | null = null;
    let savedCoverAsset: MediaAssetDTO | null = libraryCoverAsset;
    let savedReleaseId: string | null = null;

    if (!isUsingMemoryMediaRegistryForTests()) {
      const prisma = getPrismaClient();
      const txResult = await prisma.$transaction(
        async (tx) => {
          // 6a. Audio MediaAsset
          let audioAssetId: string | null = null;
          let audioAssetRow: {
            id: string;
            originalName: string;
            storedFileName: string;
            category: PrismaMediaCategory;
            djSubcategory: string | null;
            projectId: string | null;
            relativePath: string;
            extension: string;
            mimeType: string;
            sizeBytes: number;
            width: number | null;
            height: number | null;
            durationSeconds: number | null;
            visibility: MediaVisibility;
            createdAt: Date;
            updatedAt: Date;
          } | null = null;

          if (storedAudio && stagedAudio) {
            const djSub = audioTarget.djSubcategory
              ? (audioTarget.djSubcategory.toUpperCase() as
                  | 'STEMS'
                  | 'INSTRUMENTAIS'
                  | 'VOCAIS'
                  | 'REMIXES'
                  | 'PROMOCIONAIS')
              : null;
            audioAssetRow = await tx.mediaAsset.upsert({
              where: {relativePath: storedAudio.relativePath},
              create: {
                originalName: stagedAudio.record.originalName,
                storedFileName: storedAudio.storedFileName,
                category: PRISMA_CATEGORY_MAP[storedAudio.category],
                djSubcategory: djSub,
                projectId,
                relativePath: storedAudio.relativePath,
                extension: storedAudio.extension,
                mimeType: storedAudio.mimeType,
                sizeBytes: storedAudio.sizeBytes,
                durationSeconds: detectedDurationSeconds,
                visibility: storedAudio.visibility,
              },
              update: {
                originalName: stagedAudio.record.originalName,
                storedFileName: storedAudio.storedFileName,
                category: PRISMA_CATEGORY_MAP[storedAudio.category],
                djSubcategory: djSub,
                projectId,
                extension: storedAudio.extension,
                mimeType: storedAudio.mimeType,
                sizeBytes: storedAudio.sizeBytes,
                durationSeconds: detectedDurationSeconds,
                visibility: storedAudio.visibility,
              },
            });
            audioAssetId = audioAssetRow.id;
          }

          // 6b. Cover MediaAsset (exclusiva para o lançamento)
          let coverAssetId: string | null = libraryCoverAsset?.id ?? null;
          let coverAssetRow: typeof audioAssetRow = null;
          if (storedCover && stagedCover) {
            coverAssetRow = await tx.mediaAsset.upsert({
              where: {relativePath: storedCover.relativePath},
              create: {
                originalName: coverOriginalName,
                storedFileName: storedCover.storedFileName,
                category: 'IMAGENS',
                djSubcategory: null,
                projectId,
                relativePath: storedCover.relativePath,
                extension: storedCover.extension,
                mimeType: storedCover.mimeType,
                sizeBytes: storedCover.sizeBytes,
                width: coverDimensions.width,
                height: coverDimensions.height,
                visibility: 'PUBLIC',
              },
              update: {
                originalName: coverOriginalName,
                storedFileName: storedCover.storedFileName,
                category: 'IMAGENS',
                projectId,
                extension: storedCover.extension,
                mimeType: storedCover.mimeType,
                sizeBytes: storedCover.sizeBytes,
                width: coverDimensions.width,
                height: coverDimensions.height,
                visibility: 'PUBLIC',
              },
            });
            coverAssetId = coverAssetRow.id;
          }

          // 6c. Track
          let trackId: string;
          if (input.track.mode === 'existing') {
            trackId = input.track.trackId;
            const trackUpdate: Prisma.TrackUpdateInput = {};
            if (detectedDurationSeconds !== null && trackExisting?.durationSeconds === null) {
              trackUpdate.durationSeconds = detectedDurationSeconds;
            }
            if (input.track.title !== undefined) {
              trackUpdate.title = input.track.title;
            }
            if (input.track.description !== undefined) {
              trackUpdate.description = input.track.description;
            }
            if (input.track.status !== undefined) {
              trackUpdate.status = input.track.status;
            }
            if (input.track.accessLevel !== undefined) {
              trackUpdate.accessLevel = input.track.accessLevel;
            }
            if (input.track.allowLocalPlayback !== undefined) {
              trackUpdate.allowLocalPlayback = input.track.allowLocalPlayback;
            }
            if (input.track.allowDownload !== undefined) {
              trackUpdate.allowDownload = input.track.allowDownload;
            }
            if (Object.keys(trackUpdate).length > 0) {
              await tx.track.update({
                where: {id: trackId},
                data: trackUpdate,
              });
            }
          } else {
            const createdTrack = await tx.track.create({
              data: {
                projectId,
                workId: input.track.workId ?? null,
                trackType: input.track.trackType,
                parentTrackId:
                  input.track.trackType === 'DERIVED' ? (input.track.parentTrackId ?? null) : null,
                versionTypeId: input.track.versionTypeId ?? null,
                sortOrder: input.track.sortOrder ?? 0,
                title: input.track.title,
                versionLabel: input.track.versionLabel ?? null,
                description: input.track.description ?? null,
                durationSeconds: detectedDurationSeconds,
                releaseDate: parseOptionalIsoDate(input.track.releaseDate) ?? null,
                status: input.track.status,
                accessLevel: input.track.accessLevel,
                allowLocalPlayback: input.track.allowLocalPlayback,
                allowDownload: input.track.allowDownload,
              },
            });
            trackId = createdTrack.id;
          }

          // 6d. Recording
          let recordingId: string | null = null;
          if (input.recording.mode === 'create') {
            const createdRecording = await tx.recording.create({
              data: {
                trackId,
                workId: trackWorkId,
                title: input.recording.title,
                isrc: normalizedIsrc,
                durationSeconds: detectedDurationSeconds,
                recordedAt: parseOptionalIsoDate(input.recording.recordedAt) ?? null,
                audioAssetId,
                status: input.recording.status,
                notes: input.recording.notes ?? null,
              },
            });
            recordingId = createdRecording.id;
          } else if (input.recording.mode === 'existing') {
            recordingId = input.recording.recordingId;
            const recUpdate: Prisma.RecordingUpdateInput = {};
            if (audioAssetId) {
              recUpdate.audioAsset = {connect: {id: audioAssetId}};
            }
            if (detectedDurationSeconds !== null && existingRecording?.durationSeconds === null) {
              recUpdate.durationSeconds = detectedDurationSeconds;
            }
            if (input.recording.title !== undefined) {
              recUpdate.title = input.recording.title;
            }
            if (input.recording.isrc !== undefined) {
              recUpdate.isrc = input.recording.isrc === null ? null : normalizedIsrc;
            }
            if (input.recording.recordedAt !== undefined) {
              recUpdate.recordedAt = parseOptionalIsoDate(input.recording.recordedAt) ?? null;
            }
            if (input.recording.status !== undefined) {
              recUpdate.status = input.recording.status;
            }
            if (input.recording.notes !== undefined) {
              recUpdate.notes = input.recording.notes;
            }
            if (Object.keys(recUpdate).length > 0) {
              await tx.recording.update({where: {id: recordingId}, data: recUpdate});
            }
          }

          // 6e. Release & ReleaseRecording
          let releaseId: string | null = null;
          if (input.release.mode === 'create' && releaseSlug) {
            const createdRelease = await tx.release.create({
              data: {
                projectId,
                slug: releaseSlug,
                title: input.release.title,
                releaseType: input.release.releaseType,
                status: input.release.status,
                isFeatured: input.release.isFeatured,
                releaseDate: parseOptionalIsoDate(input.release.releaseDate) ?? null,
                showCountdown: input.release.showCountdown,
                upc: input.release.upc ?? null,
                catalogNumber: input.release.catalogNumber ?? null,
                distributorName: input.release.distributorName ?? null,
                description: input.release.description ?? null,
                presaveUrl: input.release.presaveUrl ?? null,
                smartlinkUrl: input.release.smartlinkUrl ?? null,
                coverAssetId,
              },
            });
            releaseId = createdRelease.id;

            const usedPositions = new Set<string>();
            if (recordingId) {
              await tx.releaseRecording.create({
                data: {
                  releaseId,
                  recordingId,
                  discNumber: input.release.discNumber,
                  trackNumber: input.release.trackNumber,
                },
              });
              usedPositions.add(`${input.release.discNumber}:${input.release.trackNumber}`);
            }

            let nextTrackNumber = 1;
            for (const extraId of extraRecordingIds) {
              while (usedPositions.has(`${input.release.discNumber}:${nextTrackNumber}`)) {
                nextTrackNumber += 1;
              }
              await tx.releaseRecording.create({
                data: {
                  releaseId,
                  recordingId: extraId,
                  discNumber: input.release.discNumber,
                  trackNumber: nextTrackNumber,
                },
              });
              usedPositions.add(`${input.release.discNumber}:${nextTrackNumber}`);
              nextTrackNumber += 1;
            }
          } else if (input.release.mode === 'existing') {
            releaseId = input.release.releaseId;
            const releaseUpdate: Prisma.ReleaseUpdateInput = {};
            if (coverAssetId && (input.release.replaceCover || !existingRelease?.coverAssetId)) {
              releaseUpdate.coverAsset = {connect: {id: coverAssetId}};
            }
            if (input.release.title !== undefined) releaseUpdate.title = input.release.title;
            if (input.release.releaseType !== undefined) {
              releaseUpdate.releaseType = input.release.releaseType;
            }
            if (input.release.status !== undefined) releaseUpdate.status = input.release.status;
            if (input.release.isFeatured !== undefined) {
              releaseUpdate.isFeatured = input.release.isFeatured;
            }
            if (input.release.releaseDate !== undefined) {
              releaseUpdate.releaseDate = parseOptionalIsoDate(input.release.releaseDate) ?? null;
            }
            if (input.release.showCountdown !== undefined) {
              releaseUpdate.showCountdown = input.release.showCountdown;
            }
            if (input.release.upc !== undefined) releaseUpdate.upc = input.release.upc;
            if (input.release.catalogNumber !== undefined) {
              releaseUpdate.catalogNumber = input.release.catalogNumber;
            }
            if (input.release.distributorName !== undefined) {
              releaseUpdate.distributorName = input.release.distributorName;
            }
            if (input.release.description !== undefined) {
              releaseUpdate.description = input.release.description;
            }
            if (input.release.presaveUrl !== undefined) {
              releaseUpdate.presaveUrl = input.release.presaveUrl;
            }
            if (input.release.smartlinkUrl !== undefined) {
              releaseUpdate.smartlinkUrl = input.release.smartlinkUrl;
            }
            if (Object.keys(releaseUpdate).length > 0) {
              await tx.release.update({
                where: {id: releaseId},
                data: releaseUpdate,
              });
            }
            if (recordingId) {
              const alreadyLinked = await tx.releaseRecording.findUnique({
                where: {releaseId_recordingId: {releaseId, recordingId}},
              });
              if (!alreadyLinked) {
                await tx.releaseRecording.create({
                  data: {
                    releaseId,
                    recordingId,
                    discNumber: input.release.discNumber,
                    trackNumber: input.release.trackNumber,
                  },
                });
              }
            }
          }

          return {
            trackId,
            recordingId,
            releaseId,
            audioAssetRow,
            coverAssetRow,
          };
        },
        {maxWait: 10000, timeout: 30000}
      );

      savedTrackId = txResult.trackId;
      savedRecordingId = txResult.recordingId;
      savedReleaseId = txResult.releaseId;

      if (txResult.audioAssetRow) {
        savedAudioAsset = {
          id: txResult.audioAssetRow.id,
          originalName: txResult.audioAssetRow.originalName,
          storedFileName: txResult.audioAssetRow.storedFileName,
          category: storedAudio!.category,
          djSubcategory: audioTarget.djSubcategory ?? null,
          projectId: txResult.audioAssetRow.projectId,
          relativePath: txResult.audioAssetRow.relativePath,
          extension: txResult.audioAssetRow.extension,
          mimeType: txResult.audioAssetRow.mimeType,
          sizeBytes: txResult.audioAssetRow.sizeBytes,
          width: txResult.audioAssetRow.width,
          height: txResult.audioAssetRow.height,
          durationSeconds: txResult.audioAssetRow.durationSeconds,
          visibility: txResult.audioAssetRow.visibility,
          createdAt: txResult.audioAssetRow.createdAt.toISOString(),
          updatedAt: txResult.audioAssetRow.updatedAt.toISOString(),
        };
      }
      if (txResult.coverAssetRow) {
        savedCoverAsset = {
          id: txResult.coverAssetRow.id,
          originalName: txResult.coverAssetRow.originalName,
          storedFileName: txResult.coverAssetRow.storedFileName,
          category: 'imagens',
          djSubcategory: null,
          projectId: txResult.coverAssetRow.projectId,
          relativePath: txResult.coverAssetRow.relativePath,
          extension: txResult.coverAssetRow.extension,
          mimeType: txResult.coverAssetRow.mimeType,
          sizeBytes: txResult.coverAssetRow.sizeBytes,
          width: txResult.coverAssetRow.width,
          height: txResult.coverAssetRow.height,
          durationSeconds: txResult.coverAssetRow.durationSeconds,
          visibility: txResult.coverAssetRow.visibility,
          createdAt: txResult.coverAssetRow.createdAt.toISOString(),
          updatedAt: txResult.coverAssetRow.updatedAt.toISOString(),
        };
      }
    } else {
      // Caminho explícito apenas para NODE_ENV=test com repositório em memória
      if (storedAudio && stagedAudio) {
        savedAudioAsset = await upsertMediaAssetMetadata({
          originalName: stagedAudio.record.originalName,
          storedFileName: storedAudio.storedFileName,
          category: storedAudio.category,
          djSubcategory: audioTarget.djSubcategory ?? null,
          projectId,
          relativePath: storedAudio.relativePath,
          extension: storedAudio.extension,
          mimeType: storedAudio.mimeType,
          sizeBytes: storedAudio.sizeBytes,
          durationSeconds: detectedDurationSeconds,
          visibility: storedAudio.visibility,
        });
      }
      if (storedCover && stagedCover) {
        savedCoverAsset = await upsertMediaAssetMetadata({
          originalName: coverOriginalName,
          storedFileName: storedCover.storedFileName,
          category: 'imagens',
          projectId,
          relativePath: storedCover.relativePath,
          extension: storedCover.extension,
          mimeType: storedCover.mimeType,
          sizeBytes: storedCover.sizeBytes,
          width: coverDimensions.width,
          height: coverDimensions.height,
          visibility: 'PUBLIC',
        });
      }

      if (input.track.mode === 'existing') {
        savedTrackId = input.track.trackId;
        const trackPatch: Parameters<typeof catalog.updateTrack>[1] = {};
        if (detectedDurationSeconds !== null && trackExisting?.durationSeconds === null) {
          trackPatch.durationSeconds = detectedDurationSeconds;
        }
        if (input.track.title !== undefined) trackPatch.title = input.track.title;
        if (input.track.description !== undefined) {
          trackPatch.description = input.track.description;
        }
        if (input.track.status !== undefined) trackPatch.status = input.track.status;
        if (input.track.accessLevel !== undefined) {
          trackPatch.accessLevel = input.track.accessLevel;
        }
        if (input.track.allowLocalPlayback !== undefined) {
          trackPatch.allowLocalPlayback = input.track.allowLocalPlayback;
        }
        if (input.track.allowDownload !== undefined) {
          trackPatch.allowDownload = input.track.allowDownload;
        }
        if (Object.keys(trackPatch).length > 0) {
          await catalog.updateTrack(savedTrackId, trackPatch);
        }
      } else {
        const createdTrack = await catalog.createTrack({
          projectId,
          workId: input.track.workId ?? null,
          trackType: input.track.trackType,
          parentTrackId:
            input.track.trackType === 'DERIVED' ? (input.track.parentTrackId ?? null) : null,
          versionTypeId: input.track.versionTypeId ?? null,
          sortOrder: input.track.sortOrder ?? 0,
          title: input.track.title,
          versionLabel: input.track.versionLabel ?? null,
          description: input.track.description ?? null,
          durationSeconds: detectedDurationSeconds,
          releaseDate: input.track.releaseDate ?? null,
          status: input.track.status,
          accessLevel: input.track.accessLevel,
          allowLocalPlayback: input.track.allowLocalPlayback,
          allowDownload: input.track.allowDownload,
        });
        savedTrackId = createdTrack.id;
      }

      if (input.recording.mode === 'create') {
        const createdRec = await catalog.createRecording({
          trackId: savedTrackId,
          workId: trackWorkId,
          title: input.recording.title,
          isrc: normalizedIsrc,
          durationSeconds: detectedDurationSeconds,
          recordedAt: input.recording.recordedAt ?? null,
          audioAssetId: savedAudioAsset?.id ?? null,
          status: input.recording.status,
          notes: input.recording.notes ?? null,
        });
        savedRecordingId = createdRec.id;
      } else if (input.recording.mode === 'existing') {
        savedRecordingId = input.recording.recordingId;
        const recPatch: Parameters<typeof catalog.updateRecording>[1] = {
          ...(savedAudioAsset ? {audioAssetId: savedAudioAsset.id} : {}),
          ...(detectedDurationSeconds !== null && existingRecording?.durationSeconds === null
            ? {durationSeconds: detectedDurationSeconds}
            : {}),
          ...(input.recording.title !== undefined ? {title: input.recording.title} : {}),
          ...(input.recording.isrc !== undefined
            ? {isrc: input.recording.isrc === null ? null : normalizedIsrc}
            : {}),
          ...(input.recording.recordedAt !== undefined
            ? {recordedAt: input.recording.recordedAt}
            : {}),
          ...(input.recording.status !== undefined ? {status: input.recording.status} : {}),
          ...(input.recording.notes !== undefined ? {notes: input.recording.notes} : {}),
        };
        if (Object.keys(recPatch).length > 0) {
          await catalog.updateRecording(savedRecordingId, recPatch);
        }
      }

      if (input.release.mode === 'create' && releaseSlug) {
        const createdRel = await catalog.createRelease({
          projectId,
          slug: releaseSlug,
          title: input.release.title,
          releaseType: input.release.releaseType,
          status: input.release.status,
          isFeatured: input.release.isFeatured,
          releaseDate: input.release.releaseDate ?? null,
          showCountdown: input.release.showCountdown,
          upc: input.release.upc ?? null,
          catalogNumber: input.release.catalogNumber ?? null,
          distributorName: input.release.distributorName ?? null,
          description: input.release.description ?? null,
          presaveUrl: input.release.presaveUrl ?? null,
          smartlinkUrl: input.release.smartlinkUrl ?? null,
          coverAssetId: savedCoverAsset?.id ?? null,
        });
        savedReleaseId = createdRel.id;
        const used = new Set<string>();
        if (savedRecordingId) {
          await catalog.linkReleaseRecording({
            releaseId: savedReleaseId,
            recordingId: savedRecordingId,
            discNumber: input.release.discNumber,
            trackNumber: input.release.trackNumber,
          });
          used.add(`${input.release.discNumber}:${input.release.trackNumber}`);
        }
        let nextNum = 1;
        for (const extraId of extraRecordingIds) {
          while (used.has(`${input.release.discNumber}:${nextNum}`)) nextNum += 1;
          await catalog.linkReleaseRecording({
            releaseId: savedReleaseId,
            recordingId: extraId,
            discNumber: input.release.discNumber,
            trackNumber: nextNum,
          });
          used.add(`${input.release.discNumber}:${nextNum}`);
          nextNum += 1;
        }
      } else if (input.release.mode === 'existing') {
        savedReleaseId = input.release.releaseId;
        const releasePatch: Parameters<typeof catalog.updateRelease>[1] = {};
        if (savedCoverAsset && (input.release.replaceCover || !existingRelease?.coverAssetId)) {
          releasePatch.coverAssetId = savedCoverAsset.id;
        }
        if (input.release.title !== undefined) releasePatch.title = input.release.title;
        if (input.release.releaseType !== undefined) {
          releasePatch.releaseType = input.release.releaseType;
        }
        if (input.release.status !== undefined) releasePatch.status = input.release.status;
        if (input.release.isFeatured !== undefined) {
          releasePatch.isFeatured = input.release.isFeatured;
        }
        if (input.release.releaseDate !== undefined) {
          releasePatch.releaseDate = input.release.releaseDate;
        }
        if (input.release.showCountdown !== undefined) {
          releasePatch.showCountdown = input.release.showCountdown;
        }
        if (input.release.upc !== undefined) releasePatch.upc = input.release.upc;
        if (input.release.catalogNumber !== undefined) {
          releasePatch.catalogNumber = input.release.catalogNumber;
        }
        if (input.release.distributorName !== undefined) {
          releasePatch.distributorName = input.release.distributorName;
        }
        if (input.release.description !== undefined) {
          releasePatch.description = input.release.description;
        }
        if (input.release.presaveUrl !== undefined) {
          releasePatch.presaveUrl = input.release.presaveUrl;
        }
        if (input.release.smartlinkUrl !== undefined) {
          releasePatch.smartlinkUrl = input.release.smartlinkUrl;
        }
        if (Object.keys(releasePatch).length > 0) {
          await catalog.updateRelease(savedReleaseId, releasePatch);
        }
        if (savedRecordingId) {
          const linkedAlready = existingRelease?.recordings.some(
            (rr) => rr.recordingId === savedRecordingId
          );
          if (!linkedAlready) {
            await catalog.linkReleaseRecording({
              releaseId: savedReleaseId,
              recordingId: savedRecordingId,
              discNumber: input.release.discNumber,
              trackNumber: input.release.trackNumber,
            });
          }
        }
      }
    }

    // 7. Limpar arquivos temporários consumidos
    if (stagedAudio) {
      await removeStagedEntry(storageRoot, stagedAudio.record.id, true).catch(() => undefined);
    }
    if (stagedCover) {
      await removeStagedEntry(storageRoot, stagedCover.record.id, false).catch(() => undefined);
    }

    const [finalTrack, finalRecording, finalRelease] = await Promise.all([
      catalog.getTrackById(savedTrackId, true),
      savedRecordingId ? catalog.getRecordingById(savedRecordingId) : Promise.resolve(null),
      savedReleaseId ? catalog.getReleaseById(savedReleaseId) : Promise.resolve(null),
    ]);

    return {
      track: finalTrack,
      recording: finalRecording,
      audioAsset: savedAudioAsset,
      coverAsset: savedCoverAsset,
      release: finalRelease,
      durationAppliedSeconds: detectedDurationSeconds,
    };
  } catch (error) {
    // Reverter arquivos finais recém-criados em caso de erro de banco
    for (const relPath of createdFinalPaths) {
      await storage.delete(relPath).catch(() => undefined);
    }
    mapPrismaKnownError(error);
  }
}

export interface RecordingAudioAnalysisDTO {
  recordingId: string;
  trackId: string;
  audioAssetId: string;
  originalName: string;
  relativePath: string;
  sizeBytes: number;
  metadata: Omit<ExtractedAudioMetadata, 'embeddedCover'>;
  hasEmbeddedCover: boolean;
  embeddedCoverInfo: {
    mimeType: string;
    extension: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    description: string | null;
    pictureType: string | null;
    stagingId: string | null;
    previewUrl: string | null;
  } | null;
  currentDurations: {
    trackDurationSeconds: number | null;
    recordingDurationSeconds: number | null;
    mediaAssetDurationSeconds: number | null;
  };
  linkedReleases: Array<{
    releaseId: string;
    title: string;
    slug: string;
    coverAssetId: string | null;
  }>;
}

async function resolveExistingAudioRealPath(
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

/**
 * Analisa SOMENTE LEITURA o arquivo de áudio já armazenado de uma gravação.
 * Nunca modifica o arquivo original, o ISRC ou cria lançamentos.
 */
export async function analyzeRecordingAudio(
  recordingId: string,
  options: {stageEmbeddedCover?: boolean} = {}
): Promise<RecordingAudioAnalysisDTO> {
  const catalog = getCatalogService();
  const recording = await catalog.getRecordingById(recordingId);
  if (!recording.audioAssetId) {
    throw new AppError('Esta gravação ainda não possui arquivo de áudio vinculado.', {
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

  const storageRoot = getEnv().storageRootAbsolute;
  const realPath = await resolveExistingAudioRealPath(storageRoot, asset.relativePath);
  const extracted = await extractAudioMetadataFromFile(realPath);
  const track = await catalog.getTrackById(recording.trackId, false);

  let embeddedCoverInfo: RecordingAudioAnalysisDTO['embeddedCoverInfo'] = null;
  if (extracted.embeddedCover) {
    let stagingId: string | null = null;
    if (options.stageEmbeddedCover) {
      const staged = await createStagedCover({
        storageRootAbsolute: storageRoot,
        source: 'embedded',
        originalName: `capa-extraida${extracted.embeddedCover.extension}`,
        extension: extracted.embeddedCover.extension,
        mimeType: extracted.embeddedCover.mimeType,
        width: extracted.embeddedCover.width,
        height: extracted.embeddedCover.height,
        data: extracted.embeddedCover.data,
      });
      stagingId = staged.id;
    }
    embeddedCoverInfo = {
      mimeType: extracted.embeddedCover.mimeType,
      extension: extracted.embeddedCover.extension,
      sizeBytes: extracted.embeddedCover.sizeBytes,
      width: extracted.embeddedCover.width,
      height: extracted.embeddedCover.height,
      description: extracted.embeddedCover.description,
      pictureType: extracted.embeddedCover.pictureType,
      stagingId,
      previewUrl: stagingId ? `/api/v1/catalog/wizard/staging/${stagingId}/cover` : null,
    };
  }

  const linkedReleases = await Promise.all(
    recording.releaseLinks.map(async (rl) => {
      const rel = await catalog.getReleaseById(rl.releaseId).catch(() => null);
      return {
        releaseId: rl.releaseId,
        title: rl.releaseTitle,
        slug: rl.releaseSlug,
        coverAssetId: rel?.coverAssetId ?? null,
      };
    })
  );

  const {embeddedCover: _ignored, ...metadataWithoutBuffer} = extracted;
  return {
    recordingId: recording.id,
    trackId: recording.trackId,
    audioAssetId: asset.id,
    originalName: asset.originalName,
    relativePath: asset.relativePath,
    sizeBytes: asset.sizeBytes,
    metadata: metadataWithoutBuffer,
    hasEmbeddedCover: Boolean(extracted.embeddedCover),
    embeddedCoverInfo,
    currentDurations: {
      trackDurationSeconds: track.durationSeconds,
      recordingDurationSeconds: recording.durationSeconds,
      mediaAssetDurationSeconds: asset.durationSeconds,
    },
    linkedReleases,
  };
}

/**
 * Preenche a duração real detectada no arquivo de áudio já armazenado.
 * Por padrão altera APENAS campos que estejam nulos. Nunca altera ISRC nem o arquivo original.
 */
export async function applyAnalyzedDuration(
  recordingId: string,
  options: {
    onlyIfNull: boolean;
    applyToTrack: boolean;
    applyToRecording: boolean;
    applyToMediaAsset: boolean;
  }
): Promise<{
  detectedDurationSeconds: number;
  updatedTrack: boolean;
  updatedRecording: boolean;
  updatedMediaAsset: boolean;
  track: TrackDTO;
  recording: RecordingDTO;
  audioAsset: MediaAssetDTO;
}> {
  const catalog = getCatalogService();
  const recording = await catalog.getRecordingById(recordingId);
  if (!recording.audioAssetId) {
    throw new AppError('Esta gravação não possui arquivo de áudio vinculado.', {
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

  const storageRoot = getEnv().storageRootAbsolute;
  const realPath = await resolveExistingAudioRealPath(storageRoot, asset.relativePath);
  const extracted = await extractAudioMetadataFromFile(realPath);

  if (extracted.durationSeconds === null) {
    throw new AppError('Não foi possível detectar a duração real deste arquivo de áudio.', {
      statusCode: 422,
      code: 'DURATION_NOT_DETECTED',
    });
  }

  const detected = extracted.durationSeconds;
  const track = await catalog.getTrackById(recording.trackId, false);

  let updatedMediaAsset = false;
  let nextAsset = asset;
  if (options.applyToMediaAsset && (!options.onlyIfNull || asset.durationSeconds === null)) {
    const saved = await updateMediaAssetTechnicalMetadata(asset.id, {durationSeconds: detected});
    if (saved) {
      nextAsset = saved;
      updatedMediaAsset = true;
    }
  }

  let updatedRecording = false;
  let nextRecording = recording;
  if (options.applyToRecording && (!options.onlyIfNull || recording.durationSeconds === null)) {
    nextRecording = await catalog.updateRecording(recording.id, {durationSeconds: detected});
    updatedRecording = true;
  }

  let updatedTrack = false;
  let nextTrack = track;
  if (options.applyToTrack && (!options.onlyIfNull || track.durationSeconds === null)) {
    nextTrack = await catalog.updateTrack(track.id, {durationSeconds: detected});
    updatedTrack = true;
  }

  return {
    detectedDurationSeconds: detected,
    updatedTrack,
    updatedRecording,
    updatedMediaAsset,
    track: nextTrack,
    recording: nextRecording,
    audioAsset: nextAsset,
  };
}

/**
 * Extrai a capa incorporada (APIC/ID3) do arquivo de áudio já armazenado,
 * salva na pasta imagens/projetos/<slug>/ e opcionalmente vincula ao Release informado.
 * Nunca modifica o arquivo de áudio original nem sobrescreve Track.coverAssetId.
 */
export async function extractCoverFromRecordingAudio(
  recordingId: string,
  options: {releaseId?: string; overwrite?: boolean} = {}
): Promise<{
  coverAsset: MediaAssetDTO & {publicUrl: string | null};
  release: ReleaseDTO | null;
}> {
  const catalog = getCatalogService();
  const recording = await catalog.getRecordingById(recordingId);
  if (!recording.audioAssetId) {
    throw new AppError('Esta gravação não possui arquivo de áudio vinculado.', {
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

  const track = await catalog.getTrackById(recording.trackId, false);
  const projectSlug = track.project?.slug;
  if (!projectSlug) {
    throw new AppError('Projeto musical não encontrado para salvar a capa.', {
      statusCode: 404,
      code: 'PROJECT_NOT_FOUND',
    });
  }

  let targetRelease: ReleaseDTO | null = null;
  if (options.releaseId) {
    targetRelease = await catalog.getReleaseById(options.releaseId);
    if (targetRelease.projectId !== track.projectId) {
      throw new AppError('O lançamento selecionado pertence a outro projeto musical.', {
        statusCode: 400,
        code: 'RELEASE_PROJECT_MISMATCH',
      });
    }
  }

  const storageRoot = getEnv().storageRootAbsolute;
  const realPath = await resolveExistingAudioRealPath(storageRoot, asset.relativePath);
  const extracted = await extractAudioMetadataFromFile(realPath);

  if (!extracted.embeddedCover) {
    throw new AppError(
      extracted.embeddedCoverIssue ??
        'Este arquivo de áudio não possui imagem de capa incorporada (APIC/ID3).',
      {statusCode: 404, code: 'NO_EMBEDDED_COVER'}
    );
  }

  const baseName = targetRelease ? `capa-${targetRelease.title}` : `capa-${track.title}`;
  const overwrite = Boolean(options.overwrite);
  const fileName = await resolveUniqueImageFileName(
    projectSlug,
    baseName,
    extracted.embeddedCover.extension,
    overwrite
  );

  const storage = getStorageProvider();
  const stored = await storage.save({
    destination: {category: 'imagens', imageScope: 'projetos', projectSlug},
    originalName: fileName,
    content: extracted.embeddedCover.data,
    mimeType: extracted.embeddedCover.mimeType,
    visibility: 'PUBLIC',
    overwrite,
  });

  try {
    const coverAsset = await upsertMediaAssetMetadata({
      originalName: fileName,
      storedFileName: stored.storedFileName,
      category: 'imagens',
      projectId: track.projectId,
      relativePath: stored.relativePath,
      extension: stored.extension,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      width: extracted.embeddedCover.width,
      height: extracted.embeddedCover.height,
      visibility: 'PUBLIC',
    });

    let updatedRelease: ReleaseDTO | null = null;
    if (targetRelease) {
      updatedRelease = await catalog.updateRelease(targetRelease.id, {
        coverAssetId: coverAsset.id,
      });
    }

    return {
      coverAsset: {
        ...coverAsset,
        publicUrl: resolvePublicAssetUrl(coverAsset.relativePath, coverAsset.visibility),
      },
      release: updatedRelease,
    };
  } catch (error) {
    if (!overwrite) {
      await storage.delete(stored.relativePath).catch(() => undefined);
    }
    throw error;
  }
}

/**
 * Faz upload manual de capa diretamente para um Release existente.
 */
export async function saveReleaseCoverBuffer(
  releaseId: string,
  buffer: Buffer,
  originalName: string,
  options: {overwrite?: boolean} = {}
): Promise<{
  coverAsset: MediaAssetDTO & {publicUrl: string | null};
  release: ReleaseDTO;
}> {
  const catalog = getCatalogService();
  const release = await catalog.getReleaseById(releaseId);
  const projectSlug = release.project?.slug;
  if (!projectSlug) {
    throw new AppError('Projeto musical não encontrado para o lançamento.', {
      statusCode: 404,
      code: 'PROJECT_NOT_FOUND',
    });
  }

  const info = validateCoverImageBuffer(buffer, MAX_COVER_SIZE_BYTES);
  const safeOriginalName = sanitizeStorageFileName(originalName);
  const overwrite = Boolean(options.overwrite);
  const targetFileName = await resolveUniqueImageFileName(
    projectSlug,
    safeOriginalName,
    info.extension,
    overwrite
  );

  const storage = getStorageProvider();
  const stored = await storage.save({
    destination: {category: 'imagens', imageScope: 'projetos', projectSlug},
    originalName: targetFileName,
    content: buffer,
    mimeType: info.mimeType,
    visibility: 'PUBLIC',
    overwrite,
  });

  try {
    const coverAsset = await upsertMediaAssetMetadata({
      originalName: safeOriginalName,
      storedFileName: stored.storedFileName,
      category: 'imagens',
      projectId: release.projectId,
      relativePath: stored.relativePath,
      extension: stored.extension,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      width: info.width,
      height: info.height,
      visibility: 'PUBLIC',
    });

    const updatedRelease = await catalog.updateRelease(release.id, {
      coverAssetId: coverAsset.id,
    });

    return {
      coverAsset: {
        ...coverAsset,
        publicUrl: resolvePublicAssetUrl(coverAsset.relativePath, coverAsset.visibility),
      },
      release: updatedRelease,
    };
  } catch (error) {
    if (!overwrite) {
      await storage.delete(stored.relativePath).catch(() => undefined);
    }
    throw error;
  }
}

export interface TrackAudioVisibilityItem {
  recordingId: string;
  recordingTitle: string;
  audioAssetId: string;
  originalName: string;
  relativePath: string;
  currentVisibility: MediaVisibility;
  expectedVisibility: MediaVisibility;
  expectedDirectory: string;
  aligned: boolean;
}

export interface TrackAudioVisibilityStatus {
  trackId: string;
  accessLevel: 'PUBLIC' | 'DJ_ONLY' | 'RESTRICTED';
  allowLocalPlayback: boolean;
  expectedVisibility: MediaVisibility;
  expectedCategory: StorageCategory;
  expectedDirectory: string;
  hasMismatch: boolean;
  items: TrackAudioVisibilityItem[];
}

/**
 * Compara a visibilidade e pasta física dos arquivos de áudio vinculados às
 * gravações de uma música com as permissões atuais da Track.
 * Nunca move arquivos automaticamente — serve apenas como diagnóstico explícito.
 */
export async function getTrackAudioVisibilityStatus(
  trackId: string
): Promise<TrackAudioVisibilityStatus> {
  const catalog = getCatalogService();
  const track = await catalog.getTrackById(trackId, false);
  let projectSlug = track.project?.slug ?? null;
  if (!projectSlug) {
    const projects = await catalog.listProjects();
    projectSlug = projects.find((p) => p.id === track.projectId)?.slug ?? null;
  }

  const target = resolveRecordingAudioDestination({
    accessLevel: track.accessLevel,
    allowLocalPlayback: track.allowLocalPlayback,
    projectSlug,
  });
  const expectedDirectory = resolveRelativeDirectory(target.destination);

  const items: TrackAudioVisibilityItem[] = [];
  for (const recording of track.recordings) {
    if (!recording.audioAssetId) continue;
    const asset = await getMediaAssetById(recording.audioAssetId);
    if (!asset) continue;
    const aligned =
      asset.visibility === target.visibility &&
      asset.relativePath.startsWith(`${expectedDirectory}/`);
    items.push({
      recordingId: recording.id,
      recordingTitle: recording.title,
      audioAssetId: asset.id,
      originalName: asset.originalName,
      relativePath: asset.relativePath,
      currentVisibility: asset.visibility,
      expectedVisibility: target.visibility,
      expectedDirectory,
      aligned,
    });
  }

  return {
    trackId: track.id,
    accessLevel: track.accessLevel,
    allowLocalPlayback: track.allowLocalPlayback,
    expectedVisibility: target.visibility,
    expectedCategory: target.destination.category,
    expectedDirectory,
    hasMismatch: items.some((i) => !i.aligned),
    items,
  };
}

/**
 * Ação explícita e segura para mover/reclassificar arquivos de áudio de uma música
 * para a pasta e visibilidade correspondentes às permissões atuais da Track.
 * Verifica integridade por tamanho antes de atualizar o banco e só apaga o arquivo
 * antigo se nenhuma outra gravação o referenciar.
 */
export async function reclassifyTrackAudioVisibility(trackId: string): Promise<{
  movedCount: number;
  status: TrackAudioVisibilityStatus;
}> {
  const catalog = getCatalogService();
  const track = await catalog.getTrackById(trackId, false);
  let projectSlug = track.project?.slug ?? null;
  if (!projectSlug) {
    const projects = await catalog.listProjects();
    projectSlug = projects.find((p) => p.id === track.projectId)?.slug ?? null;
  }

  const target = resolveRecordingAudioDestination({
    accessLevel: track.accessLevel,
    allowLocalPlayback: track.allowLocalPlayback,
    projectSlug,
  });
  const expectedDirectory = resolveRelativeDirectory(target.destination);
  const storageRoot = getEnv().storageRootAbsolute;
  const storage = getStorageProvider();

  let movedCount = 0;

  for (const recording of track.recordings) {
    if (!recording.audioAssetId) continue;
    const asset = await getMediaAssetById(recording.audioAssetId);
    if (!asset) continue;

    const alreadyAligned =
      asset.visibility === target.visibility &&
      asset.relativePath.startsWith(`${expectedDirectory}/`);
    if (alreadyAligned) continue;

    const sourceReal = await resolveExistingAudioRealPath(storageRoot, asset.relativePath);
    const sourceStat = await fsp.stat(sourceReal);

    const oldRelativePath = asset.relativePath;
    const readStream = fs.createReadStream(sourceReal);
    const saved = await storage.save({
      destination: target.destination,
      originalName: asset.originalName,
      content: readStream,
      mimeType: asset.mimeType,
      visibility: target.visibility,
      overwrite: true,
    });

    // Verifica integridade (tamanho em bytes) antes de alterar o registro no banco.
    if (saved.sizeBytes !== sourceStat.size) {
      if (saved.relativePath !== oldRelativePath) {
        await storage.delete(saved.relativePath).catch(() => undefined);
      }
      throw new AppError(
        `Falha ao verificar integridade do arquivo "${asset.originalName}" após a movimentação.`,
        {statusCode: 500, code: 'AUDIO_RECLASSIFY_INTEGRITY_ERROR'}
      );
    }

    const djSub = target.djSubcategory
      ? (target.djSubcategory.toUpperCase() as
          | 'STEMS'
          | 'INSTRUMENTAIS'
          | 'VOCAIS'
          | 'REMIXES'
          | 'PROMOCIONAIS')
      : null;

    if (!isUsingMemoryMediaRegistryForTests()) {
      const prisma = getPrismaClient();
      // Se outra gravação também usar o mesmo MediaAsset, criamos um novo registro para não
      // afetar a outra gravação; caso contrário atualizamos o registro existente.
      const refCount = await prisma.recording.count({
        where: {audioAssetId: asset.id, id: {not: recording.id}},
      });
      if (refCount > 0) {
        const createdAsset = await prisma.mediaAsset.upsert({
          where: {relativePath: saved.relativePath},
          create: {
            originalName: asset.originalName,
            storedFileName: saved.storedFileName,
            category: PRISMA_CATEGORY_MAP[saved.category],
            djSubcategory: djSub,
            projectId: track.projectId,
            relativePath: saved.relativePath,
            extension: saved.extension,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
            durationSeconds: asset.durationSeconds,
            visibility: target.visibility,
          },
          update: {
            originalName: asset.originalName,
            storedFileName: saved.storedFileName,
            category: PRISMA_CATEGORY_MAP[saved.category],
            djSubcategory: djSub,
            projectId: track.projectId,
            extension: saved.extension,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
            durationSeconds: asset.durationSeconds,
            visibility: target.visibility,
          },
        });
        await prisma.recording.update({
          where: {id: recording.id},
          data: {audioAssetId: createdAsset.id},
        });
      } else {
        await prisma.mediaAsset.update({
          where: {id: asset.id},
          data: {
            storedFileName: saved.storedFileName,
            category: PRISMA_CATEGORY_MAP[saved.category],
            djSubcategory: djSub,
            projectId: track.projectId,
            relativePath: saved.relativePath,
            visibility: target.visibility,
          },
        });
        if (saved.relativePath !== oldRelativePath) {
          await storage.delete(oldRelativePath).catch(() => undefined);
        }
      }
    } else {
      const allRecordings = await catalog.listRecordings();
      const sharedWithOther = allRecordings.some(
        (r) => r.id !== recording.id && r.audioAssetId === asset.id
      );
      const updatedAsset = await upsertMediaAssetMetadata({
        originalName: asset.originalName,
        storedFileName: saved.storedFileName,
        category: saved.category,
        djSubcategory: target.djSubcategory ?? null,
        projectId: track.projectId,
        relativePath: saved.relativePath,
        extension: saved.extension,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        durationSeconds: asset.durationSeconds,
        visibility: target.visibility,
      });
      await catalog.updateRecording(recording.id, {audioAssetId: updatedAsset.id});
      if (!sharedWithOther && saved.relativePath !== oldRelativePath) {
        await storage.delete(oldRelativePath).catch(() => undefined);
      }
    }

    movedCount += 1;
  }

  const status = await getTrackAudioVisibilityStatus(trackId);
  return {movedCount, status};
}
