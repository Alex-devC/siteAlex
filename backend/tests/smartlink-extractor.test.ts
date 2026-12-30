/**
 * Testes automatizados do Extrator de Plataformas de Smartlink (Somvibe / Linkfire)
 * e integração com Publicações Externas e Página Pública.
 *
 * Execução: npx tsx --test backend/tests/smartlink-extractor.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {after, beforeEach, describe, it} from 'node:test';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitealex-smartlink-'));
process.env.STORAGE_ROOT = tempStorageDir;
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.APP_PUBLIC_URL = 'http://localhost:3000';
process.env.NODE_ENV = 'test';

import {createApp} from '../src/app.js';
import {CatalogService} from '../src/catalog/catalog.service.js';
import {InMemoryCatalogRepository} from '../src/catalog/InMemoryCatalogRepository.js';
import {resetCatalogServiceForTests, setCatalogServiceForTests} from '../src/catalog/index.js';
import {
  cleanPlatformDestinationUrl,
  extractSmartlinkPlatforms,
  fetchSmartlinkHtmlSafely,
  isBlockedIpAddress,
  parseSmartlinkHtml,
  validateExternalSmartlinkUrl,
} from '../src/catalog/smartlinkExtractor.service.js';
import {SEED_EXTERNAL_PLATFORMS, SEED_PROJECTS, SEED_VERSION_TYPES} from '../src/db/seedData.js';
import {buildPublicProjectCatalogView} from '../src/repositories/publicCatalogMapper.js';
import {AppError} from '../src/middlewares/errorHandler.js';

const SAMPLE_SOMVIBE_HTML = `<!doctype html>
<html>
<head><title>Endyx - I'm So Tired - Single</title></head>
<body>
<script id="linkfire-tracking-data">
window.linkfire.tracking = {
  version: 1,
  parameters: {
    "linkId": "57475a37-c0a6-4f32-a738-03e7868c3418",
    "organisationName": "Somvibe",
    "landingTitle": "Endyx - I'm So Tired - Single",
    "upcs": ["8721554034519"],
    "serviceList": [
      {
        "serviceName": "spotify",
        "serviceType": "play",
        "rank": 1,
        "url": "https://open.spotify.com/album/6EVWubBxk2I3TnV9jDcS4w?go=1&utm_source=Original"
      },
      {
        "serviceName": "deezer",
        "serviceType": "play",
        "rank": 2,
        "url": "https://www.deezer.com/album/1041551002?app_id=140685&utm_source=partner_linkfire"
      },
      {
        "serviceName": "youtubemusic",
        "serviceType": "play",
        "rank": 3,
        "url": "https://music.youtube.com/playlist?list=OLAK5uy_l_MpvW3Q_fqEK-IX8VaCmA5MX1P7x6OnI&src=Linkfire&lId=123"
      },
      {
        "serviceName": "applemusic",
        "serviceType": "play",
        "rank": 4,
        "url": "https://music.apple.com/us/album/6796287687?app=music&at=1l3vpUI&ct=LFV_123"
      },
      {
        "serviceName": "YoutubeMusicPreRelease",
        "serviceType": "prerelease",
        "rank": 5,
        "url": "https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=abc"
      }
    ]
  },
  blockData: []
};
</script>
</body>
</html>`;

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

describe('Extrator automático de plataformas do Smartlink (Somvibe / Linkfire)', () => {
  let server: http.Server | null = null;
  let baseUrl = '';

  beforeEach(() => {
    setCatalogServiceForTests(createIsolatedCatalogService());
  });

  after(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    resetCatalogServiceForTests();
    await fsp.rm(tempStorageDir, {recursive: true, force: true});
  });

  it('1. Extrai dados estruturados Somvibe/Linkfire, limpa parâmetros de rastreamento e ignora OAuth/pre-release', () => {
    const res = parseSmartlinkHtml(SAMPLE_SOMVIBE_HTML, {
      sourceUrl: 'https://somvibe.lnk.to/sg515514',
      finalUrl: 'https://somvibe.lnk.to/sg515514',
      redirectCount: 0,
    });

    assert.equal(res.extractionMethod, 'linkfire_tracking');
    assert.equal(res.sourceTitle, "Endyx - I'm So Tired - Single");
    assert.equal(res.distributorName, 'Somvibe');
    assert.deepEqual(res.detectedUpcs, ['8721554034519']);
    assert.equal(res.requiresJavaScript, false);
    assert.equal(res.platforms.length, 4);
    assert.equal(res.ignored.length, 1);
    assert.equal(res.ignored[0].serviceName, 'YoutubeMusicPreRelease');

    assert.equal(res.platforms[0].platformSlug, 'spotify');
    assert.equal(
      res.platforms[0].externalUrl,
      'https://open.spotify.com/album/6EVWubBxk2I3TnV9jDcS4w'
    );
    assert.equal(res.platforms[1].platformSlug, 'deezer');
    assert.equal(res.platforms[1].externalUrl, 'https://www.deezer.com/album/1041551002');
    assert.equal(res.platforms[2].platformSlug, 'youtube-music');
    assert.equal(
      res.platforms[2].externalUrl,
      'https://music.youtube.com/playlist?list=OLAK5uy_l_MpvW3Q_fqEK-IX8VaCmA5MX1P7x6OnI'
    );
    assert.equal(res.platforms[3].platformSlug, 'apple-music');
    assert.equal(res.platforms[3].externalUrl, 'https://music.apple.com/us/album/6796287687?app=music');
    assert.ok(!res.platforms.some((p) => p.platformSlug === 'tidal'), 'TIDAL ausente não deve aparecer');
  });

  it('2. Reconhece Amazon Music, Amazon Prime (deduplicado quando mesma URL), YouTube, iTunes, SoundCloud, Napster, Qobuz, Boomplay e Audiomack', () => {
    const html = `<script id="linkfire-tracking-data">
window.linkfire.tracking = {
  parameters: {
    "serviceList": [
      {"serviceName":"amazonmusic","serviceType":"play","rank":1,"url":"https://music.amazon.com/albums/B001"},
      {"serviceName":"amazonprime","serviceType":"play","rank":2,"url":"https://music.amazon.com/albums/B001"},
      {"serviceName":"itunes","serviceType":"play","rank":3,"url":"https://itunes.apple.com/album/id123"},
      {"serviceName":"youtube","serviceType":"play","rank":4,"url":"https://www.youtube.com/watch?v=abc123&feature=share"},
      {"serviceName":"soundcloud","serviceType":"play","rank":5,"url":"https://soundcloud.com/endyx/track"},
      {"serviceName":"napster","serviceType":"play","rank":6,"url":"https://us.napster.com/artist/endyx"},
      {"serviceName":"qobuz","serviceType":"play","rank":7,"url":"https://open.qobuz.com/album/xyz"},
      {"serviceName":"boomplay","serviceType":"play","rank":8,"url":"https://www.boomplay.com/songs/999"},
      {"serviceName":"audiomack","serviceType":"play","rank":9,"url":"https://audiomack.com/endyx/song/track"}
    ]
  }
};
</script>`;
    const res = parseSmartlinkHtml(html, {
      sourceUrl: 'https://somvibe.lnk.to/all',
      finalUrl: 'https://somvibe.lnk.to/all',
      redirectCount: 0,
    });
    const slugs = res.platforms.map((p) => p.platformSlug);
    assert.ok(slugs.includes('amazon-music'));
    assert.ok(!slugs.includes('amazon-prime'), 'Amazon Prime com mesma URL não deve duplicar');
    assert.ok(slugs.includes('itunes'));
    assert.ok(slugs.includes('youtube'));
    assert.ok(slugs.includes('soundcloud'));
    assert.ok(slugs.includes('napster'));
    assert.ok(slugs.includes('qobuz'));
    assert.ok(slugs.includes('boomplay'));
    assert.ok(slugs.includes('audiomack'));
    assert.equal(
      res.platforms.find((p) => p.platformSlug === 'youtube')?.externalUrl,
      'https://www.youtube.com/watch?v=abc123'
    );
  });

  it('3. Extrai via JSON-LD e via âncoras HTML quando não há bloco Linkfire', () => {
    const jsonLdHtml = `<html><head>
      <script type="application/ld+json">{"@type":"MusicRecording","sameAs":["https://open.spotify.com/track/111","https://listen.tidal.com/track/222"]}</script>
    </head><body></body></html>`;
    const r1 = parseSmartlinkHtml(jsonLdHtml, {
      sourceUrl: 'https://example.com/ld',
      finalUrl: 'https://example.com/ld',
      redirectCount: 0,
    });
    assert.equal(r1.extractionMethod, 'json_ld');
    assert.deepEqual(
      r1.platforms.map((p) => p.platformSlug),
      ['spotify', 'tidal']
    );

    const anchorHtml = `<html><body>
      <a href="https://open.spotify.com/track/333?utm_source=x">Spotify</a>
      <a href="https://www.deezer.com/track/444">Deezer</a>
    </body></html>`;
    const r2 = parseSmartlinkHtml(anchorHtml, {
      sourceUrl: 'https://example.com/a',
      finalUrl: 'https://example.com/a',
      redirectCount: 0,
    });
    assert.equal(r2.extractionMethod, 'html_anchor');
    assert.deepEqual(
      r2.platforms.map((p) => p.platformSlug),
      ['spotify', 'deezer']
    );
  });

  it('4. Trata HTML sem links reconhecíveis e detecta página dependente de JavaScript (SPA)', () => {
    const emptyHtml = '<html><head><title>Sem Links</title></head><body><p>Esta página não possui links de plataformas publicados no momento.</p></body></html>';
    const r1 = parseSmartlinkHtml(emptyHtml, {
      sourceUrl: 'https://example.com/empty',
      finalUrl: 'https://example.com/empty',
      redirectCount: 0,
    });
    assert.equal(r1.extractionMethod, 'none');
    assert.equal(r1.requiresJavaScript, false);
    assert.equal(r1.platforms.length, 0);

    const spaHtml = '<html><body><div id="root"></div><script src="/bundle.js"></script><script src="/app.js"></script></body></html>';
    const r2 = parseSmartlinkHtml(spaHtml, {
      sourceUrl: 'https://example.com/spa',
      finalUrl: 'https://example.com/spa',
      redirectCount: 0,
    });
    assert.equal(r2.extractionMethod, 'none');
    assert.equal(r2.requiresJavaScript, true);
    assert.match(r2.warnings[0] ?? '', /JavaScript/i);
  });

  it('5. Bloqueia URLs inválidas e maliciosas (SSRF: localhost, IPs privados, metadata cloud, protocolos, credenciais, DNS privado)', async () => {
    const badUrls = [
      '',
      'not-a-url',
      'file:///etc/passwd',
      'ftp://example.com/file',
      'javascript:alert(1)',
      'https://user:pass@example.com/link',
      'http://localhost/admin',
      'http://127.0.0.1:3000/api/v1/health',
      'http://10.0.0.1/',
      'http://172.16.0.10/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://2130706433/',
      'http://0x7f000001/',
      'http://internal.service.local/',
    ];

    for (const u of badUrls) {
      assert.throws(
        () => validateExternalSmartlinkUrl(u),
        (err: unknown) => err instanceof AppError && err.statusCode === 400,
        `Deveria bloquear URL maliciosa/inválida: ${u}`
      );
    }

    assert.equal(isBlockedIpAddress('127.0.0.1'), true);
    assert.equal(isBlockedIpAddress('169.254.169.254'), true);
    assert.equal(isBlockedIpAddress('::ffff:169.254.169.254'), true);
    assert.equal(isBlockedIpAddress('100.64.0.1'), true);
    assert.equal(isBlockedIpAddress('18.210.10.10'), false);

    // DNS que resolve para IP privado deve ser bloqueado antes da conexão
    await assert.rejects(
      () =>
        fetchSmartlinkHtmlSafely('https://evil.example.com/smartlink', {
          dnsLookup: async () => [{address: '10.0.0.5', family: 4}],
        }),
      (err: unknown) => err instanceof AppError && err.code === 'BLOCKED_SMARTLINK_HOST'
    );
  });

  it('6. Redirecionamento e timeout via extrator', async () => {
    const redirected = await extractSmartlinkPlatforms('https://somvibe.lnk.to/redirect-test', {
      fetchHtmlOverride: async () => ({
        finalUrl: 'https://somvibe.lnk.to/final-target',
        statusCode: 200,
        contentType: 'text/html',
        html: SAMPLE_SOMVIBE_HTML,
        redirectCount: 2,
      }),
    });
    assert.equal(redirected.finalUrl, 'https://somvibe.lnk.to/final-target');
    assert.equal(redirected.redirectCount, 2);
    assert.equal(redirected.platforms.length, 4);

    // Limpeza de URL mantém query funcional e descarta rastreamento
    assert.equal(
      cleanPlatformDestinationUrl('https://open.spotify.com/album/abc?go=1&utm_campaign=x'),
      'https://open.spotify.com/album/abc'
    );

    // Simulação de timeout propaga 504
    await assert.rejects(
      () =>
        extractSmartlinkPlatforms('https://somvibe.lnk.to/slow', {
          fetchHtmlOverride: async () => {
            throw new AppError('Tempo limite esgotado ao acessar o Smartlink.', {
              statusCode: 504,
              code: 'SMARTLINK_TIMEOUT',
            });
          },
        }),
      (err: unknown) => err instanceof AppError && err.statusCode === 504
    );
  });

  it('7. Fluxo REST completo: importação confirmada atualiza sem duplicar, preserva metadados do Release e filtra a página pública', async () => {
    const service = createIsolatedCatalogService();
    setCatalogServiceForTests(service);

    const track = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'PRIMARY',
      title: 'Faixa Smartlink Teste',
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
      allowLocalPlayback: true,
      allowDownload: false,
    });
    const recording = await service.createRecording({
      trackId: track.id,
      title: 'Master Smartlink',
      isrc: 'BRXX12600001',
      status: 'RELEASED',
    });
    const release = await service.createRelease({
      projectId: 'proj_endyx',
      title: 'Single Smartlink Teste',
      releaseType: 'SINGLE',
      status: 'RELEASED',
      isFeatured: true,
      upc: '8721554034519',
      presaveUrl: 'https://example.com/presave',
      smartlinkUrl: 'https://somvibe.lnk.to/sg515514',
    });
    await service.linkReleaseRecording({
      releaseId: release.id,
      recordingId: recording.id,
      discNumber: 1,
      trackNumber: 1,
    });

    // Pré-cria publicação Spotify antiga para validar detecção e atualização sem duplicação
    const platforms = await service.listExternalPlatforms();
    const spotifyPlatform = platforms.find((p) => p.slug === 'spotify');
    assert.ok(spotifyPlatform);
    const oldSpotifyPub = await service.createPublication({
      trackId: track.id,
      releaseId: release.id,
      platformId: spotifyPlatform.id,
      publicationType: 'STREAMING',
      status: 'PUBLISHED',
      externalUrl: 'https://open.spotify.com/album/OLD',
    });

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Bloqueia URL maliciosa via endpoint REST
      const ssrfRes = await fetch(
        `${baseUrl}/api/v1/catalog/releases/${release.id}/smartlink/extract`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({url: 'http://169.254.169.254/latest/meta-data/'}),
        }
      );
      assert.equal(ssrfRes.status, 400);

      // Importa confirmação com Spotify atualizado + Deezer + Apple Music + YouTube Music
      const importRes = await fetch(
        `${baseUrl}/api/v1/catalog/releases/${release.id}/smartlink/import`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            trackId: track.id,
            distributorName: 'Somvibe',
            items: [
              {
                platformId: spotifyPlatform.id,
                platformSlug: 'spotify',
                platformName: 'Spotify',
                externalUrl: 'https://open.spotify.com/album/NEW123',
                existingPublicationId: oldSpotifyPub.id,
                status: 'PUBLISHED',
              },
              {
                platformSlug: 'deezer',
                platformName: 'Deezer',
                externalUrl: 'https://www.deezer.com/album/1041551002',
                status: 'PUBLISHED',
              },
              {
                platformSlug: 'youtube-music',
                platformName: 'YouTube Music',
                externalUrl: 'https://music.youtube.com/playlist?list=OLAK5uy_test',
                status: 'PUBLISHED',
              },
              {
                platformSlug: 'apple-music',
                platformName: 'Apple Music',
                externalUrl: 'https://music.apple.com/us/album/6796287687?app=music',
                status: 'PUBLISHED',
              },
            ],
          }),
        }
      );
      assert.equal(importRes.status, 200);
      const importBody = (await importRes.json()) as {
        data: {createdCount: number; updatedCount: number; unchangedCount: number};
      };
      assert.equal(importBody.data.updatedCount, 1);
      assert.equal(importBody.data.createdCount, 3);

      // Reimportar os mesmos links não deve duplicar
      const reimportRes = await fetch(
        `${baseUrl}/api/v1/catalog/releases/${release.id}/smartlink/import`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            trackId: track.id,
            items: [
              {
                platformSlug: 'spotify',
                platformName: 'Spotify',
                externalUrl: 'https://open.spotify.com/album/NEW123',
                status: 'PUBLISHED',
              },
            ],
          }),
        }
      );
      assert.equal(reimportRes.status, 200);
      const reimportBody = (await reimportRes.json()) as {
        data: {createdCount: number; updatedCount: number; unchangedCount: number};
      };
      assert.equal(reimportBody.data.createdCount, 0);
      assert.equal(reimportBody.data.updatedCount, 0);
      assert.equal(reimportBody.data.unchangedCount, 1);

      const allPubs = await service.listPublications({releaseId: release.id});
      assert.equal(allPubs.length, 4, 'Não deve criar publicações duplicadas');
      const allPlatforms = await service.listExternalPlatforms();
      assert.equal(allPlatforms.length, SEED_EXTERNAL_PLATFORMS.length, 'Não deve duplicar plataformas');

      // Verifica preservação de metadados do lançamento e gravação
      const freshRelease = await service.getReleaseById(release.id);
      assert.equal(freshRelease.smartlinkUrl, 'https://somvibe.lnk.to/sg515514');
      assert.equal(freshRelease.presaveUrl, 'https://example.com/presave');
      assert.equal(freshRelease.upc, '8721554034519');
      const freshRec = await service.getRecordingById(recording.id);
      assert.equal(freshRec.isrc, 'BRXX12600001');

      // Verifica mapper público exibindo somente plataformas com publicação válida (sem TIDAL)
      const publicView = buildPublicProjectCatalogView({
        projectId: 'proj_endyx',
        showUpcomingSection: false,
        releases: [
          {
            id: release.id,
            projectId: release.projectId,
            title: release.title,
            releaseType: release.releaseType,
            status: release.status,
            isFeatured: true,
            releaseDate: release.releaseDate,
            showCountdown: false,
            presaveUrl: release.presaveUrl,
            coverUrl: null,
            recordings: [],
            publications: allPubs.map((p) => {
              const meta = allPlatforms.find((pl) => pl.id === p.platform.id);
              return {
                platformSlug: p.platform.slug,
                platformName: p.platform.name,
                platformSortOrder: meta?.sortOrder ?? 99,
                externalUrl: p.externalUrl,
                status: p.status,
                trackStatus: 'PUBLISHED',
                trackAccessLevel: 'PUBLIC',
              };
            }),
          },
        ],
      });
      assert.deepEqual(
        publicView.platformLinks.map((pl) => pl.platformSlug),
        ['spotify', 'apple-music', 'youtube-music', 'deezer']
      );
      assert.ok(!publicView.platformLinks.some((pl) => pl.platformSlug === 'tidal'));
    } finally {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });
});
