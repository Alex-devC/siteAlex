import {getEnv} from '../config/env.js';
import {SEED_EXTERNAL_PLATFORMS, SEED_PROJECTS, SEED_VERSION_TYPES} from '../db/seedData.js';
import {CatalogService} from './catalog.service.js';
import {InMemoryCatalogRepository} from './InMemoryCatalogRepository.js';
import {PrismaCatalogRepository} from './PrismaCatalogRepository.js';

let cachedService: CatalogService | null = null;

/**
 * Factory do CatalogService:
 * - Em produção ou quando DATABASE_URL está configurada: PrismaCatalogRepository (PostgreSQL/MySQL).
 * - Em desenvolvimento/teste sem DATABASE_URL: InMemoryCatalogRepository com projetos dinâmicos,
 *   tipos de versão e plataformas estruturais do seed (sem músicas/ISRCs fictícios).
 */
export function getCatalogService(): CatalogService {
  if (cachedService) {
    return cachedService;
  }

  const env = getEnv();
  if (env.DATABASE_URL) {
    cachedService = new CatalogService(new PrismaCatalogRepository());
    return cachedService;
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL é obrigatória em produção para o catálogo musical.');
  }

  cachedService = new CatalogService(
    new InMemoryCatalogRepository({
      projects: SEED_PROJECTS.map((p) => ({
        id: `proj_${p.slug}`,
        slug: p.slug,
        name: p.name,
        projectCode: p.projectCode,
        status: 'PUBLISHED',
      })),
      versionTypes: SEED_VERSION_TYPES.map((vt) => ({...vt})),
      platforms: SEED_EXTERNAL_PLATFORMS.map((pl) => ({...pl})),
    })
  );
  return cachedService;
}

export function resetCatalogServiceForTests(): void {
  cachedService = null;
}
