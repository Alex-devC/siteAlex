/**
 * Camada de Serviço do Catálogo Musical.
 * Concentra todas as regras de negócio obrigatórias da Etapa 2.1:
 *  - Música principal vs. versão derivada (sem órfãs, sem encadeamento, sem auto-referência)
 *  - Exclusão segura respeitando vínculos existentes
 *  - ISRC vinculado à gravação (fonograma), único quando informado, nunca herdado nem gerado
 *  - Permissões independentes (acesso, reprodução local, download) aplicadas pelo backend
 *  - Links externos associados ao conteúdo correspondente (música ou versão)
 */
import {AppError} from '../middlewares/errorHandler.js';
import type {
  AddContributorData,
  CatalogRepository,
  CreateArtistData,
  CreateExternalPlatformData,
  CreateExternalPublicationData,
  CreateMusicalWorkData,
  CreateRecordingData,
  CreateReleaseData,
  CreateTrackData,
  CreateVersionTypeData,
  LinkReleaseRecordingData,
  UpdateArtistData,
  UpdateExternalPlatformData,
  UpdateExternalPublicationData,
  UpdateMusicalWorkData,
  UpdateRecordingData,
  UpdateReleaseData,
  UpdateTrackData,
  UpdateVersionTypeData,
} from './catalog.repository.js';
import {
  isValidIsrc,
  isValidIswc,
  normalizeIsrc,
  normalizeIswc,
  slugifyCatalogName,
  toPublicCatalogTrackDTO,
  type ArtistDTO,
  type CatalogProjectSummaryDTO,
  type ContributorDTO,
  type ExternalPlatformDTO,
  type ExternalPublicationDTO,
  type MusicalWorkDTO,
  type PublicCatalogTrackDTO,
  type PublicationFilter,
  type RecordingDTO,
  type RecordingFilter,
  type ReleaseDTO,
  type ReleaseFilter,
  type ReleaseRecordingDTO,
  type TrackDTO,
  type TrackFilter,
  type VersionTypeDTO,
} from './catalog.types.js';

function parseOptionalDate(raw: string | Date | null | undefined): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (raw instanceof Date) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Data inválida.', {statusCode: 400, code: 'INVALID_DATE'});
  }
  return parsed;
}

export class CatalogService {
  constructor(private readonly repo: CatalogRepository) {}

  // ---------------------------------------------------------------------------
  // Projetos (dinâmicos a partir da tabela Project)
  // ---------------------------------------------------------------------------

  public listProjects(): Promise<CatalogProjectSummaryDTO[]> {
    return this.repo.listProjects();
  }

