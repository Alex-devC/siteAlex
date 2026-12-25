/**
 * Implementação Prisma do CatalogRepository (compatível com PostgreSQL e MySQL).
 * Recupera músicas principais e todas as suas versões derivadas em uma única consulta.
 */
import {Prisma} from '@prisma/client';
import {getPrismaClient} from '../db/prisma.js';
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
  ContributorDTO,
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  MusicalWorkDTO,
  PublicationFilter,
  RecordingDTO,
  RecordingFilter,
  ReleaseDTO,
  ReleaseFilter,
  ReleaseRecordingDTO,
  TrackDTO,
  TrackFilter,
  VersionTypeDTO,
} from './catalog.types.js';

function mapPrismaError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe um registro com este identificador único.', {
        statusCode: 409,
        code: 'UNIQUE_CONFLICT',
        details: error.meta?.target,
      });
    }
    if (error.code === 'P2003') {
      throw new AppError(
        'Operação bloqueada por integridade referencial: existem registros vinculados.',
        {statusCode: 409, code: 'REFERENCE_CONFLICT'}
      );
    }
    if (error.code === 'P2025') {
      throw new AppError('Registro não encontrado.', {
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }
  }
  throw error;
}

const contributorInclude = {
  artist: {select: {id: true, slug: true, name: true}},
} satisfies Prisma.TrackContributorInclude;

const recordingInclude = {
  releaseLinks: {
    include: {
      release: {select: {id: true, title: true, slug: true}},
    },
    orderBy: [{discNumber: 'asc'}, {trackNumber: 'asc'}],
  },
} satisfies Prisma.RecordingInclude;

const publicationInclude = {
  platform: {select: {id: true, slug: true, name: true, category: true}},
} satisfies Prisma.ExternalPublicationInclude;

const baseTrackInclude = {
  project: {select: {id: true, slug: true, name: true, projectCode: true, status: true}},
  work: {select: {id: true, title: true, iswc: true}},
  versionType: {select: {id: true, slug: true, name: true}},
  recordings: {include: recordingInclude, orderBy: {createdAt: 'asc'}},
  publications: {include: publicationInclude, orderBy: {createdAt: 'asc'}},
  contributors: {include: contributorInclude, orderBy: {sortOrder: 'asc'}},
} satisfies Prisma.TrackInclude;

const trackWithVersionsInclude = {
  ...baseTrackInclude,
  versions: {
    include: baseTrackInclude,
    orderBy: [{sortOrder: 'asc'}, {createdAt: 'asc'}],
  },
} satisfies Prisma.TrackInclude;

type PrismaTrackRow = Prisma.TrackGetPayload<{include: typeof baseTrackInclude}> & {
  versions?: Prisma.TrackGetPayload<{include: typeof baseTrackInclude}>[];
};
type PrismaRecordingRow = Prisma.RecordingGetPayload<{include: typeof recordingInclude}>;
type PrismaPublicationRow = Prisma.ExternalPublicationGetPayload<{include: typeof publicationInclude}>;
type PrismaWorkRow = Prisma.MusicalWorkGetPayload<{
  include: {contributors: {include: typeof contributorInclude}};
}>;
type PrismaReleaseRow = Prisma.ReleaseGetPayload<{
  include: {
    project: {select: {id: true; slug: true; name: true; projectCode: true; status: true}};
    releaseRecordings: {
      include: {
        recording: {
          select: {
            id: true;
            trackId: true;
            title: true;
            isrc: true;
            durationSeconds: true;
            status: true;
          };
        };
      };
    };
  };
}>;

