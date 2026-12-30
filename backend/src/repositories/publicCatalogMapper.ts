import {deriveLegacyDownloadPolicy} from '../catalog/catalog.types.js';
import type {
  ContentAccessLevel,
  RecordingStatus,
  ReleaseStatus,
  TrackStatus,
} from '../catalog/catalog.types.js';
import type {
  PublicPlatformLinkDTO,
  PublicProjectDetailDTO,
  PublicTrackDTO,
} from './types.js';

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
  coverUrl?: string | null;
  previewAudioUrl: string | null;
  hasPublicDownloadAsset: boolean;
  streamingUrl: string | null;
}

export interface PublicCatalogReleaseRecordingInput {
  discNumber: number;
  trackNumber: number;
  recordingId?: string | null;
  recordingStatus?: RecordingStatus | string;
  recordingAudioVisibility: string | null;
  track: PublicCatalogTrackInput | null;
}

export interface PublicCatalogPublicationInput {
  trackId?: string | null;
  recordingId?: string | null;
  releaseId?: string | null;
  platformSlug: string;
  platformName: string;
  platformSortOrder: number;
  externalUrl: string | null;
  status: string;
  trackStatus?: string | null;
  trackAccessLevel?: string | null;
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
  smartlinkUrl?: string | null;
  coverUrl: string | null;
  recordings: PublicCatalogReleaseRecordingInput[];
  publications?: PublicCatalogPublicationInput[];
}

export interface PublicProjectCatalogView {
  featuredRelease: PublicProjectDetailDTO['featuredRelease'];
  tracks: PublicTrackDTO[];
  upcomingReleases: PublicProjectDetailDTO['upcomingReleases'];
  platformLinks: PublicPlatformLinkDTO[];
}

