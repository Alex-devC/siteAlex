import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {AppError} from '../middlewares/errorHandler.js';
import {assertContainedRealPath, resolveSafeStoragePath} from '../storage/storagePaths.js';
import type {ExtractedAudioMetadata} from './audioMetadata.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAGING_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas

export interface StagedAudioRecord {
  id: string;
  kind: 'audio';
  originalName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  storedFileName: string; // Nome dentro de storage/temp/
  metadata: Omit<ExtractedAudioMetadata, 'embeddedCover'>;
  embeddedCoverStagingId: string | null;
  createdAt: string;
}

export interface StagedCoverRecord {
  id: string;
  kind: 'cover';
  source: 'embedded' | 'upload';
  originalName: string;
  extension: '.jpg' | '.png' | '.webp';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  width: number | null;
  height: number | null;
  storedFileName: string; // Nome dentro de storage/temp/
  createdAt: string;
}

export type StagedEntry = StagedAudioRecord | StagedCoverRecord;

function getStagingDir(storageRootAbsolute: string): string {
  return resolveSafeStoragePath(storageRootAbsolute, 'temp');
}

function assertValidStagingId(id: string): string {
  const trimmed = id.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new AppError('Identificador de arquivo temporário inválido.', {
      statusCode: 400,
      code: 'INVALID_STAGING_ID',
    });
  }
  return trimmed.toLowerCase();
}

function getMetaFilePath(storageRootAbsolute: string, id: string): string {
  const safeId = assertValidStagingId(id);
  const stagingDir = getStagingDir(storageRootAbsolute);
  return resolveSafeStoragePath(stagingDir, `.staging-${safeId}.json`);
}

function getDataFilePath(storageRootAbsolute: string, storedFileName: string): string {
  const base = path.basename(storedFileName);
  if (!base || base !== storedFileName || base.includes('..') || !base.startsWith('.staged-')) {
    throw new AppError('Caminho temporário inválido.', {
      statusCode: 400,
      code: 'INVALID_STAGING_PATH',
    });
  }
  const stagingDir = getStagingDir(storageRootAbsolute);
  return resolveSafeStoragePath(stagingDir, base);
}

/**
 * Remove arquivos temporários de staging expirados (mais antigos que STAGING_TTL_MS).
 * Nunca lança erro para não bloquear operações principais.
 */
export async function cleanupExpiredStagingFiles(storageRootAbsolute: string): Promise<void> {
  const stagingDir = getStagingDir(storageRootAbsolute);
  let entries: string[];
  try {
    entries = await fsp.readdir(stagingDir);
  } catch {
    return;
  }

  const now = Date.now();
  await Promise.all(
    entries.map(async (name) => {
      if (!name.startsWith('.staging-') && !name.startsWith('.staged-')) return;
      const fullPath = path.join(stagingDir, name);
      try {
        const stats = await fsp.stat(fullPath);
        if (now - stats.mtimeMs > STAGING_TTL_MS) {
          await fsp.rm(fullPath, {force: true});
        }
      } catch {
        // Ignora erro individual de limpeza
      }
    })
  );
}

export async function createStagedAudioFile(params: {
  storageRootAbsolute: string;
  originalName: string;
  extension: string;
  mimeType: string;
  content: Readable | Buffer;
}): Promise<{id: string; absolutePath: string; storedFileName: string; sizeBytes: number}> {
  const stagingDir = getStagingDir(params.storageRootAbsolute);
  await fsp.mkdir(stagingDir, {recursive: true});
  void cleanupExpiredStagingFiles(params.storageRootAbsolute);

  const id = crypto.randomUUID().toLowerCase();
  const safeExt = params.extension.startsWith('.') ? params.extension.toLowerCase() : `.${params.extension.toLowerCase()}`;
  const storedFileName = `.staged-audio-${id}${safeExt}`;
  const absolutePath = getDataFilePath(params.storageRootAbsolute, storedFileName);

  try {
    if (Buffer.isBuffer(params.content)) {
      await fsp.writeFile(absolutePath, params.content, {flag: 'wx'});
    } else {
      await pipeline(params.content, fs.createWriteStream(absolutePath, {flags: 'wx'}));
    }
    const stats = await fsp.stat(absolutePath);
    return {id, absolutePath, storedFileName, sizeBytes: stats.size};
  } catch (error) {
    await fsp.rm(absolutePath, {force: true}).catch(() => undefined);
    throw error;
  }
}

