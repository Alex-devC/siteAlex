/**
 * Testes automatizados do módulo de Identidade Sonora e Gêneros Musicais.
 *
 * Isolado em memória (InMemorySoundIdentityRepository + DevFileRepository + HTTP real).
 * NÃO executa migrations nem grava no PostgreSQL de produção/OCI.
 *
 * Execução: npx tsx --test backend/tests/sound-identity.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {after, before, beforeEach, describe, it} from 'node:test';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitealex-sound-identity-'));
process.env.STORAGE_ROOT = tempStorageDir;
process.env.MAX_UPLOAD_SIZE_MB = '2';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.APP_PUBLIC_URL = 'http://localhost:3000';
process.env.NODE_ENV = 'test';

import {createApp} from '../src/app.js';
import {CatalogService} from '../src/catalog/catalog.service.js';
import {InMemoryCatalogRepository} from '../src/catalog/InMemoryCatalogRepository.js';
import {resetCatalogServiceForTests, setCatalogServiceForTests} from '../src/catalog/index.js';
import {getEnv} from '../src/config/env.js';
import {SEED_EXTERNAL_PLATFORMS, SEED_PROJECTS, SEED_VERSION_TYPES} from '../src/db/seedData.js';
import {
  resetMediaAssetRegistryForTests,
  setMemoryMediaRegistryForTests,
} from '../src/media/mediaAssetRegistry.js';
import {DevFileRepository} from '../src/repositories/DevFileRepository.js';
import {
  resetPublicRepositoryForTests,
  setPublicRepositoryForTests,
} from '../src/repositories/index.js';
import type {PublicProjectDetailDTO} from '../src/repositories/types.js';
import {InMemorySoundIdentityRepository} from '../src/soundIdentity/InMemorySoundIdentityRepository.js';
import {INITIAL_SOUND_IDENTITIES} from '../src/soundIdentity/initialData.js';
import {isSoundIdentityTableMissingError} from '../src/soundIdentity/PrismaSoundIdentityRepository.js';
import {
  resetSoundIdentityServiceForTests,
  setSoundIdentityServiceForTests,
} from '../src/soundIdentity/index.js';
import {SoundIdentityService} from '../src/soundIdentity/soundIdentity.service.js';
import {
  slugifyGenreName,
  type AdminProjectSoundIdentitySummaryDTO,
  type PublicSoundIdentityDTO,
  type SoundGenreDTO,
  type SoundIdentityDTO,
} from '../src/soundIdentity/soundIdentity.types.js';
import {LocalStorageProvider} from '../src/storage/LocalStorageProvider.js';

function createIsolatedSoundIdentityService(): SoundIdentityService {
  return new SoundIdentityService(
    new InMemorySoundIdentityRepository(
      SEED_PROJECTS.map((p) => ({
        id: `proj_${p.slug}`,
        slug: p.slug,
        name: p.name,
        projectCode: p.projectCode,
        displayOrder: p.displayOrder,
        status: 'PUBLISHED',
      }))
    )
  );
}

function createIsolatedCatalogService(): CatalogService {
  return new CatalogService(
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
}

async function requestJson<T = unknown>(
  baseUrl: string,
  method: string,
  urlPath: string,
  payload?: unknown
): Promise<{status: number; body: {data: T; error?: {code?: string; message?: string; details?: unknown}}}> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(payload !== undefined ? {'Content-Type': 'application/json'} : {}),
    },
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });
  if (res.status === 204) {
    return {status: 204, body: {data: undefined as T}};
  }
  const body = (await res.json()) as {
    data: T;
    error?: {code?: string; message?: string; details?: unknown};
  };
  return {status: res.status, body};
}

describe('Identidade Sonora — CRUD, gêneros reutilizáveis, publicação e isolamento', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const storage = new LocalStorageProvider(tempStorageDir);
    await storage.ensureStructure();
  });

  beforeEach(async () => {
    setSoundIdentityServiceForTests(createIsolatedSoundIdentityService());
    setCatalogServiceForTests(createIsolatedCatalogService());
    setMemoryMediaRegistryForTests(true);
    setPublicRepositoryForTests(new DevFileRepository(tempStorageDir));

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    resetSoundIdentityServiceForTests();
    resetCatalogServiceForTests();
    resetMediaAssetRegistryForTests();
    resetPublicRepositoryForTests();
    await fsp.rm(tempStorageDir, {recursive: true, force: true});
  });

  const closeServer = async () => {
    if (server.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };

  it('1–3. Cria identidade sonora, atualiza existente e mantém relação 1:1 por projeto', async () => {
    try {
      const created = await requestJson<SoundIdentityDTO>(
        baseUrl,
        'PUT',
        '/api/v1/admin/projects/proj_endyx/sound-identity',
        {
          sectionTitle: 'Initial Title',
          essence: 'Initial electronic essence description for testing.',
          influences: 'Techno',
          highlights: ['Highlight 1', 'Highlight 2'],
          primaryGenreIds: [],
          secondaryGenreIds: [],
          isPublished: false,
        }
      );
      assert.equal(created.status, 200);
      const firstId = created.body.data.id;
      assert.equal(created.body.data.projectId, 'proj_endyx');
      assert.equal(created.body.data.isPublished, false);

      const updated = await requestJson<SoundIdentityDTO>(
        baseUrl,
        'PUT',
        '/api/v1/admin/projects/proj_endyx/sound-identity',
        {
          sectionTitle: 'A Sonic Identity Beyond Boundaries',
          essence: 'Updated futuristic and cinematic electronic essence.',
          influences: 'Contemporary electronic music',
          productionCharacteristics: 'Powerful kick drums.',
          vocals: 'Deep male baritone vocals.',
          instrumentation: 'Synthesizers.',
          atmosphere: 'Futuristic and immersive.',
          experience: 'Strong emotional connection.',
          highlights: ['Futuristic electronic identity.', 'Cinematic sound design.'],
          primaryGenreIds: [],
          secondaryGenreIds: [],
          isPublished: false,
        }
      );
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.id, firstId, 'PUT deve atualizar a identidade existente (1:1)');
      assert.equal(updated.body.data.sectionTitle, 'A Sonic Identity Beyond Boundaries');

      const listRes = await requestJson<AdminProjectSoundIdentitySummaryDTO[]>(
        baseUrl,
        'GET',
        '/api/v1/admin/projects/sound-identities'
      );
      assert.equal(listRes.status, 200);
      const endyxItems = listRes.body.data.filter((i) => i.projectSlug === 'endyx');
      assert.equal(endyxItems.length, 1);
      assert.equal(endyxItems[0].registrationStatus, 'DRAFT');
    } finally {
      await closeServer();
    }
  });

  it('4–6. Cria/edita gêneros, impede duplicação por case/espaço/acento e bloqueia mesmo gênero em PRIMARY e SECONDARY', async () => {
    try {
      const techno = await requestJson<SoundGenreDTO>(baseUrl, 'POST', '/api/v1/admin/sound-genres', {
        name: '  Hard   Techno ',
        description: 'Industrial high-energy techno',
      });
      assert.equal(techno.status, 201);
      assert.equal(techno.body.data.name, 'Hard Techno');
      assert.equal(techno.body.data.slug, 'hard-techno');

      // Duplicação por maiúsculas/espaços
      const dup = await requestJson(baseUrl, 'POST', '/api/v1/admin/sound-genres', {
        name: 'hard techno',
        description: null,
      });
      assert.equal(dup.status, 409);
      assert.equal(dup.body.error?.code, 'DUPLICATE_GENRE');

      // Duplicação com acento
      const dance = await requestJson<SoundGenreDTO>(baseUrl, 'POST', '/api/v1/admin/sound-genres', {
        name: 'Dance',
        description: null,
      });
      assert.equal(dance.status, 201);

      const edited = await requestJson<SoundGenreDTO>(
        baseUrl,
        'PUT',
        `/api/v1/admin/sound-genres/${techno.body.data.id}`,
        {name: 'Hard Techno Peak', description: 'Updated description'}
      );
      assert.equal(edited.status, 200);
      assert.equal(edited.body.data.slug, 'hard-techno-peak');

      // Colisão ao editar para gênero já existente
      const editCollision = await requestJson(
        baseUrl,
        'PUT',
        `/api/v1/admin/sound-genres/${techno.body.data.id}`,
        {name: '  DANCE  '}
      );
      assert.equal(editCollision.status, 409);

      // Bloqueia mesmo gênero em PRIMARY e SECONDARY no mesmo projeto
      const invalidConflict = await requestJson(
        baseUrl,
        'PUT',
        '/api/v1/admin/projects/proj_endyx/sound-identity',
        {
          sectionTitle: 'Conflict Test',
          essence: 'Testing genre conflict validation.',
          primaryGenreIds: [dance.body.data.id],
          secondaryGenreIds: [dance.body.data.id],
          highlights: [],
          isPublished: false,
        }
      );
      assert.equal(invalidConflict.status, 400);
      assert.equal(invalidConflict.body.error?.code, 'VALIDATION_ERROR');

      // Reuso do mesmo gênero em projetos diferentes (ENDYX = PRIMARY, Luninho Kids = SECONDARY)
      const endyxSave = await requestJson<SoundIdentityDTO>(
        baseUrl,
        'PUT',
        '/api/v1/admin/projects/proj_endyx/sound-identity',
        {
          sectionTitle: 'ENDYX',
          essence: 'Electronic music with futuristic perspective.',
          primaryGenreIds: [dance.body.data.id, techno.body.data.id],
          secondaryGenreIds: [],
          highlights: [],
          isPublished: true,
        }
      );
      assert.equal(endyxSave.status, 200);
      assert.equal(endyxSave.body.data.primaryGenres.length, 2);

      const luninhoSave = await requestJson<SoundIdentityDTO>(
        baseUrl,
        'PUT',
        '/api/v1/admin/projects/proj_luninho-kids/sound-identity',
        {
          sectionTitle: 'Luninho Kids',
          essence: 'Music for children and families with imagination.',
          primaryGenreIds: [],
          secondaryGenreIds: [dance.body.data.id],
          highlights: [],
          isPublished: true,
        }
      );
      assert.equal(luninhoSave.status, 200);
      assert.equal(luninhoSave.body.data.secondaryGenres[0].name, 'Dance');

      // Proteção de exclusão para gênero em uso
      const blockedDelete = await requestJson(
        baseUrl,
        'DELETE',
        `/api/v1/admin/sound-genres/${dance.body.data.id}`
      );
      assert.equal(blockedDelete.status, 409);
      assert.equal(blockedDelete.body.error?.code, 'GENRE_IN_USE');
      const details = blockedDelete.body.error?.details as {projects: Array<{projectSlug: string}>};
      assert.deepEqual(
        details.projects.map((p) => p.projectSlug).sort(),
        ['endyx', 'luninho-kids']
      );

      // Exclusão confirmada com force=true desvincula dos dois projetos e preserva ambos
      const forcedDelete = await requestJson(
        baseUrl,
        'DELETE',
        `/api/v1/admin/sound-genres/${dance.body.data.id}?force=true`
      );
      assert.equal(forcedDelete.status, 204);

      const endyxAfter = await requestJson<{soundIdentity: SoundIdentityDTO}>(
        baseUrl,
        'GET',
        '/api/v1/admin/projects/proj_endyx/sound-identity'
      );
      assert.deepEqual(
        endyxAfter.body.data.soundIdentity.primaryGenres.map((g) => g.slug),
        ['hard-techno-peak']
      );
    } finally {
      await closeServer();
    }
  });

  it('7–12. Publica, retira publicação, bloqueia rascunho no público, isola projetos e exclui sem apagar projeto', async () => {
    try {
      const regRes = await requestJson<SoundGenreDTO>(baseUrl, 'POST', '/api/v1/admin/sound-genres', {
        name: 'Reggae',
        description: null,
      });
      const reggaeId = regRes.body.data.id;

      // Rascunho no ORVIXI não deve aparecer publicamente
      await requestJson(baseUrl, 'PUT', '/api/v1/admin/projects/proj_orvixi/sound-identity', {
        sectionTitle: 'Modern Roots, Contemporary Energy',
        essence: 'ORVIXI draft content must never leak to public endpoint.',
        primaryGenreIds: [reggaeId],
        secondaryGenreIds: [],
        highlights: ['Modern reggae and ska.'],
        isPublished: false,
      });

      const draftPublic = await requestJson(baseUrl, 'GET', '/api/v1/projects/orvixi/sound-identity');
      assert.equal(draftPublic.status, 404);

      const draftProject = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/orvixi'
      );
      assert.equal(draftProject.status, 200);
      assert.equal(draftProject.body.data.soundIdentity, null);

      // Publicar ORVIXI
      const pubRes = await requestJson<SoundIdentityDTO>(
        baseUrl,
        'PUT',
        '/api/v1/admin/projects/proj_orvixi/sound-identity',
        {
          sectionTitle: 'Modern Roots, Contemporary Energy',
          essence: 'ORVIXI brings reggae and ska into a contemporary musical context.',
          influences: 'Reggae, ska, contemporary Brazilian music.',
          primaryGenreIds: [reggaeId],
          secondaryGenreIds: [],
          highlights: ['Modern reggae and ska.'],
          isPublished: true,
        }
      );
      assert.equal(pubRes.status, 200);
      assert.equal(pubRes.body.data.isPublished, true);

      // Consulta pública do ORVIXI retorna dados publicados
      const orvixiPublic = await requestJson<PublicSoundIdentityDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/orvixi/sound-identity'
      );
      assert.equal(orvixiPublic.status, 200);
      assert.equal(orvixiPublic.body.data.projectSlug, 'orvixi');
      assert.equal(orvixiPublic.body.data.primaryGenres[0].name, 'Reggae');

      // DevFileRepository também entrega soundIdentity publicada no payload do projeto
      const orvixiDetail = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/orvixi'
      );
      assert.equal(orvixiDetail.status, 200);
      assert.equal(orvixiDetail.body.data.soundIdentity?.sectionTitle, 'Modern Roots, Contemporary Energy');

      // Isolamento: GRITO 220 não recebe a identidade do ORVIXI
      const gritoPublic = await requestJson(baseUrl, 'GET', '/api/v1/projects/grito-220/sound-identity');
      assert.equal(gritoPublic.status, 404);

      // Retirar publicação do ORVIXI
      await requestJson(baseUrl, 'PUT', '/api/v1/admin/projects/proj_orvixi/sound-identity', {
        sectionTitle: 'Modern Roots, Contemporary Energy',
        essence: 'ORVIXI brings reggae and ska into a contemporary musical context.',
        primaryGenreIds: [reggaeId],
        secondaryGenreIds: [],
        highlights: ['Modern reggae and ska.'],
        isPublished: false,
      });
      const unpublished = await requestJson(baseUrl, 'GET', '/api/v1/projects/orvixi/sound-identity');
      assert.equal(unpublished.status, 404);

      // Excluir identidade sem excluir projeto
      const del = await requestJson(
        baseUrl,
        'DELETE',
        '/api/v1/admin/projects/proj_orvixi/sound-identity'
      );
      assert.equal(del.status, 204);

      const listAfter = await requestJson<AdminProjectSoundIdentitySummaryDTO[]>(
        baseUrl,
        'GET',
        '/api/v1/admin/projects/sound-identities'
      );
      const orvixiRow = listAfter.body.data.find((r) => r.projectSlug === 'orvixi');
      assert.ok(orvixiRow, 'Projeto ORVIXI deve continuar existindo após excluir identidade sonora');
      assert.equal(orvixiRow.registrationStatus, 'NOT_REGISTERED');
      assert.equal(orvixiRow.primaryGenreCount, 0);
    } finally {
      await closeServer();
    }
  });

  it('13. Carga inicial dos 4 projetos é idempotente e compartilha gêneros sem duplicar', async () => {
    try {
      const upsertInitial = async () => {
        const genreIdBySlug = new Map<string, string>();
        const existingGenres = await requestJson<SoundGenreDTO[]>(
          baseUrl,
          'GET',
          '/api/v1/admin/sound-genres'
        );
        for (const g of existingGenres.body.data) {
          genreIdBySlug.set(g.slug, g.id);
        }

        for (const seed of INITIAL_SOUND_IDENTITIES) {
          for (const name of [...seed.primaryGenres, ...seed.secondaryGenres]) {
            const slug = slugifyGenreName(name);
            if (!genreIdBySlug.has(slug)) {
              const res = await requestJson<SoundGenreDTO>(baseUrl, 'POST', '/api/v1/admin/sound-genres', {
                name,
                description: null,
              });
              assert.equal(res.status, 201);
              genreIdBySlug.set(slug, res.body.data.id);
            }
          }

          const res = await requestJson<SoundIdentityDTO>(
            baseUrl,
            'PUT',
            `/api/v1/admin/projects/proj_${seed.projectSlug}/sound-identity`,
            {
              sectionTitle: seed.sectionTitle,
              essence: seed.essence,
              influences: seed.influences,
              productionCharacteristics: seed.productionCharacteristics,
              vocals: seed.vocals,
              instrumentation: seed.instrumentation,
              atmosphere: seed.atmosphere,
              experience: seed.experience,
              highlights: seed.highlights,
              primaryGenreIds: seed.primaryGenres.map((n) => genreIdBySlug.get(slugifyGenreName(n))!),
              secondaryGenreIds: seed.secondaryGenres.map((n) => genreIdBySlug.get(slugifyGenreName(n))!),
              isPublished: seed.isPublished,
            }
          );
          assert.equal(res.status, 200);
        }
      };

      await upsertInitial();
      const firstGenres = await requestJson<SoundGenreDTO[]>(baseUrl, 'GET', '/api/v1/admin/sound-genres');
      await upsertInitial();
      const secondGenres = await requestJson<SoundGenreDTO[]>(baseUrl, 'GET', '/api/v1/admin/sound-genres');
      assert.equal(firstGenres.body.data.length, secondGenres.body.data.length);

      const dance = secondGenres.body.data.find((g) => g.slug === 'dance');
      assert.ok(dance, 'Dance deve existir uma única vez');
      assert.equal(dance.usageCount, 2, 'Dance deve estar vinculado a ENDYX e LUNINHO KIDS');

      const summaries = await requestJson<AdminProjectSoundIdentitySummaryDTO[]>(
        baseUrl,
        'GET',
        '/api/v1/admin/projects/sound-identities'
      );
      assert.equal(summaries.body.data.length, 4);
      for (const s of summaries.body.data) {
        assert.equal(s.registrationStatus, 'PUBLISHED');
        assert.ok(s.primaryGenreCount >= 2);
      }
    } finally {
      await closeServer();
    }
  });

  it('14. Rotas administrativas são bloqueadas em produção (fail-closed 403) e detecta P2021 de migration pendente', async () => {
    await closeServer();

    assert.equal(isSoundIdentityTableMissingError({code: 'P2021'}), true);
    assert.equal(
      isSoundIdentityTableMissingError({message: '42P01 relation "SoundIdentity" does not exist'}),
      true
    );
    assert.equal(isSoundIdentityTableMissingError({code: 'P2002'}), false);

    const prodApp = createApp({...getEnv(), NODE_ENV: 'production'});
    const prodServer = http.createServer(prodApp);
    await new Promise<void>((resolve) => prodServer.listen(0, '127.0.0.1', resolve));
    const addr = prodServer.address();
    assert.ok(addr && typeof addr !== 'string');
    const prodUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const adminList = await requestJson(prodUrl, 'GET', '/api/v1/admin/projects/sound-identities');
      assert.equal(adminList.status, 403);
      assert.equal(adminList.body.error?.code, 'ADMIN_AUTH_NOT_CONFIGURED');

      const adminPut = await requestJson(
        prodUrl,
        'PUT',
        '/api/v1/admin/projects/proj_endyx/sound-identity',
        {sectionTitle: 'Test', essence: 'Testing production fail-closed guard.'}
      );
      assert.equal(adminPut.status, 403);

      const adminGenre = await requestJson(prodUrl, 'POST', '/api/v1/admin/sound-genres', {
        name: 'Techno',
        description: null,
      });
      assert.equal(adminGenre.status, 403);
    } finally {
      await new Promise<void>((resolve) => prodServer.close(() => resolve()));
    }
  });
});
