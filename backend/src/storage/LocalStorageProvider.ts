import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {AppError} from '../middlewares/errorHandler.js';
import type {
  ExistingFileInfo,
  MoveFileInput,
  SaveFileInput,
  StorageProvider,
  StoredFileMetadata,
} from './StorageProvider.js';
import {
  assertContainedRealPath,
  assertVisibilityAllowedForDestination,
  detectMimeTypeFromExtension,
  getRequiredVisibilityZone,
  isExtensionAllowed,
  isPublicRelativePath,
  normalizeRelativeStoragePath,
  resolveRelativeDirectory,
  resolveSafeStoragePath,
  sanitizeStorageFileName,
} from './storagePaths.js';

const BASE_DIRECTORIES = [
  'imagens/coletivo',
  'imagens/projetos/endyx',
  'imagens/projetos/orvixi',
  'imagens/projetos/grito-220',
  'imagens/projetos/luninho-kids',
  'imagens/geral',
  'fotos/endyx',
  'fotos/orvixi',
  'fotos/grito-220',
  'fotos/luninho-kids',
  'musicas/endyx',
  'musicas/orvixi',
  'musicas/grito-220',
  'musicas/luninho-kids',
  'previews/endyx',
  'previews/orvixi',
  'previews/grito-220',
  'previews/luninho-kids',
  'dj-network/stems',
  'dj-network/instrumentais',
  'dj-network/vocais',
  'dj-network/remixes',
  'dj-network/promocionais',
  'documentos',
  'outros',
  'temp',
] as const;

export class LocalStorageProvider implements StorageProvider {
  private readonly rootAbsolute: string;
  private readonly targetLocks = new Map<string, Promise<void>>();

  constructor(storageRootAbsolute: string) {
    this.rootAbsolute = path.resolve(storageRootAbsolute);
  }

  public getRootAbsolute(): string {
    return this.rootAbsolute;
  }

