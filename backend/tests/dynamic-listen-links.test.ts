/**
 * Testes automatizados para "Onde Ouvir" dinâmico por faixa/gravação/lançamento.
 *
 * Totalmente isolado (InMemoryCatalogRepository + DevFileRepository + mapper puro).
 * NUNCA grava no PostgreSQL real.
 *
 * Execução: npx tsx --test backend/tests/dynamic-listen-links.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {after, before, beforeEach, describe, it} from 'node:test';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitealex-onde-ouvir-'));
process.env.STORAGE_ROOT = tempStorageDir;
process.env.MAX_UPLOAD_SIZE_MB = '2';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.APP_PUBLIC_URL = 'http://localhost:3000';
process.env.NODE_ENV = 'test';

import {createApp} from '../src/app.js';
import {CatalogService} from '../src/catalog/catalog.service.js';
import {InMemoryCatalogRepository} from '../src/catalog/InMemoryCatalogRepository.js';
import {resetCatalogServiceForTests, setCatalogServiceForTests} from '../src/catalog/index.js';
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
import {
  buildPublicProjectCatalogView,
  resolveScopedPlatformLinks,
} from '../src/repositories/publicCatalogMapper.js';
import type {PublicProjectDetailDTO} from '../src/repositories/types.js';
import {LocalStorageProvider} from '../src/storage/LocalStorageProvider.js';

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
): Promise<{status: number; body: {data: T; error?: {code?: string; message?: string}}}> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(payload !== undefined ? {'Content-Type': 'application/json'} : {}),
    },
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });
  const body = (await res.json()) as {data: T; error?: {code?: string; message?: string}};
  return {status: res.status, body};
}

function makeTrackInput(id: string, title: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    projectId: 'proj_endyx',
    sortOrder: 1,
    title,
    versionLabel: null,
    releaseDate: '2026-12-01T00:00:00.000Z',
    durationSeconds: 200,
    status: 'PUBLISHED',
    accessLevel: 'PUBLIC',
    allowLocalPlayback: true,
    allowDownload: false,
    coverUrl: null,
    previewAudioUrl: null,
    hasPublicDownloadAsset: false,
    streamingUrl: null,
    ...overrides,
  };
}

describe('Onde Ouvir dinâmico — isolamento Track → Recording → Release → ExternalPublication', () => {
  it('1. Faixas em lançamentos diferentes mantêm links estritamente isolados e nunca vazam entre si', () => {
    const view = buildPublicProjectCatalogView({
      projectId: 'proj_endyx',
      showUpcomingSection: false,
      releases: [
        {
          id: 'rel_a',
          projectId: 'proj_endyx',
          title: 'Single A',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-20T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: 'https://somvibe.lnk.to/singleA',
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_a',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_a', 'Track A', {sortOrder: 1}),
            },
          ],
          publications: [
            {
              trackId: 'trk_a',
              recordingId: 'rec_a',
              releaseId: 'rel_a',
              platformSlug: 'deezer',
              platformName: 'Deezer',
              platformSortOrder: 3,
              externalUrl: 'https://www.deezer.com/track/111',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
            {
              trackId: 'trk_a',
              recordingId: 'rec_a',
              releaseId: 'rel_a',
              platformSlug: 'spotify',
              platformName: 'Spotify',
              platformSortOrder: 1,
              externalUrl: 'https://open.spotify.com/track/aaa',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
            {
              trackId: 'trk_a',
              recordingId: 'rec_a',
              releaseId: 'rel_a',
              platformSlug: 'apple-music',
              platformName: 'Apple Music',
              platformSortOrder: 2,
              externalUrl: 'https://music.apple.com/album/aaa',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
          ],
        },
        {
          id: 'rel_b',
          projectId: 'proj_endyx',
          title: 'Single B',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: false,
          releaseDate: '2026-12-10T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: 'https://somvibe.lnk.to/singleB',
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_b',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_b', 'Track B', {sortOrder: 2}),
            },
          ],
          publications: [
            {
              trackId: 'trk_b',
              recordingId: 'rec_b',
              releaseId: 'rel_b',
              platformSlug: 'youtube-music',
              platformName: 'YouTube Music',
              platformSortOrder: 4,
              externalUrl: 'https://music.youtube.com/watch?v=bbb',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
          ],
        },
        {
          id: 'rel_c',
          projectId: 'proj_endyx',
          title: 'Single Sem Publicações',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: false,
          releaseDate: '2026-12-01T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: 'https://somvibe.lnk.to/singleC',
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_c',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_c', 'Track C Sem Links', {sortOrder: 3}),
            },
          ],
          publications: [],
        },
      ],
    });

    assert.equal(view.tracks.length, 3);

    const trackA = view.tracks.find((t) => t.id === 'trk_a')!;
    const trackB = view.tracks.find((t) => t.id === 'trk_b')!;
    const trackC = view.tracks.find((t) => t.id === 'trk_c')!;

    assert.equal(trackA.releaseId, 'rel_a');
    assert.equal(trackA.releaseTitle, 'Single A');
    assert.equal(trackA.releaseSmartlinkUrl, 'https://somvibe.lnk.to/singleA');
    assert.deepEqual(
      trackA.platformLinks?.map((p) => p.platformSlug),
      ['spotify', 'apple-music', 'deezer']
    );
    assert.equal(trackA.platformLinks?.[0].url, 'https://open.spotify.com/track/aaa');

    // Troca para Track B: apenas YouTube Music, nenhum link da Track A
    assert.equal(trackB.releaseId, 'rel_b');
    assert.equal(trackB.releaseSmartlinkUrl, 'https://somvibe.lnk.to/singleB');
    assert.deepEqual(
      trackB.platformLinks?.map((p) => p.platformSlug),
      ['youtube-music']
    );
    assert.equal(trackB.platformLinks?.[0].url, 'https://music.youtube.com/watch?v=bbb');

    // Track C sem publicações: lista vazia (não substitui pelo Smartlink nem herda do projeto)
    assert.equal(trackC.releaseId, 'rel_c');
    assert.equal(trackC.releaseSmartlinkUrl, 'https://somvibe.lnk.to/singleC');
    assert.deepEqual(trackC.platformLinks, []);
  });

  it('2. Múltiplas gravações distintas da mesma música no mesmo lançamento permanecem separadas sem misturar links', () => {
    const view = buildPublicProjectCatalogView({
      projectId: 'proj_endyx',
      showUpcomingSection: false,
      releases: [
        {
          id: 'rel_versions',
          projectId: 'proj_endyx',
          title: 'Pulse EP',
          releaseType: 'EP',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-22T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: null,
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_radio',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_pulse', 'Pulse', {sortOrder: 1}),
            },
            {
              discNumber: 1,
              trackNumber: 2,
              recordingId: 'rec_extended',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_pulse', 'Pulse', {sortOrder: 2}),
            },
          ],
          publications: [
            {
              trackId: 'trk_pulse',
              recordingId: 'rec_radio',
              releaseId: 'rel_versions',
              platformSlug: 'spotify',
              platformName: 'Spotify',
              platformSortOrder: 1,
              externalUrl: 'https://open.spotify.com/track/radio-edit',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
            {
              trackId: 'trk_pulse',
              recordingId: 'rec_extended',
              releaseId: 'rel_versions',
              platformSlug: 'tidal',
              platformName: 'Tidal',
              platformSortOrder: 5,
              externalUrl: 'https://tidal.com/track/extended-mix',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
          ],
        },
      ],
    });

    assert.equal(view.tracks.length, 2);
    const radio = view.tracks.find((t) => t.recordingId === 'rec_radio')!;
    const extended = view.tracks.find((t) => t.recordingId === 'rec_extended')!;

    assert.deepEqual(radio.platformLinks?.map((p) => p.url), [
      'https://open.spotify.com/track/radio-edit',
    ]);
    assert.deepEqual(extended.platformLinks?.map((p) => p.url), [
      'https://tidal.com/track/extended-mix',
    ]);
  });

  it('3. Mesmo trackId em dois lançamentos diferentes NÃO mistura links do lançamento antigo no novo', () => {
    const view = buildPublicProjectCatalogView({
      projectId: 'proj_endyx',
      showUpcomingSection: false,
      releases: [
        {
          id: 'rel_new',
          projectId: 'proj_endyx',
          title: 'Single Novo',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-25T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: 'https://somvibe.lnk.to/novo',
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_new',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_shared', 'Shared Track'),
            },
          ],
          publications: [
            {
              trackId: 'trk_shared',
              recordingId: 'rec_new',
              releaseId: 'rel_new',
              platformSlug: 'spotify',
              platformName: 'Spotify',
              platformSortOrder: 1,
              externalUrl: 'https://open.spotify.com/track/novo',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
            // Simula publicação de outro lançamento que veio na relação track.publications
            {
              trackId: 'trk_shared',
              recordingId: 'rec_old',
              releaseId: 'rel_old',
              platformSlug: 'deezer',
              platformName: 'Deezer',
              platformSortOrder: 2,
              externalUrl: 'https://www.deezer.com/track/antigo',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
          ],
        },
        {
          id: 'rel_old',
          projectId: 'proj_endyx',
          title: 'Compilação Antiga',
          releaseType: 'ALBUM',
          status: 'RELEASED',
          isFeatured: false,
          releaseDate: '2026-08-01T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: null,
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_old',
              recordingAudioVisibility: 'PUBLIC',
              track: makeTrackInput('trk_shared', 'Shared Track'),
            },
          ],
          publications: [
            {
              trackId: 'trk_shared',
              recordingId: 'rec_old',
              releaseId: 'rel_old',
              platformSlug: 'deezer',
              platformName: 'Deezer',
              platformSortOrder: 2,
              externalUrl: 'https://www.deezer.com/track/antigo',
              status: 'PUBLISHED',
              trackStatus: 'PUBLISHED',
              trackAccessLevel: 'PUBLIC',
            },
          ],
        },
      ],
    });

    assert.equal(view.tracks.length, 1);
    assert.equal(view.tracks[0].releaseId, 'rel_new');
    assert.deepEqual(
      view.tracks[0].platformLinks?.map((p) => ({slug: p.platformSlug, url: p.url})),
      [{slug: 'spotify', url: 'https://open.spotify.com/track/novo'}]
    );
  });

  it('4. Ignora publicações DRAFT, ARCHIVED, faixas não públicas, URLs inválidas/inseguras e prioriza escopo mais específico', () => {
    const resolvedForA = resolveScopedPlatformLinks({
      trackId: 'trk_1',
      recordingId: 'rec_a',
      releaseId: 'rel_1',
      publications: [
        {
          trackId: 'trk_1',
          recordingId: null,
          releaseId: 'rel_1',
          platformSlug: 'spotify',
          platformName: 'Spotify',
          platformSortOrder: 1,
          externalUrl: 'https://open.spotify.com/track/release-default',
          status: 'PUBLISHED',
        },
        {
          trackId: 'trk_1',
          recordingId: 'rec_a',
          releaseId: 'rel_1',
          platformSlug: 'spotify',
          platformName: 'Spotify',
          platformSortOrder: 1,
          externalUrl: 'https://open.spotify.com/track/recording-a',
          status: 'PUBLISHED',
        },
        {
          trackId: 'trk_1',
          recordingId: 'rec_a',
          releaseId: 'rel_1',
          platformSlug: 'deezer',
          platformName: 'Deezer',
          platformSortOrder: 2,
          externalUrl: 'https://www.deezer.com/track/draft',
          status: 'DRAFT',
        },
        {
          trackId: 'trk_1',
          recordingId: 'rec_a',
          releaseId: 'rel_1',
          platformSlug: 'tidal',
          platformName: 'Tidal',
          platformSortOrder: 3,
          externalUrl: 'javascript:alert(1)',
          status: 'PUBLISHED',
        },
        {
          trackId: 'trk_1',
          recordingId: 'rec_a',
          releaseId: 'rel_1',
          platformSlug: 'amazon-music',
          platformName: 'Amazon Music',
          platformSortOrder: 4,
          externalUrl: 'https://music.amazon.com/tracks/archived',
          status: 'ARCHIVED',
        },
        {
          trackId: 'trk_1',
          recordingId: 'rec_a',
          releaseId: 'rel_1',
          platformSlug: 'apple-music',
          platformName: 'Apple Music',
          platformSortOrder: 5,
          externalUrl: 'https://music.apple.com/album/dj-only',
          status: 'PUBLISHED',
          trackAccessLevel: 'DJ_ONLY',
        },
      ],
    });

    assert.deepEqual(resolvedForA, [
      {
        platformSlug: 'spotify',
        platformName: 'Spotify',
        url: 'https://open.spotify.com/track/recording-a',
        sortOrder: 1,
      },
    ]);

    const resolvedForB = resolveScopedPlatformLinks({
      trackId: 'trk_1',
      recordingId: 'rec_b',
      releaseId: 'rel_1',
      publications: [
        {
          trackId: 'trk_1',
          recordingId: null,
          releaseId: 'rel_1',
          platformSlug: 'spotify',
          platformName: 'Spotify',
          platformSortOrder: 1,
          externalUrl: 'https://open.spotify.com/track/release-default',
          status: 'PUBLISHED',
        },
        {
          trackId: 'trk_1',
          recordingId: 'rec_a',
          releaseId: 'rel_1',
          platformSlug: 'spotify',
          platformName: 'Spotify',
          platformSortOrder: 1,
          externalUrl: 'https://open.spotify.com/track/recording-a',
          status: 'PUBLISHED',
        },
      ],
    });

    assert.equal(resolvedForB[0]?.url, 'https://open.spotify.com/track/release-default');
  });

  it('5. Smartlink inválido (não http/https) é descartado sem afetar links válidos', () => {
    const view = buildPublicProjectCatalogView({
      projectId: 'proj_endyx',
      showUpcomingSection: false,
      releases: [
        {
          id: 'rel_bad_smartlink',
          projectId: 'proj_endyx',
          title: 'Bad Smartlink',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-20T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          smartlinkUrl: 'javascript:void(0)',
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_bad',
              recordingAudioVisibility: null,
              track: makeTrackInput('trk_bad', 'Safe Track'),
            },
          ],
          publications: [],
        },
      ],
    });

    assert.equal(view.tracks[0].releaseSmartlinkUrl, null);
    assert.deepEqual(view.tracks[0].platformLinks, []);
  });
});

describe('API pública GET /api/v1/projects/:slug — entrega dinâmica por faixa', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const storage = new LocalStorageProvider(tempStorageDir);
    await storage.ensureStructure();
  });

  beforeEach(async () => {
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
    resetCatalogServiceForTests();
    resetMediaAssetRegistryForTests();
    resetPublicRepositoryForTests();
    await fsp.rm(tempStorageDir, {recursive: true, force: true});
  });

  it('6. Fluxo completo REST: 3 faixas (plataformas diferentes + sem links) refletidas corretamente em /api/v1/projects/endyx', async () => {
    try {
      const platformsRes = await requestJson<Array<{id: string; slug: string}>>(
        baseUrl,
        'GET',
        '/api/v1/catalog/platforms'
      );
      assert.equal(platformsRes.status, 200);
      const platformId = (slug: string) => {
        const found = platformsRes.body.data.find((p) => p.slug === slug);
        assert.ok(found, `Plataforma ${slug} deve existir no seed`);
        return found.id;
      };

      const createReleaseWithTrack = async (opts: {
        title: string;
        releaseDate: string;
        smartlinkUrl?: string | null;
        versionLabel?: string;
        isFeatured?: boolean;
      }) => {
        const t = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: opts.title,
          versionLabel: opts.versionLabel ?? 'Original Mix',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
        });
        assert.equal(t.status, 201);
        const r = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
          trackId: t.body.data.id,
          title: `${opts.title} Master`,
          status: 'RELEASED',
        });
        assert.equal(r.status, 201);
        const rel = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
          projectId: 'proj_endyx',
          title: opts.title,
          releaseType: 'SINGLE',
          status: 'RELEASED',
          releaseDate: opts.releaseDate,
          isFeatured: opts.isFeatured ?? false,
          smartlinkUrl: opts.smartlinkUrl ?? null,
        });
        assert.equal(rel.status, 201);
        await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${rel.body.data.id}/recordings`, {
          recordingId: r.body.data.id,
          discNumber: 1,
          trackNumber: 1,
        });
        return {trackId: t.body.data.id, recordingId: r.body.data.id, releaseId: rel.body.data.id};
      };

      const one = await createReleaseWithTrack({
        title: 'Faixa Um',
        releaseDate: '2026-12-20',
        smartlinkUrl: 'https://somvibe.lnk.to/um',
        isFeatured: true,
      });
      const two = await createReleaseWithTrack({
        title: 'Faixa Dois',
        releaseDate: '2026-12-10',
        versionLabel: 'Extended Mix',
        smartlinkUrl: 'https://somvibe.lnk.to/dois',
      });
      const three = await createReleaseWithTrack({
        title: 'Faixa Três Sem Links',
        releaseDate: '2026-12-01',
      });

      // Publicações da Faixa Um: Spotify, Apple Music, Deezer (+ DRAFT que deve ser ocultado)
      for (const pub of [
        {slug: 'spotify', url: 'https://open.spotify.com/track/um', status: 'PUBLISHED'},
        {slug: 'apple-music', url: 'https://music.apple.com/album/um', status: 'PUBLISHED'},
        {slug: 'deezer', url: 'https://www.deezer.com/track/um', status: 'PUBLISHED'},
        {slug: 'tidal', url: 'https://tidal.com/track/um-rascunho', status: 'DRAFT'},
      ]) {
        const res = await requestJson(baseUrl, 'POST', '/api/v1/catalog/publications', {
          trackId: one.trackId,
          recordingId: one.recordingId,
          releaseId: one.releaseId,
          platformId: platformId(pub.slug),
          externalUrl: pub.url,
          status: pub.status,
          publicationType: 'STREAMING',
        });
        assert.equal(res.status, 201);
      }

      // Publicação da Faixa Dois: somente YouTube Music
      const twoPub = await requestJson(baseUrl, 'POST', '/api/v1/catalog/publications', {
        trackId: two.trackId,
        recordingId: two.recordingId,
        releaseId: two.releaseId,
        platformId: platformId('youtube-music'),
        externalUrl: 'https://music.youtube.com/watch?v=dois',
        status: 'PUBLISHED',
        publicationType: 'STREAMING',
      });
      assert.equal(twoPub.status, 201);

      const publicRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(publicRes.status, 200);

      const t1 = publicRes.body.data.tracks.find((t) => t.id === one.trackId)!;
      const t2 = publicRes.body.data.tracks.find((t) => t.id === two.trackId)!;
      const t3 = publicRes.body.data.tracks.find((t) => t.id === three.trackId)!;

      assert.equal(t1.releaseId, one.releaseId);
      assert.equal(t1.releaseSmartlinkUrl, 'https://somvibe.lnk.to/um');
      assert.deepEqual(
        t1.platformLinks?.map((p) => p.platformSlug),
        ['spotify', 'apple-music', 'deezer']
      );
      assert.ok(!t1.platformLinks?.some((p) => p.platformSlug === 'tidal'));

      assert.equal(t2.releaseId, two.releaseId);
      assert.equal(t2.releaseSmartlinkUrl, 'https://somvibe.lnk.to/dois');
      assert.deepEqual(
        t2.platformLinks?.map((p) => ({slug: p.platformSlug, url: p.url})),
        [{slug: 'youtube-music', url: 'https://music.youtube.com/watch?v=dois'}]
      );

      assert.equal(t3.releaseId, three.releaseId);
      assert.equal(t3.releaseSmartlinkUrl, null);
      assert.deepEqual(t3.platformLinks, []);
    } finally {
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });
});
