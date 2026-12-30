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
export type PublicationType =
  | 'STREAMING'
  | 'DIRECT_RELEASE'
  | 'EXCLUSIVE'
  | 'PRE_SAVE'
  | 'PREVIEW'
  | 'VIDEO'
  | 'DOWNLOAD'
  | 'OTHER';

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

export interface ReleaseCoverAssetDTO {
  id: string;
  originalName: string;
  relativePath: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  publicUrl: string | null;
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
  coverAssetId: string | null;
  coverAsset: ReleaseCoverAssetDTO | null;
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
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  visibility: 'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY';
  createdAt: string;
  updatedAt: string;
}

export interface UploadLimitsDTO {
  maxUploadSizeMb: number;
  maxUploadSizeBytes: number;
  maxCoverSizeMb?: number;
  maxCoverSizeBytes?: number;
  allowedAudioExtensions: string[];
  allowedImageExtensions?: string[];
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
  coverAssetId?: string | null;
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
  coverAssetId?: string | null;
}

export interface LinkReleaseRecordingPayload {
  recordingId: string;
  discNumber: number;
  trackNumber: number;
}

export interface CreatePublicationPayload {
  trackId: string;
  recordingId?: string | null;
  releaseId?: string | null;
  platformId: string;
  distributorName?: string | null;
  publicationType: PublicationType;
  externalUrl?: string | null;
  externalId?: string | null;
  publishedAt?: string | null;
  status: PublicationStatus;
  notes?: string | null;
}

export interface UpdatePublicationPayload {
  trackId?: string;
  recordingId?: string | null;
  releaseId?: string | null;
  platformId?: string;
  distributorName?: string | null;
  publicationType?: PublicationType;
  externalUrl?: string | null;
  externalId?: string | null;
  publishedAt?: string | null;
  status?: PublicationStatus;
  notes?: string | null;
}

export interface TrackAudioVisibilityItemDTO {
  recordingId: string;
  recordingTitle: string;
  audioAssetId: string;
  originalName: string;
  relativePath: string;
  currentVisibility: 'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY';
  expectedVisibility: 'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY';
  expectedDirectory: string;
  aligned: boolean;
}

export interface TrackAudioVisibilityStatusDTO {
  trackId: string;
  accessLevel: ContentAccessLevel;
  allowLocalPlayback: boolean;
  expectedVisibility: 'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY';
  expectedCategory: string;
  expectedDirectory: string;
  hasMismatch: boolean;
  items: TrackAudioVisibilityItemDTO[];
}

export interface PublicImageLibraryItemDTO {
  id: string;
  originalName: string;
  category: string;
  projectId: string | null;
  relativePath: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  publicUrl: string;
  createdAt: string;
}

export interface ExtractedAudioMetadataDTO {
  container: string | null;
  codec: string | null;
  durationSeconds: number | null;
  durationExactSeconds: number | null;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  channels: number | null;
  lossless: boolean | null;
  tags: {
    title: string | null;
    artist: string | null;
    album: string | null;
    year: number | null;
    genre: string[];
    bpm: number | null;
    comment: string | null;
  };
  embeddedCoverIssue: string | null;
}

export interface StagedCoverDTO {
  stagingId: string;
  source: 'embedded' | 'upload';
  originalName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  description?: string | null;
  pictureType?: string | null;
  previewUrl: string;
}

export interface StagedAudioResultDTO {
  stagingId: string;
  originalName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  metadata: ExtractedAudioMetadataDTO;
  embeddedCover: StagedCoverDTO | null;
  audioPreviewUrl: string;
  destinationConflict: {
    exists: boolean;
    relativePath: string;
    fileName: string;
  } | null;
}

export interface RecordingAudioAnalysisDTO {
  recordingId: string;
  trackId: string;
  audioAssetId: string;
  originalName: string;
  relativePath: string;
  sizeBytes: number;
  metadata: ExtractedAudioMetadataDTO;
  hasEmbeddedCover: boolean;
  embeddedCoverInfo: {
    mimeType: string;
    extension: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    description: string | null;
    pictureType: string | null;
    stagingId: string | null;
    previewUrl: string | null;
  } | null;
  currentDurations: {
    trackDurationSeconds: number | null;
    recordingDurationSeconds: number | null;
    mediaAssetDurationSeconds: number | null;
  };
  linkedReleases: Array<{
    releaseId: string;
    title: string;
    slug: string;
    coverAssetId: string | null;
  }>;
}

