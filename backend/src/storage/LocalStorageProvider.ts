import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {AppError} from '../middlewares/errorHandler.js';
import type {
  MoveFileInput,
  SaveFileInput,
  StorageProvider,
  StoredFileMetadata,
} from './StorageProvider.js';
import {
  isExtensionAllowed,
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

  constructor(storageRootAbsolute: string) {
    this.rootAbsolute = path.resolve(storageRootAbsolute);
  }

  public getRootAbsolute(): string {
    return this.rootAbsolute;
  }

  public async ensureStructure(): Promise<void> {
    await Promise.all(
      BASE_DIRECTORIES.map((dir) =>
        fsp.mkdir(resolveSafeStoragePath(this.rootAbsolute, dir), {recursive: true})
      )
    );
  }

  public async exists(relativePath: string): Promise<boolean> {
    try {
      const absolutePath = resolveSafeStoragePath(this.rootAbsolute, relativePath);
      await fsp.access(absolutePath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  public async save(input: SaveFileInput): Promise<StoredFileMetadata> {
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

    await fsp.mkdir(absoluteDir, {recursive: true});

    if (!input.overwrite && (await this.exists(relativePath))) {
      throw new AppError(
        `Já existe um arquivo chamado "${storedFileName}" em "${relativeDir}". Confirme substituição ou informe outro nome.`,
        {
          statusCode: 409,
          code: 'FILE_NAME_CONFLICT',
          details: {relativePath, storedFileName},
        }
      );
    }

    const tempDir = resolveSafeStoragePath(this.rootAbsolute, 'temp');
    await fsp.mkdir(tempDir, {recursive: true});
    const tempFilePath = path.join(tempDir, `.upload-${Date.now()}-${process.pid}.tmp`);

    try {
      if (Buffer.isBuffer(input.content)) {
        await fsp.writeFile(tempFilePath, input.content);
      } else {
        await pipeline(input.content, fs.createWriteStream(tempFilePath));
      }

      const stats = await fsp.stat(tempFilePath);
      await fsp.rename(tempFilePath, absoluteTarget);

      return {
        originalName: input.originalName.trim(),
        storedFileName,
        category: input.destination.category,
        relativePath,
        extension: path.extname(storedFileName).toLowerCase(),
        mimeType: input.mimeType,
        sizeBytes: stats.size,
        visibility: input.visibility,
      };
    } catch (error) {
      await fsp.rm(tempFilePath, {force: true}).catch(() => undefined);
      throw error;
    }
  }

  public async openReadStream(relativePath: string): Promise<Readable> {
    const absolutePath = resolveSafeStoragePath(this.rootAbsolute, relativePath);
    if (!(await this.exists(relativePath))) {
      throw new AppError('Arquivo não encontrado no armazenamento.', {
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }
    return fs.createReadStream(absolutePath);
  }

  public async move(
    input: MoveFileInput
  ): Promise<{relativePath: string; storedFileName: string}> {
    const sourceAbsolute = resolveSafeStoragePath(
      this.rootAbsolute,
      input.currentRelativePath
    );

    if (!(await this.exists(input.currentRelativePath))) {
      throw new AppError('Arquivo de origem não encontrado.', {
        statusCode: 404,
        code: 'FILE_NOT_FOUND',
      });
    }

    const targetName = sanitizeStorageFileName(
      input.targetFileName ?? path.basename(input.currentRelativePath)
    );
    const targetDir = resolveRelativeDirectory(input.destination);
    const targetRelativePath = path.posix.join(targetDir, targetName);
    const targetAbsoluteDir = resolveSafeStoragePath(this.rootAbsolute, targetDir);
    const targetAbsolute = resolveSafeStoragePath(this.rootAbsolute, targetRelativePath);

    await fsp.mkdir(targetAbsoluteDir, {recursive: true});

    if (
      !input.overwrite &&
      targetAbsolute !== sourceAbsolute &&
      (await this.exists(targetRelativePath))
    ) {
      throw new AppError(
        `Já existe um arquivo chamado "${targetName}" no destino "${targetDir}".`,
        {
          statusCode: 409,
          code: 'FILE_NAME_CONFLICT',
          details: {relativePath: targetRelativePath, storedFileName: targetName},
        }
      );
    }

    await fsp.rename(sourceAbsolute, targetAbsolute);
    return {relativePath: targetRelativePath, storedFileName: targetName};
  }

  public async delete(relativePath: string): Promise<void> {
    const absolutePath = resolveSafeStoragePath(this.rootAbsolute, relativePath);
    await fsp.rm(absolutePath, {force: true});
  }
}