export async function saveStagedAudioRecord(
  storageRootAbsolute: string,
  record: StagedAudioRecord
): Promise<void> {
  const metaPath = getMetaFilePath(storageRootAbsolute, record.id);
  await fsp.writeFile(metaPath, JSON.stringify(record), 'utf8');
}

export async function createStagedCover(params: {
  storageRootAbsolute: string;
  source: 'embedded' | 'upload';
  originalName: string;
  extension: '.jpg' | '.png' | '.webp';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number | null;
  height: number | null;
  data: Buffer;
}): Promise<StagedCoverRecord> {
  const stagingDir = getStagingDir(params.storageRootAbsolute);
  await fsp.mkdir(stagingDir, {recursive: true});
  void cleanupExpiredStagingFiles(params.storageRootAbsolute);

  const id = crypto.randomUUID().toLowerCase();
  const storedFileName = `.staged-cover-${id}${params.extension}`;
  const absolutePath = getDataFilePath(params.storageRootAbsolute, storedFileName);
  const record: StagedCoverRecord = {
    id,
    kind: 'cover',
    source: params.source,
    originalName: params.originalName,
    extension: params.extension,
    mimeType: params.mimeType,
    sizeBytes: params.data.length,
    width: params.width,
    height: params.height,
    storedFileName,
    createdAt: new Date().toISOString(),
  };

  try {
    await fsp.writeFile(absolutePath, params.data, {flag: 'wx'});
    const metaPath = getMetaFilePath(params.storageRootAbsolute, id);
    await fsp.writeFile(metaPath, JSON.stringify(record), 'utf8');
    return record;
  } catch (error) {
    await fsp.rm(absolutePath, {force: true}).catch(() => undefined);
    throw error;
  }
}

export async function readStagedEntry(
  storageRootAbsolute: string,
  id: string
): Promise<StagedEntry | null> {
  const metaPath = getMetaFilePath(storageRootAbsolute, id);
  try {
    const realMeta = await assertContainedRealPath(storageRootAbsolute, metaPath);
    const raw = await fsp.readFile(realMeta, 'utf8');
    return JSON.parse(raw) as StagedEntry;
  } catch {
    return null;
  }
}

export async function getStagedAudioRecord(
  storageRootAbsolute: string,
  id: string
): Promise<{record: StagedAudioRecord; absolutePath: string} | null> {
  const entry = await readStagedEntry(storageRootAbsolute, id);
  if (!entry || entry.kind !== 'audio') return null;
  const absolutePath = getDataFilePath(storageRootAbsolute, entry.storedFileName);
  try {
    const realPath = await assertContainedRealPath(storageRootAbsolute, absolutePath);
    return {record: entry, absolutePath: realPath};
  } catch {
    return null;
  }
}

export async function getStagedCoverRecord(
  storageRootAbsolute: string,
  id: string
): Promise<{record: StagedCoverRecord; absolutePath: string} | null> {
  const entry = await readStagedEntry(storageRootAbsolute, id);
  if (!entry || entry.kind !== 'cover') return null;
  const absolutePath = getDataFilePath(storageRootAbsolute, entry.storedFileName);
  try {
    const realPath = await assertContainedRealPath(storageRootAbsolute, absolutePath);
    return {record: entry, absolutePath: realPath};
  } catch {
    return null;
  }
}

export async function removeStagedEntry(
  storageRootAbsolute: string,
  id: string,
  cascadeEmbeddedCover = true
): Promise<void> {
  const entry = await readStagedEntry(storageRootAbsolute, id).catch(() => null);
  if (entry) {
    if (entry.kind === 'audio' && cascadeEmbeddedCover && entry.embeddedCoverStagingId) {
      await removeStagedEntry(storageRootAbsolute, entry.embeddedCoverStagingId, false).catch(
        () => undefined
      );
    }
    const dataPath = getDataFilePath(storageRootAbsolute, entry.storedFileName);
    await fsp.rm(dataPath, {force: true}).catch(() => undefined);
  }
  try {
    const metaPath = getMetaFilePath(storageRootAbsolute, id);
    await fsp.rm(metaPath, {force: true});
  } catch {
    // Ignora se ID inválido
  }
}

export async function removeRawTempFile(absolutePath: string): Promise<void> {
  await fsp.rm(absolutePath, {force: true}).catch(() => undefined);
}
