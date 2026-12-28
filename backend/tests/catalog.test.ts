/**
 * Testes automatizados das regras críticas do Catálogo Musical (Etapa 2.1).
 * Execução: npx tsx --test backend/tests/catalog.test.ts
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import {describe, it} from 'node:test';
import {createApp} from '../src/app.js';
import {CatalogService} from '../src/catalog/catalog.service.js';
import {InMemoryCatalogRepository} from '../src/catalog/InMemoryCatalogRepository.js';
import {resetCatalogServiceForTests, setCatalogServiceForTests} from '../src/catalog/index.js';
import {SEED_EXTERNAL_PLATFORMS, SEED_PROJECTS, SEED_VERSION_TYPES} from '../src/db/seedData.js';
import {AppError} from '../src/middlewares/errorHandler.js';

function createTestService() {
  const repo = new InMemoryCatalogRepository({
    projects: SEED_PROJECTS.map((p) => ({
      id: `proj_${p.slug}`,
      slug: p.slug,
      name: p.name,
      projectCode: p.projectCode,
      status: 'PUBLISHED',
    })),
    versionTypes: SEED_VERSION_TYPES.map((vt) => ({...vt})),
    platforms: SEED_EXTERNAL_PLATFORMS.map((pl) => ({...pl})),
  });
  return new CatalogService(repo);
}

async function expectAppError(fn: () => Promise<unknown>, statusCode: number, code: string) {
  await assert.rejects(fn, (err: unknown) => {
    assert.ok(err instanceof AppError, `Esperado AppError, recebido: ${String(err)}`);
    assert.equal(err.statusCode, statusCode);
    assert.equal(err.code, code);
    return true;
  });
}

describe('Etapa 2.1 — Regras de negócio do Catálogo Musical', () => {
  it('1-2. Cadastra música principal, tipo de versão customizado e múltiplas versões derivadas', async () => {
    const service = createTestService();
    const versionTypes = await service.listVersionTypes();
    const bySlug = new Map(versionTypes.map((vt) => [vt.slug, vt]));

    // Tipo de versão extensível (não limitado a enum fechado)
    const customType = await service.createVersionType({name: 'Sunset Edit'});
    assert.equal(customType.slug, 'sunset-edit');

    const primary = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'PRIMARY',
      title: 'Sinal de Pulso',
      versionTypeId: bySlug.get('original')!.id,
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
      allowLocalPlayback: true,
      allowDownload: false,
    });

    assert.equal(primary.trackType, 'PRIMARY');
    assert.equal(primary.parentTrackId, null);

    const radio = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      versionTypeId: bySlug.get('radio-edit')!.id,
      title: 'Sinal de Pulso (Radio Edit)',
      durationSeconds: 195,
      sortOrder: 1,
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
      allowLocalPlayback: true,
      allowDownload: true,
    });

    const festival = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      versionTypeId: bySlug.get('festival-version')!.id,
      title: 'Sinal de Pulso (Festival Version)',
      durationSeconds: 260,
      sortOrder: 2,
      status: 'PUBLISHED',
      accessLevel: 'DJ_ONLY',
      allowLocalPlayback: true,
      allowDownload: false,
    });

    await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      versionTypeId: customType.id,
      title: 'Sinal de Pulso (Sunset Edit)',
      sortOrder: 3,
      status: 'DRAFT',
      accessLevel: 'RESTRICTED',
    });

    // Consulta única recupera música principal + todas as versões
    const loaded = await service.getTrackById(primary.id, true);
    assert.equal(loaded.versions?.length, 3);
    assert.equal(loaded.versions?.[0].id, radio.id);
    assert.equal(loaded.versions?.[1].id, festival.id);

    // Busca de músicas principais pelo título (futuro campo de seleção de música-mãe)
    const found = await service.searchPrimaryTracks('pulso', 'proj_endyx');
    assert.equal(found.length, 1);
    assert.equal(found[0].id, primary.id);
  });

  it('3-4. Bloqueia versão derivada sem mãe, principal com mãe, encadeamento, auto-referência e projeto divergente', async () => {
    const service = createTestService();

    const primary = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'PRIMARY',
      title: 'Horizonte Zero',
    });

    const derived = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      title: 'Horizonte Zero (Extended Mix)',
    });

    // Derivada sem música-mãe
    await expectAppError(
      () =>
        service.createTrack({
          projectId: 'proj_endyx',
          trackType: 'DERIVED',
          parentTrackId: null,
          title: 'Versão Órfã',
        }),
      400,
      'DERIVED_REQUIRES_PARENT'
    );

    // Principal com música-mãe
    await expectAppError(
      () =>
        service.createTrack({
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          parentTrackId: primary.id,
          title: 'Principal Inválida',
        }),
      400,
      'PRIMARY_CANNOT_HAVE_PARENT'
    );

    // Derivada vinculada a outra versão derivada
    await expectAppError(
      () =>
        service.createTrack({
          projectId: 'proj_endyx',
          trackType: 'DERIVED',
          parentTrackId: derived.id,
          title: 'Neto Proibido',
        }),
      400,
      'PARENT_MUST_BE_PRIMARY'
    );

    // Auto-referência
    await expectAppError(
      () =>
        service.updateTrack(primary.id, {
          trackType: 'DERIVED',
          parentTrackId: primary.id,
        }),
      409,
      'PRIMARY_HAS_VERSIONS'
    );

    // Auto-referência em faixa sem filhos
    const solo = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'PRIMARY',
      title: 'Faixa Isolada',
    });
    await expectAppError(
      () =>
        service.updateTrack(solo.id, {
          trackType: 'DERIVED',
          parentTrackId: solo.id,
        }),
      400,
      'SELF_PARENT_FORBIDDEN'
    );

    // Projeto diferente da música principal
    await expectAppError(
      () =>
        service.createTrack({
          projectId: 'proj_orvixi',
          trackType: 'DERIVED',
          parentTrackId: primary.id,
          title: 'Projeto Divergente',
        }),
      400,
      'DERIVED_PROJECT_MISMATCH'
    );
  });

  it('5-6. Permissões independentes e sanitização obrigatória pelo backend em consultas públicas', async () => {
    const service = createTestService();

    const primary = await service.createTrack({
      projectId: 'proj_orvixi',
      trackType: 'PRIMARY',
      title: 'Brisa Noturna',
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
      allowLocalPlayback: true,
      allowDownload: false,
      previewAudioAssetId: 'media_prev_main',
      publicDownloadAssetId: 'media_dl_main',
    });

    const publicRadio = await service.createTrack({
      projectId: 'proj_orvixi',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      title: 'Brisa Noturna (Radio Edit)',
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
      allowLocalPlayback: true,
      allowDownload: true,
      previewAudioAssetId: 'media_prev_radio',
      publicDownloadAssetId: 'media_dl_radio',
    });

    const djFestival = await service.createTrack({
      projectId: 'proj_orvixi',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      title: 'Brisa Noturna (Festival Version)',
      status: 'PUBLISHED',
      accessLevel: 'DJ_ONLY',
      allowLocalPlayback: true,
      allowDownload: false,
      previewAudioAssetId: 'media_prev_dj',
    });

    const noPlayback = await service.createTrack({
      projectId: 'proj_orvixi',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      title: 'Brisa Noturna (Teaser)',
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
      allowLocalPlayback: false,
      allowDownload: false,
      previewAudioAssetId: 'media_prev_blocked',
    });

    const publicView = await service.getPublicTrackById(primary.id);
    // Principal bloqueia download => backend omite ID de download mesmo estando preenchido
    assert.equal(publicView.previewAudioAssetId, 'media_prev_main');
    assert.equal(publicView.publicDownloadAssetId, null);

    // Somente versões PUBLISHED + PUBLIC aparecem no público (DJ_ONLY excluída)
    const visibleIds = (publicView.versions ?? []).map((v) => v.id);
    assert.deepEqual(visibleIds.sort(), [noPlayback.id, publicRadio.id].sort());
    assert.ok(!visibleIds.includes(djFestival.id));

    const radioView = publicView.versions!.find((v) => v.id === publicRadio.id)!;
    assert.equal(radioView.previewAudioAssetId, 'media_prev_radio');
    assert.equal(radioView.publicDownloadAssetId, 'media_dl_radio');

    const teaserView = publicView.versions!.find((v) => v.id === noPlayback.id)!;
    assert.equal(teaserView.previewAudioAssetId, null);
    assert.equal(teaserView.publicDownloadAssetId, null);

    // Acesso direto público à versão DJ_ONLY retorna 404
    await expectAppError(() => service.getPublicTrackById(djFestival.id), 404, 'TRACK_NOT_FOUND');
  });

  it('7. Links externos independentes por música/versão e validação de vínculo com gravação', async () => {
    const service = createTestService();
    const platforms = await service.listExternalPlatforms();
    const spotify = platforms.find((p) => p.slug === 'spotify')!;
    const soundcloud = platforms.find((p) => p.slug === 'soundcloud')!;

    const main = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'PRIMARY',
      title: 'Linha Vermelha',
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
    });
    const scVersion = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'DERIVED',
      parentTrackId: main.id,
      title: 'Linha Vermelha (SoundCloud Cut)',
      status: 'PUBLISHED',
      accessLevel: 'PUBLIC',
    });
    const privateVersion = await service.createTrack({
      projectId: 'proj_endyx',
      trackType: 'DERIVED',
      parentTrackId: main.id,
      title: 'Linha Vermelha (DJ Intro)',
      status: 'DRAFT',
      accessLevel: 'DJ_ONLY',
    });

    await service.createPublication({
      trackId: main.id,
      platformId: spotify.id,
      distributorName: 'Somvibe',
      publicationType: 'STREAMING',
      externalUrl: 'https://open.spotify.com/track/exemplo-teste',
      status: 'PUBLISHED',
    });

    await service.createPublication({
      trackId: scVersion.id,
      platformId: soundcloud.id,
      distributorName: null,
      publicationType: 'EXCLUSIVE',
      externalUrl: 'https://soundcloud.com/exemplo/cut',
      status: 'PUBLISHED',
    });

    const pubMain = await service.getPublicTrackById(main.id);
    assert.equal(pubMain.publications.length, 1);
    assert.equal(pubMain.publications[0].platform.slug, 'spotify');
    assert.equal(pubMain.publications[0].distributorName, 'Somvibe');

    const pubSc = pubMain.versions!.find((v) => v.id === scVersion.id)!;
    assert.equal(pubSc.publications.length, 1);
    assert.equal(pubSc.publications[0].platform.slug, 'soundcloud');
    assert.equal(pubSc.publications[0].distributorName, null);

    // Versão sem publicação externa continua válida
    const fullPrivate = await service.getTrackById(privateVersion.id);
    assert.equal(fullPrivate.publications.length, 0);

    // Rejeita vincular gravação de outra música em uma publicação
    const mainRec = await service.createRecording({
      trackId: main.id,
      title: 'Linha Vermelha (Master)',
    });
    await expectAppError(
      () =>
        service.createPublication({
          trackId: scVersion.id,
          recordingId: mainRec.id,
          platformId: soundcloud.id,
        }),
      400,
      'RECORDING_TRACK_MISMATCH'
    );
  });

  it('8. Gravações e ISRC: normalização, unicidade, sem geração e sem herança automática', async () => {
    const service = createTestService();

    const work = await service.createWork({
      title: 'Pulso Urbano',
      iswc: 'T-123.456.789-0',
    });
    assert.equal(work.iswc, 'T1234567890');

    const primary = await service.createTrack({
      projectId: 'proj_grito-220',
      workId: work.id,
      trackType: 'PRIMARY',
      title: 'Pulso Urbano',
    });
    const derived = await service.createTrack({
      projectId: 'proj_grito-220',
      workId: work.id,
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      title: 'Pulso Urbano (Instrumental)',
    });

    // Gravação principal com ISRC informado (normalizado)
    const recMain = await service.createRecording({
      trackId: primary.id,
      workId: work.id,
      title: 'Pulso Urbano — Master Original',
      isrc: 'br-abc-26-00001',
    });
    assert.equal(recMain.isrc, 'BRABC2600001');

    // Gravação da versão derivada SEM ISRC (não gera nem herda!)
    const recDerived = await service.createRecording({
      trackId: derived.id,
      workId: work.id,
      title: 'Pulso Urbano — Instrumental Interna',
    });
    assert.equal(recDerived.isrc, null);

    // ISRC duplicado é rejeitado
    await expectAppError(
      () =>
        service.createRecording({
          trackId: derived.id,
          workId: work.id,
          title: 'Tentativa Duplicada',
          isrc: 'BRABC2600001',
        }),
      409,
      'DUPLICATE_ISRC'
    );

    // ISRC malformado é rejeitado
    await expectAppError(
      () =>
        service.createRecording({
          trackId: derived.id,
          title: 'Formato Inválido',
          isrc: '12345',
        }),
      400,
      'INVALID_ISRC'
    );

    // Mesma composição pode ter múltiplas gravações diferentes sem ISRC conflitar
    const recLive = await service.createRecording({
      trackId: primary.id,
      workId: work.id,
      title: 'Pulso Urbano — Live Session',
      isrc: null,
    });
    assert.equal(recLive.isrc, null);
  });

  it('9. Integridade referencial em exclusões, lançamentos N:N e colaborações', async () => {
    const service = createTestService();
    const vt = (await service.listVersionTypes())[0];
    const pl = (await service.listExternalPlatforms())[0];

    const artist = await service.createArtist({name: 'Convidado Teste'});

    const primary = await service.createTrack({
      projectId: 'proj_luninho-kids',
      trackType: 'PRIMARY',
      versionTypeId: vt.id,
      title: 'Canção do Sol',
    });

    await service.addTrackContributor(primary.id, {
      artistId: artist.id,
      role: 'FEATURED_ARTIST',
    });

    const derived = await service.createTrack({
      projectId: 'proj_luninho-kids',
      trackType: 'DERIVED',
      parentTrackId: primary.id,
      title: 'Canção do Sol (Instrumental)',
    });

    // Não permite excluir música principal enquanto houver versão vinculada
    await expectAppError(() => service.deleteTrack(primary.id), 409, 'PRIMARY_HAS_VERSIONS');
    assert.ok(await service.getTrackById(derived.id));

    // Não permite alterar projeto da música principal com versões
    await expectAppError(
      () => service.updateTrack(primary.id, {projectId: 'proj_endyx'}),
      409,
      'PRIMARY_HAS_VERSIONS'
    );

    // Não permite excluir tipo de versão em uso
    await expectAppError(() => service.deleteVersionType(vt.id), 409, 'VERSION_TYPE_IN_USE');

    // Publicação protege plataforma em uso
    await service.createPublication({
      trackId: primary.id,
      platformId: pl.id,
      status: 'DRAFT',
    });
    await expectAppError(() => service.deleteExternalPlatform(pl.id), 409, 'PLATFORM_IN_USE');

    // Gravação vinculada a lançamento não pode ser excluída
    const rec = await service.createRecording({trackId: derived.id, title: 'Master Instrumental'});
    const rel = await service.createRelease({
      projectId: 'proj_luninho-kids',
      title: 'EP Solar',
      releaseType: 'EP',
    });
    await service.linkReleaseRecording({
      releaseId: rel.id,
      recordingId: rec.id,
      discNumber: 1,
      trackNumber: 1,
    });
    await expectAppError(() => service.deleteRecording(rec.id), 409, 'RECORDING_IN_RELEASE');
    await expectAppError(() => service.deleteTrack(derived.id), 409, 'TRACK_HAS_RECORDINGS');

    // Após desvincular lançamento -> excluir gravação -> excluir versão -> excluir principal funciona
    await service.unlinkReleaseRecording(rel.id, rec.id);
    await service.deleteRecording(rec.id);
    await service.deleteTrack(derived.id);
    await service.deleteTrack(primary.id);
    await assert.rejects(() => service.getTrackById(primary.id));
  });

  it('10. Endpoints REST /api/v1/catalog/* validam hierarquia e permissões via HTTP', async () => {
    process.env.NODE_ENV = 'test';
    setCatalogServiceForTests(createTestService());
    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const baseUrl = `http://127.0.0.1:${address.port}/api/v1/catalog`;

    try {
      // Tentar cadastrar versão derivada sem parentTrackId -> 400
      const invalidRes = await fetch(`${baseUrl}/tracks`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          projectId: 'proj_endyx',
          trackType: 'DERIVED',
          title: 'Versão Sem Mãe',
        }),
      });
      assert.equal(invalidRes.status, 400);

      // Cadastrar música principal -> 201
      const mainRes = await fetch(`${baseUrl}/tracks`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          projectId: 'proj_endyx',
          trackType: 'PRIMARY',
          title: 'API Track Alpha',
          status: 'PUBLISHED',
          accessLevel: 'PUBLIC',
          allowLocalPlayback: true,
          allowDownload: false,
        }),
      });
      assert.equal(mainRes.status, 201);
      const {data: main} = (await mainRes.json()) as {data: {id: string}};

      // Cadastrar versão derivada DJ_ONLY -> 201
      const djRes = await fetch(`${baseUrl}/tracks`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          projectId: 'proj_endyx',
          trackType: 'DERIVED',
          parentTrackId: main.id,
          title: 'API Track Alpha (DJ Intro)',
          status: 'PUBLISHED',
          accessLevel: 'DJ_ONLY',
          allowLocalPlayback: true,
          allowDownload: false,
        }),
      });
      assert.equal(djRes.status, 201);

      // Buscar músicas principais por título
      const searchRes = await fetch(`${baseUrl}/tracks/primaries?search=Alpha`);
      assert.equal(searchRes.status, 200);
      const {data: primaries} = (await searchRes.json()) as {data: Array<{id: string}>};
      assert.equal(primaries.length, 1);
      assert.equal(primaries[0].id, main.id);

      // Endpoint de gestão retorna a música principal com a versão DJ_ONLY
      const fullRes = await fetch(`${baseUrl}/tracks/${main.id}`);
      assert.equal(fullRes.status, 200);
      const {data: full} = (await fullRes.json()) as {data: {versions: unknown[]}};
      assert.equal(full.versions.length, 1);

      // Endpoint público omite a versão DJ_ONLY
      const pubRes = await fetch(`${baseUrl}/public/tracks/${main.id}`);
      assert.equal(pubRes.status, 200);
      const {data: pub} = (await pubRes.json()) as {data: {versions: unknown[]}};
      assert.equal(pub.versions.length, 0);

      // Tentar excluir música principal com versão -> 409
      const delRes = await fetch(`${baseUrl}/tracks/${main.id}`, {method: 'DELETE'});
      assert.equal(delRes.status, 409);

      // URL externa inválida (javascript:) -> 400
      const platformsRes = await fetch(`${baseUrl}/platforms`);
      const {data: platforms} = (await platformsRes.json()) as {data: Array<{id: string}>};
      const badUrlRes = await fetch(`${baseUrl}/tracks/${main.id}/publications`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          platformId: platforms[0].id,
          externalUrl: 'javascript:alert(1)',
        }),
      });
      assert.equal(badUrlRes.status, 400);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
      resetCatalogServiceForTests();
    }
  });
});