  private async requireProject(projectId: string): Promise<CatalogProjectSummaryDTO> {
    const project = await this.repo.getProjectById(projectId);
    if (!project) {
      throw new AppError('Projeto musical não encontrado.', {
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
    }
    return project;
  }

  // ---------------------------------------------------------------------------
  // VersionType (extensível — nunca enum fechado)
  // ---------------------------------------------------------------------------

  public listVersionTypes(onlyActive = false): Promise<VersionTypeDTO[]> {
    return this.repo.listVersionTypes(onlyActive);
  }

  public async createVersionType(
    input: Omit<CreateVersionTypeData, 'slug'> & {slug?: string}
  ): Promise<VersionTypeDTO> {
    const slug = input.slug ? input.slug.toLowerCase() : slugifyCatalogName(input.name);
    if (!slug) {
      throw new AppError('Nome do tipo de versão inválido para geração de slug.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }
    return this.repo.createVersionType({...input, slug});
  }

  public async updateVersionType(
    id: string,
    input: UpdateVersionTypeData
  ): Promise<VersionTypeDTO> {
    const existing = await this.repo.getVersionTypeById(id);
    if (!existing) {
      throw new AppError('Tipo de versão não encontrado.', {
        statusCode: 404,
        code: 'VERSION_TYPE_NOT_FOUND',
      });
    }
    const slug =
      input.slug !== undefined
        ? input.slug
        : input.name !== undefined && existing.slug === slugifyCatalogName(existing.name)
          ? slugifyCatalogName(input.name)
          : undefined;
    return this.repo.updateVersionType(id, {...input, ...(slug ? {slug} : {})});
  }

  public async deleteVersionType(id: string): Promise<void> {
    const existing = await this.repo.getVersionTypeById(id);
    if (!existing) {
      throw new AppError('Tipo de versão não encontrado.', {
        statusCode: 404,
        code: 'VERSION_TYPE_NOT_FOUND',
      });
    }
    const linked = await this.repo.listTracks({versionTypeId: id});
    if (linked.length > 0) {
      throw new AppError(
        `Não é possível excluir o tipo de versão porque existem ${linked.length} música(s)/versão(ões) vinculada(s).`,
        {statusCode: 409, code: 'VERSION_TYPE_IN_USE'}
      );
    }
    await this.repo.deleteVersionType(id);
  }

  // ---------------------------------------------------------------------------
  // ExternalPlatform (extensível)
  // ---------------------------------------------------------------------------

  public listExternalPlatforms(onlyActive = false): Promise<ExternalPlatformDTO[]> {
    return this.repo.listExternalPlatforms(onlyActive);
  }

  public async createExternalPlatform(
    input: Omit<CreateExternalPlatformData, 'slug'> & {slug?: string}
  ): Promise<ExternalPlatformDTO> {
    const slug = input.slug ? input.slug.toLowerCase() : slugifyCatalogName(input.name);
    if (!slug) {
      throw new AppError('Nome da plataforma inválido para geração de slug.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }
    return this.repo.createExternalPlatform({...input, slug});
  }

  public async updateExternalPlatform(
    id: string,
    input: UpdateExternalPlatformData
  ): Promise<ExternalPlatformDTO> {
    const existing = await this.repo.getExternalPlatformById(id);
    if (!existing) {
      throw new AppError('Plataforma externa não encontrada.', {
        statusCode: 404,
        code: 'PLATFORM_NOT_FOUND',
      });
    }
    return this.repo.updateExternalPlatform(id, input);
  }

  public async deleteExternalPlatform(id: string): Promise<void> {
    const existing = await this.repo.getExternalPlatformById(id);
    if (!existing) {
      throw new AppError('Plataforma externa não encontrada.', {
        statusCode: 404,
        code: 'PLATFORM_NOT_FOUND',
      });
    }
    const linked = await this.repo.listPublications({platformId: id});
    if (linked.length > 0) {
      throw new AppError(
        `Não é possível excluir a plataforma porque existem ${linked.length} publicação(ões) vinculada(s).`,
        {statusCode: 409, code: 'PLATFORM_IN_USE'}
      );
    }
    await this.repo.deleteExternalPlatform(id);
  }

  // ---------------------------------------------------------------------------
  // Artists / Colaboradores
  // ---------------------------------------------------------------------------

  public listArtists(search?: string): Promise<ArtistDTO[]> {
    return this.repo.listArtists(search);
  }

  public async createArtist(
    input: Omit<CreateArtistData, 'slug'> & {slug?: string}
  ): Promise<ArtistDTO> {
    const slug = input.slug ? input.slug.toLowerCase() : slugifyCatalogName(input.name);
    if (!slug) {
      throw new AppError('Nome de artista inválido para geração de slug.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }
    return this.repo.createArtist({...input, slug});
  }

  public async updateArtist(id: string, input: UpdateArtistData): Promise<ArtistDTO> {
    const existing = await this.repo.getArtistById(id);
    if (!existing) {
      throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'ARTIST_NOT_FOUND'});
    }
    return this.repo.updateArtist(id, input);
  }

  public async deleteArtist(id: string): Promise<void> {
    const existing = await this.repo.getArtistById(id);
    if (!existing) {
      throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'ARTIST_NOT_FOUND'});
    }
    await this.repo.deleteArtist(id);
  }

  // ---------------------------------------------------------------------------
  // MusicalWorks (Composições)
  // ---------------------------------------------------------------------------

  public listWorks(search?: string): Promise<MusicalWorkDTO[]> {
    return this.repo.listWorks(search);
  }

  public async getWorkById(id: string): Promise<MusicalWorkDTO> {
    const work = await this.repo.getWorkById(id);
    if (!work) {
      throw new AppError('Composição musical não encontrada.', {
        statusCode: 404,
        code: 'WORK_NOT_FOUND',
      });
    }
    return work;
  }

  public async createWork(input: CreateMusicalWorkData): Promise<MusicalWorkDTO> {
    let iswc: string | null | undefined = input.iswc;
    if (iswc) {
      iswc = normalizeIswc(iswc);
      if (!isValidIswc(iswc)) {
        throw new AppError('ISWC inválido. Esperado formato ISO 15707 (ex.: T-123.456.789-0).', {
          statusCode: 400,
          code: 'INVALID_ISWC',
        });
      }
    }
    return this.repo.createWork({...input, iswc});
  }

  public async updateWork(id: string, input: UpdateMusicalWorkData): Promise<MusicalWorkDTO> {
    await this.getWorkById(id);
    let iswc = input.iswc;
    if (iswc) {
      iswc = normalizeIswc(iswc);
      if (!isValidIswc(iswc)) {
        throw new AppError('ISWC inválido. Esperado formato ISO 15707 (ex.: T-123.456.789-0).', {
          statusCode: 400,
          code: 'INVALID_ISWC',
        });
      }
    }
    return this.repo.updateWork(id, {...input, iswc});
  }

  public async deleteWork(id: string): Promise<void> {
    await this.getWorkById(id);
    await this.repo.deleteWork(id);
  }

  public async addWorkContributor(workId: string, input: AddContributorData): Promise<ContributorDTO> {
    await this.getWorkById(workId);
    const artist = await this.repo.getArtistById(input.artistId);
    if (!artist) {
      throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'ARTIST_NOT_FOUND'});
    }
    return this.repo.addWorkContributor(workId, input);
  }

  public async removeWorkContributor(workId: string, contributorId: string): Promise<void> {
    await this.getWorkById(workId);
    await this.repo.removeWorkContributor(workId, contributorId);
  }

  // ---------------------------------------------------------------------------
  // Tracks (Música Principal & Versões Derivadas)
  // ---------------------------------------------------------------------------

  public listTracks(
    filter: TrackFilter = {},
    options: {includeVersions?: boolean} = {}
  ): Promise<TrackDTO[]> {
    return this.repo.listTracks(filter, options);
  }

  /**
   * Busca músicas principais por título (utilizada futuramente no seletor de música-mãe).
   */
  public searchPrimaryTracks(search?: string, projectId?: string): Promise<TrackDTO[]> {
    return this.repo.listTracks(
      {
        trackType: 'PRIMARY',
        ...(search ? {search} : {}),
        ...(projectId ? {projectId} : {}),
      },
      {includeVersions: false}
    );
  }

  public async getTrackById(id: string, includeVersions = true): Promise<TrackDTO> {
    const track = await this.repo.getTrackById(id, {includeVersions});
    if (!track) {
      throw new AppError('Música não encontrada.', {statusCode: 404, code: 'TRACK_NOT_FOUND'});
    }
    return track;
  }

  /**
   * Endpoints públicos: retornam exclusivamente faixas PUBLISHED + PUBLIC,
   * respeitando allowLocalPlayback e allowDownload no backend.
   */
  public async listPublicPrimaryTracks(projectId?: string): Promise<PublicCatalogTrackDTO[]> {
    const rows = await this.repo.listTracks(
      {
        trackType: 'PRIMARY',
        status: 'PUBLISHED',
        accessLevel: 'PUBLIC',
        ...(projectId ? {projectId} : {}),
      },
      {includeVersions: true}
    );

    return rows
      .map((t) => toPublicCatalogTrackDTO(t))
      .filter((t): t is PublicCatalogTrackDTO => t !== null);
  }

  public async getPublicTrackById(id: string): Promise<PublicCatalogTrackDTO> {
    const track = await this.repo.getTrackById(id, {includeVersions: true});
    const publicDto = track ? toPublicCatalogTrackDTO(track) : null;
    if (!publicDto) {
      // Não revela existência de faixas restritas, rascunhos ou exclusivas de DJs.
      throw new AppError('Música não encontrada.', {statusCode: 404, code: 'TRACK_NOT_FOUND'});
    }
    return publicDto;
  }

  private async validateTrackHierarchy(params: {
    trackId?: string;
    projectId: string;
    trackType: 'PRIMARY' | 'DERIVED';
    parentTrackId: string | null;
  }): Promise<void> {
    const {trackId, projectId, trackType, parentTrackId} = params;

    if (trackType === 'PRIMARY') {
      if (parentTrackId !== null) {
        throw new AppError('Uma música principal não pode possuir uma música-mãe.', {
          statusCode: 400,
          code: 'PRIMARY_CANNOT_HAVE_PARENT',
        });
      }
      return;
    }

    // trackType === 'DERIVED'
    if (!parentTrackId) {
      throw new AppError('Uma versão derivada precisa estar vinculada a uma música principal.', {
        statusCode: 400,
        code: 'DERIVED_REQUIRES_PARENT',
      });
    }

    if (trackId && parentTrackId === trackId) {
      throw new AppError('Uma música não pode ser vinculada a si mesma.', {
        statusCode: 400,
        code: 'SELF_PARENT_FORBIDDEN',
      });
    }

    const parent = await this.repo.getTrackById(parentTrackId, {includeVersions: false});
    if (!parent) {
      throw new AppError('Música principal informada não encontrada.', {
        statusCode: 404,
        code: 'PARENT_TRACK_NOT_FOUND',
      });
    }

    if (parent.trackType !== 'PRIMARY') {
      throw new AppError(
        'Uma versão derivada não pode ser vinculada a outra versão derivada. Selecione diretamente uma música principal.',
        {statusCode: 400, code: 'PARENT_MUST_BE_PRIMARY'}
      );
    }

    if (parent.projectId !== projectId) {
      throw new AppError(
        'A versão derivada deve pertencer ao mesmo projeto musical da música principal.',
        {statusCode: 400, code: 'DERIVED_PROJECT_MISMATCH'}
      );
    }
  }

  public async createTrack(
    input: Omit<CreateTrackData, 'releaseDate'> & {releaseDate?: string | Date | null}
  ): Promise<TrackDTO> {
    await this.requireProject(input.projectId);

    if (input.workId) {
      await this.getWorkById(input.workId);
    }

    if (input.versionTypeId) {
      const vt = await this.repo.getVersionTypeById(input.versionTypeId);
      if (!vt) {
        throw new AppError('Tipo de versão não encontrado.', {
          statusCode: 404,
          code: 'VERSION_TYPE_NOT_FOUND',
        });
      }
    }

    const parentTrackId = input.parentTrackId ?? null;
    await this.validateTrackHierarchy({
      projectId: input.projectId,
      trackType: input.trackType,
      parentTrackId,
    });

    return this.repo.createTrack({
      ...input,
      parentTrackId,
      releaseDate: parseOptionalDate(input.releaseDate),
    });
  }

  public async updateTrack(
    id: string,
    input: Omit<UpdateTrackData, 'releaseDate'> & {releaseDate?: string | Date | null}
  ): Promise<TrackDTO> {
    const existing = await this.getTrackById(id, false);

    const nextProjectId = input.projectId ?? existing.projectId;
    const nextTrackType = input.trackType ?? existing.trackType;
    const nextParentTrackId =
      input.parentTrackId !== undefined ? input.parentTrackId : existing.parentTrackId;

    if (input.projectId !== undefined && input.projectId !== existing.projectId) {
      await this.requireProject(input.projectId);
      // Impede mover uma música principal para outro projeto deixando versões desalinhadas.
      const childrenCount = await this.repo.countDerivedVersions(id);
      if (childrenCount > 0) {
        throw new AppError(
          `Não é possível alterar o projeto desta música principal enquanto houver ${childrenCount} versão(ões) vinculada(s).`,
          {statusCode: 409, code: 'PRIMARY_HAS_VERSIONS'}
        );
      }
    }

    if (existing.trackType === 'PRIMARY' && nextTrackType === 'DERIVED') {
      const childrenCount = await this.repo.countDerivedVersions(id);
      if (childrenCount > 0) {
        throw new AppError(
          `Não é possível converter em versão derivada uma música principal que possui ${childrenCount} versão(ões) vinculada(s).`,
          {statusCode: 409, code: 'PRIMARY_HAS_VERSIONS'}
        );
      }
    }

    if (input.workId) {
      await this.getWorkById(input.workId);
    }

    if (input.versionTypeId) {
      const vt = await this.repo.getVersionTypeById(input.versionTypeId);
      if (!vt) {
        throw new AppError('Tipo de versão não encontrado.', {
          statusCode: 404,
          code: 'VERSION_TYPE_NOT_FOUND',
        });
      }
    }

    await this.validateTrackHierarchy({
      trackId: id,
      projectId: nextProjectId,
      trackType: nextTrackType,
      parentTrackId: nextParentTrackId,
    });

    const {releaseDate, ...rest} = input;
    return this.repo.updateTrack(id, {
      ...rest,
      parentTrackId: nextParentTrackId,
      ...(releaseDate !== undefined ? {releaseDate: parseOptionalDate(releaseDate)} : {}),
    });
  }

  public async deleteTrack(id: string): Promise<void> {
    const existing = await this.getTrackById(id, false);

    // Regra obrigatória: não apagar versões automaticamente ao excluir música principal.
    const childrenCount = await this.repo.countDerivedVersions(id);
    if (childrenCount > 0) {
      throw new AppError(
        `Não é possível excluir esta música principal porque existem ${childrenCount} versão(ões) derivada(s) vinculada(s). Remova ou desvincule as versões antes.`,
        {statusCode: 409, code: 'PRIMARY_HAS_VERSIONS'}
      );
    }

    // Regra de integridade: não apagar gravações (fonogramas/ISRC) automaticamente.
    if (existing.recordings.length > 0) {
      throw new AppError(
        `Não é possível excluir esta música porque existem ${existing.recordings.length} gravação(ões) vinculada(s).`,
        {statusCode: 409, code: 'TRACK_HAS_RECORDINGS'}
      );
    }

    await this.repo.deleteTrack(id);
  }

  public async addTrackContributor(
    trackId: string,
    input: AddContributorData
  ): Promise<ContributorDTO> {
    await this.getTrackById(trackId, false);
    const artist = await this.repo.getArtistById(input.artistId);
    if (!artist) {
      throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'ARTIST_NOT_FOUND'});
    }
    return this.repo.addTrackContributor(trackId, input);
  }

