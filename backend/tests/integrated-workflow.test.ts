/**
 * Testes automatizados do fluxo integrado "Cadastrar e publicar música",
 * extração de metadados/capa ID3/APIC, staging temporário, atomicidade e
 * análise segura de gravações existentes.
 *
 * Execução: npx tsx --test backend/tests/integrated-workflow.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {after, before, describe, it} from 'node:test';

const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitealex-wizard-test-'));
process.env.STORAGE_ROOT = tempStorageDir;
process.env.MAX_UPLOAD_SIZE_MB = '10';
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
  upsertMediaAssetMetadata,
} from '../src/media/mediaAssetRegistry.js';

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

function parseJson<T>(res: RawResponse): T {
  return JSON.parse(res.body.toString('utf8')) as T;
}

/**
 * PNG 1x1 válido (RGB) com assinatura, IHDR, IDAT e IEND reais.
 */
function createMinimalPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
}

function encodeSyncsafeInt(value: number): Buffer {
  return Buffer.from([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f,
  ]);
}

function buildId3TextFrame(frameId: string, text: string): Buffer {
  const textBytes = Buffer.from(text, 'latin1');
  const payload = Buffer.concat([Buffer.from([0x00]), textBytes]); // ISO-8859-1
  const header = Buffer.alloc(10);
  header.write(frameId, 0, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  header.writeUInt16BE(0, 8);
  return Buffer.concat([header, payload]);
}

function buildId3ApicFrame(mimeType: string, imageData: Buffer, description = 'Cover'): Buffer {
  const payload = Buffer.concat([
    Buffer.from([0x00]), // ISO-8859-1
    Buffer.from(mimeType, 'latin1'),
    Buffer.from([0x00]), // null terminator
    Buffer.from([0x03]), // Picture type: Cover (front)
    Buffer.from(description, 'latin1'),
    Buffer.from([0x00]), // null terminator
    imageData,
  ]);
  const header = Buffer.alloc(10);
  header.write('APIC', 0, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  header.writeUInt16BE(0, 8);
  return Buffer.concat([header, payload]);
}

/**
 * Gera um MP3 válido com cabeçalho ID3v2.3 opcionalmente contendo capa APIC
 * seguido por frames MPEG-1 Layer 3 (128 kbps, 44100 Hz, ~2.0s de áudio).
 */
function createSyntheticMp3Buffer(options: {
  title?: string;
  artist?: string;
  album?: string;
  coverPng?: Buffer | null;
  frameCount?: number;
}): Buffer {
  const frames: Buffer[] = [];
  if (options.title) frames.push(buildId3TextFrame('TIT2', options.title));
  if (options.artist) frames.push(buildId3TextFrame('TPE1', options.artist));
  if (options.album) frames.push(buildId3TextFrame('TALB', options.album));
  if (options.coverPng) frames.push(buildId3ApicFrame('image/png', options.coverPng, 'Cover'));

  const id3Body = Buffer.concat(frames);
  const id3Header = Buffer.concat([
    Buffer.from('ID3', 'ascii'),
    Buffer.from([0x03, 0x00, 0x00]), // v2.3.0
    encodeSyncsafeInt(id3Body.length),
  ]);

  // MPEG-1 Layer 3, 128 kbps, 44100 Hz, Stereo, sem CRC (417 bytes/frame)
  const frameHeader = Buffer.from([0xff, 0xfb, 0x90, 0x00]);
  const mpegFrame = Buffer.alloc(417, 0);
  frameHeader.copy(mpegFrame, 0);

  const count = options.frameCount ?? 80; // 80 * 26.12ms ≈ 2.09s -> arredonda para 2s
  const mpegData = Buffer.concat(Array.from({length: count}, () => mpegFrame));

  return Buffer.concat([id3Header, id3Body, mpegData]);
}

async function listFilesRecursive(dirPath: string): Promise<string[]> {
  try {
    const entries = await fsp.readdir(dirPath, {withFileTypes: true});
    const out: string[] = [];
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        out.push(...(await listFilesRecursive(full)));
      } else {
        out.push(full);
      }
    }
    return out;
  } catch {
    return [];
  }
}

