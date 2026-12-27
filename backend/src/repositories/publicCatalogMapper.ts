import {deriveLegacyDownloadPolicy} from '../catalog/catalog.types.js';
import type {
  ContentAccessLevel,
  RecordingStatus,
  ReleaseStatus,
  TrackStatus,
} from '../catalog/catalog.types.js';
import type {PublicProjectDetailDTO, PublicTrackDTO} from './types.js';

export interface PublicCatalogTrackInput {
  id: string;
  projectId: string;
  sortOrder: number;
  title: string;
  versionLabel: string | null;
  releaseDate: string | null;
  durationSeconds: number | null;
  status: TrackStatus | string;
  accessLevel: ContentAccessLevel | string;
  allowLocalPlayback: boolean;
  allowDownload: boolean;
  previewAudioUrl: string | null;
  hasPublicDownloadAsset: boolean;
  streamingUrl: string | null;
}

export interface PublicCatalogReleaseRecordingInput {
  discNumber: number;
  trackNumber: number;
  recordingStatus?: RecordingStatus | string;
  recordingAudioVisibility: string | null;
  track: PublicCatalogTrackInput | null;
}

export interface PublicCatalogReleaseInput {
  id: string;
  projectId: string;
  title: string;
  releaseType: string | null;
  status: ReleaseStatus | string;
  isFeatured: boolean;
  releaseDate: string | null;
  showCountdown: boolean;
  presaveUrl: string | null;
  coverUrl: string | null;
  recordings: PublicCatalogReleaseRecordingInput[];
}

export interface PublicProjectCatalogView {
  featuredRelease: PublicProjectDetailDTO['featuredRelease'];
  tracks: PublicTrackDTO[];
  upcomingReleases: PublicProjectDetailDTO['upcomingReleases'];
}

function isPubliclyVisibleTrack(
  track: PublicCatalogTrackInput | null,
  projectId: string
): track is PublicCatalogTrackInput {
  return (
    track !== null &&
    track.projectId === projectId &&
    track.status === 'PUBLISHED' &&
    track.accessLevel === 'PUBLIC'
  );
}

function resolveTrackPreviewAudioUrl(
  track: PublicCatalogTrackInput,
  recordingAudioVisibility: string | null
): string | null {
  if (!track.allowLocalPlayback || track.accessLevel !== 'PUBLIC' || track.status !== 'PUBLISHED') {
    return null;
  }
  if (track.previewAudioUrl) {
    return track.previewAudioUrl;
  }
  if (recordingAudioVisibility === 'PUBLIC') {
    return `/api/v1/catalog/public/tracks/${encodeURIComponent(track.id)}/audio`;
  }
  return null;
}

function sortRecordingsByTracklist(
  recordings: PublicCatalogReleaseRecordingInput[]
): PublicCatalogReleaseRecordingInput[] {
  return [...recordings].sort((a, b) => {
    if (a.discNumber !== b.discNumber) return a.discNumber - b.discNumber;
    return a.trackNumber - b.trackNumber;
  });
}

function sortReleasesByDateDesc(releases: PublicCatalogReleaseInput[]): PublicCatalogReleaseInput[] {
  return [...releases].sort((a, b) => {
    const aTime = a.releaseDate ? Date.parse(a.releaseDate) : 0;
    const bTime = b.releaseDate ? Date.parse(b.releaseDate) : 0;
    const safeA = Number.isNaN(aTime) ? 0 : aTime;
    const safeB = Number.isNaN(bTime) ? 0 : bTime;
    return safeB - safeA;
  });
}

/**
 * Função pura compartilhada por `PrismaPublicRepository` e `DevFileRepository`.
 *
 * Regras públicas aplicadas estritamente no backend:
 * 1. Apenas lançamentos do mesmo `projectId`.
 * 2. Lista pública `tracks`: apenas faixas `PUBLISHED` + `PUBLIC` vinculadas a gravações de lançamentos `RELEASED`.
 * 3. Deduplicação por `track.id` preservando a ordem (data do lançamento desc, disco asc, faixa asc).
 * 4. Destaque `featuredRelease`: primeiro lançamento `RELEASED` com `isFeatured = true`.
 *    Metadados da faixa principal (`versionLabel`, `previewAudioUrl`, `downloadPolicy`) só vêm
 *    de faixa efetivamente pública — nunca vazam dados de `DRAFT`, `ARCHIVED`, `DJ_ONLY` ou `RESTRICTED`.
 * 5. Próximos lançamentos `upcomingReleases`: apenas `UPCOMING` quando `showUpcomingSection = true`.
 */