  public async removeTrackContributor(trackId: string, contributorId: string): Promise<void> {
    await this.getTrackById(trackId, false);
    await this.repo.removeTrackContributor(trackId, contributorId);
  }

  // ---------------------------------------------------------------------------
  // Recordings (Gravações / Fonogramas & ISRC)
  // ---------------------------------------------------------------------------

  public listRecordings(filter: RecordingFilter = {}): Promise<RecordingDTO[]> {
    const normalizedFilter = filter.isrc
      ? {...filter, isrc: normalizeIsrc(filter.isrc)}
      : filter;
    return this.repo.listRecordings(normalizedFilter);
  }

  public async getRecordingById(id: string): Promise<RecordingDTO> {
    const recording = await this.repo.getRecordingById(id);
    if (!recording) {
      throw new AppError('Gravação (fonograma) não encontrada.', {
        statusCode: 404,
        code: 'RECORDING_NOT_FOUND',
      });
    }
    return recording;
  }

  private async validateIsrc(rawIsrc: string | null | undefined, ignoreRecordingId?: string): Promise<string | null | undefined> {
    if (rawIsrc === undefined) return undefined;
    if (rawIsrc === null) return null;

    const normalized = normalizeIsrc(rawIsrc);
    if (!isValidIsrc(normalized)) {
      throw new AppError('ISRC inválido. Esperado formato ISO 3901 (ex.: BRXXX2600001).', {
        statusCode: 400,
        code: 'INVALID_ISRC',
      });
    }

    const existing = await this.repo.findRecordingByIsrc(normalized);
    if (existing && existing.id !== ignoreRecordingId) {
      throw new AppError(`O ISRC ${normalized} já está associado a outra gravação.`, {
        statusCode: 409,
        code: 'DUPLICATE_ISRC',
      });
    }
    return normalized;
  }

