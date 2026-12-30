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

  it('9. Prioridade de capa: Release explícita > APIC do próprio MP3 > Track > null', async () => {
    await closeCurrentServer();

    const view = buildPublicProjectCatalogView({
      projectId: 'proj_endyx',
      showUpcomingSection: false,
      releases: [
        {
          id: 'rel_all_covers',
          projectId: 'proj_endyx',
          title: 'Prioridade',
          releaseType: 'EP',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-28T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          coverUrl: '/api/v1/media/public/release-explicit.jpg',
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_1',
              recordingAudioVisibility: 'PUBLIC',
              track: {
                id: 'trk_rel_wins',
                projectId: 'proj_endyx',
                sortOrder: 1,
                title: 'Release Wins',
                versionLabel: null,
                releaseDate: null,
                durationSeconds: 180,
                status: 'PUBLISHED',
                accessLevel: 'PUBLIC',
                allowLocalPlayback: true,
                allowDownload: true,
                coverUrl: '/api/v1/media/public/track-fallback.jpg',
                previewAudioUrl: null,
                hasPublicDownloadAsset: false,
                streamingUrl: null,
              },
            },
          ],
        },
        {
          id: 'rel_no_cover',
          projectId: 'proj_endyx',
          title: 'Sem Capa',
          releaseType: 'EP',
          status: 'RELEASED',
          isFeatured: false,
          releaseDate: '2026-12-27T00:00:00.000Z',
          showCountdown: false,
          presaveUrl: null,
          coverUrl: null,
          recordings: [
            {
              discNumber: 1,
              trackNumber: 1,
              recordingId: 'rec_apic',
              recordingAudioVisibility: 'PUBLIC',
              track: {
                id: 'trk_apic_or_track',
                projectId: 'proj_endyx',
                sortOrder: 2,
                title: 'APIC Candidate',
                versionLabel: null,
                releaseDate: null,
                durationSeconds: 150,
                status: 'PUBLISHED',
                accessLevel: 'PUBLIC',
                allowLocalPlayback: true,
                allowDownload: true,
                coverUrl: '/api/v1/media/public/track-fallback.jpg',
                previewAudioUrl: null,
                hasPublicDownloadAsset: false,
                streamingUrl: null,
              },
            },
            {
              discNumber: 1,
              trackNumber: 2,
              recordingId: 'rec_track_only',
              recordingAudioVisibility: null,
              track: {
                id: 'trk_track_only',
                projectId: 'proj_endyx',
                sortOrder: 3,
                title: 'Track Cover Only',
                versionLabel: null,
                releaseDate: null,
                durationSeconds: 120,
                status: 'PUBLISHED',
                accessLevel: 'PUBLIC',
                allowLocalPlayback: false,
                allowDownload: false,
                coverUrl: '/api/v1/media/public/track-only.jpg',
                previewAudioUrl: null,
                hasPublicDownloadAsset: false,
                streamingUrl: null,
              },
            },
            {
              discNumber: 1,
              trackNumber: 3,
              recordingId: 'rec_none',
              recordingAudioVisibility: null,
              track: {
                id: 'trk_no_cover',
                projectId: 'proj_endyx',
                sortOrder: 4,
                title: 'No Cover',
                versionLabel: null,
                releaseDate: null,
                durationSeconds: 100,
                status: 'PUBLISHED',
                accessLevel: 'PUBLIC',
                allowLocalPlayback: false,
                allowDownload: false,
                coverUrl: null,
                previewAudioUrl: null,
                hasPublicDownloadAsset: false,
                streamingUrl: null,
              },
            },
          ],
        },
      ],
    });

    assert.equal(view.tracks[0].coverUrl, '/api/v1/media/public/release-explicit.jpg');
    assert.equal(view.tracks[1].coverUrl, '/api/v1/catalog/public/recordings/rec_apic/cover');
    assert.equal(view.tracks[2].coverUrl, '/api/v1/media/public/track-only.jpg');
    assert.equal(view.tracks[3].coverUrl, null);
    assert.equal(view.tracks[0].publicDownloadUrl, '/api/v1/catalog/public/recordings/rec_1/download');
    assert.equal(view.tracks[2].publicDownloadUrl, null);
  });

  it('10. Download público: exige allowDownload=true, envia Content-Disposition attachment e Content-Type audio/mpeg', async () => {
    try {
      const tinyPng = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      );
      const makeSyncsafe = (val: number) =>
        Buffer.from([(val >> 21) & 0x7f, (val >> 14) & 0x7f, (val >> 7) & 0x7f, val & 0x7f]);
      const apicPayload = Buffer.concat([
        Buffer.from([0x00]),
        Buffer.from('image/png', 'latin1'),
        Buffer.from([0x00, 0x03]),
        Buffer.from('Cover', 'latin1'),
        Buffer.from([0x00]),
        tinyPng,
      ]);
      const apicHeader = Buffer.alloc(10);
      apicHeader.write('APIC', 0, 'ascii');
      apicHeader.writeUInt32BE(apicPayload.length, 4);
      const id3Body = Buffer.concat([apicHeader, apicPayload]);
      const mp3Frame = Buffer.alloc(417, 0);
      Buffer.from([0xff, 0xfb, 0x90, 0x00]).copy(mp3Frame, 0);
      const mp3WithApic = Buffer.concat([
        Buffer.from('ID3', 'ascii'),
        Buffer.from([0x03, 0x00, 0x00]),
        makeSyncsafe(id3Body.length),
        id3Body,
        ...Array.from({length: 12}, () => mp3Frame),
      ]);

      const trackRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'MP3 Público Teste',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: true,
        allowDownload: true,
      });
      const trackId = trackRes.body.data.id;

      const recRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId,
        title: 'MP3 Master',
        status: 'RELEASED',
      });
      const recId = recRes.body.data.id;

      const relRes = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/releases', {
        projectId: 'proj_endyx',
        title: 'Single MP3',
        releaseType: 'SINGLE',
        status: 'RELEASED',
        isFeatured: true,
      });
      const relId = relRes.body.data.id;

      await requestJson(baseUrl, 'POST', `/api/v1/catalog/releases/${relId}/recordings`, {
        recordingId: recId,
        discNumber: 1,
        trackNumber: 1,
      });

      const uploadRes = await fetch(`${baseUrl}/api/v1/catalog/recordings/${recId}/audio`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('endyx-faixa-oficial.mp3'),
        },
        body: new Uint8Array(mp3WithApic),
      });
      assert.equal(uploadRes.status, 201);

      // APIC deve ser servida pela rota pública /recordings/:id/cover
      const coverRes = await fetch(`${baseUrl}/api/v1/catalog/public/recordings/${recId}/cover`);
      assert.equal(coverRes.status, 200);
      assert.equal(coverRes.headers.get('content-type'), 'image/png');
      const coverBytes = Buffer.from(await coverRes.arrayBuffer());
      assert.deepEqual(coverBytes, tinyPng);

      // Streaming Range 206 por recordingId exato
      const rangeRes = await fetch(`${baseUrl}/api/v1/catalog/public/recordings/${recId}/audio`, {
        headers: {Range: 'bytes=0-127'},
      });
      assert.equal(rangeRes.status, 206);
      assert.equal(rangeRes.headers.get('content-type'), 'audio/mpeg');
      assert.equal(rangeRes.headers.get('accept-ranges'), 'bytes');
      assert.equal(rangeRes.headers.get('content-length'), '128');

      // Download público completo com attachment + nome seguro preservado
      const dlRes = await fetch(`${baseUrl}/api/v1/catalog/public/recordings/${recId}/download`);
      assert.equal(dlRes.status, 200);
      assert.equal(dlRes.headers.get('content-type'), 'audio/mpeg');
      const cd = dlRes.headers.get('content-disposition') ?? '';
      assert.match(cd, /^attachment;/i);
      assert.match(cd, /endyx-faixa-oficial\.mp3/i);
      const dlBytes = Buffer.from(await dlRes.arrayBuffer());
      assert.equal(dlBytes.length, mp3WithApic.length);

      // Bloquear download mantendo playback ativo
      const patchRes = await requestJson(baseUrl, 'PATCH', `/api/v1/catalog/tracks/${trackId}`, {
        allowDownload: false,
        allowLocalPlayback: true,
      });
      assert.equal(patchRes.status, 200);

      const blockedDl = await fetch(`${baseUrl}/api/v1/catalog/public/recordings/${recId}/download`);
      assert.equal(blockedDl.status, 403);
      const allowedPlay = await fetch(`${baseUrl}/api/v1/catalog/public/recordings/${recId}/audio`, {
        headers: {Range: 'bytes=0-63'},
      });
      assert.equal(allowedPlay.status, 206);

      // Admin download continua permitido em dev/test
      const adminDl = await fetch(`${baseUrl}/api/v1/catalog/recordings/${recId}/download`);
      assert.equal(adminDl.status, 200);
      assert.match(adminDl.headers.get('content-disposition') ?? '', /^attachment;/i);
    } finally {
      await closeCurrentServer();
    }
  });

  it('11. Faixa DJ_ONLY e RESTRICTED têm download/capa bloqueados publicamente e arquivo ausente retorna 404 limpo', async () => {
    try {
      const djTrack = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Promo DJ Privada',
        status: 'PUBLISHED',
        accessLevel: 'DJ_ONLY',
        allowLocalPlayback: true,
        allowDownload: true,
      });
      const djRec = await requestJson<{id: string}>(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        trackId: djTrack.body.data.id,
        title: 'Promo DJ Master',
        status: 'RELEASED',
      });
      await uploadRecordingAudio(baseUrl, djRec.body.data.id, 'dj-secret.wav');

      const pubDl = await fetch(
        `${baseUrl}/api/v1/catalog/public/recordings/${djRec.body.data.id}/download`
      );
      assert.equal(pubDl.status, 404);
      const pubCover = await fetch(
        `${baseUrl}/api/v1/catalog/public/recordings/${djRec.body.data.id}/cover`
      );
      assert.equal(pubCover.status, 404);
      const pubStream = await fetch(
        `${baseUrl}/api/v1/catalog/public/recordings/${djRec.body.data.id}/audio`
      );
      assert.equal(pubStream.status, 404);

      // Admin download autorizado retorna 200 para arquivo privado
      const adminDl = await fetch(
        `${baseUrl}/api/v1/catalog/recordings/${djRec.body.data.id}/download`
      );
      assert.equal(adminDl.status, 200);
      assert.match(adminDl.headers.get('content-disposition') ?? '', /^attachment;/i);

      // Faixa pública sem capa APIC e sem coverAssetId retorna 404 em /cover
      const noCoverTrack = await requestJson<{id: string}>(
        baseUrl,
        'POST',
        '/api/v1/catalog/tracks',
        {
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Sem Capa',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: true,
        }
      );
      const noCoverRec = await requestJson<{id: string}>(
        baseUrl,
        'POST',
        '/api/v1/catalog/recordings',
        {
          trackId: noCoverTrack.body.data.id,
          title: 'Sem Capa Master',
          status: 'RELEASED',
        }
      );
      await uploadRecordingAudio(baseUrl, noCoverRec.body.data.id, 'sem-capa.wav');
      const noCoverRes = await fetch(
        `${baseUrl}/api/v1/catalog/public/recordings/${noCoverRec.body.data.id}/cover`
      );
      assert.equal(noCoverRes.status, 404);

      // Remover fisicamente o arquivo no disco e confirmar 404 FILE_NOT_FOUND limpo (não 500 ENOENT)
      const files = await fsp.readdir(path.join(tempStorageDir, 'musicas', 'endyx'));
      for (const f of files) {
        if (f.includes('sem-capa')) {
          await fsp.unlink(path.join(tempStorageDir, 'musicas', 'endyx', f));
        }
      }
      const missingRes = await fetch(
        `${baseUrl}/api/v1/catalog/public/recordings/${noCoverRec.body.data.id}/audio`
      );
      assert.equal(missingRes.status, 404);
      const missingBody = (await missingRes.json()) as {error?: {code?: string}};
      assert.equal(missingBody.error?.code, 'FILE_NOT_FOUND');
    } finally {
      await closeCurrentServer();
    }
  });
});
