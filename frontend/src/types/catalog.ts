export type TrackType = 'PRIMARY' | 'DERIVED';
export type TrackStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ContentAccessLevel = 'PUBLIC' | 'DJ_ONLY' | 'RESTRICTED';
export type RecordingStatus = 'DRAFT' | 'MASTERED' | 'RELEASED' | 'ARCHIVED';
export type ReleaseType = 'SINGLE' | 'EP' | 'ALBUM' | 'REMIX_PACK' | 'OTHER';
export type ReleaseStatus = 'DRAFT' | 'UPCOMING' | 'RELEASED' | 'ARCHIVED';
export type PublicationStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'TAKEN_DOWN'
  | 'ARCHIVED';

export interface CatalogProjectSummaryDTO {
  id: string;
  slug: string;
  name: string;
  projectCode: string;
  status: string;
}

export interface VersionTypeDTO {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalPlatformDTO {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  baseUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContributorDTO {
  id: string;
  artistId: string;
  artist: {
    id: string;
    slug: string;
    name: string;
  };
  role: string;
  roleLabel: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface RecordingDTO {
  id: string;
  trackId: string;
  workId: string | null;
  title: string;
  isrc: string | null;
  durationSeconds: number | null;
  recordedAt: string | null;
  audioAssetId: string | null;
  status: RecordingStatus;
  notes: string | null;
  releaseLinks: Array<{
    id: string;
    releaseId: string;
    discNumber: number;
    trackNumber: number;
    releaseTitle: string;
    releaseSlug: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalPublicationDTO {
  id: string;
  trackId: string;
  recordingId: string | null;
  releaseId: string | null;
  platformId: string;
  platform: {
    id: string;
    slug: string;
    name: string;
    category: string | null;
  };
  distributorName: string | null;
  publicationType: string;
  externalUrl: string | null;
  externalId: string | null;
  publishedAt: string | null;
  status: PublicationStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrackDTO {
  id: string;
  projectId: string;
  project: CatalogProjectSummaryDTO | null;
  workId: string | null;
  work: {id: string; title: string; iswc: string | null} | null;
  trackType: TrackType;
  parentTrackId: string | null;
  versionTypeId: string | null;
  versionType: {id: string; slug: string; name: string} | null;
  sortOrder: number;
  title: string;
  versionLabel: string | null;
  description: string | null;
  durationSeconds: number | null;
  releaseDate: string | null;
  status: TrackStatus;
  accessLevel: ContentAccessLevel;
  allowLocalPlayback: boolean;
  allowDownload: boolean;
  audioAssetId: string | null;
  previewAudioAssetId: string | null;
  publicDownloadAssetId: string | null;
  coverAssetId: string | null;
  recordings: RecordingDTO[];
  publications: ExternalPublicationDTO[];
  contributors: ContributorDTO[];
  versions?: TrackDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseDTO {
  id: string;
  projectId: string;
  project: CatalogProjectSummaryDTO | null;
  slug: string;
  title: string;
  releaseType: ReleaseType | null;
  status: ReleaseStatus;
  isFeatured: boolean;
  releaseDate: string | null;
  showCountdown: boolean;
  upc: string | null;
  catalogNumber: string | null;
  distributorName: string | null;
  description: string | null;
  presaveUrl: string | null;
  smartlinkUrl: string | null;
  recordings: Array<{
    id: string;
    releaseId: string;
    recordingId: string;
    discNumber: number;
    trackNumber: number;
    recording: {
      id: string;
      trackId: string;
      title: string;
      isrc: string | null;
      durationSeconds: number | null;
      status: RecordingStatus;
    };
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface TrackFilterParams {
  projectId?: string;
  trackType?: TrackType;
  status?: TrackStatus;
  accessLevel?: ContentAccessLevel;
  search?: string;
  includeVersions?: boolean;
}

export interface CreateTrackPayload {
  projectId: string;
  trackType: TrackType;
  parentTrackId?: string | null;
  versionTypeId?: string | null;
  title: string;
  versionLabel?: string | null;
  description?: string | null;
  durationSeconds?: number | null;
  sortOrder?: number;
  status: TrackStatus;
  accessLevel: ContentAccessLevel;
  allowLocalPlayback: boolean;
  allowDownload: boolean;
}

export interface UpdateTrackPayload {
  projectId?: string;
  trackType?: TrackType;
  parentTrackId?: string | null;
  versionTypeId?: string | null;
  title?: string;
  versionLabel?: string | null;
  description?: string | null;
  durationSeconds?: number | null;
  sortOrder?: number;
  status?: TrackStatus;
  accessLevel?: ContentAccessLevel;
  allowLocalPlayback?: boolean;
  allowDownload?: boolean;
}

export interface CreateRecordingPayload {
  trackId: string;
  workId?: string | null;
  title: string;
  isrc?: string | null;
  durationSeconds?: number | null;
  recordedAt?: string | null;
  status: RecordingStatus;
  notes?: string | null;
}

export interface UpdateRecordingPayload {
  trackId?: string;
  workId?: string | null;
  title?: string;
  isrc?: string | null;
  durationSeconds?: number | null;
  recordedAt?: string | null;
  status?: RecordingStatus;
  notes?: string | null;
}

export interface RecordingAudioMetaDTO {
  id: string;
  originalName: string;
  storedFileName: string;
  category: string;
  djSubcategory: string | null;
  projectId: string | null;
  relativePath: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  visibility: 'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY';
  createdAt: string;
  updatedAt: string;
}

export interface UploadLimitsDTO {
  maxUploadSizeMb: number;
  maxUploadSizeBytes: number;
  allowedAudioExtensions: string[];
}

export interface CreateReleasePayload {
  projectId: string;
  title: string;
  releaseType?: ReleaseType | null;
  status: ReleaseStatus;
  isFeatured?: boolean;
  releaseDate?: string | null;
  showCountdown?: boolean;
  upc?: string | null;
  catalogNumber?: string | null;
  distributorName?: string | null;
  description?: string | null;
  presaveUrl?: string | null;
  smartlinkUrl?: string | null;
}

export interface UpdateReleasePayload {
  projectId?: string;
  title?: string;
  releaseType?: ReleaseType | null;
  status?: ReleaseStatus;
  isFeatured?: boolean;
  releaseDate?: string | null;
  showCountdown?: boolean;
  upc?: string | null;
  catalogNumber?: string | null;
  distributorName?: string | null;
  description?: string | null;
  presaveUrl?: string | null;
  smartlinkUrl?: string | null;
}

export interface LinkReleaseRecordingPayload {
  recordingId: string;
  discNumber: number;
  trackNumber: number;
}