describe('Fluxo integrado: Cadastrar e publicar música', () => {
  let server: http.Server;
  let baseUrl = '';
  let libraryAssetId = '';

  const mp3WithCover = createSyntheticMp3Buffer({
    title: 'ID3 Baixada Ruido (Nao Deve Sobrescrever)',
    artist: 'Artista ID3',
    album: 'Album ID3',
    coverPng: createMinimalPngBuffer(),
    frameCount: 80,
  });

  const mp3WithoutCover = createSyntheticMp3Buffer({
    title: 'Faixa Sem Capa ID3',
    artist: 'Artista Sem Capa',
    coverPng: null,
    frameCount: 115, // ~3.0s
  });

  before(async () => {
    const env = loadEnv();
    setCatalogServiceForTests(createIsolatedCatalogService());
    setMemoryMediaRegistryForTests(true);

    // Garante uma imagem pública oficial na biblioteca para o teste de modo 'library'
    const libRelPath = 'imagens/projetos/endyx/oficial-biblioteca.png';
    const libFullPath = path.join(tempStorageDir, libRelPath);
    await fsp.mkdir(path.dirname(libFullPath), {recursive: true});
    const pngBuf = createMinimalPngBuffer();
    await fsp.writeFile(libFullPath, pngBuf);

    const registered = await upsertMediaAssetMetadata({
      originalName: 'oficial-biblioteca.png',
      storedFileName: 'oficial-biblioteca.png',
      category: 'imagens',
      projectId: 'proj_endyx',
      relativePath: libRelPath,
      extension: '.png',
      mimeType: 'image/png',
      sizeBytes: pngBuf.length,
      width: 1,
      height: 1,
      visibility: 'PUBLIC',
    });
    libraryAssetId = registered.id;

    const app = createApp(env);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    assert(address && typeof address === 'object');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    resetCatalogServiceForTests();
    resetMediaAssetRegistryForTests();
    await fsp.rm(tempStorageDir, {recursive: true, force: true});
  });

  it('1/4/5/6. cria Track + áudio + Recording + Release com capa APIC, duração real do backend e sem sobrescrever título pelas tags ID3', async () => {
    // 1. Stage do áudio com ID3 e capa APIC
    const stageRes = await sendHttp(
      baseUrl,
      'POST',
      '/api/v1/catalog/wizard/stage-audio?projectId=proj_endyx&accessLevel=PUBLIC&allowLocalPlayback=true',
      {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('Faixa Completa Teste.mp3'),
        },
        body: mp3WithCover,
      }
    );
    assert.equal(stageRes.status, 201, stageRes.body.toString('utf8'));
    const staged = parseJson<{
      data: {
        stagingId: string;
        metadata: {durationSeconds: number | null; tags: {title: string | null}};
        embeddedCover: {stagingId: string; mimeType: string; width: number | null; height: number | null} | null;
      };
    }>(stageRes).data;

    assert.ok(staged.stagingId);
    assert.equal(staged.metadata.durationSeconds, 2);
    assert.equal(staged.metadata.tags.title, 'ID3 Baixada Ruido (Nao Deve Sobrescrever)');
    assert.ok(staged.embeddedCover, 'Deveria detectar e extrair a capa embutida APIC');
    assert.equal(staged.embeddedCover?.mimeType, 'image/png');
    assert.equal(staged.embeddedCover?.width, 1);
    assert.equal(staged.embeddedCover?.height, 1);

    // 2. Publicação integrada — tenta enviar durationSeconds falso no payload para confirmar que backend ignora
    const publishRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Titulo Oficial Informado',
          versionLabel: 'Original Mix',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
          durationSeconds: 9999,
        },
        audio: {
          stagingId: staged.stagingId,
          overwrite: false,
        },
        recording: {
          mode: 'create',
          title: 'Titulo Oficial Informado — Master',
          isrc: 'BRTST2600001',
          status: 'RELEASED',
        },
        cover: {
          mode: 'staged',
          stagingId: staged.embeddedCover!.stagingId,
          overwrite: false,
        },
        release: {
          mode: 'create',
          title: 'Titulo Oficial Informado',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: true,
          releaseDate: '2026-12-28',
          showCountdown: false,
          discNumber: 1,
          trackNumber: 1,
        },
      }),
    });
    assert.equal(publishRes.status, 201, publishRes.body.toString('utf8'));
    const pub = parseJson<{
      data: {
        track: {id: string; title: string; durationSeconds: number | null; coverAssetId: string | null};
        recording: {id: string; isrc: string | null; durationSeconds: number | null; audioAssetId: string | null} | null;
        audioAsset: {relativePath: string; durationSeconds: number | null} | null;
        coverAsset: {id: string; relativePath: string} | null;
        release: {id: string; coverAssetId: string | null; coverAsset: {publicUrl: string | null} | null} | null;
        durationAppliedSeconds: number | null;
      };
    }>(publishRes).data;

    assert.equal(pub.track.title, 'Titulo Oficial Informado');
    assert.equal(pub.track.durationSeconds, 2);
    assert.equal(pub.track.coverAssetId, null, 'Capa do lançamento não deve contaminar Track.coverAssetId');
    assert.equal(pub.recording?.isrc, 'BRTST2600001');
    assert.equal(pub.recording?.durationSeconds, 2);
    assert.equal(pub.audioAsset?.durationSeconds, 2);
    assert.equal(pub.durationAppliedSeconds, 2);
    assert.ok(pub.coverAsset?.relativePath.startsWith('imagens/projetos/endyx/'));
    assert.equal(pub.release?.coverAssetId, pub.coverAsset?.id);
    assert.ok(pub.release?.coverAsset?.publicUrl?.includes('/api/v1/media/public/'));

    // Confirma que os arquivos temporários de staging foram removidos após confirmação
    const tempFiles = await listFilesRecursive(path.join(tempStorageDir, 'temp'));
    assert.equal(tempFiles.length, 0, 'Staging temporário deveria ser limpo após publicação');
  });

  it('2/9. cria música sem ISRC e com áudio sem capa APIC', async () => {
    const stageRes = await sendHttp(
      baseUrl,
      'POST',
      '/api/v1/catalog/wizard/stage-audio?projectId=proj_endyx&accessLevel=PUBLIC&allowLocalPlayback=true',
      {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('Faixa Sem ISRC Sem Capa.mp3'),
        },
        body: mp3WithoutCover,
      }
    );
    assert.equal(stageRes.status, 201);
    const staged = parseJson<{
      data: {stagingId: string; embeddedCover: unknown; metadata: {durationSeconds: number | null}};
    }>(stageRes).data;
    assert.equal(staged.embeddedCover, null);
    assert.equal(staged.metadata.durationSeconds, 3);

    const publishRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Faixa Sem ISRC',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        audio: {stagingId: staged.stagingId},
        recording: {
          mode: 'create',
          title: 'Faixa Sem ISRC — Demo',
          isrc: null,
          status: 'DRAFT',
        },
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(publishRes.status, 201, publishRes.body.toString('utf8'));
    const pub = parseJson<{
      data: {
        track: {id: string; durationSeconds: number | null};
        recording: {isrc: string | null} | null;
        release: unknown;
      };
    }>(publishRes).data;
    assert.equal(pub.recording?.isrc, null, 'ISRC não deve ser gerado automaticamente');
    assert.equal(pub.track.durationSeconds, 3);
    assert.equal(pub.release, null);
  });

  it('3. rejeita ISRC inválido (400) e ISRC duplicado (409)', async () => {
    const badRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'ISRC Invalido',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        recording: {
          mode: 'create',
          title: 'ISRC Invalido Rec',
          isrc: 'INVALIDO',
          status: 'DRAFT',
        },
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(badRes.status, 400);

    const dupRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'ISRC Duplicado',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        recording: {
          mode: 'create',
          title: 'ISRC Duplicado Rec',
          isrc: 'BRTST2600001',
          status: 'DRAFT',
        },
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('7. aceita upload manual de capa PNG e rejeita SVG (400)', async () => {
    const pngStageRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/stage-cover', {
      headers: {
        'Content-Type': 'image/png',
        'X-File-Name': encodeURIComponent('capa-manual.png'),
      },
      body: createMinimalPngBuffer(),
    });
    assert.equal(pngStageRes.status, 201, pngStageRes.body.toString('utf8'));
    const pngStaged = parseJson<{data: {stagingId: string; mimeType: string}}>(pngStageRes).data;
    assert.equal(pngStaged.mimeType, 'image/png');

    // Descarta a capa manual depois de validar
    const delRes = await sendHttp(
      baseUrl,
      'DELETE',
      `/api/v1/catalog/wizard/staging/${pngStaged.stagingId}`
    );
    assert.equal(delRes.status, 204);

    // SVG deve ser rejeitado
    const svgStageRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/stage-cover', {
      headers: {
        'Content-Type': 'image/svg+xml',
        'X-File-Name': encodeURIComponent('malicioso.svg'),
      },
      body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    });
    assert.equal(svgStageRes.status, 400);
  });

  it('8. vincula capa existente da biblioteca de imagens ao Release', async () => {
    const publishRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Faixa Capa Biblioteca',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
        },
        recording: {
          mode: 'create',
          title: 'Faixa Capa Biblioteca — Master',
          status: 'RELEASED',
        },
        cover: {
          mode: 'library',
          mediaAssetId: libraryAssetId,
        },
        release: {
          mode: 'create',
          title: 'Faixa Capa Biblioteca',
          releaseType: 'SINGLE',
          status: 'RELEASED',
          isFeatured: false,
          showCountdown: false,
          discNumber: 1,
          trackNumber: 1,
        },
      }),
    });
    assert.equal(publishRes.status, 201, publishRes.body.toString('utf8'));
    const pub = parseJson<{
      data: {
        track: {coverAssetId: string | null};
        release: {coverAssetId: string | null; coverAsset: {id: string; publicUrl: string | null} | null} | null;
      };
    }>(publishRes).data;
    assert.equal(pub.track.coverAssetId, null);
    assert.equal(pub.release?.coverAssetId, libraryAssetId);
    assert.equal(pub.release?.coverAsset?.id, libraryAssetId);
  });

  it('10. detecta conflito de nome de arquivo no destino (409) e permite sobrescrever quando autorizado', async () => {
    const stage1 = await sendHttp(
      baseUrl,
      'POST',
      '/api/v1/catalog/wizard/stage-audio?projectId=proj_endyx&accessLevel=PUBLIC&allowLocalPlayback=true',
      {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('Faixa Completa Teste.mp3'),
        },
        body: mp3WithoutCover,
      }
    );
    assert.equal(stage1.status, 201);
    const s1Data = parseJson<{
      data: {stagingId: string; destinationConflict: {exists: boolean} | null};
    }>(stage1).data;
    assert.equal(s1Data.destinationConflict?.exists, true);

    const conflictRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Conflito Sem Overwrite',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
        },
        audio: {stagingId: s1Data.stagingId, overwrite: false},
        recording: {mode: 'create', title: 'Conflito Rec', status: 'DRAFT'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(conflictRes.status, 409);

    const overwriteRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Conflito Com Overwrite',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
        },
        audio: {stagingId: s1Data.stagingId, overwrite: true},
        recording: {mode: 'create', title: 'Conflito Overwrite Rec', status: 'DRAFT'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(overwriteRes.status, 201, overwriteRes.body.toString('utf8'));
  });

  it('11. rollback de arquivos finais se a gravação no banco falhar (nenhum arquivo órfão)', async () => {
    const stageRes = await sendHttp(
      baseUrl,
      'POST',
      '/api/v1/catalog/wizard/stage-audio?projectId=proj_orvixi&accessLevel=PUBLIC&allowLocalPlayback=true',
      {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('Orfao Nao Deve Ficar.mp3'),
        },
        body: mp3WithCover,
      }
    );
    assert.equal(stageRes.status, 201);
    const staged = parseJson<{
      data: {stagingId: string; embeddedCover: {stagingId: string}};
    }>(stageRes).data;

    // Força erro 409 de ISRC duplicado após staging
    const failRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_orvixi',
          trackType: 'PRIMARY',
          title: 'Falha Atomica',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        audio: {stagingId: staged.stagingId, overwrite: false},
        recording: {
          mode: 'create',
          title: 'Falha Atomica Rec',
          isrc: 'BRTST2600001', // já existente
          status: 'DRAFT',
        },
        cover: {mode: 'staged', stagingId: staged.embeddedCover.stagingId},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(failRes.status, 409);

    const orvixiAudioFiles = await listFilesRecursive(path.join(tempStorageDir, 'musicas', 'orvixi'));
    const orvixiImageFiles = await listFilesRecursive(
      path.join(tempStorageDir, 'imagens', 'projetos', 'orvixi')
    );
    assert.equal(orvixiAudioFiles.length, 0, 'Áudio órfão não pode permanecer após rollback');
    assert.equal(orvixiImageFiles.length, 0, 'Capa órfã não pode permanecer após rollback');

    // Descarta staging para manter diretório limpo
    await sendHttp(baseUrl, 'DELETE', `/api/v1/catalog/wizard/staging/${staged.stagingId}`);
  });

  it('12. descarta áudio em staging e remove capa embutida associada em cascata', async () => {
    const stageRes = await sendHttp(
      baseUrl,
      'POST',
      '/api/v1/catalog/wizard/stage-audio?projectId=proj_endyx',
      {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('Descarte Cascata.mp3'),
        },
        body: mp3WithCover,
      }
    );
    assert.equal(stageRes.status, 201);
    const staged = parseJson<{
      data: {stagingId: string; embeddedCover: {stagingId: string}};
    }>(stageRes).data;

    const delRes = await sendHttp(
      baseUrl,
      'DELETE',
      `/api/v1/catalog/wizard/staging/${staged.stagingId}`
    );
    assert.equal(delRes.status, 204);

    // Tenta ler capa embutida descartada -> deve retornar 404
    const coverAfterRes = await sendHttp(
      baseUrl,
      'GET',
      `/api/v1/catalog/wizard/staging/${staged.embeddedCover.stagingId}/cover`
    );
    assert.equal(coverAfterRes.status, 404);
  });

  it('13. analisa gravação existente em modo somente leitura e preenche duração nula sem alterar ISRC ou MP3 original', async () => {
    // Cria Track + Recording sem duração (como "The Choice Was Always Yours") e anexa MP3 via disco
    const trackRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Legada Sem Duracao',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        allowLocalPlayback: true,
        allowDownload: true,
      }),
    });
    assert.equal(trackRes.status, 201);
    const track = parseJson<{data: {id: string}}>(trackRes).data;

    const recRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/recordings', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        trackId: track.id,
        title: 'Faixa Legada — Master',
        isrc: 'BRLEG2600099',
        status: 'RELEASED',
        durationSeconds: null,
      }),
    });
    assert.equal(recRes.status, 201);
    const rec = parseJson<{data: {id: string}}>(recRes).data;

    const legacyRelPath = 'musicas/endyx/Faixa Legada.mp3';
    const legacyFullPath = path.join(tempStorageDir, legacyRelPath);
    await fsp.mkdir(path.dirname(legacyFullPath), {recursive: true});
    await fsp.writeFile(legacyFullPath, mp3WithCover);
    const asset = await upsertMediaAssetMetadata({
      originalName: 'Faixa Legada.mp3',
      storedFileName: 'Faixa Legada.mp3',
      category: 'musicas',
      projectId: 'proj_endyx',
      relativePath: legacyRelPath,
      extension: '.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: mp3WithCover.length,
      visibility: 'PUBLIC',
    });

    await sendHttp(baseUrl, 'PATCH', `/api/v1/catalog/recordings/${rec.id}`, {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({audioAssetId: asset.id}),
    });

    // Análise somente leitura
    const analyzeRes = await sendHttp(
      baseUrl,
      'GET',
      `/api/v1/catalog/recordings/${rec.id}/analyze?stageCover=false`
    );
    assert.equal(analyzeRes.status, 200, analyzeRes.body.toString('utf8'));
    const analysis = parseJson<{
      data: {
        metadata: {durationSeconds: number | null};
        hasEmbeddedCover: boolean;
        currentDurations: {
          trackDurationSeconds: number | null;
          recordingDurationSeconds: number | null;
          mediaAssetDurationSeconds: number | null;
        };
      };
    }>(analyzeRes).data;

    assert.equal(analysis.metadata.durationSeconds, 2);
    assert.equal(analysis.hasEmbeddedCover, true);
    assert.equal(analysis.currentDurations.trackDurationSeconds, null);
    assert.equal(analysis.currentDurations.recordingDurationSeconds, null);

    // Preenche apenas campos nulos
    const applyRes = await sendHttp(
      baseUrl,
      'POST',
      `/api/v1/catalog/recordings/${rec.id}/apply-duration`,
      {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({onlyIfNull: true}),
      }
    );
    assert.equal(applyRes.status, 200, applyRes.body.toString('utf8'));
    const applied = parseJson<{
      data: {
        updatedTrack: boolean;
        updatedRecording: boolean;
        updatedMediaAsset: boolean;
        recording: {isrc: string; durationSeconds: number};
        track: {durationSeconds: number};
      };
    }>(applyRes).data;

    assert.equal(applied.updatedTrack, true);
    assert.equal(applied.updatedRecording, true);
    assert.equal(applied.updatedMediaAsset, true);
    assert.equal(applied.recording.isrc, 'BRLEG2600099');
    assert.equal(applied.recording.durationSeconds, 2);
    assert.equal(applied.track.durationSeconds, 2);

    // Executar novamente com onlyIfNull não deve sobrescrever
    const applyAgainRes = await sendHttp(
      baseUrl,
      'POST',
      `/api/v1/catalog/recordings/${rec.id}/apply-duration`,
      {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({onlyIfNull: true}),
      }
    );
    assert.equal(applyAgainRes.status, 200);
    const again = parseJson<{
      data: {updatedTrack: boolean; updatedRecording: boolean; updatedMediaAsset: boolean};
    }>(applyAgainRes).data;
    assert.equal(again.updatedTrack, false);
    assert.equal(again.updatedRecording, false);
    assert.equal(again.updatedMediaAsset, false);

    // Arquivo MP3 original permanece byte-for-byte idêntico
    const afterBytes = await fsp.readFile(legacyFullPath);
    assert.ok(afterBytes.equals(mp3WithCover));
  });

  it('14. versão derivada respeita hierarquia sem herdar ISRC e não vaza faixas DRAFT/RESTRICTED no endpoint público', async () => {
    const parentRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_grito-220',
          trackType: 'PRIMARY',
          title: 'Musica Principal Privada',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        recording: {
          mode: 'create',
          title: 'Principal Privada Rec',
          isrc: 'BRGRT2600010',
          status: 'DRAFT',
        },
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(parentRes.status, 201);
    const parent = parseJson<{data: {track: {id: string}}}>(parentRes).data;

    const derivedRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_grito-220',
          trackType: 'DERIVED',
          parentTrackId: parent.track.id,
          title: 'Musica Principal Privada (Extended)',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        recording: {
          mode: 'create',
          title: 'Extended Rec',
          isrc: null,
          status: 'DRAFT',
        },
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(derivedRes.status, 201);
    const derived = parseJson<{
      data: {
        track: {parentTrackId: string; trackType: string};
        recording: {isrc: string | null};
      };
    }>(derivedRes).data;
    assert.equal(derived.track.trackType, 'DERIVED');
    assert.equal(derived.track.parentTrackId, parent.track.id);
    assert.equal(derived.recording.isrc, null, 'Versão derivada não pode herdar ISRC da mãe');

    // Tentativa de ler pasta temp pela rota pública de mídia deve ser bloqueada
    const tempBlockRes = await sendHttp(baseUrl, 'GET', '/api/v1/media/public/temp/secret.mp3');
    assert.ok(tempBlockRes.status === 403 || tempBlockRes.status === 404);
  });

  it('11. edita ISRC, UPC/EAN, presaveUrl e smartlinkUrl em registros existentes sem duplicar e valida conflito 409', async () => {
    // Cria 2 registros independentes (A e B)
    const createA = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_orvixi',
          trackType: 'PRIMARY',
          title: 'Revisao Existente A',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        recording: {mode: 'create', title: 'Rec A', isrc: 'BRORV2600101', status: 'DRAFT'},
        cover: {mode: 'none'},
        release: {
          mode: 'create',
          title: 'Release A',
          releaseType: 'SINGLE',
          status: 'UPCOMING',
          isFeatured: false,
          showCountdown: false,
          upc: '7890000000011',
          presaveUrl: 'https://presave.example.com/a',
          smartlinkUrl: 'https://smart.example.com/a',
          discNumber: 1,
          trackNumber: 1,
        },
      }),
    });
    assert.equal(createA.status, 201, createA.body.toString('utf8'));
    const dataA = parseJson<{
      data: {track: {id: string}; recording: {id: string}; release: {id: string}};
    }>(createA).data;

    const createB = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_orvixi',
          trackType: 'PRIMARY',
          title: 'Revisao Existente B',
          status: 'DRAFT',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        recording: {mode: 'create', title: 'Rec B', isrc: 'BRORV2600102', status: 'DRAFT'},
        cover: {mode: 'none'},
        release: {
          mode: 'create',
          title: 'Release B',
          releaseType: 'SINGLE',
          status: 'DRAFT',
          isFeatured: false,
          showCountdown: false,
          upc: '7890000000022',
          discNumber: 1,
          trackNumber: 1,
        },
      }),
    });
    assert.equal(createB.status, 201, createB.body.toString('utf8'));

    // Conflito de ISRC ao editar gravação existente -> 409
    const dupIsrcRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: dataA.track.id},
        recording: {mode: 'existing', recordingId: dataA.recording.id, isrc: 'BRORV2600102'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(dupIsrcRes.status, 409);

    // Conflito de UPC ao editar lançamento existente -> 409
    const dupUpcRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: dataA.track.id},
        recording: {mode: 'existing', recordingId: dataA.recording.id},
        cover: {mode: 'none'},
        release: {
          mode: 'existing',
          releaseId: dataA.release.id,
          discNumber: 1,
          trackNumber: 1,
          upc: '7890000000022',
        },
      }),
    });
    assert.equal(dupUpcRes.status, 409);

    // Edição válida no modo existing (ISRC, UPC, Smartlink, Pre-save e permissões)
    const editRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'existing',
          trackId: dataA.track.id,
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: true,
        },
        recording: {
          mode: 'existing',
          recordingId: dataA.recording.id,
          isrc: 'BRORV2600199',
        },
        cover: {mode: 'none'},
        release: {
          mode: 'existing',
          releaseId: dataA.release.id,
          discNumber: 1,
          trackNumber: 1,
          upc: '7890000000099',
          presaveUrl: 'https://presave.example.com/a-v2',
          smartlinkUrl: 'https://smart.example.com/a-v2',
          status: 'RELEASED',
        },
      }),
    });
    assert.equal(editRes.status, 201, editRes.body.toString('utf8'));
    const edited = parseJson<{
      data: {
        track: {
          id: string;
          status: string;
          accessLevel: string;
          allowLocalPlayback: boolean;
          allowDownload: boolean;
        };
        recording: {id: string; isrc: string | null};
        release: {
          id: string;
          upc: string | null;
          presaveUrl: string | null;
          smartlinkUrl: string | null;
          status: string;
        };
      };
    }>(editRes).data;

    assert.equal(edited.track.id, dataA.track.id);
    assert.equal(edited.track.status, 'PUBLISHED');
    assert.equal(edited.track.accessLevel, 'PUBLIC');
    assert.equal(edited.track.allowLocalPlayback, true);
    assert.equal(edited.track.allowDownload, true);
    assert.equal(edited.recording.id, dataA.recording.id);
    assert.equal(edited.recording.isrc, 'BRORV2600199');
    assert.equal(edited.release.id, dataA.release.id);
    assert.equal(edited.release.upc, '7890000000099');
    assert.equal(edited.release.presaveUrl, 'https://presave.example.com/a-v2');
    assert.equal(edited.release.smartlinkUrl, 'https://smart.example.com/a-v2');
    assert.equal(edited.release.status, 'RELEASED');

    // Limpeza explícita para null
    const clearRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: dataA.track.id},
        recording: {mode: 'existing', recordingId: dataA.recording.id, isrc: null},
        cover: {mode: 'none'},
        release: {
          mode: 'existing',
          releaseId: dataA.release.id,
          discNumber: 1,
          trackNumber: 1,
          upc: null,
          presaveUrl: null,
          smartlinkUrl: null,
        },
      }),
    });
    assert.equal(clearRes.status, 201, clearRes.body.toString('utf8'));
    const cleared = parseJson<{
      data: {
        recording: {isrc: string | null};
        release: {upc: string | null; presaveUrl: string | null; smartlinkUrl: string | null};
      };
    }>(clearRes).data;
    assert.equal(cleared.recording.isrc, null);
    assert.equal(cleared.release.upc, null);
    assert.equal(cleared.release.presaveUrl, null);
    assert.equal(cleared.release.smartlinkUrl, null);
  });

  it('12. PATCH /tracks/:id preserva controles independentes e GET/POST audio-visibility detecta e sincroniza desalinhamento', async () => {
    // Stage e publica uma faixa inicialmente RESTRICTED com áudio privado
    const stageRes = await sendHttp(
      baseUrl,
      'POST',
      '/api/v1/catalog/wizard/stage-audio?projectId=proj_endyx&accessLevel=RESTRICTED&allowLocalPlayback=false',
      {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-File-Name': encodeURIComponent('reclassificar-teste.mp3'),
        },
        body: mp3WithoutCover,
      }
    );
    assert.equal(stageRes.status, 201);
    const staged = parseJson<{data: {stagingId: string}}>(stageRes).data;

    const createRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Faixa Reclassificar',
          status: 'PUBLISHED',
          accessLevel: 'RESTRICTED',
          allowLocalPlayback: false,
          allowDownload: false,
        },
        audio: {stagingId: staged.stagingId},
        recording: {mode: 'create', title: 'Rec Reclassificar', status: 'RELEASED'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(createRes.status, 201);
    const created = parseJson<{
      data: {track: {id: string}; audioAsset: {visibility: string; relativePath: string}};
    }>(createRes).data;
    assert.equal(created.audioAsset.visibility, 'ADMIN_ONLY');

    // Atualiza Track para PUBLIC + allowLocalPlayback=true (allowDownload permanece false)
    const patchRes = await sendHttp(
      baseUrl,
      'PATCH',
      `/api/v1/catalog/tracks/${created.track.id}`,
      {
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({accessLevel: 'PUBLIC', allowLocalPlayback: true}),
      }
    );
    assert.equal(patchRes.status, 200);
    const patched = parseJson<{
      data: {accessLevel: string; allowLocalPlayback: boolean; allowDownload: boolean};
    }>(patchRes).data;
    assert.equal(patched.accessLevel, 'PUBLIC');
    assert.equal(patched.allowLocalPlayback, true);
    assert.equal(patched.allowDownload, false);

    // Diagnóstico deve detectar desalinhamento entre Track (PUBLIC) e MediaAsset (ADMIN_ONLY)
    const diagRes = await sendHttp(
      baseUrl,
      'GET',
      `/api/v1/catalog/tracks/${created.track.id}/audio-visibility`
    );
    assert.equal(diagRes.status, 200);
    const diag = parseJson<{
      data: {hasMismatch: boolean; items: Array<{aligned: boolean; currentVisibility: string; expectedVisibility: string}>};
    }>(diagRes).data;
    assert.equal(diag.hasMismatch, true);
    assert.equal(diag.items[0].currentVisibility, 'ADMIN_ONLY');
    assert.equal(diag.items[0].expectedVisibility, 'PUBLIC');

    // Sincronização explícita move o arquivo para musicas/endyx/ com visibility PUBLIC
    const syncRes = await sendHttp(
      baseUrl,
      'POST',
      `/api/v1/catalog/tracks/${created.track.id}/audio-visibility/sync`
    );
    assert.equal(syncRes.status, 200, syncRes.body.toString('utf8'));
    const synced = parseJson<{
      data: {
        movedCount: number;
        status: {hasMismatch: boolean; items: Array<{aligned: boolean; currentVisibility: string; relativePath: string}>};
      };
    }>(syncRes).data;
    assert.equal(synced.movedCount, 1);
    assert.equal(synced.status.hasMismatch, false);
    assert.equal(synced.status.items[0].currentVisibility, 'PUBLIC');
    assert.ok(synced.status.items[0].relativePath.startsWith('musicas/endyx/'));
  });

  it('13. CRUD completo de publicações externas em /api/v1/catalog/publications', async () => {
    const platformsRes = await sendHttp(baseUrl, 'GET', '/api/v1/catalog/platforms');
    assert.equal(platformsRes.status, 200);
    const platforms = parseJson<{data: Array<{id: string}>}>(platformsRes).data;
    assert.ok(platforms.length > 0);

    const trackRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/tracks', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        projectId: 'proj_endyx',
        trackType: 'PRIMARY',
        title: 'Faixa Publicacao CRUD',
        status: 'DRAFT',
        accessLevel: 'RESTRICTED',
        allowLocalPlayback: false,
        allowDownload: false,
      }),
    });
    assert.equal(trackRes.status, 201);
    const track = parseJson<{data: {id: string}}>(trackRes).data;

    const postPub = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/publications', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        trackId: track.id,
        platformId: platforms[0].id,
        publicationType: 'STREAMING',
        status: 'PUBLISHED',
        externalUrl: 'https://open.spotify.com/track/test123',
      }),
    });
    assert.equal(postPub.status, 201, postPub.body.toString('utf8'));
    const pub = parseJson<{data: {id: string; externalUrl: string | null}}>(postPub).data;
    assert.equal(pub.externalUrl, 'https://open.spotify.com/track/test123');

    const patchPub = await sendHttp(baseUrl, 'PATCH', `/api/v1/catalog/publications/${pub.id}`, {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status: 'ARCHIVED', externalUrl: null}),
    });
    assert.equal(patchPub.status, 200);
    const patchedPub = parseJson<{data: {status: string; externalUrl: string | null}}>(patchPub).data;
    assert.equal(patchedPub.status, 'ARCHIVED');
    assert.equal(patchedPub.externalUrl, null);

    const delPub = await sendHttp(baseUrl, 'DELETE', `/api/v1/catalog/publications/${pub.id}`);
    assert.equal(delPub.status, 204);
  });

  it('14. edita título e descrição independentemente em música existente, permite limpar descrição (null) e preserva demais registros', async () => {
    const createRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'create',
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'Faixa Existente Etapa A',
          description: 'Descricao original Etapa A',
          status: 'PUBLISHED',
          accessLevel: 'DJ_ONLY',
          allowLocalPlayback: true,
          allowDownload: false,
        },
        recording: {
          mode: 'create',
          title: 'Gravacao Etapa A',
          isrc: 'BRETA2600001',
          status: 'MASTERED',
        },
        cover: {mode: 'none'},
        release: {
          mode: 'create',
          title: 'Lancamento Etapa A',
          slug: 'lancamento-etapa-a',
          releaseType: 'SINGLE',
          status: 'UPCOMING',
          isFeatured: false,
          showCountdown: false,
          upc: '7890000000801',
          presaveUrl: 'https://example.com/presave-eta',
          smartlinkUrl: 'https://example.com/smart-eta',
          discNumber: 1,
          trackNumber: 1,
        },
      }),
    });
    assert.equal(createRes.status, 201, createRes.body.toString('utf8'));
    const created = parseJson<{
      data: {
        track: {id: string; title: string; description: string | null};
        recording: {id: string; isrc: string | null};
        release: {id: string; upc: string | null; presaveUrl: string | null; smartlinkUrl: string | null};
      };
    }>(createRes).data;

    // 1. Editar somente o título
    const onlyTitleRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: created.track.id, title: 'Faixa Existente Titulo Novo'},
        recording: {mode: 'skip'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(onlyTitleRes.status, 201, onlyTitleRes.body.toString('utf8'));
    const afterOnlyTitle = parseJson<{
      data: {
        track: {
          id: string;
          title: string;
          description: string | null;
          status: string;
          accessLevel: string;
          allowLocalPlayback: boolean;
          allowDownload: boolean;
          recordings: Array<{id: string; isrc: string | null}>;
        };
      };
    }>(onlyTitleRes).data.track;
    assert.equal(afterOnlyTitle.id, created.track.id);
    assert.equal(afterOnlyTitle.title, 'Faixa Existente Titulo Novo');
    assert.equal(afterOnlyTitle.description, 'Descricao original Etapa A');
    assert.equal(afterOnlyTitle.status, 'PUBLISHED');
    assert.equal(afterOnlyTitle.accessLevel, 'DJ_ONLY');
    assert.equal(afterOnlyTitle.allowLocalPlayback, true);
    assert.equal(afterOnlyTitle.allowDownload, false);
    assert.equal(afterOnlyTitle.recordings.length, 1);
    assert.equal(afterOnlyTitle.recordings[0].isrc, 'BRETA2600001');

    // 2. Editar somente a descrição
    const onlyDescRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'existing',
          trackId: created.track.id,
          description: 'Somente descricao alterada',
        },
        recording: {mode: 'skip'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(onlyDescRes.status, 201);
    const afterOnlyDesc = parseJson<{
      data: {track: {title: string; description: string | null}};
    }>(onlyDescRes).data.track;
    assert.equal(afterOnlyDesc.title, 'Faixa Existente Titulo Novo');
    assert.equal(afterOnlyDesc.description, 'Somente descricao alterada');

    // 3. Editar ambos
    const bothRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {
          mode: 'existing',
          trackId: created.track.id,
          title: 'Faixa Ambos Alterados',
          description: 'Descricao ambos alterados',
        },
        recording: {mode: 'skip'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(bothRes.status, 201);
    const afterBoth = parseJson<{
      data: {track: {title: string; description: string | null}};
    }>(bothRes).data.track;
    assert.equal(afterBoth.title, 'Faixa Ambos Alterados');
    assert.equal(afterBoth.description, 'Descricao ambos alterados');

    // 4. Não alterar nenhum dos dois
    const noneRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: created.track.id},
        recording: {mode: 'skip'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(noneRes.status, 201);
    const afterNone = parseJson<{
      data: {track: {title: string; description: string | null}};
    }>(noneRes).data.track;
    assert.equal(afterNone.title, 'Faixa Ambos Alterados');
    assert.equal(afterNone.description, 'Descricao ambos alterados');

    // 5. Título vazio deve falhar com HTTP 400
    const emptyTitleRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: created.track.id, title: '   '},
        recording: {mode: 'skip'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(emptyTitleRes.status, 400);

    // 6. Limpar descrição explicitamente com null
    const clearDescRes = await sendHttp(baseUrl, 'POST', '/api/v1/catalog/wizard/publish', {
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        track: {mode: 'existing', trackId: created.track.id, description: null},
        recording: {mode: 'skip'},
        cover: {mode: 'none'},
        release: {mode: 'skip'},
      }),
    });
    assert.equal(clearDescRes.status, 201);
    const afterClear = parseJson<{
      data: {track: {id: string; title: string; description: string | null; recordings: Array<{id: string}>}};
    }>(clearDescRes).data.track;
    assert.equal(afterClear.title, 'Faixa Ambos Alterados');
    assert.equal(afterClear.description, null);
    assert.equal(afterClear.recordings.length, 1);

    // 7. Lançamento e campos relacionados permanecem intactos e sem duplicação
    const relRes = await sendHttp(baseUrl, 'GET', `/api/v1/catalog/releases/${created.release.id}`);
    assert.equal(relRes.status, 200);
    const relData = parseJson<{
      data: {
        upc: string | null;
        presaveUrl: string | null;
        smartlinkUrl: string | null;
        recordings: Array<{recordingId: string}>;
      };
    }>(relRes).data;
    assert.equal(relData.upc, '7890000000801');
    assert.equal(relData.presaveUrl, 'https://example.com/presave-eta');
    assert.equal(relData.smartlinkUrl, 'https://example.com/smart-eta');
    assert.equal(relData.recordings.length, 1);
  });
});
