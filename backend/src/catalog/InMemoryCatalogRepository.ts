/**
 * Repositório em memória para testes automatizados e execução local de desenvolvimento
 * quando DATABASE_URL ainda não está configurada.
 *
 * Reproduz fielmente as restrições de unicidade e integridade referencial
 * (RESTRICT, CASCADE, SET NULL) definidas em schema.prisma / schema.mysql.prisma.
 * NÃO é usado em produção (produção exige DATABASE_URL e PrismaCatalogRepository).
 */
import crypto from 'node:crypto';
import {
  getMemoryMediaAssetSyncForTests,
  resolvePublicAssetUrl,
} from '../media/mediaAssetRegistry.js';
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
import type {
  ArtistDTO,
  CatalogProjectSummaryDTO,
  ContentAccessLevel,
  ContributorDTO,
  ContributorRole,
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  MusicalWorkDTO,
  PublicationFilter,
  PublicationStatus,
  PublicationType,
  RecordingDTO,
  RecordingFilter,
  RecordingStatus,
  ReleaseDTO,
  ReleaseFilter,
  ReleaseRecordingDTO,
  ReleaseStatus,
  ReleaseType,
  TrackDTO,
  TrackFilter,
  TrackStatus,
  TrackType,
  VersionTypeDTO,
} from './catalog.types.js';