export interface IntegratedPublishPayload {
  track:
    | {
        mode: 'existing';
        trackId: string;
        title?: string;
        description?: string | null;
        status?: TrackStatus;
        accessLevel?: ContentAccessLevel;
        allowLocalPlayback?: boolean;
        allowDownload?: boolean;
      }
    | {
        mode: 'create';
        projectId: string;
        workId?: string | null;
        trackType: TrackType;
        parentTrackId?: string | null;
        versionTypeId?: string | null;
        sortOrder?: number;
        title: string;
        versionLabel?: string | null;
        description?: string | null;
        releaseDate?: string | null;
        status: TrackStatus;
        accessLevel: ContentAccessLevel;
        allowLocalPlayback: boolean;
        allowDownload: boolean;
      };
  audio?: {
    stagingId?: string | null;
    overwrite?: boolean;
  };
  recording:
    | {mode: 'skip'}
    | {
        mode: 'existing';
        recordingId: string;
        title?: string;
        isrc?: string | null;
        recordedAt?: string | null;
        status?: RecordingStatus;
        notes?: string | null;
      }
    | {
        mode: 'create';
        title: string;
        isrc?: string | null;
        recordedAt?: string | null;
        status: RecordingStatus;
        notes?: string | null;
      };
  cover:
    | {mode: 'none'}
    | {mode: 'staged'; stagingId: string; overwrite?: boolean}
    | {mode: 'library'; mediaAssetId: string};
  release:
    | {mode: 'skip'}
    | {
        mode: 'existing';
        releaseId: string;
        discNumber: number;
        trackNumber: number;
        replaceCover?: boolean;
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
    | {
        mode: 'create';
        slug?: string;
        title: string;
        releaseType: ReleaseType;
        status: ReleaseStatus;
        isFeatured: boolean;
        releaseDate?: string | null;
        showCountdown: boolean;
        upc?: string | null;
        catalogNumber?: string | null;
        distributorName?: string | null;
        description?: string | null;
        presaveUrl?: string | null;
        smartlinkUrl?: string | null;
        discNumber: number;
        trackNumber: number;
        extraRecordingIds?: string[];
      };
}

export interface IntegratedPublishResultDTO {
  track: TrackDTO;
  recording: RecordingDTO | null;
  audioAsset: RecordingAudioMetaDTO | null;
  coverAsset: RecordingAudioMetaDTO | null;
  release: ReleaseDTO | null;
  durationAppliedSeconds: number | null;
}

export interface SmartlinkExtractedItemDTO {
  platformId: string | null;
  platformSlug: string;
  platformName: string;
  platformExists: boolean;
  category: string;
  sortOrder: number;
  serviceName: string;
  externalUrl: string;
  source: 'linkfire_tracking' | 'json_ld' | 'next_data' | 'html_anchor';
  rank: number;
  existingPublicationId: string | null;
  existingUrl: string | null;
  existingStatus: PublicationStatus | null;
  action: 'create' | 'update' | 'unchanged';
}

export interface SmartlinkExtractionResultDTO {
  releaseId: string;
  sourceUrl: string;
  finalUrl: string;
  redirectCount: number;
  extractionMethod: 'linkfire_tracking' | 'json_ld' | 'next_data' | 'html_anchor' | 'none';
  sourceTitle: string | null;
  distributorName: string | null;
  detectedUpcs: string[];
  requiresJavaScript: boolean;
  warnings: string[];
  ignored: Array<{serviceName: string; reason: string}>;
  suggestedTrackId: string | null;
  trackOptions: Array<{
    trackId: string;
    title: string;
    recordingId: string | null;
    isrc: string | null;
  }>;
  results: SmartlinkExtractedItemDTO[];
}

export interface SmartlinkImportPayload {
  trackId?: string;
  recordingId?: string | null;
  distributorName?: string | null;
  items: Array<{
    platformId?: string | null;
    platformSlug: string;
    platformName: string;
    category?: string;
    sortOrder?: number;
    externalUrl: string;
    existingPublicationId?: string | null;
    status?: PublicationStatus;
  }>;
}

export interface SmartlinkImportResultDTO {
  releaseId: string;
  trackId: string;
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  publications: ExternalPublicationDTO[];
}

