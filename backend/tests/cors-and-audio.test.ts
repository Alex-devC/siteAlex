/**
 * Testes automatizados de CORS, preflight OPTIONS, gravações/ISRC, upload e controle de acesso de áudio.
 * Execução: npx tsx --test backend/tests/cors-and-audio.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {after, before, describe, it} from 'node:test';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitealex-audio-test-'));
process.env.STORAGE_ROOT = tempStorageDir;
process.env.MAX_UPLOAD_SIZE_MB = '1';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000,http://127.0.0.1:3000';
process.env.APP_PUBLIC_URL = 'http://localhost:3000';
process.env.NODE_ENV = 'test';

import {createApp} from '../src/app.js';
import {CatalogService} from '../src/catalog/catalog.service.js';
import {InMemoryCatalogRepository} from '../src/catalog/InMemoryCatalogRepository.js';
import {resetCatalogServiceForTests, setCatalogServiceForTests} from '../src/catalog/index.js';
import {loadEnv} from '../src/config/env.js';
import {SEED_EXTERNAL_PLATFORMS, SEED_PROJECTS, SEED_VERSION_TYPES} from '../src/db/seedData.js';
import {
  resetMediaAssetRegistryForTests,
  setMemoryMediaRegistryForTests,
} from '../src/media/mediaAssetRegistry.js';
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

interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

function sendHttp(
  baseUrl: string,
  method: string,
  urlPath: string,
  options: {headers?: Record<string, string>; body?: Buffer | string} = {}
): Promise<RawResponse> {
  const target = new URL(urlPath, baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method,
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.on('error', reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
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

function createMinimalMp3Buffer(): Buffer {
  // Cabeçalho ID3v2 mínimo seguido de bytes de áudio simulado
  return Buffer.concat([
    Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10]),
    Buffer.alloc(32, 0xaa),
  ]);
}

describe('CORS, Preflight, Gravações/ISRC e Upload/Streaming de Áudio', () => {
  before(async () => {
    const storage = new LocalStorageProvider(tempStorageDir);
    await storage.ensureStructure();
  });

  after(async () => {
    resetCatalogServiceForTests();
    resetMediaAssetRegistryForTests();
    await fsp.rm(tempStorageDir, {recursive: true, force: true});
  });

  it('1. CORS em dev/preview: permite allowlist, same-origin HTTPS e OPTIONS preflight; bloqueia origem externa', async () => {
    setCatalogServiceForTests(createIsolatedCatalogService());
    setMemoryMediaRegistryForTests(true);
    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const previewHost = 'ais-dev-kemzky32b27wzfd6a5rtii-163044879519.us-west1.run.app';
    const previewOrigin = `https://${previewHost}`;

    try {
      // Same-origin HTTPS no preview (cenário real do AI Studio)
      const previewPost = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        headers: {
          'Content-Type': 'application/json',
          Origin: previewOrigin,
          'X-Forwarded-Proto': 'https',
          'X-Forwarded-Host': previewHost,
        },
        body: JSON.stringify({
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Preview CORS OK',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        }),
      });
      assert.equal(previewPost.status, 201);
      assert.equal(previewPost.headers['access-control-allow-origin'], previewOrigin);
      assert.equal(previewPost.headers['access-control-allow-credentials'], 'true');
      assert.notEqual(previewPost.headers['access-control-allow-origin'], '*');

      // Origem explicitamente listada em FRONTEND_ORIGIN
      const localGet = await sendHttp(baseUrl, 'GET', '/api/v1/catalog/projects', {
        headers: {Origin: 'http://localhost:3000'},
      });
      assert.equal(localGet.status, 200);
      assert.equal(localGet.headers['access-control-allow-origin'], 'http://localhost:3000');

      // OPTIONS preflight para POST/PATCH/DELETE com Content-Type, Authorization e X-File-Name
      for (const method of ['POST', 'PATCH', 'DELETE']) {
        const preflight = await sendHttp(baseUrl, 'OPTIONS', '/api/v1/catalog/recordings/abc/audio', {
          headers: {
            Origin: previewOrigin,
            'X-Forwarded-Proto': 'https',
            'X-Forwarded-Host': previewHost,
            'Access-Control-Request-Method': method,
            'Access-Control-Request-Headers': 'Content-Type, Authorization, X-File-Name, X-Overwrite',
          },
        });
        assert.equal(preflight.status, 204);
        assert.equal(preflight.headers['access-control-allow-origin'], previewOrigin);
        const allowedHeaders = String(preflight.headers['access-control-allow-headers'] ?? '').toLowerCase();
        assert.ok(allowedHeaders.includes('content-type'));
        assert.ok(allowedHeaders.includes('authorization'));
        assert.ok(allowedHeaders.includes('x-file-name'));
        assert.ok(allowedHeaders.includes('x-overwrite'));
      }

      // Origem externa não autorizada -> 403 CORS_FORBIDDEN
      const blocked = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://origem-nao-autorizada.example',
          'X-Forwarded-Proto': 'https',
          'X-Forwarded-Host': previewHost,
        },
        body: JSON.stringify({}),
      });
      assert.equal(blocked.status, 403);
      const blockedJson = JSON.parse(blocked.body.toString('utf8')) as {error: {code: string}};
      assert.equal(blockedJson.error.code, 'CORS_FORBIDDEN');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    }
  });

  it('2. CORS em produção: ignora X-Forwarded-Host forjado, exige allowlist explícita e mantém guard 403', async () => {
    const prodEnv = loadEnv({
      NODE_ENV: 'production',
      PORT: '3333',
      HOST: '127.0.0.1',
      FRONTEND_ORIGIN: 'https://oficial.alexfabianolongo.example',
      APP_PUBLIC_URL: 'https://oficial.alexfabianolongo.example',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/sitealex',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
      STORAGE_ROOT: tempStorageDir,
      MAX_UPLOAD_SIZE_MB: '1',
    });
    const app = createApp(prodEnv);
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Atacante forjando X-Forwarded-Host em produção deve ser bloqueado
      const spoofed = await sendHttp(baseUrl, 'GET', '/api/v1/health', {
        headers: {
          Origin: 'https://evil.example',
          'X-Forwarded-Proto': 'https',
          'X-Forwarded-Host': 'evil.example',
        },
      });
      assert.equal(spoofed.status, 403);

      // Origem oficial permitida funciona em rota pública, mas admin segue bloqueado (403 ADMIN_AUTH_NOT_CONFIGURED)
      const allowedHealth = await sendHttp(baseUrl, 'GET', '/api/v1/health', {
        headers: {Origin: 'https://oficial.alexfabianolongo.example'},
      });
      assert.equal(allowedHealth.status, 200);
      assert.equal(
        allowedHealth.headers['access-control-allow-origin'],
        'https://oficial.alexfabianolongo.example'
      );

      const prodAdmin = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        headers: {
          Origin: 'https://oficial.alexfabianolongo.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      assert.equal(prodAdmin.status, 403);
      const errJson = JSON.parse(prodAdmin.body.toString('utf8')) as {error: {code: string}};
      assert.equal(errJson.error.code, 'ADMIN_AUTH_NOT_CONFIGURED');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    }
  });

  it('3. Gravações, ISRC, upload de áudio válido, conflito/substituição, streaming Range e controle de acesso', async () => {
    setCatalogServiceForTests(createIsolatedCatalogService());
    setMemoryMediaRegistryForTests(true);

    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Limites de upload refletem MAX_UPLOAD_SIZE_MB=1
      const limitsRes = await sendHttp(baseUrl, 'GET', '/api/v1/catalog/upload-limits');
      assert.equal(limitsRes.status, 200);
      const limitsJson = JSON.parse(limitsRes.body.toString('utf8')) as {
        data: {maxUploadSizeMb: number; allowedAudioExtensions: string[]};
      };
      assert.equal(limitsJson.data.maxUploadSizeMb, 1);
      assert.ok(limitsJson.data.allowedAudioExtensions.includes('.wav'));
      assert.ok(limitsJson.data.allowedAudioExtensions.includes('.mp3'));

      // Cria música principal PUBLIC + allowLocalPlayback=true
      const mainRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Faixa Teste Audio',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
        }),
      });
      assert.equal(mainRes.status, 201);
      const mainTrack = (JSON.parse(mainRes.body.toString('utf8')) as {data: {id: string}}).data;

      // Cria versão derivada DJ_ONLY
      const djRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          projectId: 'proj_endyx',
          trackType: 'DERIVED',
          parentTrackId: mainTrack.id,
          title: 'Faixa Teste Audio (DJ Mix)',
          status: 'PUBLISHED',
          accessLevel: 'DJ_ONLY',
          allowLocalPlayback: true,
          allowDownload: false,
        }),
      });
      assert.equal(djRes.status, 201);
      const djTrack = (JSON.parse(djRes.body.toString('utf8')) as {data: {id: string}}).data;

      // Cria gravação principal com ISRC normalizado
      const recMainRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          trackId: mainTrack.id,
          title: 'Master Principal',
          isrc: 'br-xyz-26-00099',
          status: 'MASTERED',
        }),
      });
      assert.equal(recMainRes.status, 201);
      const recMain = (
        JSON.parse(recMainRes.body.toString('utf8')) as {data: {id: string; isrc: string | null}}
      ).data;
      assert.equal(recMain.isrc, 'BRXYZ2600099');

      // Gravação da versão derivada SEM ISRC (não herda da principal)
      const recDjRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/recordings', {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          trackId: djTrack.id,
          title: 'Master DJ Exclusivo',
          status: 'DRAFT',
        }),
      });
      assert.equal(recDjRes.status, 201);
      const recDj = (
        JSON.parse(recDjRes.body.toString('utf8')) as {data: {id: string; isrc: string | null}}
      ).data;
      assert.equal(recDj.isrc, null);

      // ISRC duplicado na versão derivada -> 409 DUPLICATE_ISRC
      const dupRes = await sendHttp(baseUrl, 'PATCH', `/api/v1/catalog/recordings/${recDj.id}`, {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({isrc: 'BRXYZ2600099'}),
      });
      assert.equal(dupRes.status, 409);

      // Upload WAV válido na gravação principal -> 201
      const wavBuf = createMinimalWavBuffer(128);
      const uploadRes = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(wavBuf.length),
          'X-File-Name': encodeURIComponent('Faixa Principal.wav'),
        },
        body: wavBuf,
      });
      assert.equal(uploadRes.status, 201);
      const uploadedData = (
        JSON.parse(uploadRes.body.toString('utf8')) as {
          data: {
            recording: {audioAssetId: string | null};
            audioAsset: {relativePath: string; visibility: string; sizeBytes: number};
          };
        }
      ).data;
      assert.ok(uploadedData.recording.audioAssetId);
      assert.equal(uploadedData.audioAsset.visibility, 'PUBLIC');
      assert.equal(uploadedData.audioAsset.relativePath, 'musicas/endyx/Faixa Principal.wav');
      assert.equal(uploadedData.audioAsset.sizeBytes, wavBuf.length);

      // Segundo upload com mesmo nome sem X-Overwrite -> 409 FILE_NAME_CONFLICT
      const conflictRes = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(wavBuf.length),
          'X-File-Name': encodeURIComponent('Faixa Principal.wav'),
        },
        body: wavBuf,
      });
      assert.equal(conflictRes.status, 409);

      // Substituição explícita com X-Overwrite: true -> 200
      const wavBuf2 = createMinimalWavBuffer(256);
      const overwriteRes = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(wavBuf2.length),
          'X-File-Name': encodeURIComponent('Faixa Principal.wav'),
          'X-Overwrite': 'true',
        },
        body: wavBuf2,
      });
      assert.equal(overwriteRes.status, 200);

      // Playback administrativo com Range -> 206 Partial Content
      const rangeRes = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {Range: 'bytes=0-15'},
      });
      assert.equal(rangeRes.status, 206);
      assert.equal(rangeRes.body.length, 16);
      assert.equal(rangeRes.headers['content-range'], `bytes 0-15/${wavBuf2.length}`);

      // Range inválido -> 416
      const badRangeRes = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {Range: 'bytes=99999-100000'},
      });
      assert.equal(badRangeRes.status, 416);

      // Playback público permitido enquanto PUBLISHED + PUBLIC + allowLocalPlayback=true
      const pubAudioRes = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/public/tracks/${mainTrack.id}/audio`);
      assert.equal(pubAudioRes.status, 200);
      assert.equal(pubAudioRes.body.length, wavBuf2.length);

      // Se a música passar para allowLocalPlayback=false, tanto rota pública quanto /media/public bloqueiam (403)
      const lockRes = await sendHttp(baseUrl, 'PATCH', `/api/v1/catalog/tracks/${mainTrack.id}`, {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({allowLocalPlayback: false}),
      });
      assert.equal(lockRes.status, 200);

      const blockedPubAudio = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/public/tracks/${mainTrack.id}/audio`);
      assert.equal(blockedPubAudio.status, 403);

      const blockedMediaPublic = await sendHttp(
        baseUrl,
        'GET',
        `/api/v1/media/public/${encodeURIComponent(uploadedData.audioAsset.relativePath).replaceAll('%2F', '/')}`
      );
      assert.equal(blockedMediaPublic.status, 403);

      // Upload na gravação DJ_ONLY vai para dj-network/promocionais/ com visibility PRIVATE_DJ
      const mp3Buf = createMinimalMp3Buffer();
      const djUpload = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recDj.id}/audio`, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(mp3Buf.length),
          'X-File-Name': encodeURIComponent('dj-promo.mp3'),
        },
        body: mp3Buf,
      });
      assert.equal(djUpload.status, 201);
      const djAsset = (
        JSON.parse(djUpload.body.toString('utf8')) as {
          data: {audioAsset: {relativePath: string; visibility: string}};
        }
      ).data.audioAsset;
      assert.equal(djAsset.visibility, 'PRIVATE_DJ');
      assert.equal(djAsset.relativePath, 'dj-network/promocionais/dj-promo.mp3');

      // Bloqueado no endpoint público de áudio (404) e em /media/public (403)
      const djPubTry = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/public/tracks/${djTrack.id}/audio`);
      assert.equal(djPubTry.status, 404);
      const djMediaTry = await sendHttp(baseUrl, 'GET', '/api/v1/media/public/dj-network/promocionais/dj-promo.mp3');
      assert.equal(djMediaTry.status, 403);

      // Validações negativas: extensão inválida, conteúdo falso renomeado para .mp3, vazio, e arquivo grande demais
      const badExt = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'text/plain',
          'X-File-Name': encodeURIComponent('malware.exe'),
        },
        body: Buffer.from('not audio'),
      });
      assert.equal(badExt.status, 400);

      const fakeMp3 = Buffer.from('<html><body>nao sou um mp3 real</body></html>');
      const badContent = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(fakeMp3.length),
          'X-File-Name': encodeURIComponent('disfarcado.mp3'),
        },
        body: fakeMp3,
      });
      assert.equal(badContent.status, 400);
      assert.equal(
        (JSON.parse(badContent.body.toString('utf8')) as {error: {code: string}}).error.code,
        'INVALID_AUDIO_CONTENT'
      );

      const emptyRes = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': '0',
          'X-File-Name': encodeURIComponent('vazio.wav'),
        },
        body: Buffer.alloc(0),
      });
      assert.equal(emptyRes.status, 400);

      // Arquivo acima de MAX_UPLOAD_SIZE_MB=1 (1 MB + 2048 bytes) -> 413 FILE_TOO_LARGE
      const oversizedWav = createMinimalWavBuffer(1024 * 1024 + 2048);
      const oversizeRes = await sendHttp(baseUrl, 'POST', `/api/v1/catalog/recordings/${recMain.id}/audio`, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(oversizedWav.length),
          'X-File-Name': encodeURIComponent('grande-demais.wav'),
        },
        body: oversizedWav,
      });
      assert.equal(oversizeRes.status, 413);
      assert.equal(
        (JSON.parse(oversizeRes.body.toString('utf8')) as {error: {code: string}}).error.code,
        'FILE_TOO_LARGE'
      );

      // Remoção do áudio limpa o vínculo e o arquivo físico
      const delAudio = await sendHttp(baseUrl, 'DELETE', `/api/v1/catalog/recordings/${recMain.id}/audio`);
      assert.equal(delAudio.status, 204);
      const metaAfter = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/recordings/${recMain.id}/audio/meta`);
      assert.equal(metaAfter.status, 200);
      assert.equal((JSON.parse(metaAfter.body.toString('utf8')) as {data: null}).data, null);
      assert.equal(
        fs.existsSync(path.join(tempStorageDir, 'musicas', 'endyx', 'Faixa Principal.wav')),
        false
      );
    } finally {
      await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    }
  });
});