function isSafeHttpUrl(rawUrl: string | null | undefined): rawUrl is string {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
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

/**
 * Prioridade estrita de capa pública:
 * 1. Capa explícita do Release (Release.coverAssetId).
 * 2. Capa incorporada ao MP3 (APIC/ID3) da própria gravação pública (via rota /recordings/:id/cover).
 * 3. Capa explícita da Track (Track.coverAssetId).
 * 4. null (frontend renderiza o placeholder visual existente).
 */
function resolvePublicCoverUrl(
  releaseCoverUrl: string | null,
  recordingId: string | null | undefined,
  recordingAudioVisibility: string | null,
  trackCoverUrl: string | null | undefined
): string | null {
  if (releaseCoverUrl) {
    return releaseCoverUrl;
  }
  if (recordingId && recordingAudioVisibility === 'PUBLIC') {
    return `/api/v1/catalog/public/recordings/${encodeURIComponent(recordingId)}/cover`;
  }
  return trackCoverUrl ?? null;
}

function resolvePublicDownloadUrl(
  track: PublicCatalogTrackInput,
  recordingId: string | null | undefined,
  recordingAudioVisibility: string | null
): string | null {
  if (!track.allowDownload || track.accessLevel !== 'PUBLIC' || track.status !== 'PUBLISHED') {
    return null;
  }
  if (track.hasPublicDownloadAsset) {
    return `/api/v1/catalog/public/tracks/${encodeURIComponent(track.id)}/download`;
  }
  if (recordingAudioVisibility === 'PUBLIC') {
    if (recordingId) {
      return `/api/v1/catalog/public/recordings/${encodeURIComponent(recordingId)}/download`;
    }
    return `/api/v1/catalog/public/tracks/${encodeURIComponent(track.id)}/download`;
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

export function resolveScopedPlatformLinks(params: {
  publications: PublicCatalogPublicationInput[];
  trackId: string;
  recordingId?: string | null;
  releaseId?: string | null;
}): PublicPlatformLinkDTO[] {
  const {publications, trackId, recordingId = null, releaseId = null} = params;

  const scored = publications
    .filter((pub) => {
      if (pub.status !== 'PUBLISHED') return false;
      if (pub.trackStatus && pub.trackStatus !== 'PUBLISHED') return false;
      if (pub.trackAccessLevel && pub.trackAccessLevel !== 'PUBLIC') return false;
      if (!isSafeHttpUrl(pub.externalUrl)) return false;
      if (pub.trackId && pub.trackId !== trackId) return false;
      if (pub.releaseId && releaseId && pub.releaseId !== releaseId) return false;
      if (pub.releaseId && !releaseId) return false;
      if (pub.recordingId && (!recordingId || pub.recordingId !== recordingId)) return false;
      return true;
    })
    .map((pub) => {
      const specificity =
        (pub.recordingId && recordingId && pub.recordingId === recordingId ? 4 : 0) +
        (pub.releaseId && releaseId && pub.releaseId === releaseId ? 2 : 0) +
        (pub.trackId === trackId ? 1 : 0);
      return {pub, specificity};
    })
    .sort((a, b) => b.specificity - a.specificity);

  const bySlug = new Map<string, PublicPlatformLinkDTO>();
  for (const {pub} of scored) {
    const slug = pub.platformSlug.trim().toLowerCase();
    if (!slug || bySlug.has(slug)) continue;
    bySlug.set(slug, {
      platformSlug: slug,
      platformName: pub.platformName,
      url: pub.externalUrl!.trim(),
      sortOrder: Number.isFinite(pub.platformSortOrder) ? pub.platformSortOrder : 999,
    });
  }

  return [...bySlug.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Função pura compartilhada por `PrismaPublicRepository` e `DevFileRepository`.
 *
 * Regras públicas aplicadas estritamente no backend:
 * 1. Apenas lançamentos do mesmo `projectId`.
 * 2. Lista pública `tracks`: apenas faixas `PUBLISHED` + `PUBLIC` vinculadas a gravações de lançamentos `RELEASED`.
 * 3. Deduplicação por `track.id` entre lançamentos (preservando data desc, disco asc, faixa asc),
 *    mantendo gravações distintas (`recordingId` diferentes) dentro do mesmo lançamento.
 * 4. `platformLinks` estritamente isolados por `Track → Recording → Release → ExternalPublication`
 *    (nunca mistura links entre lançamentos ou gravações diferentes, nem substitui por smartlink).
 * 5. Destaque `featuredRelease`: primeiro lançamento `RELEASED` com `isFeatured = true`.
 *    Metadados da faixa principal (`versionLabel`, `previewAudioUrl`, `downloadPolicy`) só vêm
 *    de faixa efetivamente pública — nunca vazam dados de `DRAFT`, `ARCHIVED`, `DJ_ONLY` ou `RESTRICTED`.
 * 6. Próximos lançamentos `upcomingReleases`: apenas `UPCOMING` quando `showUpcomingSection = true`.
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
      coverUrl: featuredPublicTrack && featuredPublicEntry
        ? resolvePublicCoverUrl(
            featured.coverUrl,
            featuredPublicEntry.recordingId,
            featuredPublicEntry.recordingAudioVisibility,
            featuredPublicTrack.coverUrl
          )
        : featured.coverUrl,
      previewAudioUrl:
        featuredPublicTrack && featuredPublicEntry
          ? resolveTrackPreviewAudioUrl(
              featuredPublicTrack,
              featuredPublicEntry.recordingAudioVisibility
            )
          : null,
      publicDownloadUrl:
        featuredPublicTrack && featuredPublicEntry
          ? resolvePublicDownloadUrl(
              featuredPublicTrack,
              featuredPublicEntry.recordingId,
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
  const seenSameReleaseRecordings = new Set<string>();
  const orderedTracks: PublicTrackDTO[] = [];

  for (const rel of releasedReleases) {
    const sortedRecordings = sortRecordingsByTracklist(rel.recordings);
    const safeReleaseSmartlinkUrl = isSafeHttpUrl(rel.smartlinkUrl)
      ? rel.smartlinkUrl.trim()
      : null;

    for (const rr of sortedRecordings) {
      if (!isPubliclyVisibleTrack(rr.track, projectId)) {
        continue;
      }
      const track = rr.track;
      const previewAudioUrl = resolveTrackPreviewAudioUrl(track, rr.recordingAudioVisibility);
      const coverUrl = resolvePublicCoverUrl(
        rel.coverUrl,
        rr.recordingId,
        rr.recordingAudioVisibility,
        track.coverUrl
      );
      const publicDownloadUrl = resolvePublicDownloadUrl(
        track,
        rr.recordingId,
        rr.recordingAudioVisibility
      );
      const existing = tracksById.get(track.id);
      const isDistinctRecordingOnSameRelease =
        Boolean(existing) &&
        existing!.releaseId === rel.id &&
        Boolean(existing!.recordingId) &&
        Boolean(rr.recordingId) &&
        existing!.recordingId !== rr.recordingId;

      if (existing && !isDistinctRecordingOnSameRelease) {
        if (!existing.previewAudioUrl && previewAudioUrl) {
          existing.previewAudioUrl = previewAudioUrl;
          if (!existing.recordingId && rr.recordingId) {
            existing.recordingId = rr.recordingId;
          }
        }
        if (!existing.coverUrl && coverUrl) {
          existing.coverUrl = coverUrl;
        }
        if (!existing.publicDownloadUrl && publicDownloadUrl) {
          existing.publicDownloadUrl = publicDownloadUrl;
          if (!existing.recordingId && rr.recordingId) {
            existing.recordingId = rr.recordingId;
          }
        }
        if (!existing.recordingId && rr.recordingId) {
          existing.recordingId = rr.recordingId;
        }
        continue;
      }

      if (isDistinctRecordingOnSameRelease && rr.recordingId) {
        const dedupeKey = `${rel.id}:${track.id}:${rr.recordingId}`;
        if (seenSameReleaseRecordings.has(dedupeKey)) {
          continue;
        }
        seenSameReleaseRecordings.add(dedupeKey);
      }

      const trackPlatformLinks = resolveScopedPlatformLinks({
        publications: rel.publications ?? [],
        trackId: track.id,
        recordingId: rr.recordingId ?? null,
        releaseId: rel.id,
      });

      const publicTrack: PublicTrackDTO = {
        id: track.id,
        recordingId: rr.recordingId ?? null,
        releaseId: rel.id,
        releaseTitle: rel.title,
        releaseSmartlinkUrl: safeReleaseSmartlinkUrl,
        sortOrder: track.sortOrder > 0 ? track.sortOrder : rr.trackNumber,
        title: track.title,
        versionLabel: track.versionLabel,
        releaseDate: track.releaseDate ?? rel.releaseDate,
        durationSeconds: track.durationSeconds,
        downloadPolicy: deriveLegacyDownloadPolicy(
          track.accessLevel as ContentAccessLevel,
          track.allowDownload
        ),
        coverUrl,
        previewAudioUrl,
        publicDownloadUrl,
        streamingUrl: trackPlatformLinks[0]?.url ?? track.streamingUrl,
        platformLinks: trackPlatformLinks,
      };
      if (!existing) {
        tracksById.set(track.id, publicTrack);
      }
      if (rr.recordingId) {
        seenSameReleaseRecordings.add(`${rel.id}:${track.id}:${rr.recordingId}`);
      }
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

  // Publicações externas válidas (status PUBLISHED + URL http/https) de lançamentos RELEASED.
  // Mantido em nível de projeto apenas para compatibilidade retroativa.
  const orderedForPlatforms = [...releasedReleases].sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return 0;
  });
  const platformBySlug = new Map<string, PublicPlatformLinkDTO>();
  for (const rel of orderedForPlatforms) {
    for (const pub of rel.publications ?? []) {
      if (pub.status !== 'PUBLISHED') continue;
      if (pub.trackStatus && pub.trackStatus !== 'PUBLISHED') continue;
      if (pub.trackAccessLevel && pub.trackAccessLevel !== 'PUBLIC') continue;
      if (pub.releaseId && pub.releaseId !== rel.id) continue;
      if (!isSafeHttpUrl(pub.externalUrl)) continue;
      const slug = pub.platformSlug.trim().toLowerCase();
      if (!slug || platformBySlug.has(slug)) continue;
      platformBySlug.set(slug, {
        platformSlug: slug,
        platformName: pub.platformName,
        url: pub.externalUrl.trim(),
        sortOrder: Number.isFinite(pub.platformSortOrder) ? pub.platformSortOrder : 999,
      });
    }
  }
  const platformLinks = [...platformBySlug.values()].sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    featuredRelease,
    tracks: orderedTracks,
    upcomingReleases,
    platformLinks,
  };
}
