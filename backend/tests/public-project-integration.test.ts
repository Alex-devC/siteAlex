/**
 * Testes de integração entre o Catálogo Musical Administrativo (/api/v1/catalog/*)
 * e as Páginas Públicas de Projeto (GET /api/v1/projects/:slug).
 *
 * Execução: npx tsx --test backend/tests/public-project-integration.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {after, before, beforeEach, describe, it} from 'node:test';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitealex-public-int-'));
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
import {resetPublicRepositoryForTests, setPublicRepositoryForTests} from '../src/repositories/index.js';
import {buildPublicProjectCatalogView} from '../src/repositories/publicCatalogMapper.js';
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

interface JsonResponse<T = unknown> {
  status: number;
  body: {data: T; error?: {code?: string; message?: string}};
}

async function requestJson<T = unknown>(
  baseUrl: string,
  method: string,
  urlPath: string,
  payload?: unknown
): Promise<JsonResponse<T>> {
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

function createMinimalWavBuffer(extraPayloadBytes = 64): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + extraPayloadBytes, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(44100, 24);
  header.writeUInt32LE(88200, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(extraPayloadBytes, 40);
  return Buffer.concat([header, Buffer.alloc(extraPayloadBytes, 1)]);
}

async function uploadRecordingAudio(baseUrl: string, recordingId: string, fileName: string) {
  const wav = createMinimalWavBuffer(128);
  const res = await fetch(`${baseUrl}/api/v1/catalog/recordings/${recordingId}/audio`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'audio/wav',
      'X-File-Name': encodeURIComponent(fileName),
    },
    body: new Uint8Array(wav),
  });
  assert.equal(res.status, 201, `Upload de áudio deveria retornar 201 (recebeu ${res.status})`);
  return res.json();
}

describe('Integração Catálogo Administrativo → Página Pública do Projeto', () => {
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
    resetCatalogServiceForTests();
    resetMediaAssetRegistryForTests();
    resetPublicRepositoryForTests();
    await fsp.rm(tempStorageDir, {recursive: true, force: true});
  });

  const closeCurrentServer = async () => {
    if (server.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  };

  it('1. Música PUBLISHED + PUBLIC vinculada a gravação de lançamento RELEASED aparece na página do projeto com áudio público', async () => {
    try {
      const trackRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Teste Publicada',
        versionLabel: 'Original Mix',
        durationSeconds: 215,
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: true,
        allowDownload: true,
      });
      assert.equal(trackRes.status, 201);
      const trackId = trackRes.body.data.id;

      const recRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId,
        title: 'Faixa Teste Publicada (Master)',
        status: 'RELEASED',
      });
      assert.equal(recRes.status, 201);
      const recordingId = recRes.body.data.id;

      await uploadRecordingAudio(baseUrl, recordingId, 'endyx-teste-publicado.wav');

      const relRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_endyx',
        title: 'Lançamento Teste ENDYX',
        releaseType: 'SINGLE',
        status: 'RELEASED',
        releaseDate: '2026-12-20',
      });
      assert.equal(relRes.status, 201);
      const releaseId = relRes.body.data.id;

      const linkRes = await requestJson(
        baseUrl,
        'POST',
        `/api/v1/catalog/releases/${releaseId}/recordings`,
        {recordingId, discNumber: 1, trackNumber: 1}
      );
      assert.equal(linkRes.status, 201);

      const publicRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(publicRes.status, 200);
      const found = publicRes.body.data.tracks.find((t) => t.id === trackId);
      assert.ok(found, 'Faixa publicada e vinculada a lançamento RELEASED deve aparecer em /projects/endyx');
      assert.equal(found.title, 'Faixa Teste Publicada');
      assert.equal(found.versionLabel, 'Original Mix');
      assert.equal(found.sortOrder, 1);
      assert.equal(found.downloadPolicy, 'PUBLIC');
      assert.equal(
        found.previewAudioUrl,
        `/api/v1/catalog/public/tracks/${encodeURIComponent(trackId)}/audio`
      );
    } finally {
      await closeCurrentServer();
    }
  });

  it('2. Música PUBLISHED + PUBLIC sem lançamento vinculado não aparece na lista pública', async () => {
    try {
      const trackRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Sem Lancamento',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: true,
        allowDownload: false,
      });
      assert.equal(trackRes.status, 201);
      const trackId = trackRes.body.data.id;

      await requestJson(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId,
        title: 'Master Sem Lancamento',
        status: 'MASTERED',
      });

      const publicRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(publicRes.status, 200);
      assert.ok(
        !publicRes.body.data.tracks.some((t) => t.id === trackId || t.title === 'Faixa Sem Lancamento'),
        'Faixa sem lançamento vinculado não deve aparecer em tracks'
      );
    } finally {
      await closeCurrentServer();
    }
  });

  it('3. Lançamento UPCOMING não aparece na lista de músicas publicadas (apenas em upcomingReleases)', async () => {
    try {
      const trackRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Futura',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: false,
        allowDownload: false,
      });
      const trackId = trackRes.body.data.id;
      const recRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId,
        title: 'Faixa Futura Master',
        status: 'MASTERED',
      });
      const relRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_endyx',
        title: 'Futuro Single ENDYX',
        releaseType: 'SINGLE',
        status: 'UPCOMING',
        releaseDate: '2027-02-01',
        showCountdown: true,
        presaveUrl: 'https://example.com/presave',
      });
      await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${relRes.body.data.id}/recordings`, {
        recordingId: recRes.body.data.id,
        discNumber: 1,
        trackNumber: 1,
      });

      const publicRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(publicRes.status, 200);
      assert.ok(
        !publicRes.body.data.tracks.some((t) => t.id === trackId),
        'Faixa de lançamento UPCOMING não deve aparecer na lista de músicas publicadas'
      );
      assert.equal(publicRes.body.data.featuredRelease, null);
      if (publicRes.body.data.showUpcomingSection) {
        assert.ok(
          publicRes.body.data.upcomingReleases.some((r) => r.id === relRes.body.data.id),
          'Lançamento UPCOMING deve aparecer em upcomingReleases quando showUpcomingSection=true'
        );
      } else {
        assert.equal(publicRes.body.data.upcomingReleases.length, 0);
      }
    } finally {
      await closeCurrentServer();
    }
  });

  it('4. Música DRAFT vinculada a lançamento RELEASED não aparece na página pública', async () => {
    try {
      const trackRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Rascunho Secreto',
        status: 'DRAFT',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: true,
        allowDownload: true,
      });
      const trackId = trackRes.body.data.id;
      const recRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId,
        title: 'Rascunho Master',
        status: 'DRAFT',
      });
      const relRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_endyx',
        title: 'Release Com Rascunho',
        releaseType: 'SINGLE',
        status: 'RELEASED',
        isFeatured: true,
      });
      await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${relRes.body.data.id}/recordings`, {
        recordingId: recRes.body.data.id,
        discNumber: 1,
        trackNumber: 1,
      });

      const publicRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(publicRes.status, 200);
      assert.ok(!publicRes.body.data.tracks.some((t) => t.id === trackId));
      assert.equal(publicRes.body.data.featuredRelease?.versionLabel, null);
      assert.equal(publicRes.body.data.featuredRelease?.previewAudioUrl, null);
      assert.equal(publicRes.body.data.featuredRelease?.downloadPolicy, 'NONE');
    } finally {
      await closeCurrentServer();
    }
  });

  it('5. Músicas RESTRICTED ou DJ_ONLY vinculadas a lançamento RELEASED não aparecem nem vazam áudio', async () => {
    try {
      const restrictedTrack = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Restrita',
        versionLabel: 'Internal Mix',
        status: 'PUBLISHED',
        accessLevel: 'RESTRICTED',
        allowLocalPlayback: true,
        allowDownload: true,
      });
      const djTrack = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa DJ Exclusiva',
        versionLabel: 'DJ Extended Promo',
        status: 'PUBLISHED',
        accessLevel: 'DJ_ONLY',
        allowLocalPlayback: true,
        allowDownload: true,
      });

      const restrictedRec = await requestJson<{id: string}>(
        baseUrl,
        'POST',
        '/api/v1/catalog/recordings',
        {trackId: restrictedTrack.body.data.id, title: 'Restrita Master', status: 'RELEASED'}
      );
      const djRec = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId: djTrack.body.data.id,
        title: 'DJ Master',
        status: 'RELEASED',
      });
      await uploadRecordingAudio(baseUrl, restrictedRec.body.data.id, 'restrita.wav');
      await uploadRecordingAudio(baseUrl, djRec.body.data.id, 'dj-promo.wav');

      const relRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_endyx',
        title: 'Pack Fechado',
        releaseType: 'EP',
        status: 'RELEASED',
        isFeatured: true,
      });
      await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${relRes.body.data.id}/recordings`, {
        recordingId: restrictedRec.body.data.id,
        discNumber: 1,
        trackNumber: 1,
      });
      await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${relRes.body.data.id}/recordings`, {
        recordingId: djRec.body.data.id,
        discNumber: 1,
        trackNumber: 2,
      });

      const publicRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(publicRes.status, 200);
      assert.ok(!publicRes.body.data.tracks.some((t) => t.id === restrictedTrack.body.data.id));
      assert.ok(!publicRes.body.data.tracks.some((t) => t.id === djTrack.body.data.id));
      assert.equal(publicRes.body.data.featuredRelease?.versionLabel, null);
      assert.equal(publicRes.body.data.featuredRelease?.previewAudioUrl, null);
      assert.equal(publicRes.body.data.featuredRelease?.downloadPolicy, 'NONE');
    } finally {
      await closeCurrentServer();
    }
  });

  it('6. Música pertencente a outro projeto (ORVIXI) não aparece na página pública do ENDYX', async () => {
    try {
      const orvixiTrack = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_orvixi',
        trackType: 'PRIMARY',
        title: 'Brisa ORVIXI',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: false,
        allowDownload: false,
      });
      const orvixiRec = await requestJson<{id: string}>(
        baseUrl,
        'POST',
        '/api/v1/catalog/recordings',
        {trackId: orvixiTrack.body.data.id, title: 'Brisa Master', status: 'RELEASED'}
      );
      const orvixiRel = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_orvixi',
        title: 'Single ORVIXI',
        releaseType: 'SINGLE',
        status: 'RELEASED',
        isFeatured: true,
      });
      await requestJson(
        baseUrl,
        'POST',
        `/api/v1/catalog/releases/${orvixiRel.body.data.id}/recordings`,
        {recordingId: orvixiRec.body.data.id, discNumber: 1, trackNumber: 1}
      );

      const endyxRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(endyxRes.status, 200);
      assert.ok(!endyxRes.body.data.tracks.some((t) => t.id === orvixiTrack.body.data.id));
      assert.equal(endyxRes.body.data.featuredRelease, null);

      const orvixiRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/orvixi'
      );
      assert.equal(orvixiRes.status, 200);
      assert.ok(orvixiRes.body.data.tracks.some((t) => t.id === orvixiTrack.body.data.id));
      assert.equal(orvixiRes.body.data.featuredRelease?.id, orvixiRel.body.data.id);
    } finally {
      await closeCurrentServer();
    }
  });

  it('7. Lançamento RELEASED em destaque (isFeatured=true) aparece em featuredRelease e ignora faixas não públicas como primeira faixa', async () => {
    try {
      const publicTrack = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Principal Destaque',
        versionLabel: 'Radio Edit',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: true,
        allowDownload: true,
      });
      const rec = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId: publicTrack.body.data.id,
        title: 'Faixa Principal Master',
        status: 'RELEASED',
      });
      await uploadRecordingAudio(baseUrl, rec.body.data.id, 'destaque-endyx.wav');

      const rel = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_endyx',
        title: 'Single Em Destaque',
        releaseType: 'SINGLE',
        status: 'RELEASED',
        releaseDate: '2026-12-26',
        isFeatured: true,
      });
      await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${rel.body.data.id}/recordings`, {
        recordingId: rec.body.data.id,
        discNumber: 1,
        trackNumber: 1,
      });

      const endyxRes = await requestJson<PublicProjectDetailDTO>(
        baseUrl,
        'GET',
        '/api/v1/projects/endyx'
      );
      assert.equal(endyxRes.status, 200);
      assert.ok(endyxRes.body.data.featuredRelease);
      assert.equal(endyxRes.body.data.featuredRelease.id, rel.body.data.id);
      assert.equal(endyxRes.body.data.featuredRelease.title, 'Single Em Destaque');
      assert.equal(endyxRes.body.data.featuredRelease.versionLabel, 'Radio Edit');
      assert.equal(endyxRes.body.data.featuredRelease.downloadPolicy, 'PUBLIC');
      assert.equal(
        endyxRes.body.data.featuredRelease.previewAudioUrl,
        `/api/v1/catalog/public/tracks/${encodeURIComponent(publicTrack.body.data.id)}/audio`
      );
    } finally {
      await closeCurrentServer();
    }
  });

  it('8. Mapper puro compartilhado (Prisma + DevFile): deduplica faixas repetidas e bloqueia vazamento no featuredRelease', async () => {
    await closeCurrentServer();

    const view = buildPublicProjectCatalogView({
      projectId: 'proj_endyx',
      showUpcomingSection: true,
      releases: [
        {
          id: 'rel_featured',
          projectId: 'proj_endyx',
          title: 'Featured Release',
          releaseType: 'EP',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-26T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingAudioVisibility: 'ADMIN_ONLY',
              track: {
                id: 'trk_draft',
                projectId: 'proj_endyx',
                sortOrder: 0,
                title: 'Secret Intro',
                versionLabel: 'Secret Version',
                releaseDate: null,
                durationSeconds: 90,
                status: 'DRAFT',
                accessLevel: 'RESTRICTED',
                allowLocalPlayback: true,
                allowDownload: true,
                previewAudioUrl: '/api/v1/media/public/should-never-leak.wav',
                hasPublicDownloadAsset: true,
                streamingUrl: null,
              },
            },
            {
              discNumber: 1,
              trackNumber: 2,
              recordingAudioVisibility: null,
              track: {
                id: 'trk_pub',
                projectId: 'proj_endyx',
                sortOrder: 0,
                title: 'Public Track',
                versionLabel: 'Club Mix',
                releaseDate: null,
                durationSeconds: 200,
                status: 'PUBLISHED',
                accessLevel: 'PUBLIC',
                allowLocalPlayback: true,
                allowDownload: false,
                previewAudioUrl: null,
                hasPublicDownloadAsset: false,
                streamingUrl: 'https://open.spotify.com/track/example',
              },
            },
          ],
        },
        {
          id: 'rel_older',
          projectId: 'proj_endyx',
          title: 'Older Release',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: false,
          releaseDate: '2026-10-01T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingAudioVisibility: 'PUBLIC',
              track: {
                id: 'trk_pub',
                projectId: 'proj_endyx',
                sortOrder: 0,
                title: 'Public Track',
                versionLabel: 'Club Mix',
                releaseDate: null,
                durationSeconds: 200,
                status: 'PUBLISHED',
                accessLevel: 'PUBLIC',
                allowLocalPlayback: true,
                allowDownload: false,
                previewAudioUrl: null,
                hasPublicDownloadAsset: false,
                streamingUrl: 'https://open.spotify.com/track/example',
              },
            },
          ],
        },
      ],
    });

    assert.equal(view.featuredRelease?.versionLabel, 'Club Mix');
    assert.equal(view.featuredRelease?.downloadPolicy, 'NONE');
    assert.equal(view.featuredRelease?.previewAudioUrl, null);
    assert.equal(view.tracks.length, 1, 'Faixa repetida em dois lançamentos deve ser deduplicada');
    assert.equal(view.tracks[0].sortOrder, 2);
    assert.equal(
      view.tracks[0].previewAudioUrl,
      '/api/v1/catalog/public/tracks/trk_pub/audio',
      'Preview deve aproveitar áudio público encontrado em outra gravação da mesma faixa'
    );
  });
});
