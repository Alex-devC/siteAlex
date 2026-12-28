/**
 * Tipos de domínio, DTOs e helpers puros de validação/permissão do Catálogo Musical.
 * Etapa 2.1 — ALEX FABIANO LONGO Music Collective.
 */

export type TrackType = 'PRIMARY' | 'DERIVED';
export type TrackStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ContentAccessLevel = 'PUBLIC' | 'DJ_ONLY' | 'RESTRICTED';
export type RecordingStatus = 'DRAFT' | 'MASTERED' | 'RELEASED' | 'ARCHIVED';
export type ReleaseType = 'SINGLE' | 'EP' | 'ALBUM' | 'REMIX_PACK' | 'OTHER';
export type ReleaseStatus = 'DRAFT' | 'UPCOMING' | 'RELEASED' | 'ARCHIVED';
export type PublicationType =
  | 'STREAMING'
  | 'DIRECT_RELEASE'
  | 'EXCLUSIVE'
  | 'PRE_SAVE'
  | 'PREVIEW'
  | 'VIDEO'
  | 'DOWNLOAD'
  | 'OTHER';
export type PublicationStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'TAKEN_DOWN'
  | 'ARCHIVED';
export type ContributorRole =
  | 'PRIMARY_ARTIST'
  | 'FEATURED_ARTIST'
  | 'REMIXER'
  | 'PRODUCER'
  | 'CO_PRODUCER'
  | 'COMPOSER'
  | 'LYRICIST'
  | 'VOCALIST'
  | 'INSTRUMENTALIST'
  | 'ENGINEER'
  | 'OTHER';

export interface CatalogProjectSummaryDTO {
  id: string;
  slug: string;
  name: string;
  projectCode: string;
  status: string;
}

