import crypto from 'node:crypto';
import type {MediaCategory as PrismaMediaCategory} from '@prisma/client';
import {getEnv, requireDatabaseUrl} from '../config/env.js';
import {getPrismaClient} from '../db/prisma.js';
import type {DjStorageSubcategory, MediaVisibility, StorageCategory} from '../storage/storagePaths.js';

/**
 * Metadados seguros de mídia expostos pela API (nunca inclui caminho absoluto no servidor).
 */
export interface MediaAssetDTO {
  id: string;
  originalName: string;
  storedFileName: string;
  category: StorageCategory;
  djSubcategory: DjStorageSubcategory | null;
  projectId: string | null;
  relativePath: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  visibility: MediaVisibility;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertMediaAssetInput {
  originalName: string;
  storedFileName: string;
  category: StorageCategory;
  djSubcategory?: DjStorageSubcategory | null;
  projectId?: string | null;
  relativePath: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  visibility: MediaVisibility;
}

const PRISMA_CATEGORY_MAP: Record<StorageCategory, PrismaMediaCategory> = {
  imagens: 'IMAGENS',
  fotos: 'FOTOS',
  musicas: 'MUSICAS',
  previews: 'PREVIEWS',
  'dj-network': 'DJ_NETWORK',
  documentos: 'DOCUMENTOS',
  outros: 'OUTROS',
};

const STORAGE_CATEGORY_MAP: Record<PrismaMediaCategory, StorageCategory> = {
  IMAGENS: 'imagens',
  FOTOS: 'fotos',
  MUSICAS: 'musicas',
  PREVIEWS: 'previews',
  DJ_NETWORK: 'dj-network',
  DOCUMENTOS: 'documentos',
  OUTROS: 'outros',
};

let useMemoryRegistryForTests = false;
const memoryAssetsById = new Map<string, MediaAssetDTO>();
const memoryAssetsByPath = new Map<string, string>();

function assertDatabaseOrTestMemory(): boolean {
  if (useMemoryRegistryForTests && process.env.NODE_ENV === 'test') {
    return true;
  }
  requireDatabaseUrl(getEnv());
  return false;
}

function mapPrismaMediaAsset(record: {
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
  visibility: MediaVisibility;
  createdAt: Date;
  updatedAt: Date;
}): MediaAssetDTO {
  return {
    id: record.id,
    originalName: record.originalName,
    storedFileName: record.storedFileName,
    category: STORAGE_CATEGORY_MAP[record.category],
    djSubcategory: record.djSubcategory
      ? (record.djSubcategory.toLowerCase() as DjStorageSubcategory)
      : null,
    projectId: record.projectId,
    relativePath: record.relativePath,
    extension: record.extension,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    visibility: record.visibility,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function upsertMediaAssetMetadata(
  input: UpsertMediaAssetInput
): Promise<MediaAssetDTO> {
  if (!assertDatabaseOrTestMemory()) {
    const prisma = getPrismaClient();
    const djSub = input.djSubcategory
      ? (input.djSubcategory.toUpperCase() as
          | 'STEMS'
          | 'INSTRUMENTAIS'
          | 'VOCAIS'
          | 'REMIXES'
          | 'PROMOCIONAIS')
      : null;

    const saved = await prisma.mediaAsset.upsert({
      where: {relativePath: input.relativePath},
      create: {
        originalName: input.originalName,
        storedFileName: input.storedFileName,
        category: PRISMA_CATEGORY_MAP[input.category],
        djSubcategory: djSub,
        projectId: input.projectId ?? null,
        relativePath: input.relativePath,
        extension: input.extension,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        visibility: input.visibility,
      },
      update: {
        originalName: input.originalName,
        storedFileName: input.storedFileName,
        category: PRISMA_CATEGORY_MAP[input.category],
        djSubcategory: djSub,
        projectId: input.projectId ?? null,
        extension: input.extension,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        visibility: input.visibility,
      },
    });
    return mapPrismaMediaAsset(saved);
  }

  const now = new Date().toISOString();
  const existingId = memoryAssetsByPath.get(input.relativePath);
  const existing = existingId ? memoryAssetsById.get(existingId) : undefined;

  const dto: MediaAssetDTO = {
    id: existing?.id ?? `media_${crypto.randomUUID().slice(0, 12)}`,
    originalName: input.originalName,
    storedFileName: input.storedFileName,
    category: input.category,
    djSubcategory: input.djSubcategory ?? null,
    projectId: input.projectId ?? null,
    relativePath: input.relativePath,
    extension: input.extension,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    visibility: input.visibility,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  memoryAssetsById.set(dto.id, dto);
  memoryAssetsByPath.set(dto.relativePath, dto.id);
  return dto;
}

export async function getMediaAssetById(id: string): Promise<MediaAssetDTO | null> {
  if (!assertDatabaseOrTestMemory()) {
    const prisma = getPrismaClient();
    const record = await prisma.mediaAsset.findUnique({where: {id}});
    return record ? mapPrismaMediaAsset(record) : null;
  }
  return memoryAssetsById.get(id) ?? null;
}

export async function getMediaAssetByRelativePath(
  relativePath: string
): Promise<MediaAssetDTO | null> {
  if (!assertDatabaseOrTestMemory()) {
    const prisma = getPrismaClient();
    const record = await prisma.mediaAsset.findUnique({where: {relativePath}});
    return record ? mapPrismaMediaAsset(record) : null;
  }
  const id = memoryAssetsByPath.get(relativePath);
  return id ? (memoryAssetsById.get(id) ?? null) : null;
}

export async function deleteMediaAssetMetadata(id: string): Promise<MediaAssetDTO | null> {
  if (!assertDatabaseOrTestMemory()) {
    const prisma = getPrismaClient();
    const existing = await prisma.mediaAsset.findUnique({where: {id}});
    if (!existing) return null;
    await prisma.mediaAsset.delete({where: {id}});
    return mapPrismaMediaAsset(existing);
  }
  const existing = memoryAssetsById.get(id) ?? null;
  if (existing) {
    memoryAssetsById.delete(id);
    memoryAssetsByPath.delete(existing.relativePath);
  }
  return existing;
}

export function isUsingMemoryMediaRegistryForTests(): boolean {
  return useMemoryRegistryForTests && process.env.NODE_ENV === 'test';
}

export function setMemoryMediaRegistryForTests(enabled: boolean): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setMemoryMediaRegistryForTests() só pode ser usado com NODE_ENV=test.');
  }
  useMemoryRegistryForTests = enabled;
  memoryAssetsById.clear();
  memoryAssetsByPath.clear();
}

export function resetMediaAssetRegistryForTests(): void {
  memoryAssetsById.clear();
  memoryAssetsByPath.clear();
  useMemoryRegistryForTests = false;
}
