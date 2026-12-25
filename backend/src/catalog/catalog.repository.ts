/**
 * Contrato abstrato de persistência do Catálogo Musical.
 * Permite trocar PostgreSQL, MySQL (via Prisma) e repositório de testes/dev
 * mantendo todas as regras de negócio na camada de serviço.
 */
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

export interface CreateVersionTypeData {
  slug: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface UpdateVersionTypeData {
  slug?: string;
  name?: string;
  description?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface CreateExternalPlatformData {
  slug: string;
  name: string;
  category?: string | null;
  baseUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface UpdateExternalPlatformData {
  slug?: string;
  name?: string;
  category?: string | null;
  baseUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface CreateArtistData {
  slug: string;
  name: string;
  notes?: string | null;
}

export interface UpdateArtistData {
  slug?: string;
  name?: string;
  notes?: string | null;
}

export interface CreateMusicalWorkData {
  title: string;
  iswc?: string | null;
  description?: string | null;
  notes?: string | null;
}

export interface UpdateMusicalWorkData {
  title?: string;
  iswc?: string | null;
  description?: string | null;
  notes?: string | null;
}

export interface AddContributorData {
  artistId: string;
  role: ContributorRole;
  roleLabel?: string | null;
  sortOrder?: number;
}

export interface CreateTrackData {
  projectId: string;
  workId?: string | null;
  trackType: TrackType;
  parentTrackId?: string | null;
  versionTypeId?: string | null;
  sortOrder?: number;
  title: string;
  versionLabel?: string | null;
  description?: string | null;
  durationSeconds?: number | null;
  releaseDate?: Date | null;
  status?: TrackStatus;
  accessLevel?: ContentAccessLevel;
  allowLocalPlayback?: boolean;
  allowDownload?: boolean;
  audioAssetId?: string | null;
  previewAudioAssetId?: string | null;
  publicDownloadAssetId?: string | null;
  coverAssetId?: string | null;
}

export interface UpdateTrackData {
  projectId?: string;
  workId?: string | null;
  trackType?: TrackType;
  parentTrackId?: string | null;
  versionTypeId?: string | null;
  sortOrder?: number;
  title?: string;
  versionLabel?: string | null;
  description?: string | null;
  durationSeconds?: number | null;
  releaseDate?: Date | null;
  status?: TrackStatus;
  accessLevel?: ContentAccessLevel;
  allowLocalPlayback?: boolean;
  allowDownload?: boolean;
  audioAssetId?: string | null;
  previewAudioAssetId?: string | null;
  publicDownloadAssetId?: string | null;
  coverAssetId?: string | null;
}

export interface CreateRecordingData {
  trackId: string;
  workId?: string | null;
  title: string;
  isrc?: string | null;
  durationSeconds?: number | null;
  recordedAt?: Date | null;
  audioAssetId?: string | null;
  status?: RecordingStatus;
  notes?: string | null;
}

export interface UpdateRecordingData {
  trackId?: string;
  workId?: string | null;
  title?: string;
  isrc?: string | null;
  durationSeconds?: number | null;
  recordedAt?: Date | null;
  audioAssetId?: string | null;
  status?: RecordingStatus;
  notes?: string | null;
}

export interface CreateReleaseData {
  projectId: string;
  slug: string;
  title: string;
  releaseType?: ReleaseType | null;
  status?: ReleaseStatus;
  isFeatured?: boolean;
  releaseDate?: Date | null;
  showCountdown?: boolean;
  upc?: string | null;
  catalogNumber?: string | null;
  distributorName?: string | null;
  description?: string | null;
  presaveUrl?: string | null;
  smartlinkUrl?: string | null;
  coverAssetId?: string | null;
}

export interface UpdateReleaseData {
  projectId?: string;
  slug?: string;
  title?: string;
  releaseType?: ReleaseType | null;
  status?: ReleaseStatus;
  isFeatured?: boolean;
  releaseDate?: Date | null;
  showCountdown?: boolean;
  upc?: string | null;
  catalogNumber?: string | null;
  distributorName?: string | null;
  description?: string | null;
  presaveUrl?: string | null;
  smartlinkUrl?: string | null;
  coverAssetId?: string | null;
}

export interface LinkReleaseRecordingData {
  releaseId: string;
  recordingId: string;
  discNumber: number;
  trackNumber: number;
}

export interface CreateExternalPublicationData {
  trackId: string;
  recordingId?: string | null;
  releaseId?: string | null;
  platformId: string;
  distributorName?: string | null;
  publicationType?: PublicationType;
  externalUrl?: string | null;
  externalId?: string | null;
  publishedAt?: Date | null;
  status?: PublicationStatus;
  notes?: string | null;
}

export interface UpdateExternalPublicationData {
  trackId?: string;
  recordingId?: string | null;
  releaseId?: string | null;
  platformId?: string;
  distributorName?: string | null;
  publicationType?: PublicationType;
  externalUrl?: string | null;
  externalId?: string | null;
  publishedAt?: Date | null;
  status?: PublicationStatus;
  notes?: string | null;
}

export interface CatalogRepository {
  // Projects (read-only lookup from dynamic Project table)
  listProjects(): Promise<CatalogProjectSummaryDTO[]>;
  getProjectById(id: string): Promise<CatalogProjectSummaryDTO | null>;

  // VersionTypes (extensible)
  listVersionTypes(onlyActive?: boolean): Promise<VersionTypeDTO[]>;
  getVersionTypeById(id: string): Promise<VersionTypeDTO | null>;
  createVersionType(data: CreateVersionTypeData): Promise<VersionTypeDTO>;
  updateVersionType(id: string, data: UpdateVersionTypeData): Promise<VersionTypeDTO>;
  deleteVersionType(id: string): Promise<void>;

  // ExternalPlatforms (extensible)
  listExternalPlatforms(onlyActive?: boolean): Promise<ExternalPlatformDTO[]>;
  getExternalPlatformById(id: string): Promise<ExternalPlatformDTO | null>;
  createExternalPlatform(data: CreateExternalPlatformData): Promise<ExternalPlatformDTO>;
  updateExternalPlatform(id: string, data: UpdateExternalPlatformData): Promise<ExternalPlatformDTO>;
  deleteExternalPlatform(id: string): Promise<void>;

  // Artists / Collaborators
  listArtists(search?: string): Promise<ArtistDTO[]>;
  getArtistById(id: string): Promise<ArtistDTO | null>;
  createArtist(data: CreateArtistData): Promise<ArtistDTO>;
  updateArtist(id: string, data: UpdateArtistData): Promise<ArtistDTO>;
  deleteArtist(id: string): Promise<void>;

  // MusicalWorks (Compositions)
  listWorks(search?: string): Promise<MusicalWorkDTO[]>;
  getWorkById(id: string): Promise<MusicalWorkDTO | null>;
  createWork(data: CreateMusicalWorkData): Promise<MusicalWorkDTO>;
  updateWork(id: string, data: UpdateMusicalWorkData): Promise<MusicalWorkDTO>;
  deleteWork(id: string): Promise<void>;
  addWorkContributor(workId: string, data: AddContributorData): Promise<ContributorDTO>;
  removeWorkContributor(workId: string, contributorId: string): Promise<void>;

  // Tracks (Primary & Derived Versions)
  listTracks(filter?: TrackFilter, options?: {includeVersions?: boolean}): Promise<TrackDTO[]>;
  getTrackById(id: string, options?: {includeVersions?: boolean}): Promise<TrackDTO | null>;
  countDerivedVersions(parentTrackId: string): Promise<number>;
  createTrack(data: CreateTrackData): Promise<TrackDTO>;
  updateTrack(id: string, data: UpdateTrackData): Promise<TrackDTO>;
  deleteTrack(id: string): Promise<void>;
  addTrackContributor(trackId: string, data: AddContributorData): Promise<ContributorDTO>;
  removeTrackContributor(trackId: string, contributorId: string): Promise<void>;

  // Recordings (Phonograms & ISRC)
  listRecordings(filter?: RecordingFilter): Promise<RecordingDTO[]>;
  getRecordingById(id: string): Promise<RecordingDTO | null>;
  findRecordingByIsrc(isrc: string): Promise<RecordingDTO | null>;
  createRecording(data: CreateRecordingData): Promise<RecordingDTO>;
  updateRecording(id: string, data: UpdateRecordingData): Promise<RecordingDTO>;
  deleteRecording(id: string): Promise<void>;

  // Releases & ReleaseRecordings
  listReleases(filter?: ReleaseFilter): Promise<ReleaseDTO[]>;
  getReleaseById(id: string): Promise<ReleaseDTO | null>;
  createRelease(data: CreateReleaseData): Promise<ReleaseDTO>;
  updateRelease(id: string, data: UpdateReleaseData): Promise<ReleaseDTO>;
  deleteRelease(id: string): Promise<void>;
  linkReleaseRecording(data: LinkReleaseRecordingData): Promise<ReleaseRecordingDTO>;
  unlinkReleaseRecording(releaseId: string, recordingId: string): Promise<void>;

  // ExternalPublications
  listPublications(filter?: PublicationFilter): Promise<ExternalPublicationDTO[]>;
  getPublicationById(id: string): Promise<ExternalPublicationDTO | null>;
  createPublication(data: CreateExternalPublicationData): Promise<ExternalPublicationDTO>;
  updatePublication(id: string, data: UpdateExternalPublicationData): Promise<ExternalPublicationDTO>;
  deletePublication(id: string): Promise<void>;
}