function mapRecording(row: PrismaRecordingRow): RecordingDTO {
  return {
    id: row.id,
    trackId: row.trackId,
    workId: row.workId,
    title: row.title,
    isrc: row.isrc,
    durationSeconds: row.durationSeconds,
    recordedAt: row.recordedAt ? row.recordedAt.toISOString() : null,
    audioAssetId: row.audioAssetId,
    status: row.status,
    notes: row.notes,
    releaseLinks: row.releaseLinks.map((rl) => ({
      id: rl.id,
      releaseId: rl.releaseId,
      discNumber: rl.discNumber,
      trackNumber: rl.trackNumber,
      releaseTitle: rl.release.title,
      releaseSlug: rl.release.slug,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPublication(row: PrismaPublicationRow): ExternalPublicationDTO {
  return {
    id: row.id,
    trackId: row.trackId,
    recordingId: row.recordingId,
    releaseId: row.releaseId,
    platformId: row.platformId,
    platform: row.platform,
    distributorName: row.distributorName,
    publicationType: row.publicationType,
    externalUrl: row.externalUrl,
    externalId: row.externalId,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapTrack(row: PrismaTrackRow): TrackDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    project: row.project,
    workId: row.workId,
    work: row.work,
    trackType: row.trackType,
    parentTrackId: row.parentTrackId,
    versionTypeId: row.versionTypeId,
    versionType: row.versionType,
    sortOrder: row.sortOrder,
    title: row.title,
    versionLabel: row.versionLabel,
    description: row.description,
    durationSeconds: row.durationSeconds,
    releaseDate: row.releaseDate ? row.releaseDate.toISOString() : null,
    status: row.status,
    accessLevel: row.accessLevel,
    allowLocalPlayback: row.allowLocalPlayback,
    allowDownload: row.allowDownload,
    audioAssetId: row.audioAssetId,
    previewAudioAssetId: row.previewAudioAssetId,
    publicDownloadAssetId: row.publicDownloadAssetId,
    coverAssetId: row.coverAssetId,
    recordings: row.recordings.map(mapRecording),
    publications: row.publications.map(mapPublication),
    contributors: row.contributors.map((c) => ({
      id: c.id,
      artistId: c.artistId,
      artist: c.artist,
      role: c.role,
      roleLabel: c.roleLabel,
      sortOrder: c.sortOrder,
      createdAt: c.createdAt.toISOString(),
    })),
    ...(row.versions !== undefined
      ? {versions: row.versions.map((v) => mapTrack(v))}
      : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapWork(row: PrismaWorkRow): MusicalWorkDTO {
  return {
    id: row.id,
    title: row.title,
    iswc: row.iswc,
    description: row.description,
    notes: row.notes,
    contributors: row.contributors.map((c) => ({
      id: c.id,
      artistId: c.artistId,
      artist: c.artist,
      role: c.role,
      roleLabel: c.roleLabel,
      sortOrder: c.sortOrder,
      createdAt: c.createdAt.toISOString(),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRelease(row: PrismaReleaseRow): ReleaseDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    project: row.project,
    slug: row.slug,
    title: row.title,
    releaseType: row.releaseType,
    status: row.status,
    isFeatured: row.isFeatured,
    releaseDate: row.releaseDate ? row.releaseDate.toISOString() : null,
    showCountdown: row.showCountdown,
    upc: row.upc,
    catalogNumber: row.catalogNumber,
    distributorName: row.distributorName,
    description: row.description,
    presaveUrl: row.presaveUrl,
    smartlinkUrl: row.smartlinkUrl,
    coverAssetId: row.coverAssetId,
    recordings: row.releaseRecordings.map((rr) => ({
      id: rr.id,
      releaseId: rr.releaseId,
      recordingId: rr.recordingId,
      discNumber: rr.discNumber,
      trackNumber: rr.trackNumber,
      recording: rr.recording,
      createdAt: rr.createdAt.toISOString(),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaCatalogRepository implements CatalogRepository {
  public async listProjects(): Promise<CatalogProjectSummaryDTO[]> {
    const prisma = getPrismaClient();
    return prisma.project.findMany({
      select: {id: true, slug: true, name: true, projectCode: true, status: true},
      orderBy: {displayOrder: 'asc'},
    });
  }

  public async getProjectById(id: string): Promise<CatalogProjectSummaryDTO | null> {
    const prisma = getPrismaClient();
    return prisma.project.findUnique({
      where: {id},
      select: {id: true, slug: true, name: true, projectCode: true, status: true},
    });
  }

  // --- VersionType ---
  public async listVersionTypes(onlyActive = false): Promise<VersionTypeDTO[]> {
    const prisma = getPrismaClient();
    const rows = await prisma.versionType.findMany({
      where: onlyActive ? {isActive: true} : undefined,
      orderBy: [{sortOrder: 'asc'}, {name: 'asc'}],
    });
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  public async getVersionTypeById(id: string): Promise<VersionTypeDTO | null> {
    const prisma = getPrismaClient();
    const r = await prisma.versionType.findUnique({where: {id}});
    return r ? {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()} : null;
  }

  public async createVersionType(data: CreateVersionTypeData): Promise<VersionTypeDTO> {
    const prisma = getPrismaClient();
    try {
      const r = await prisma.versionType.create({data});
      return {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updateVersionType(id: string, data: UpdateVersionTypeData): Promise<VersionTypeDTO> {
    const prisma = getPrismaClient();
    try {
      const r = await prisma.versionType.update({where: {id}, data});
      return {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deleteVersionType(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.versionType.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- ExternalPlatform ---
  public async listExternalPlatforms(onlyActive = false): Promise<ExternalPlatformDTO[]> {
    const prisma = getPrismaClient();
    const rows = await prisma.externalPlatform.findMany({
      where: onlyActive ? {isActive: true} : undefined,
      orderBy: [{sortOrder: 'asc'}, {name: 'asc'}],
    });
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  public async getExternalPlatformById(id: string): Promise<ExternalPlatformDTO | null> {
    const prisma = getPrismaClient();
    const r = await prisma.externalPlatform.findUnique({where: {id}});
    return r ? {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()} : null;
  }

  public async createExternalPlatform(data: CreateExternalPlatformData): Promise<ExternalPlatformDTO> {
    const prisma = getPrismaClient();
    try {
      const r = await prisma.externalPlatform.create({data});
      return {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updateExternalPlatform(
    id: string,
    data: UpdateExternalPlatformData
  ): Promise<ExternalPlatformDTO> {
    const prisma = getPrismaClient();
    try {
      const r = await prisma.externalPlatform.update({where: {id}, data});
      return {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deleteExternalPlatform(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.externalPlatform.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- Artist ---
  public async listArtists(search?: string): Promise<ArtistDTO[]> {
    const prisma = getPrismaClient();
    const term = search?.trim();
    const rows = await prisma.artist.findMany({
      where: term ? {name: {contains: term}} : undefined,
      orderBy: {name: 'asc'},
    });
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  public async getArtistById(id: string): Promise<ArtistDTO | null> {
    const prisma = getPrismaClient();
    const r = await prisma.artist.findUnique({where: {id}});
    return r ? {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()} : null;
  }

  public async createArtist(data: CreateArtistData): Promise<ArtistDTO> {
    const prisma = getPrismaClient();
    try {
      const r = await prisma.artist.create({data});
      return {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updateArtist(id: string, data: UpdateArtistData): Promise<ArtistDTO> {
    const prisma = getPrismaClient();
    try {
      const r = await prisma.artist.update({where: {id}, data});
      return {...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deleteArtist(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.artist.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- MusicalWork ---
  public async listWorks(search?: string): Promise<MusicalWorkDTO[]> {
    const prisma = getPrismaClient();
    const term = search?.trim();
    const rows = await prisma.musicalWork.findMany({
      where: term ? {title: {contains: term}} : undefined,
      include: {contributors: {include: contributorInclude, orderBy: {sortOrder: 'asc'}}},
      orderBy: {createdAt: 'desc'},
    });
    return rows.map(mapWork);
  }

  public async getWorkById(id: string): Promise<MusicalWorkDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.musicalWork.findUnique({
      where: {id},
      include: {contributors: {include: contributorInclude, orderBy: {sortOrder: 'asc'}}},
    });
    return row ? mapWork(row) : null;
  }

  public async createWork(data: CreateMusicalWorkData): Promise<MusicalWorkDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.musicalWork.create({
        data,
        include: {contributors: {include: contributorInclude, orderBy: {sortOrder: 'asc'}}},
      });
      return mapWork(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updateWork(id: string, data: UpdateMusicalWorkData): Promise<MusicalWorkDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.musicalWork.update({
        where: {id},
        data,
        include: {contributors: {include: contributorInclude, orderBy: {sortOrder: 'asc'}}},
      });
      return mapWork(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deleteWork(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.musicalWork.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async addWorkContributor(workId: string, data: AddContributorData): Promise<ContributorDTO> {
    const prisma = getPrismaClient();
    try {
      const c = await prisma.musicalWorkContributor.create({
        data: {workId, ...data},
        include: contributorInclude,
      });
      return {...c, createdAt: c.createdAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async removeWorkContributor(workId: string, contributorId: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.musicalWorkContributor.deleteMany({where: {id: contributorId, workId}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- Track (Primary & Derived Versions) ---
  public async listTracks(
    filter: TrackFilter = {},
    options: {includeVersions?: boolean} = {}
  ): Promise<TrackDTO[]> {
    const prisma = getPrismaClient();
    const term = filter.search?.trim();
    const where: Prisma.TrackWhereInput = {
      ...(filter.projectId ? {projectId: filter.projectId} : {}),
      ...(filter.trackType ? {trackType: filter.trackType} : {}),
      ...(filter.parentTrackId ? {parentTrackId: filter.parentTrackId} : {}),
      ...(filter.workId ? {workId: filter.workId} : {}),
      ...(filter.versionTypeId ? {versionTypeId: filter.versionTypeId} : {}),
      ...(filter.status ? {status: filter.status} : {}),
      ...(filter.accessLevel ? {accessLevel: filter.accessLevel} : {}),
      ...(term ? {title: {contains: term}} : {}),
    };

    const rows = await prisma.track.findMany({
      where,
      include: options.includeVersions ? trackWithVersionsInclude : baseTrackInclude,
      orderBy: [{sortOrder: 'asc'}, {createdAt: 'desc'}],
    });
    return rows.map((row) => mapTrack(row as PrismaTrackRow));
  }

  public async getTrackById(
    id: string,
    options: {includeVersions?: boolean} = {}
  ): Promise<TrackDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.track.findUnique({
      where: {id},
      include: options.includeVersions ? trackWithVersionsInclude : baseTrackInclude,
    });
    return row ? mapTrack(row as PrismaTrackRow) : null;
  }

  public async countDerivedVersions(parentTrackId: string): Promise<number> {
    const prisma = getPrismaClient();
    return prisma.track.count({where: {parentTrackId}});
  }

  public async createTrack(data: CreateTrackData): Promise<TrackDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.$transaction(async (tx) => {
        if (data.trackType === 'DERIVED') {
          if (!data.parentTrackId) {
            throw new AppError('Versão derivada exige música principal.', {
              statusCode: 400,
              code: 'DERIVED_REQUIRES_PARENT',
            });
          }
          const parent = await tx.track.findUnique({
            where: {id: data.parentTrackId},
            select: {id: true, trackType: true, projectId: true},
          });
          if (!parent || parent.trackType !== 'PRIMARY') {
            throw new AppError('parentTrackId deve apontar para uma música principal.', {
              statusCode: 400,
              code: 'PARENT_MUST_BE_PRIMARY',
            });
          }
        }
        return tx.track.create({
          data,
          include: trackWithVersionsInclude,
        });
      });
      return mapTrack(row as PrismaTrackRow);
    } catch (e) {
      if (e instanceof AppError) throw e;
      mapPrismaError(e);
    }
  }

  public async updateTrack(id: string, data: UpdateTrackData): Promise<TrackDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.$transaction(async (tx) => {
        if (data.trackType === 'DERIVED' || data.parentTrackId) {
          const targetParentId = data.parentTrackId;
          if (targetParentId) {
            if (targetParentId === id) {
              throw new AppError('Uma música não pode ser vinculada a si mesma.', {
                statusCode: 400,
                code: 'SELF_PARENT_FORBIDDEN',
              });
            }
            const parent = await tx.track.findUnique({
              where: {id: targetParentId},
              select: {id: true, trackType: true},
            });
            if (!parent || parent.trackType !== 'PRIMARY') {
              throw new AppError('parentTrackId deve apontar para uma música principal.', {
                statusCode: 400,
                code: 'PARENT_MUST_BE_PRIMARY',
              });
            }
          }
        }
        return tx.track.update({
          where: {id},
          data,
          include: trackWithVersionsInclude,
        });
      });
      return mapTrack(row as PrismaTrackRow);
    } catch (e) {
      if (e instanceof AppError) throw e;
      mapPrismaError(e);
    }
  }

  public async deleteTrack(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.track.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async addTrackContributor(trackId: string, data: AddContributorData): Promise<ContributorDTO> {
    const prisma = getPrismaClient();
    try {
      const c = await prisma.trackContributor.create({
        data: {trackId, ...data},
        include: contributorInclude,
      });
      return {...c, createdAt: c.createdAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async removeTrackContributor(trackId: string, contributorId: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.trackContributor.deleteMany({where: {id: contributorId, trackId}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- Recording ---
  public async listRecordings(filter: RecordingFilter = {}): Promise<RecordingDTO[]> {
    const prisma = getPrismaClient();
    const rows = await prisma.recording.findMany({
      where: {
        ...(filter.trackId ? {trackId: filter.trackId} : {}),
        ...(filter.workId ? {workId: filter.workId} : {}),
        ...(filter.isrc ? {isrc: filter.isrc} : {}),
        ...(filter.status ? {status: filter.status} : {}),
      },
      include: recordingInclude,
      orderBy: {createdAt: 'desc'},
    });
    return rows.map(mapRecording);
  }

  public async getRecordingById(id: string): Promise<RecordingDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.recording.findUnique({where: {id}, include: recordingInclude});
    return row ? mapRecording(row) : null;
  }

  public async findRecordingByIsrc(isrc: string): Promise<RecordingDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.recording.findUnique({where: {isrc}, include: recordingInclude});
    return row ? mapRecording(row) : null;
  }

  public async createRecording(data: CreateRecordingData): Promise<RecordingDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.recording.create({data, include: recordingInclude});
      return mapRecording(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updateRecording(id: string, data: UpdateRecordingData): Promise<RecordingDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.recording.update({where: {id}, data, include: recordingInclude});
      return mapRecording(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deleteRecording(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.recording.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- Release & ReleaseRecording ---
  public async listReleases(filter: ReleaseFilter = {}): Promise<ReleaseDTO[]> {
    const prisma = getPrismaClient();
    const rows = await prisma.release.findMany({
      where: {
        ...(filter.projectId ? {projectId: filter.projectId} : {}),
        ...(filter.status ? {status: filter.status} : {}),
      },
      include: {
        project: {select: {id: true, slug: true, name: true, projectCode: true, status: true}},
        releaseRecordings: {
          include: {
            recording: {
              select: {
                id: true,
                trackId: true,
                title: true,
                isrc: true,
                durationSeconds: true,
                status: true,
              },
            },
          },
          orderBy: [{discNumber: 'asc'}, {trackNumber: 'asc'}],
        },
      },
      orderBy: {createdAt: 'desc'},
    });
    return rows.map(mapRelease);
  }

  public async getReleaseById(id: string): Promise<ReleaseDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.release.findUnique({
      where: {id},
      include: {
        project: {select: {id: true, slug: true, name: true, projectCode: true, status: true}},
        releaseRecordings: {
          include: {
            recording: {
              select: {
                id: true,
                trackId: true,
                title: true,
                isrc: true,
                durationSeconds: true,
                status: true,
              },
            },
          },
          orderBy: [{discNumber: 'asc'}, {trackNumber: 'asc'}],
        },
      },
    });
    return row ? mapRelease(row) : null;
  }

  public async createRelease(data: CreateReleaseData): Promise<ReleaseDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.release.create({
        data,
        include: {
          project: {select: {id: true, slug: true, name: true, projectCode: true, status: true}},
          releaseRecordings: {
            include: {
              recording: {
                select: {
                  id: true,
                  trackId: true,
                  title: true,
                  isrc: true,
                  durationSeconds: true,
                  status: true,
                },
              },
            },
          },
        },
      });
      return mapRelease(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updateRelease(id: string, data: UpdateReleaseData): Promise<ReleaseDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.release.update({
        where: {id},
        data,
        include: {
          project: {select: {id: true, slug: true, name: true, projectCode: true, status: true}},
          releaseRecordings: {
            include: {
              recording: {
                select: {
                  id: true,
                  trackId: true,
                  title: true,
                  isrc: true,
                  durationSeconds: true,
                  status: true,
                },
              },
            },
            orderBy: [{discNumber: 'asc'}, {trackNumber: 'asc'}],
          },
        },
      });
      return mapRelease(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deleteRelease(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.release.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async linkReleaseRecording(data: LinkReleaseRecordingData): Promise<ReleaseRecordingDTO> {
    const prisma = getPrismaClient();
    try {
      const rr = await prisma.releaseRecording.create({
        data,
        include: {
          recording: {
            select: {
              id: true,
              trackId: true,
              title: true,
              isrc: true,
              durationSeconds: true,
              status: true,
            },
          },
        },
      });
      return {...rr, createdAt: rr.createdAt.toISOString()};
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async unlinkReleaseRecording(releaseId: string, recordingId: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.releaseRecording.delete({
        where: {releaseId_recordingId: {releaseId, recordingId}},
      });
    } catch (e) {
      mapPrismaError(e);
    }
  }

  // --- ExternalPublication ---
  public async listPublications(filter: PublicationFilter = {}): Promise<ExternalPublicationDTO[]> {
    const prisma = getPrismaClient();
    const rows = await prisma.externalPublication.findMany({
      where: {
        ...(filter.trackId ? {trackId: filter.trackId} : {}),
        ...(filter.platformId ? {platformId: filter.platformId} : {}),
        ...(filter.recordingId ? {recordingId: filter.recordingId} : {}),
        ...(filter.releaseId ? {releaseId: filter.releaseId} : {}),
        ...(filter.status ? {status: filter.status} : {}),
      },
      include: publicationInclude,
      orderBy: {createdAt: 'desc'},
    });
    return rows.map(mapPublication);
  }

  public async getPublicationById(id: string): Promise<ExternalPublicationDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.externalPublication.findUnique({
      where: {id},
      include: publicationInclude,
    });
    return row ? mapPublication(row) : null;
  }

  public async createPublication(
    data: CreateExternalPublicationData
  ): Promise<ExternalPublicationDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.externalPublication.create({data, include: publicationInclude});
      return mapPublication(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async updatePublication(
    id: string,
    data: UpdateExternalPublicationData
  ): Promise<ExternalPublicationDTO> {
    const prisma = getPrismaClient();
    try {
      const row = await prisma.externalPublication.update({
        where: {id},
        data,
        include: publicationInclude,
      });
      return mapPublication(row);
    } catch (e) {
      mapPrismaError(e);
    }
  }

  public async deletePublication(id: string): Promise<void> {
    const prisma = getPrismaClient();
    try {
      await prisma.externalPublication.delete({where: {id}});
    } catch (e) {
      mapPrismaError(e);
    }
  }
}
