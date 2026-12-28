import {getEnv, requireDatabaseUrl} from '../config/env.js';
import {CatalogService} from './catalog.service.js';
import {PrismaCatalogRepository} from './PrismaCatalogRepository.js';

let cachedService: CatalogService | null = null;

/**
 * Factory do CatalogService:
 * - Sempre exige DATABASE_URL e utiliza PrismaCatalogRepository (PostgreSQL/MySQL).
 * - Nunca faz fallback silencioso para InMemoryCatalogRepository.
 * - Testes automatizados isolados (NODE_ENV=test) podem injetar um repositório explícito
 *   via setCatalogServiceForTests().
 */
export function getCatalogService(): CatalogService {
  if (cachedService) {
    return cachedService;
  }

  const env = getEnv();
  requireDatabaseUrl(env);
  cachedService = new CatalogService(new PrismaCatalogRepository());
  return cachedService;
}

export function setCatalogServiceForTests(service: CatalogService | null): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setCatalogServiceForTests() só pode ser usado com NODE_ENV=test.');
  }
  cachedService = service;
}

export function resetCatalogServiceForTests(): void {
  cachedService = null;
}
