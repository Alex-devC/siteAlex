import {getEnv} from '../config/env.js';
import {LocalStorageProvider} from './LocalStorageProvider.js';
import type {StorageProvider} from './StorageProvider.js';

let cachedProvider: StorageProvider | null = null;

/**
 * Instância única do provedor de armazenamento local configurado via STORAGE_ROOT.
 * A resolução de STORAGE_ROOT é sempre baseada na raiz real do repositório (REPO_ROOT),
 * garantindo comportamento idêntico independente do diretório de execução (cwd).
 */
export function getStorageProvider(): StorageProvider {
  if (!cachedProvider) {
    cachedProvider = new LocalStorageProvider(getEnv().storageRootAbsolute);
  }
  return cachedProvider;
}