  public async createRecording(
    input: Omit<CreateRecordingData, 'recordedAt'> & {recordedAt?: string | Date | null}
  ): Promise<RecordingDTO> {
    // Verifica que a música/versão existe. NUNCA herda ISRC da música principal.
    await this.getTrackById(input.trackId, false);
    if (input.workId) {
      await this.getWorkById(input.workId);
    }

    const isrc = await this.validateIsrc(input.isrc);

    return this.repo.createRecording({
      ...input,
      isrc: isrc ?? null,
      recordedAt: parseOptionalDate(input.recordedAt),
    });
  }

  public async updateRecording(
    id: string,
    input: Omit<UpdateRecordingData, 'recordedAt'> & {recordedAt?: string | Date | null}
  ): Promise<RecordingDTO> {
    await this.getRecordingById(id);

    if (input.trackId !== undefined) {
      await this.getTrackById(input.trackId, false);
    }
    if (input.workId) {
      await this.getWorkById(input.workId);
    }

    const isrc = await this.validateIsrc(input.isrc, id);

    const {recordedAt, ...rest} = input;
    return this.repo.updateRecording(id, {
      ...rest,
      ...(isrc !== undefined ? {isrc} : {}),
      ...(recordedAt !== undefined ? {recordedAt: parseOptionalDate(recordedAt)} : {}),
    });
  }