export function buildPublicProjectCatalogView(params: {
  projectId: string;
  showUpcomingSection: boolean;
  releases: PublicCatalogReleaseInput[];
}): PublicProjectCatalogView {
  const {projectId, showUpcomingSection, releases} = params;
  const projectReleases = sortReleasesByDateDesc(
    releases.filter((rel) => rel.projectId === projectId)
  );

  const releasedReleases = projectReleases.filter((rel) => rel.status === 'RELEASED');
  const featured = releasedReleases.find((rel) => rel.isFeatured) ?? null;

  let featuredRelease: PublicProjectDetailDTO['featuredRelease'] = null;
  if (featured) {
    const sortedFeaturedRecordings = sortRecordingsByTracklist(featured.recordings);
    const featuredPublicEntry =
      sortedFeaturedRecordings.find((rr) => isPubliclyVisibleTrack(rr.track, projectId)) ?? null;
    const featuredPublicTrack = featuredPublicEntry?.track ?? null;

    featuredRelease = {
      id: featured.id,
      title: featured.title,
      releaseType: featured.releaseType,
      versionLabel: featuredPublicTrack?.versionLabel ?? null,
      releaseDate: featured.releaseDate,
      coverUrl: featured.coverUrl,
      previewAudioUrl:
        featuredPublicTrack && featuredPublicEntry
          ? resolveTrackPreviewAudioUrl(
              featuredPublicTrack,
              featuredPublicEntry.recordingAudioVisibility
            )
          : null,
      downloadPolicy: featuredPublicTrack
        ? deriveLegacyDownloadPolicy(
            featuredPublicTrack.accessLevel as ContentAccessLevel,
            featuredPublicTrack.allowDownload
          )
        : 'NONE',
    };
  }

  const tracksById = new Map<string, PublicTrackDTO>();
  const orderedTracks: PublicTrackDTO[] = [];

  for (const rel of releasedReleases) {
    const sortedRecordings = sortRecordingsByTracklist(rel.recordings);
    for (const rr of sortedRecordings) {
      if (!isPubliclyVisibleTrack(rr.track, projectId)) {
        continue;
      }
      const track = rr.track;
      const previewAudioUrl = resolveTrackPreviewAudioUrl(track, rr.recordingAudioVisibility);
      const existing = tracksById.get(track.id);
      if (existing) {
        if (!existing.previewAudioUrl && previewAudioUrl) {
          existing.previewAudioUrl = previewAudioUrl;
        }
        continue;
      }

      const publicTrack: PublicTrackDTO = {
        id: track.id,
        sortOrder: track.sortOrder > 0 ? track.sortOrder : rr.trackNumber,
        title: track.title,
        versionLabel: track.versionLabel,
        releaseDate: track.releaseDate ?? rel.releaseDate,
        durationSeconds: track.durationSeconds,
        downloadPolicy: deriveLegacyDownloadPolicy(
          track.accessLevel as ContentAccessLevel,
          track.allowDownload
        ),
        previewAudioUrl,
        publicDownloadUrl:
          track.allowDownload && track.accessLevel === 'PUBLIC' && track.hasPublicDownloadAsset
            ? `/api/v1/tracks/${encodeURIComponent(track.id)}/download`
            : null,
        streamingUrl: track.streamingUrl,
      };
      tracksById.set(track.id, publicTrack);
      orderedTracks.push(publicTrack);
    }
  }

  const upcomingReleases: PublicProjectDetailDTO['upcomingReleases'] = showUpcomingSection
    ? projectReleases
        .filter((rel) => rel.status === 'UPCOMING')
        .map((rel) => ({
          id: rel.id,
          title: rel.title,
          status: rel.status,
          releaseDate: rel.releaseDate,
          showCountdown: rel.showCountdown,
          presaveUrl: rel.presaveUrl,
          coverUrl: rel.coverUrl,
        }))
    : [];

  return {
    featuredRelease,
    tracks: orderedTracks,
    upcomingReleases,
  };
}