interface StoredVersionType {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredPlatform {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  baseUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredArtist {
  id: string;
  slug: string;
  name: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredWork {
  id: string;
  title: string;
  iswc: string | null;
  description: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredWorkContributor {
  id: string;
  workId: string;
  artistId: string;
  role: ContributorRole;
  roleLabel: string | null;
  sortOrder: number;
  createdAt: Date;
}

interface StoredTrack {
  id: string;
  projectId: string;
  workId: string | null;
  trackType: TrackType;
  parentTrackId: string | null;
  versionTypeId: string | null;
  sortOrder: number;
  title: string;
  versionLabel: string | null;
  description: string | null;
  durationSeconds: number | null;
  releaseDate: Date | null;
  status: TrackStatus;
  accessLevel: ContentAccessLevel;
  allowLocalPlayback: boolean;
  allowDownload: boolean;
  audioAssetId: string | null;
  previewAudioAssetId: string | null;
  publicDownloadAssetId: string | null;
  coverAssetId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredTrackContributor {
  id: string;
  trackId: string;
  artistId: string;
  role: ContributorRole;
  roleLabel: string | null;
  sortOrder: number;
  createdAt: Date;
}

interface StoredRecording {
  id: string;
  trackId: string;
  workId: string | null;
  title: string;
  isrc: string | null;
  durationSeconds: number | null;
  recordedAt: Date | null;
  audioAssetId: string | null;
  status: RecordingStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredRelease {
  id: string;
  projectId: string;
  slug: string;
  title: string;
  releaseType: ReleaseType | null;
  status: ReleaseStatus;
  isFeatured: boolean;
  releaseDate: Date | null;
  showCountdown: boolean;
  upc: string | null;
  catalogNumber: string | null;
  distributorName: string | null;
  description: string | null;
  presaveUrl: string | null;
  smartlinkUrl: string | null;
  coverAssetId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredReleaseRecording {
  id: string;
  releaseId: string;
  recordingId: string;
  discNumber: number;
  trackNumber: number;
  createdAt: Date;
}

interface StoredPublication {
  id: string;
  trackId: string;
  recordingId: string | null;
  releaseId: string | null;
  platformId: string;
  distributorName: string | null;
  publicationType: PublicationType;
  externalUrl: string | null;
  externalId: string | null;
  publishedAt: Date | null;
  status: PublicationStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export class InMemoryCatalogRepository implements CatalogRepository {
  private readonly projects = new Map<string, CatalogProjectSummaryDTO>();
  private readonly versionTypes = new Map<string, StoredVersionType>();
  private readonly platforms = new Map<string, StoredPlatform>();
  private readonly artists = new Map<string, StoredArtist>();
  private readonly works = new Map<string, StoredWork>();
  private readonly workContributors = new Map<string, StoredWorkContributor>();
  private readonly tracks = new Map<string, StoredTrack>();
  private readonly trackContributors = new Map<string, StoredTrackContributor>();
  private readonly recordings = new Map<string, StoredRecording>();
  private readonly releases = new Map<string, StoredRelease>();
  private readonly releaseRecordings = new Map<string, StoredReleaseRecording>();
  private readonly publications = new Map<string, StoredPublication>();

  constructor(initial?: {
    projects?: CatalogProjectSummaryDTO[];
    versionTypes?: CreateVersionTypeData[];
    platforms?: CreateExternalPlatformData[];
  }) {
    if (initial?.projects) {
      for (const p of initial.projects) {
        this.projects.set(p.id, {...p});
      }
    }
    if (initial?.versionTypes) {
      for (const vt of initial.versionTypes) {
        const id = newId('vt');
        const now = new Date();
        this.versionTypes.set(id, {
          id,
          slug: vt.slug,
          name: vt.name,
          description: vt.description ?? null,
          isActive: vt.isActive ?? true,
          sortOrder: vt.sortOrder ?? 0,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    if (initial?.platforms) {
      for (const pl of initial.platforms) {
        const id = newId('pl');
        const now = new Date();
        this.platforms.set(id, {
          id,
          slug: pl.slug,
          name: pl.name,
          category: pl.category ?? null,
          baseUrl: pl.baseUrl ?? null,
          isActive: pl.isActive ?? true,
          sortOrder: pl.sortOrder ?? 0,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  private mapRecording(r: StoredRecording): RecordingDTO {
    const releaseLinks = [...this.releaseRecordings.values()]
      .filter((rr) => rr.recordingId === r.id)
      .sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber)
      .map((rr) => {
        const rel = this.releases.get(rr.releaseId);
        return {
          id: rr.id,
          releaseId: rr.releaseId,
          discNumber: rr.discNumber,
          trackNumber: rr.trackNumber,
          releaseTitle: rel?.title ?? '',
          releaseSlug: rel?.slug ?? '',
        };
      });

    return {
      ...r,
      recordedAt: r.recordedAt ? r.recordedAt.toISOString() : null,
      releaseLinks,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private mapPublication(p: StoredPublication): ExternalPublicationDTO {
    const pl = this.platforms.get(p.platformId);
    if (!pl) {
      throw new AppError('Plataforma externa inconsistente.', {statusCode: 500});
    }
    return {
      ...p,
      platform: {id: pl.id, slug: pl.slug, name: pl.name, category: pl.category},
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  private mapTrack(t: StoredTrack, includeVersions: boolean): TrackDTO {
    const project = this.projects.get(t.projectId) ?? null;
    const work = t.workId ? this.works.get(t.workId) ?? null : null;
    const vt = t.versionTypeId ? this.versionTypes.get(t.versionTypeId) ?? null : null;

    const recordings = [...this.recordings.values()]
      .filter((r) => r.trackId === t.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((r) => this.mapRecording(r));

    const publications = [...this.publications.values()]
      .filter((p) => p.trackId === t.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((p) => this.mapPublication(p));

    const contributors = [...this.trackContributors.values()]
      .filter((c) => c.trackId === t.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .flatMap((c) => {
        const artist = this.artists.get(c.artistId);
        if (!artist) return [];
        return [
          {
            id: c.id,
            artistId: c.artistId,
            artist: {id: artist.id, slug: artist.slug, name: artist.name},
            role: c.role,
            roleLabel: c.roleLabel,
            sortOrder: c.sortOrder,
            createdAt: c.createdAt.toISOString(),
          },
        ];
      });

    const versions = includeVersions
      ? [...this.tracks.values()]
          .filter((child) => child.parentTrackId === t.id)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
          .map((child) => this.mapTrack(child, false))
      : undefined;

    return {
      ...t,
      project,
      work: work ? {id: work.id, title: work.title, iswc: work.iswc} : null,
      versionType: vt ? {id: vt.id, slug: vt.slug, name: vt.name} : null,
      releaseDate: t.releaseDate ? t.releaseDate.toISOString() : null,
      recordings,
      publications,
      contributors,
      ...(versions !== undefined ? {versions} : {}),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }

  private mapWork(w: StoredWork): MusicalWorkDTO {
    const contributors = [...this.workContributors.values()]
      .filter((c) => c.workId === w.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .flatMap((c) => {
        const artist = this.artists.get(c.artistId);
        if (!artist) return [];
        return [
          {
            id: c.id,
            artistId: c.artistId,
            artist: {id: artist.id, slug: artist.slug, name: artist.name},
            role: c.role,
            roleLabel: c.roleLabel,
            sortOrder: c.sortOrder,
            createdAt: c.createdAt.toISOString(),
          },
        ];
      });
    return {
      ...w,
      contributors,
      createdAt: w.createdAt.toISOString(),
      updatedAt: w.updatedAt.toISOString(),
    };
  }

  private mapRelease(rel: StoredRelease): ReleaseDTO {
    const recordings = [...this.releaseRecordings.values()]
      .filter((rr) => rr.releaseId === rel.id)
      .sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber)
      .flatMap((rr) => {
        const rec = this.recordings.get(rr.recordingId);
        if (!rec) return [];
        return [
          {
            id: rr.id,
            releaseId: rr.releaseId,
            recordingId: rr.recordingId,
            discNumber: rr.discNumber,
            trackNumber: rr.trackNumber,
            recording: {
              id: rec.id,
              trackId: rec.trackId,
              title: rec.title,
              isrc: rec.isrc,
              durationSeconds: rec.durationSeconds,
              status: rec.status,
            },
            createdAt: rr.createdAt.toISOString(),
          },
        ];
      });
    const cover = rel.coverAssetId ? getMemoryMediaAssetSyncForTests(rel.coverAssetId) : null;
    return {
      ...rel,
      project: this.projects.get(rel.projectId) ?? null,
      releaseDate: rel.releaseDate ? rel.releaseDate.toISOString() : null,
      coverAsset: cover
        ? {
            id: cover.id,
            originalName: cover.originalName,
            relativePath: cover.relativePath,
            mimeType: cover.mimeType,
            width: cover.width,
            height: cover.height,
            sizeBytes: cover.sizeBytes,
            publicUrl: resolvePublicAssetUrl(cover.relativePath, cover.visibility),
          }
        : null,
      recordings,
      createdAt: rel.createdAt.toISOString(),
      updatedAt: rel.updatedAt.toISOString(),
    };
  }

  // --- Projects ---
  public async listProjects(): Promise<CatalogProjectSummaryDTO[]> {
    return [...this.projects.values()];
  }
  public async getProjectById(id: string): Promise<CatalogProjectSummaryDTO | null> {
    return this.projects.get(id) ?? null;
  }

  // --- VersionTypes ---
  public async listVersionTypes(onlyActive = false): Promise<VersionTypeDTO[]> {
    return [...this.versionTypes.values()]
      .filter((v) => !onlyActive || v.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((v) => ({...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString()}));
  }
  public async getVersionTypeById(id: string): Promise<VersionTypeDTO | null> {
    const v = this.versionTypes.get(id);
    return v ? {...v, createdAt: v.createdAt.toISOString(), updatedAt: v.updatedAt.toISOString()} : null;
  }
  public async createVersionType(data: CreateVersionTypeData): Promise<VersionTypeDTO> {
    for (const v of this.versionTypes.values()) {
      if (v.slug === data.slug || v.name.toLowerCase() === data.name.toLowerCase()) {
        throw new AppError('Já existe um tipo de versão com este nome ou slug.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    const id = newId('vt');
    const now = new Date();
    const record: StoredVersionType = {
      id,
      slug: data.slug,
      name: data.name,
      description: data.description ?? null,
      isActive: data.isActive ?? true,
      sortOrder: data.sortOrder ?? 0,
      createdAt: now,
      updatedAt: now,
    };
    this.versionTypes.set(id, record);
    return {...record, createdAt: now.toISOString(), updatedAt: now.toISOString()};
  }
  public async updateVersionType(id: string, data: UpdateVersionTypeData): Promise<VersionTypeDTO> {
    const existing = this.versionTypes.get(id);
    if (!existing) throw new AppError('Tipo de versão não encontrado.', {statusCode: 404, code: 'NOT_FOUND'});
    for (const v of this.versionTypes.values()) {
      if (v.id !== id && ((data.slug && v.slug === data.slug) || (data.name && v.name.toLowerCase() === data.name.toLowerCase()))) {
        throw new AppError('Já existe um tipo de versão com este nome ou slug.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    const updated: StoredVersionType = {...existing, ...data, updatedAt: new Date()};
    this.versionTypes.set(id, updated);
    return {...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString()};
  }
  public async deleteVersionType(id: string): Promise<void> {
    for (const t of this.tracks.values()) {
      if (t.versionTypeId === id) {
        throw new AppError('Tipo de versão em uso.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
      }
    }
    this.versionTypes.delete(id);
  }

  // --- ExternalPlatforms ---
  public async listExternalPlatforms(onlyActive = false): Promise<ExternalPlatformDTO[]> {
    return [...this.platforms.values()]
      .filter((p) => !onlyActive || p.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((p) => ({...p, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString()}));
  }
  public async getExternalPlatformById(id: string): Promise<ExternalPlatformDTO | null> {
    const p = this.platforms.get(id);
    return p ? {...p, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString()} : null;
  }
  public async createExternalPlatform(data: CreateExternalPlatformData): Promise<ExternalPlatformDTO> {
    for (const p of this.platforms.values()) {
      if (p.slug === data.slug || p.name.toLowerCase() === data.name.toLowerCase()) {
        throw new AppError('Já existe uma plataforma com este nome ou slug.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    const id = newId('pl');
    const now = new Date();
    const record: StoredPlatform = {
      id,
      slug: data.slug,
      name: data.name,
      category: data.category ?? null,
      baseUrl: data.baseUrl ?? null,
      isActive: data.isActive ?? true,
      sortOrder: data.sortOrder ?? 0,
      createdAt: now,
      updatedAt: now,
    };
    this.platforms.set(id, record);
    return {...record, createdAt: now.toISOString(), updatedAt: now.toISOString()};
  }
  public async updateExternalPlatform(id: string, data: UpdateExternalPlatformData): Promise<ExternalPlatformDTO> {
    const existing = this.platforms.get(id);
    if (!existing) throw new AppError('Plataforma não encontrada.', {statusCode: 404, code: 'NOT_FOUND'});
    const updated: StoredPlatform = {...existing, ...data, updatedAt: new Date()};
    this.platforms.set(id, updated);
    return {...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString()};
  }
  public async deleteExternalPlatform(id: string): Promise<void> {
    for (const pub of this.publications.values()) {
      if (pub.platformId === id) {
        throw new AppError('Plataforma em uso.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
      }
    }
    this.platforms.delete(id);
  }

  // --- Artists ---
  public async listArtists(search?: string): Promise<ArtistDTO[]> {
    const term = search?.trim().toLowerCase();
    return [...this.artists.values()]
      .filter((a) => !term || a.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((a) => ({...a, createdAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString()}));
  }
  public async getArtistById(id: string): Promise<ArtistDTO | null> {
    const a = this.artists.get(id);
    return a ? {...a, createdAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString()} : null;
  }
  public async createArtist(data: CreateArtistData): Promise<ArtistDTO> {
    for (const a of this.artists.values()) {
      if (a.slug === data.slug) {
        throw new AppError('Já existe um artista com este slug.', {statusCode: 409, code: 'UNIQUE_CONFLICT'});
      }
    }
    const id = newId('art');
    const now = new Date();
    const record: StoredArtist = {id, slug: data.slug, name: data.name, notes: data.notes ?? null, createdAt: now, updatedAt: now};
    this.artists.set(id, record);
    return {...record, createdAt: now.toISOString(), updatedAt: now.toISOString()};
  }
  public async updateArtist(id: string, data: UpdateArtistData): Promise<ArtistDTO> {
    const existing = this.artists.get(id);
    if (!existing) throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'NOT_FOUND'});
    const updated: StoredArtist = {...existing, ...data, updatedAt: new Date()};
    this.artists.set(id, updated);
    return {...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString()};
  }
  public async deleteArtist(id: string): Promise<void> {
    for (const c of this.trackContributors.values()) {
      if (c.artistId === id) {
        throw new AppError('Artista vinculado a músicas.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
      }
    }
    for (const c of this.workContributors.values()) {
      if (c.artistId === id) {
        throw new AppError('Artista vinculado a composições.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
      }
    }
    this.artists.delete(id);
  }

  // --- MusicalWorks ---
  public async listWorks(search?: string): Promise<MusicalWorkDTO[]> {
    const term = search?.trim().toLowerCase();
    return [...this.works.values()]
      .filter((w) => !term || w.title.toLowerCase().includes(term))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((w) => this.mapWork(w));
  }
  public async getWorkById(id: string): Promise<MusicalWorkDTO | null> {
    const w = this.works.get(id);
    return w ? this.mapWork(w) : null;
  }
  public async createWork(data: CreateMusicalWorkData): Promise<MusicalWorkDTO> {
    if (data.iswc) {
      for (const w of this.works.values()) {
        if (w.iswc === data.iswc) {
          throw new AppError(`O ISWC ${data.iswc} já está cadastrado.`, {statusCode: 409, code: 'UNIQUE_CONFLICT'});
        }
      }
    }
    const id = newId('wrk');
    const now = new Date();
    const record: StoredWork = {
      id,
      title: data.title,
      iswc: data.iswc ?? null,
      description: data.description ?? null,
      notes: data.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.works.set(id, record);
    return this.mapWork(record);
  }
  public async updateWork(id: string, data: UpdateMusicalWorkData): Promise<MusicalWorkDTO> {
    const existing = this.works.get(id);
    if (!existing) throw new AppError('Composição não encontrada.', {statusCode: 404, code: 'NOT_FOUND'});
    if (data.iswc) {
      for (const w of this.works.values()) {
        if (w.id !== id && w.iswc === data.iswc) {
          throw new AppError(`O ISWC ${data.iswc} já está cadastrado.`, {statusCode: 409, code: 'UNIQUE_CONFLICT'});
        }
      }
    }
    const updated: StoredWork = {...existing, ...data, updatedAt: new Date()};
    this.works.set(id, updated);
    return this.mapWork(updated);
  }
  public async deleteWork(id: string): Promise<void> {
    // ON DELETE SET NULL on Track.workId and Recording.workId; CASCADE on MusicalWorkContributor
    for (const t of this.tracks.values()) {
      if (t.workId === id) t.workId = null;
    }
    for (const r of this.recordings.values()) {
      if (r.workId === id) r.workId = null;
    }
    for (const [cid, c] of this.workContributors.entries()) {
      if (c.workId === id) this.workContributors.delete(cid);
    }
    this.works.delete(id);
  }
  public async addWorkContributor(workId: string, data: AddContributorData): Promise<ContributorDTO> {
    for (const c of this.workContributors.values()) {
      if (c.workId === workId && c.artistId === data.artistId && c.role === data.role) {
        throw new AppError('Participação duplicada nesta composição.', {statusCode: 409, code: 'UNIQUE_CONFLICT'});
      }
    }
    const artist = this.artists.get(data.artistId);
    if (!artist) throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'ARTIST_NOT_FOUND'});
    const id = newId('wc');
    const now = new Date();
    const record: StoredWorkContributor = {
      id,
      workId,
      artistId: data.artistId,
      role: data.role,
      roleLabel: data.roleLabel ?? null,
      sortOrder: data.sortOrder ?? 0,
      createdAt: now,
    };
    this.workContributors.set(id, record);
    return {
      id,
      artistId: artist.id,
      artist: {id: artist.id, slug: artist.slug, name: artist.name},
      role: record.role,
      roleLabel: record.roleLabel,
      sortOrder: record.sortOrder,
      createdAt: now.toISOString(),
    };
  }
  public async removeWorkContributor(workId: string, contributorId: string): Promise<void> {
    const c = this.workContributors.get(contributorId);
    if (c && c.workId === workId) this.workContributors.delete(contributorId);
  }

  // --- Tracks ---
  public async listTracks(
    filter: TrackFilter = {},
    options: {includeVersions?: boolean} = {}
  ): Promise<TrackDTO[]> {
    const term = filter.search?.trim().toLowerCase();
    return [...this.tracks.values()]
      .filter((t) => {
        if (filter.projectId && t.projectId !== filter.projectId) return false;
        if (filter.trackType && t.trackType !== filter.trackType) return false;
        if (filter.parentTrackId && t.parentTrackId !== filter.parentTrackId) return false;
        if (filter.workId && t.workId !== filter.workId) return false;
        if (filter.versionTypeId && t.versionTypeId !== filter.versionTypeId) return false;
        if (filter.status && t.status !== filter.status) return false;
        if (filter.accessLevel && t.accessLevel !== filter.accessLevel) return false;
        if (term && !t.title.toLowerCase().includes(term)) return false;
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || b.createdAt.getTime() - a.createdAt.getTime())
      .map((t) => this.mapTrack(t, options.includeVersions ?? false));
  }
  public async getTrackById(
    id: string,
    options: {includeVersions?: boolean} = {}
  ): Promise<TrackDTO | null> {
    const t = this.tracks.get(id);
    return t ? this.mapTrack(t, options.includeVersions ?? false) : null;
  }
  public async countDerivedVersions(parentTrackId: string): Promise<number> {
    let count = 0;
    for (const t of this.tracks.values()) {
      if (t.parentTrackId === parentTrackId) count++;
    }
    return count;
  }
  public async createTrack(data: CreateTrackData): Promise<TrackDTO> {
    // Imita CHECK constraints e trigger de banco
    if (data.trackType === 'PRIMARY' && data.parentTrackId) {
      throw new AppError('Música principal não pode possuir parentTrackId.', {statusCode: 400, code: 'CHECK_VIOLATION'});
    }
    if (data.trackType === 'DERIVED') {
      if (!data.parentTrackId) {
        throw new AppError('Versão derivada exige parentTrackId.', {statusCode: 400, code: 'CHECK_VIOLATION'});
      }
      const parent = this.tracks.get(data.parentTrackId);
      if (!parent || parent.trackType !== 'PRIMARY') {
        throw new AppError('parentTrackId deve apontar para uma música principal.', {statusCode: 400, code: 'PARENT_MUST_BE_PRIMARY'});
      }
    }
    const id = newId('trk');
    const now = new Date();
    const record: StoredTrack = {
      id,
      projectId: data.projectId,
      workId: data.workId ?? null,
      trackType: data.trackType,
      parentTrackId: data.parentTrackId ?? null,
      versionTypeId: data.versionTypeId ?? null,
      sortOrder: data.sortOrder ?? 0,
      title: data.title,
      versionLabel: data.versionLabel ?? null,
      description: data.description ?? null,
      durationSeconds: data.durationSeconds ?? null,
      releaseDate: data.releaseDate ?? null,
      status: data.status ?? 'DRAFT',
      accessLevel: data.accessLevel ?? 'RESTRICTED',
      allowLocalPlayback: data.allowLocalPlayback ?? false,
      allowDownload: data.allowDownload ?? false,
      audioAssetId: data.audioAssetId ?? null,
      previewAudioAssetId: data.previewAudioAssetId ?? null,
      publicDownloadAssetId: data.publicDownloadAssetId ?? null,
      coverAssetId: data.coverAssetId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.tracks.set(id, record);
    return this.mapTrack(record, true);
  }
  public async updateTrack(id: string, data: UpdateTrackData): Promise<TrackDTO> {
    const existing = this.tracks.get(id);
    if (!existing) throw new AppError('Música não encontrada.', {statusCode: 404, code: 'NOT_FOUND'});
    const nextType = data.trackType ?? existing.trackType;
    const nextParent = data.parentTrackId !== undefined ? data.parentTrackId : existing.parentTrackId;
    if (nextParent === id) {
      throw new AppError('Auto-referência não permitida.', {statusCode: 400, code: 'SELF_PARENT_FORBIDDEN'});
    }
    if (nextType === 'PRIMARY' && nextParent !== null) {
      throw new AppError('Música principal não pode possuir parentTrackId.', {statusCode: 400, code: 'CHECK_VIOLATION'});
    }
    if (nextType === 'DERIVED') {
      if (!nextParent) {
        throw new AppError('Versão derivada exige parentTrackId.', {statusCode: 400, code: 'CHECK_VIOLATION'});
      }
      const parent = this.tracks.get(nextParent);
      if (!parent || parent.trackType !== 'PRIMARY') {
        throw new AppError('parentTrackId deve apontar para uma música principal.', {statusCode: 400, code: 'PARENT_MUST_BE_PRIMARY'});
      }
    }
    const updated: StoredTrack = {...existing, ...data, parentTrackId: nextParent, updatedAt: new Date()};
    this.tracks.set(id, updated);
    return this.mapTrack(updated, true);
  }
  public async deleteTrack(id: string): Promise<void> {
    if ((await this.countDerivedVersions(id)) > 0) {
      throw new AppError('Música principal possui versões vinculadas.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
    }
    for (const r of this.recordings.values()) {
      if (r.trackId === id) {
        throw new AppError('Música possui gravações vinculadas.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
      }
    }
    for (const [pid, pub] of this.publications.entries()) {
      if (pub.trackId === id) this.publications.delete(pid);
    }
    for (const [cid, c] of this.trackContributors.entries()) {
      if (c.trackId === id) this.trackContributors.delete(cid);
    }
    this.tracks.delete(id);
  }
  public async addTrackContributor(trackId: string, data: AddContributorData): Promise<ContributorDTO> {
    for (const c of this.trackContributors.values()) {
      if (c.trackId === trackId && c.artistId === data.artistId && c.role === data.role) {
        throw new AppError('Participação duplicada nesta música.', {statusCode: 409, code: 'UNIQUE_CONFLICT'});
      }
    }
    const artist = this.artists.get(data.artistId);
    if (!artist) throw new AppError('Artista não encontrado.', {statusCode: 404, code: 'ARTIST_NOT_FOUND'});
    const id = newId('tc');
    const now = new Date();
    const record: StoredTrackContributor = {
      id,
      trackId,
      artistId: data.artistId,
      role: data.role,
      roleLabel: data.roleLabel ?? null,
      sortOrder: data.sortOrder ?? 0,
      createdAt: now,
    };
    this.trackContributors.set(id, record);
    return {
      id,
      artistId: artist.id,
      artist: {id: artist.id, slug: artist.slug, name: artist.name},
      role: record.role,
      roleLabel: record.roleLabel,
      sortOrder: record.sortOrder,
      createdAt: now.toISOString(),
    };
  }
  public async removeTrackContributor(trackId: string, contributorId: string): Promise<void> {
    const c = this.trackContributors.get(contributorId);
    if (c && c.trackId === trackId) this.trackContributors.delete(contributorId);
  }

  // --- Recordings ---
  public async listRecordings(filter: RecordingFilter = {}): Promise<RecordingDTO[]> {
    return [...this.recordings.values()]
      .filter((r) => {
        if (filter.trackId && r.trackId !== filter.trackId) return false;
        if (filter.workId && r.workId !== filter.workId) return false;
        if (filter.isrc && r.isrc !== filter.isrc) return false;
        if (filter.status && r.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => this.mapRecording(r));
  }
  public async getRecordingById(id: string): Promise<RecordingDTO | null> {
    const r = this.recordings.get(id);
    return r ? this.mapRecording(r) : null;
  }
  public async findRecordingByIsrc(isrc: string): Promise<RecordingDTO | null> {
    for (const r of this.recordings.values()) {
      if (r.isrc === isrc) return this.mapRecording(r);
    }
    return null;
  }
  public async createRecording(data: CreateRecordingData): Promise<RecordingDTO> {
    if (data.isrc) {
      for (const r of this.recordings.values()) {
        if (r.isrc === data.isrc) {
          throw new AppError(`O ISRC ${data.isrc} já está associado a outra gravação.`, {
            statusCode: 409,
            code: 'DUPLICATE_ISRC',
          });
        }
      }
    }
    const id = newId('rec');
    const now = new Date();
    const record: StoredRecording = {
      id,
      trackId: data.trackId,
      workId: data.workId ?? null,
      title: data.title,
      isrc: data.isrc ?? null,
      durationSeconds: data.durationSeconds ?? null,
      recordedAt: data.recordedAt ?? null,
      audioAssetId: data.audioAssetId ?? null,
      status: data.status ?? 'DRAFT',
      notes: data.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.recordings.set(id, record);
    return this.mapRecording(record);
  }
  public async updateRecording(id: string, data: UpdateRecordingData): Promise<RecordingDTO> {
    const existing = this.recordings.get(id);
    if (!existing) throw new AppError('Gravação não encontrada.', {statusCode: 404, code: 'NOT_FOUND'});
    if (data.isrc) {
      for (const r of this.recordings.values()) {
        if (r.id !== id && r.isrc === data.isrc) {
          throw new AppError(`O ISRC ${data.isrc} já está associado a outra gravação.`, {
            statusCode: 409,
            code: 'DUPLICATE_ISRC',
          });
        }
      }
    }
    const updated: StoredRecording = {...existing, ...data, updatedAt: new Date()};
    this.recordings.set(id, updated);
    return this.mapRecording(updated);
  }
  public async deleteRecording(id: string): Promise<void> {
    for (const rr of this.releaseRecordings.values()) {
      if (rr.recordingId === id) {
        throw new AppError('Gravação vinculada a um lançamento.', {statusCode: 409, code: 'REFERENCE_CONFLICT'});
      }
    }
    for (const pub of this.publications.values()) {
      if (pub.recordingId === id) pub.recordingId = null;
    }
    this.recordings.delete(id);
  }

  // --- Releases ---
  public async listReleases(filter: ReleaseFilter = {}): Promise<ReleaseDTO[]> {
    return [...this.releases.values()]
      .filter((rel) => {
        if (filter.projectId && rel.projectId !== filter.projectId) return false;
        if (filter.status && rel.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((rel) => this.mapRelease(rel));
  }
  public async getReleaseById(id: string): Promise<ReleaseDTO | null> {
    const rel = this.releases.get(id);
    return rel ? this.mapRelease(rel) : null;
  }
  public async createRelease(data: CreateReleaseData): Promise<ReleaseDTO> {
    for (const rel of this.releases.values()) {
      if (rel.projectId === data.projectId && rel.slug === data.slug) {
        throw new AppError('Já existe um lançamento com este slug neste projeto.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
      if (data.upc && rel.upc === data.upc) {
        throw new AppError('UPC já cadastrado em outro lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    const id = newId('rel');
    const now = new Date();
    const record: StoredRelease = {
      id,
      projectId: data.projectId,
      slug: data.slug,
      title: data.title,
      releaseType: data.releaseType ?? null,
      status: data.status ?? 'DRAFT',
      isFeatured: data.isFeatured ?? false,
      releaseDate: data.releaseDate ?? null,
      showCountdown: data.showCountdown ?? false,
      upc: data.upc ?? null,
      catalogNumber: data.catalogNumber ?? null,
      distributorName: data.distributorName ?? null,
      description: data.description ?? null,
      presaveUrl: data.presaveUrl ?? null,
      smartlinkUrl: data.smartlinkUrl ?? null,
      coverAssetId: data.coverAssetId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.releases.set(id, record);
    return this.mapRelease(record);
  }
  public async updateRelease(id: string, data: UpdateReleaseData): Promise<ReleaseDTO> {
    const existing = this.releases.get(id);
    if (!existing) throw new AppError('Lançamento não encontrado.', {statusCode: 404, code: 'NOT_FOUND'});
    const updated: StoredRelease = {...existing, ...data, updatedAt: new Date()};
    this.releases.set(id, updated);
    return this.mapRelease(updated);
  }
  public async deleteRelease(id: string): Promise<void> {
    for (const [rrId, rr] of this.releaseRecordings.entries()) {
      if (rr.releaseId === id) this.releaseRecordings.delete(rrId);
    }
    for (const pub of this.publications.values()) {
      if (pub.releaseId === id) pub.releaseId = null;
    }
    this.releases.delete(id);
  }
  public async linkReleaseRecording(data: LinkReleaseRecordingData): Promise<ReleaseRecordingDTO> {
    for (const rr of this.releaseRecordings.values()) {
      if (rr.releaseId === data.releaseId && rr.recordingId === data.recordingId) {
        throw new AppError('Esta gravação já está vinculada a este lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
      if (
        rr.releaseId === data.releaseId &&
        rr.discNumber === data.discNumber &&
        rr.trackNumber === data.trackNumber
      ) {
        throw new AppError('Já existe uma gravação nesta posição (disco/faixa) do lançamento.', {
          statusCode: 409,
          code: 'UNIQUE_CONFLICT',
        });
      }
    }
    const rec = this.recordings.get(data.recordingId);
    if (!rec) throw new AppError('Gravação não encontrada.', {statusCode: 404, code: 'RECORDING_NOT_FOUND'});
    const id = newId('rr');
    const now = new Date();
    const record: StoredReleaseRecording = {id, ...data, createdAt: now};
    this.releaseRecordings.set(id, record);
    return {
      id,
      releaseId: data.releaseId,
      recordingId: data.recordingId,
      discNumber: data.discNumber,
      trackNumber: data.trackNumber,
      recording: {
        id: rec.id,
        trackId: rec.trackId,
        title: rec.title,
        isrc: rec.isrc,
        durationSeconds: rec.durationSeconds,
        status: rec.status,
      },
      createdAt: now.toISOString(),
    };
  }
  public async unlinkReleaseRecording(releaseId: string, recordingId: string): Promise<void> {
    for (const [id, rr] of this.releaseRecordings.entries()) {
      if (rr.releaseId === releaseId && rr.recordingId === recordingId) {
        this.releaseRecordings.delete(id);
        return;
      }
    }
  }

  // --- ExternalPublications ---
  public async listPublications(filter: PublicationFilter = {}): Promise<ExternalPublicationDTO[]> {
    return [...this.publications.values()]
      .filter((p) => {
        if (filter.trackId && p.trackId !== filter.trackId) return false;
        if (filter.platformId && p.platformId !== filter.platformId) return false;
        if (filter.recordingId && p.recordingId !== filter.recordingId) return false;
        if (filter.releaseId && p.releaseId !== filter.releaseId) return false;
        if (filter.status && p.status !== filter.status) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((p) => this.mapPublication(p));
  }
  public async getPublicationById(id: string): Promise<ExternalPublicationDTO | null> {
    const p = this.publications.get(id);
    return p ? this.mapPublication(p) : null;
  }
  public async createPublication(data: CreateExternalPublicationData): Promise<ExternalPublicationDTO> {
    const id = newId('pub');
    const now = new Date();
    const record: StoredPublication = {
      id,
      trackId: data.trackId,
      recordingId: data.recordingId ?? null,
      releaseId: data.releaseId ?? null,
      platformId: data.platformId,
      distributorName: data.distributorName ?? null,
      publicationType: data.publicationType ?? 'STREAMING',
      externalUrl: data.externalUrl ?? null,
      externalId: data.externalId ?? null,
      publishedAt: data.publishedAt ?? null,
      status: data.status ?? 'DRAFT',
      notes: data.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.publications.set(id, record);
    return this.mapPublication(record);
  }
  public async updatePublication(id: string, data: UpdateExternalPublicationData): Promise<ExternalPublicationDTO> {
    const existing = this.publications.get(id);
    if (!existing) throw new AppError('Publicação não encontrada.', {statusCode: 404, code: 'NOT_FOUND'});
    const updated: StoredPublication = {...existing, ...data, updatedAt: new Date()};
    this.publications.set(id, updated);
    return this.mapPublication(updated);
  }
  public async deletePublication(id: string): Promise<void> {
    this.publications.delete(id);
  }
}