  public async deleteRecording(id: string): Promise<void> {
    const existing = await this.getRecordingById(id);
    if (existing.releaseLinks.length > 0) {
      throw new AppError(
        `Não é possível excluir esta gravação porque ela está vinculada a ${existing.releaseLinks.length} lançamento(s).`,
        {statusCode: 409, code: 'RECORDING_IN_RELEASE'}
      );
    }
    await this.repo.deleteRecording(id);
  }

  // ---------------------------------------------------------------------------
  // Releases & ReleaseRecordings
  // ---------------------------------------------------------------------------

  public listReleases(filter: ReleaseFilter = {}): Promise<ReleaseDTO[]> {
    return this.repo.listReleases(filter);
  }

  public async getReleaseById(id: string): Promise<ReleaseDTO> {
    const release = await this.repo.getReleaseById(id);
    if (!release) {
      throw new AppError('Lançamento não encontrado.', {
        statusCode: 404,
        code: 'RELEASE_NOT_FOUND',
      });
    }
    return release;
  }

  public async createRelease(
    input: Omit<CreateReleaseData, 'slug' | 'releaseDate'> & {
      slug?: string;
      releaseDate?: string | Date | null;
    }
  ): Promise<ReleaseDTO> {
    await this.requireProject(input.projectId);
    const slug = input.slug ? input.slug.toLowerCase() : slugifyCatalogName(input.title);
    if (!slug) {
      throw new AppError('Título inválido para geração de slug do lançamento.', {
        statusCode: 400,
        code: 'INVALID_SLUG',
      });
    }
    if (input.upc) {
      const existingReleases = await this.repo.listReleases();
      if (existingReleases.some((r) => r.upc === input.upc)) {
        throw new AppError('Este UPC/EAN já está cadastrado em outro lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    return this.repo.createRelease({
      ...input,
      slug,
      releaseDate: parseOptionalDate(input.releaseDate),
    });
  }

  public async updateRelease(
    id: string,
    input: Omit<UpdateReleaseData, 'releaseDate'> & {releaseDate?: string | Date | null}
  ): Promise<ReleaseDTO> {
    const existing = await this.getReleaseById(id);
    if (input.projectId) {
      await this.requireProject(input.projectId);
    }
    if (input.upc !== undefined && input.upc !== null && input.upc !== existing.upc) {
      const allReleases = await this.repo.listReleases();
      if (allReleases.some((r) => r.id !== id && r.upc === input.upc)) {
        throw new AppError('Este UPC/EAN já está cadastrado em outro lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    const {releaseDate, ...rest} = input;
    return this.repo.updateRelease(id, {
      ...rest,
      ...(releaseDate !== undefined ? {releaseDate: parseOptionalDate(releaseDate)} : {}),
    });
  }

  public async deleteRelease(id: string): Promise<void> {
    await this.getReleaseById(id);
    await this.repo.deleteRelease(id);
  }

  public async linkReleaseRecording(
    input: LinkReleaseRecordingData
  ): Promise<ReleaseRecordingDTO> {
    await this.getReleaseById(input.releaseId);
    await this.getRecordingById(input.recordingId);
    return this.repo.linkReleaseRecording(input);
  }

  public async unlinkReleaseRecording(releaseId: string, recordingId: string): Promise<void> {
    await this.getReleaseById(releaseId);
    await this.repo.unlinkReleaseRecording(releaseId, recordingId);
  }

  // ---------------------------------------------------------------------------
  // ExternalPublications (Distribuição e Links por Música ou Versão)
  // ---------------------------------------------------------------------------

  public listPublications(filter: PublicationFilter = {}): Promise<ExternalPublicationDTO[]> {
    return this.repo.listPublications(filter);
  }

  public async createPublication(
    input: Omit<CreateExternalPublicationData, 'publishedAt'> & {
      publishedAt?: string | Date | null;
    }
  ): Promise<ExternalPublicationDTO> {
    // Publicação pertence explicitamente à música ou versão indicada (nunca herdada).
    await this.getTrackById(input.trackId, false);
    const platform = await this.repo.getExternalPlatformById(input.platformId);
    if (!platform) {
      throw new AppError('Plataforma externa não encontrada.', {
        statusCode: 404,
        code: 'PLATFORM_NOT_FOUND',
      });
    }

    if (input.recordingId) {
      const recording = await this.getRecordingById(input.recordingId);
      if (recording.trackId !== input.trackId) {
        throw new AppError(
          'A gravação selecionada não pertence à música/versão informada.',
          {statusCode: 400, code: 'RECORDING_TRACK_MISMATCH'}
        );
      }
    }

    if (input.releaseId) {
      await this.getReleaseById(input.releaseId);
    }

    return this.repo.createPublication({
      ...input,
      publishedAt: parseOptionalDate(input.publishedAt),
    });
  }

  public async updatePublication(
    id: string,
    input: Omit<UpdateExternalPublicationData, 'publishedAt'> & {
      publishedAt?: string | Date | null;
    }
  ): Promise<ExternalPublicationDTO> {
    const existing = await this.repo.getPublicationById(id);
    if (!existing) {
      throw new AppError('Publicação externa não encontrada.', {
        statusCode: 404,
        code: 'PUBLICATION_NOT_FOUND',
      });
    }

    const nextTrackId = input.trackId ?? existing.trackId;
    const nextRecordingId =
      input.recordingId !== undefined ? input.recordingId : existing.recordingId;

    if (input.trackId !== undefined) {
      await this.getTrackById(input.trackId, false);
    }
    if (input.platformId !== undefined) {
      const platform = await this.repo.getExternalPlatformById(input.platformId);
      if (!platform) {
        throw new AppError('Plataforma externa não encontrada.', {
          statusCode: 404,
          code: 'PLATFORM_NOT_FOUND',
        });
      }
    }
    if (nextRecordingId) {
      const recording = await this.getRecordingById(nextRecordingId);
      if (recording.trackId !== nextTrackId) {
        throw new AppError(
          'A gravação selecionada não pertence à música/versão informada.',
          {statusCode: 400, code: 'RECORDING_TRACK_MISMATCH'}
        );
      }
    }
    if (input.releaseId) {
      await this.getReleaseById(input.releaseId);
    }

    const {publishedAt, ...rest} = input;
    return this.repo.updatePublication(id, {
      ...rest,
      ...(publishedAt !== undefined ? {publishedAt: parseOptionalDate(publishedAt)} : {}),
    });
  }

  public async deletePublication(id: string): Promise<void> {
    const existing = await this.repo.getPublicationById(id);
    if (!existing) {
      throw new AppError('Publicação externa não encontrada.', {
        statusCode: 404,
        code: 'PUBLICATION_NOT_FOUND',
      });
    }
    await this.repo.deletePublication(id);
  }
}