  /**
   * Serializa operações concorrentes sobre o mesmo caminho de destino dentro do processo.
   * Combinado com fsp.link() atômico (que falha com EEXIST), garante ausência de sobrescrita
   * silenciosa mesmo sob uploads simultâneos (intra ou inter-processo).
   */
  private async withTargetLock<T>(lockKey: string, task: () => Promise<T>): Promise<T> {
    const previous = this.targetLocks.get(lockKey) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => gate);
    this.targetLocks.set(lockKey, chained);

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.targetLocks.get(lockKey) === chained) {
        this.targetLocks.delete(lockKey);
      }
    }
  }

  public async ensureStructure(): Promise<void> {
    await Promise.all(
      BASE_DIRECTORIES.map((dir) =>
        fsp.mkdir(resolveSafeStoragePath(this.rootAbsolute, dir), {recursive: true})
      )
    );
  }

  public async exists(relativePath: string): Promise<boolean> {
    const info = await this.getFileInfo(relativePath);
    return info !== null;
  }

  public async getFileInfo(rawRelativePath: string): Promise<ExistingFileInfo | null> {
    let normalized: string;
    try {
      normalized = normalizeRelativeStoragePath(rawRelativePath);
    } catch {
      return null;
    }

    const absolutePath = resolveSafeStoragePath(this.rootAbsolute, normalized);
    try {
      const realPath = await assertContainedRealPath(this.rootAbsolute, absolutePath);
      const stats = await fsp.stat(realPath);
      if (!stats.isFile()) {
        return null;
      }

      const storedFileName = path.posix.basename(normalized);
      return {
        relativePath: normalized,
        storedFileName,
        extension: path.extname(storedFileName).toLowerCase(),
        mimeType: detectMimeTypeFromExtension(storedFileName),
        sizeBytes: stats.size,
        requiredZone: getRequiredVisibilityZone(normalized),
      };
    } catch {
      return null;
    }
  }

  public async save(input: SaveFileInput): Promise<StoredFileMetadata> {
    assertVisibilityAllowedForDestination(input.destination, input.visibility);

    const storedFileName = sanitizeStorageFileName(input.originalName);

    if (!isExtensionAllowed(input.destination.category, storedFileName)) {
      throw new AppError(
        `Extensão não permitida para a categoria "${input.destination.category}".`,
        {statusCode: 400, code: 'UNSUPPORTED_FILE_EXTENSION'}
      );
    }

    const relativeDir = resolveRelativeDirectory(input.destination);
    const relativePath = path.posix.join(relativeDir, storedFileName);
    const absoluteDir = resolveSafeStoragePath(this.rootAbsolute, relativeDir);
    const absoluteTarget = resolveSafeStoragePath(this.rootAbsolute, relativePath);

    return this.withTargetLock(relativePath, async () => {
      await fsp.mkdir(absoluteDir, {recursive: true});

      const tempDir = resolveSafeStoragePath(this.rootAbsolute, 'temp');
      await fsp.mkdir(tempDir, {recursive: true});
      const tempFilePath = path.join(tempDir, `.upload-${crypto.randomUUID()}.tmp`);

      try {
        if (Buffer.isBuffer(input.content)) {
          await fsp.writeFile(tempFilePath, input.content, {flag: 'wx'});
        } else {
          await pipeline(input.content, fs.createWriteStream(tempFilePath, {flags: 'wx'}));
        }

        const stats = await fsp.stat(tempFilePath);

        if (input.overwrite) {
          await fsp.rename(tempFilePath, absoluteTarget);
        } else {
          try {
            // Operação atômica no filesystem: falha com EEXIST se já existir arquivo com mesmo nome.
            await fsp.link(tempFilePath, absoluteTarget);
            await fsp.rm(tempFilePath, {force: true});
          } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (code === 'EEXIST') {
              throw new AppError(
                `Já existe um arquivo chamado "${storedFileName}" em "${relativeDir}". Confirme substituição ou informe outro nome.`,
                {
                  statusCode: 409,
                  code: 'FILE_NAME_CONFLICT',
                  details: {relativePath, storedFileName},
                }
              );
            }
            throw error;
          }
        }

        return {
          originalName: input.originalName.trim(),
          storedFileName,
          category: input.destination.category,
          relativePath,
          extension: path.extname(storedFileName).toLowerCase(),
          mimeType: input.mimeType || detectMimeTypeFromExtension(storedFileName),
          sizeBytes: stats.size,
          visibility: input.visibility,
        };
      } catch (error) {
        await fsp.rm(tempFilePath, {force: true}).catch(() => undefined);
        throw error;
      }
    });
  }

  public async openReadStream(rawRelativePath: string): Promise<Readable> {
    const normalized = normalizeRelativeStoragePath(rawRelativePath);
    if (normalized.startsWith('temp/')) {
      throw new AppError('Acesso direto à pasta temporária não é permitido.', {
        statusCode: 403,
        code: 'FORBIDDEN_STORAGE_ZONE',
      });
    }

    const absolutePath = resolveSafeStoragePath(this.rootAbsolute, normalized);
    let realPath: string;
    try {
      realPath = await assertContainedRealPath(this.rootAbsolute, absolutePath);
    } catch {
      throw new AppError('Arquivo não encontrado no armazenamento.', {
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }

    const stats = await fsp.stat(realPath);
    if (!stats.isFile()) {
      throw new AppError('Arquivo não encontrado no armazenamento.', {
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }

    return fs.createReadStream(realPath);
  }

  /**
   * Stream restrito exclusivamente às categorias públicas (imagens/, fotos/, previews/, musicas/).
   * Bloqueia dj-network/, documentos/, outros/, temp/, dotfiles e qualquer fuga por symlink.
   */
  public async openPublicReadStream(rawRelativePath: string): Promise<Readable> {
    if (!isPublicRelativePath(rawRelativePath)) {
      throw new AppError('Acesso negado: este arquivo não pertence a uma zona pública.', {
        statusCode: 403,
        code: 'FORBIDDEN_STORAGE_ZONE',
      });
    }
    return this.openReadStream(rawRelativePath);
  }

  public async move(
    input: MoveFileInput
  ): Promise<{relativePath: string; storedFileName: string}> {
    const normalizedSource = normalizeRelativeStoragePath(input.currentRelativePath);
    if (normalizedSource.startsWith('temp/')) {
      throw new AppError('Movimentação direta a partir de temp/ não é permitida.', {
        statusCode: 403,
        code: 'FORBIDDEN_STORAGE_ZONE',
      });
    }

    const sourceZone = getRequiredVisibilityZone(normalizedSource);
    const targetName = sanitizeStorageFileName(
      input.targetFileName ?? path.posix.basename(normalizedSource)
    );
    const targetDir = resolveRelativeDirectory(input.destination);
    const targetRelativePath = path.posix.join(targetDir, targetName);
    const targetZone = getRequiredVisibilityZone(targetRelativePath);

    if (sourceZone !== 'PUBLIC' && targetZone === 'PUBLIC') {
      throw new AppError(
        'Não é permitido mover arquivos privados (DJ Network/Administrativo) diretamente para uma pasta pública.',
        {statusCode: 403, code: 'FORBIDDEN_VISIBILITY_DOWNGRADE'}
      );
    }

    const sourceAbsolute = resolveSafeStoragePath(this.rootAbsolute, normalizedSource);
    const targetAbsoluteDir = resolveSafeStoragePath(this.rootAbsolute, targetDir);
    const targetAbsolute = resolveSafeStoragePath(this.rootAbsolute, targetRelativePath);

    return this.withTargetLock(targetRelativePath, async () => {
      try {
        await assertContainedRealPath(this.rootAbsolute, sourceAbsolute);
      } catch {
        throw new AppError('Arquivo de origem não encontrado.', {
          statusCode: 404,
          code: 'FILE_NOT_FOUND',
        });
      }

      await fsp.mkdir(targetAbsoluteDir, {recursive: true});

      if (targetAbsolute === sourceAbsolute) {
        return {relativePath: targetRelativePath, storedFileName: targetName};
      }

      if (input.overwrite) {
        await fsp.rename(sourceAbsolute, targetAbsolute);
      } else {
        try {
          await fsp.link(sourceAbsolute, targetAbsolute);
          await fsp.rm(sourceAbsolute, {force: true});
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (code === 'EEXIST') {
            throw new AppError(
              `Já existe um arquivo chamado "${targetName}" no destino "${targetDir}".`,
              {
                statusCode: 409,
                code: 'FILE_NAME_CONFLICT',
                details: {relativePath: targetRelativePath, storedFileName: targetName},
              }
            );
          }
          throw error;
        }
      }

      return {relativePath: targetRelativePath, storedFileName: targetName};
    });
  }

  public async delete(rawRelativePath: string): Promise<void> {
    const normalized = normalizeRelativeStoragePath(rawRelativePath);
    const absolutePath = resolveSafeStoragePath(this.rootAbsolute, normalized);
    try {
      const realPath = await assertContainedRealPath(this.rootAbsolute, absolutePath);
      await fsp.rm(realPath, {force: true});
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        throw error;
      }
    }
  }
}
