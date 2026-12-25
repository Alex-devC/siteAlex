import type {Readable} from 'node:stream';
import type {MediaVisibility, StorageCategory, StorageDestination} from './storagePaths.js';

export interface SaveFileInput {
  destination: StorageDestination;
  originalName: string;
  content: Buffer | Readable;
  mimeType: string;
  visibility: MediaVisibility;
  /**
   * Quando false (padrão), conflitos de nome na mesma pasta geram erro explícito
   * (HTTP 409 FILE_NAME_CONFLICT), inclusive em uploads simultâneos.
   */
  overwrite?: boolean;
}

export interface StoredFileMetadata {
  originalName: string;
  storedFileName: string;
  category: StorageCategory;
  relativePath: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  visibility: MediaVisibility;
}

export interface ExistingFileInfo {
  relativePath: string;
  storedFileName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  requiredZone: MediaVisibility;
}

export interface MoveFileInput {
  currentRelativePath: string;
  destination: StorageDestination;
  targetFileName?: string;
  overwrite?: boolean;
}

/**
 * Contrato desacoplado de armazenamento.
 * A implementação inicial é exclusivamente local em disco (LocalStorageProvider),
 * permitindo substituição futura sem alterar as regras de negócio da aplicação.
 */
export interface StorageProvider {
  ensureStructure(): Promise<void>;
  exists(relativePath: string): Promise<boolean>;
  getFileInfo(relativePath: string): Promise<ExistingFileInfo | null>;
  save(input: SaveFileInput): Promise<StoredFileMetadata>;
  openReadStream(relativePath: string): Promise<Readable>;
  openPublicReadStream(relativePath: string): Promise<Readable>;
  move(input: MoveFileInput): Promise<{relativePath: string; storedFileName: string}>;
  delete(relativePath: string): Promise<void>;
}