export interface ArtistDTO {
  id: string;
  slug: string;
  name: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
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
  role: ContributorRole;
  roleLabel: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface MusicalWorkDTO {
  id: string;
  title: string;
  iswc: string | null;
  description: string | null;
  notes: string | null;
  contributors: ContributorDTO[];
  createdAt: string;
  updatedAt: string;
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
  publicationType: PublicationType;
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

/**
 * Visão pública sanitizada pelo backend.
 * Respeita estritamente status, accessLevel, allowLocalPlayback e allowDownload.
 * Nunca expõe links de reprodução/download bloqueados nem faixas DJ_ONLY/RESTRICTED.
 */
export interface PublicCatalogPublicationDTO {
  id: string;
  platform: {slug: string; name: string; category: string | null};
  distributorName: string | null;
  publicationType: PublicationType;
  externalUrl: string | null;
  externalId: string | null;
  publishedAt: string | null;
}

export interface PublicCatalogTrackDTO {
  id: string;
  projectId: string;
  projectSlug: string | null;
  projectName: string | null;
  trackType: TrackType;
  parentTrackId: string | null;
  title: string;
  versionType: {slug: string; name: string} | null;
  versionLabel: string | null;
  description: string | null;
  durationSeconds: number | null;
  releaseDate: string | null;
  sortOrder: number;
  accessLevel: 'PUBLIC';
  allowLocalPlayback: boolean;
  allowDownload: boolean;
  coverAssetId: string | null;
  previewAudioAssetId: string | null;
  publicDownloadAssetId: string | null;
  contributors: Array<{
    artist: {slug: string; name: string};
    role: ContributorRole;
    roleLabel: string | null;
  }>;
  publications: PublicCatalogPublicationDTO[];
  versions?: PublicCatalogTrackDTO[];
  createdAt: string;
}

export interface ReleaseRecordingDTO {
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
  createdAt: string;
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
  recordings: ReleaseRecordingDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface TrackFilter {
  projectId?: string;
  trackType?: TrackType;
  parentTrackId?: string;
  workId?: string;
  versionTypeId?: string;
  status?: TrackStatus;
  accessLevel?: ContentAccessLevel;
  search?: string;
}

export interface RecordingFilter {
  trackId?: string;
  workId?: string;
  isrc?: string;
  status?: RecordingStatus;
}

export interface PublicationFilter {
  trackId?: string;
  platformId?: string;
  recordingId?: string;
  releaseId?: string;
  status?: PublicationStatus;
}

export interface ReleaseFilter {
  projectId?: string;
  status?: ReleaseStatus;
}

// -----------------------------------------------------------------------------
// REGRAS PURAS: SLUG, ISRC (ISO 3901), ISWC (ISO 15707), PERMISSÕES
// -----------------------------------------------------------------------------

const ISRC_REGEX = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
const ISWC_REGEX = /^T\d{10}$/;

/**
 * Normaliza um ISRC informado pelo usuário (remove espaços e hífens, maiúsculas).
 * NUNCA gera ISRC automaticamente.
 */
export function normalizeIsrc(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidIsrc(normalized: string): boolean {
  return ISRC_REGEX.test(normalized);
}

/**
 * Normaliza um ISWC informado pelo usuário (remove espaços, pontos e hífens, maiúsculas).
 * Formato ISO 15707: T + 10 dígitos.
 */
export function normalizeIswc(raw: string): string {
  return raw.replace(/[\s.\-]/g, '').toUpperCase();
}

export function isValidIswc(normalized: string): boolean {
  return ISWC_REGEX.test(normalized);
}

/**
 * Normaliza slug estável sem acentos para Lookup Tables (VersionType, ExternalPlatform, Artist).
 */
export function slugifyCatalogName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Avalia se uma música/versão pode ser exposta em endpoints públicos.
 */
export function isTrackPubliclyVisible(track: Pick<TrackDTO, 'status' | 'accessLevel'>): boolean {
  return track.status === 'PUBLISHED' && track.accessLevel === 'PUBLIC';
}

/**
 * Converte uma música/versão em DTO público aplicando estritamente as permissões
 * independentes de visibilidade, reprodução local e download no backend.
 */
export function toPublicCatalogTrackDTO(track: TrackDTO): PublicCatalogTrackDTO | null {
  if (!isTrackPubliclyVisible(track)) {
    return null;
  }

  const publicVersions = track.versions
    ? track.versions
        .map((v) => toPublicCatalogTrackDTO(v))
        .filter((v): v is PublicCatalogTrackDTO => v !== null)
    : undefined;

  return {
    id: track.id,
    projectId: track.projectId,
    projectSlug: track.project?.slug ?? null,
    projectName: track.project?.name ?? null,
    trackType: track.trackType,
    parentTrackId: track.parentTrackId,
    title: track.title,
    versionType: track.versionType
      ? {slug: track.versionType.slug, name: track.versionType.name}
      : null,
    versionLabel: track.versionLabel,
    description: track.description,
    durationSeconds: track.durationSeconds,
    releaseDate: track.releaseDate,
    sortOrder: track.sortOrder,
    accessLevel: 'PUBLIC',
    allowLocalPlayback: track.allowLocalPlayback,
    allowDownload: track.allowDownload,
    coverAssetId: track.coverAssetId,
    // Backend nunca entrega ID/URL de preview se reprodução local estiver bloqueada.
    previewAudioAssetId: track.allowLocalPlayback ? track.previewAudioAssetId : null,
    // Backend nunca entrega ID/URL de download se download estiver bloqueado.
    publicDownloadAssetId: track.allowDownload ? track.publicDownloadAssetId : null,
    contributors: track.contributors.map((c) => ({
      artist: {slug: c.artist.slug, name: c.artist.name},
      role: c.role,
      roleLabel: c.roleLabel,
    })),
    // Apenas publicações externas efetivamente PUBLISHED são exibidas ao público.
    publications: track.publications
      .filter((pub) => pub.status === 'PUBLISHED')
      .map((pub) => ({
        id: pub.id,
        platform: {
          slug: pub.platform.slug,
          name: pub.platform.name,
          category: pub.platform.category,
        },
        distributorName: pub.distributorName,
        publicationType: pub.publicationType,
        externalUrl: pub.externalUrl,
        externalId: pub.externalId,
        publishedAt: pub.publishedAt,
      })),
    ...(publicVersions !== undefined ? {versions: publicVersions} : {}),
    createdAt: track.createdAt,
  };
}

/**
 * Converte as permissões independentes para o campo legado `downloadPolicy`
 * consumido pela página pública existente (evita duplicação no banco de dados).
 */
export function deriveLegacyDownloadPolicy(
  accessLevel: ContentAccessLevel,
  allowDownload: boolean
): 'NONE' | 'PUBLIC' | 'DJ_NETWORK' {
  if (!allowDownload) return 'NONE';
  if (accessLevel === 'PUBLIC') return 'PUBLIC';
  if (accessLevel === 'DJ_ONLY') return 'DJ_NETWORK';
  return 'NONE';
}
