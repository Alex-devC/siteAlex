import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {getCatalogService} from '../catalog/index.js';
import {SEED_COLLECTIVE, SEED_PROJECTS, type SeedAsset, type SeedProject} from '../db/seedData.js';
import {getMediaAssetById} from '../media/mediaAssetRegistry.js';
import {LocalStorageProvider} from '../storage/LocalStorageProvider.js';
import {isPublicRelativePath} from '../storage/storagePaths.js';
import {getSoundIdentityService} from '../soundIdentity/index.js';
import {buildPublicProjectCatalogView} from './publicCatalogMapper.js';
import type {
  CreateDjAccessRequestInput,
  DjAccessRequestRecord,
  PublicAssetDTO,
  PublicCollectiveDTO,
  PublicDataRepository,
  PublicProjectCardDTO,
  PublicProjectDetailDTO,
} from './types.js';

function buildPublicMediaUrl(relativePath: string): string {
  const encoded = relativePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `/api/v1/media/public/${encoded}`;
}

/**
 * Repositório local de desenvolvimento/preview.
 *
 * Usado EXCLUSIVAMENTE quando NODE_ENV !== 'production' e DATABASE_URL ainda
 * não está configurada. Em produção, a API exige DATABASE_URL e usa Prisma.
 *
 * Só retorna URLs de imagens quando o arquivo físico realmente existe em storage/.
 */
export class DevFileRepository implements PublicDataRepository {
  private readonly requestsFilePath: string;
  private readonly storage: LocalStorageProvider;

  constructor(storageRootAbsolute: string) {
    this.storage = new LocalStorageProvider(storageRootAbsolute);
    this.requestsFilePath = path.join(storageRootAbsolute, 'temp', 'dev-dj-requests.json');
  }

  private async resolveExistingAssets(assets: SeedAsset[]): Promise<PublicAssetDTO[]> {
    const resolved: PublicAssetDTO[] = [];
    for (const asset of assets) {
      const info = await this.storage.getFileInfo(asset.expectedRelativePath);
      if (info && info.sizeBytes > 0) {
        resolved.push({
          slot: asset.slot,
          url: buildPublicMediaUrl(info.relativePath),
          originalName: asset.originalName,
          altText: asset.altText,
          captionLeft: asset.captionLeft,
          captionRight: asset.captionRight,
          isProvisional: asset.isProvisional,
        });
      }
    }
    return resolved;
  }

  private async mapProjectToCard(project: SeedProject): Promise<PublicProjectCardDTO> {
    const cardSlots = project.assets.filter(
      (a) => a.slot === 'CARD_COVER' || a.slot === 'CARD_LOGO' || a.slot === 'CARD_BG'
    );
    return {
      slug: project.slug,
      displayOrder: project.displayOrder,
      projectCode: project.projectCode,
      name: project.name,
      cardDescription: project.cardDescription,
      homeCardVariant: project.homeCardVariant,
      musicalStylesSummary: project.musicalStylesSummary,
      languagesSummary: project.languagesSummary,
      accentColor: project.theme.tokens.accent,
      cardBgColor: project.theme.tokens.bgPrimary,
      assets: await this.resolveExistingAssets(cardSlots),
    };
  }

  private async resolveCatalogViewForProject(project: SeedProject) {
    const projectId = `proj_${project.slug}`;
    const catalog = getCatalogService();
    const [releases, projectTracks, allRecordings, platforms] = await Promise.all([
      catalog.listReleases({projectId}),
      catalog.listTracks({projectId}, {includeVersions: false}),
      catalog.listRecordings(),
      catalog.listExternalPlatforms(),
    ]);

    const tracksById = new Map(projectTracks.map((t) => [t.id, t]));
    const recordingsById = new Map(allRecordings.map((r) => [r.id, r]));
    const platformSortById = new Map(platforms.map((pl) => [pl.id, pl.sortOrder]));

    const mediaAssetCache = new Map<string, Awaited<ReturnType<typeof getMediaAssetById>>>();
    const loadAsset = async (assetId: string | null | undefined) => {
      if (!assetId) return null;
      if (mediaAssetCache.has(assetId)) return mediaAssetCache.get(assetId) ?? null;
      const loaded = await getMediaAssetById(assetId);
      mediaAssetCache.set(assetId, loaded);
      return loaded;
    };

    const mappedReleases = await Promise.all(
      releases.map(async (rel) => {
        const [coverAsset, releasePublications] = await Promise.all([
          loadAsset(rel.coverAssetId),
          catalog.listPublications({releaseId: rel.id, status: 'PUBLISHED'}),
        ]);
        const coverUrl =
          coverAsset &&
          coverAsset.visibility === 'PUBLIC' &&
          isPublicRelativePath(coverAsset.relativePath)
            ? buildPublicMediaUrl(coverAsset.relativePath)
            : null;

        const mappedRecordings = await Promise.all(
          rel.recordings.map(async (rr) => {
            const rec = recordingsById.get(rr.recordingId);
            const track = rec ? (tracksById.get(rec.trackId) ?? null) : null;
            const recAudioAsset = rec ? await loadAsset(rec.audioAssetId) : null;
            const previewAsset = track ? await loadAsset(track.previewAudioAssetId) : null;
            const trackCoverAsset = track ? await loadAsset(track.coverAssetId) : null;
            const downloadAsset = track ? await loadAsset(track.publicDownloadAssetId) : null;
            const previewAudioUrl =
              previewAsset &&
              previewAsset.visibility === 'PUBLIC' &&
              isPublicRelativePath(previewAsset.relativePath)
                ? buildPublicMediaUrl(previewAsset.relativePath)
                : null;
            const trackCoverUrl =
              trackCoverAsset &&
              trackCoverAsset.visibility === 'PUBLIC' &&
              isPublicRelativePath(trackCoverAsset.relativePath)
                ? buildPublicMediaUrl(trackCoverAsset.relativePath)
                : null;

            return {
              discNumber: rr.discNumber,
              trackNumber: rr.trackNumber,
              recordingId: rec?.id ?? rr.recordingId,
              recordingStatus: rec?.status ?? rr.recording.status,
              recordingAudioVisibility: recAudioAsset?.visibility ?? null,
              track: track
                ? {
                    id: track.id,
                    projectId: track.projectId,
                    sortOrder: track.sortOrder,
                    title: track.title,
                    versionLabel: track.versionLabel,
                    releaseDate: track.releaseDate,
                    durationSeconds: track.durationSeconds,
                    status: track.status,
                    accessLevel: track.accessLevel,
                    allowLocalPlayback: track.allowLocalPlayback,
                    allowDownload: track.allowDownload,
                    coverUrl: trackCoverUrl,
                    previewAudioUrl,
                    hasPublicDownloadAsset: Boolean(
                      downloadAsset && downloadAsset.visibility === 'PUBLIC'
                    ),
                    streamingUrl:
                      track.publications.find(
                        (p) => p.status === 'PUBLISHED' && Boolean(p.externalUrl)
                      )?.externalUrl ?? null,
                  }
                : null,
            };
          })
        );

        const mappedPublications = [
          ...releasePublications.map((p) => {
            const track = tracksById.get(p.trackId);
            return {
              trackId: p.trackId,
              recordingId: p.recordingId,
              releaseId: p.releaseId,
              platformSlug: p.platform.slug,
              platformName: p.platform.name,
              platformSortOrder: platformSortById.get(p.platformId) ?? 999,
              externalUrl: p.externalUrl,
              status: p.status,
              trackStatus: track?.status ?? null,
              trackAccessLevel: track?.accessLevel ?? null,
            };
          }),
          ...rel.recordings.flatMap((rr) => {
            const rec = recordingsById.get(rr.recordingId);
            const track = rec ? tracksById.get(rec.trackId) : null;
            if (!track) return [];
            return track.publications
              .filter((p) => p.status === 'PUBLISHED')
              .map((p) => ({
                trackId: p.trackId,
                recordingId: p.recordingId,
                releaseId: p.releaseId,
                platformSlug: p.platform.slug,
                platformName: p.platform.name,
                platformSortOrder: platformSortById.get(p.platformId) ?? 999,
                externalUrl: p.externalUrl,
                status: p.status,
                trackStatus: track.status,
                trackAccessLevel: track.accessLevel,
              }));
          }),
        ];

        return {
          id: rel.id,
          projectId: rel.projectId,
          title: rel.title,
          releaseType: rel.releaseType,
          status: rel.status,
          isFeatured: rel.isFeatured,
          releaseDate: rel.releaseDate,
          showCountdown: rel.showCountdown,
          presaveUrl: rel.presaveUrl,
          smartlinkUrl: rel.smartlinkUrl,
          coverUrl,
          recordings: mappedRecordings,
          publications: mappedPublications,
        };
      })
    );

    return buildPublicProjectCatalogView({
      projectId,
      showUpcomingSection: project.showUpcomingSection,
      releases: mappedReleases,
    });
  }

  private async mapProjectToDetail(project: SeedProject): Promise<PublicProjectDetailDTO> {
    const [assets, catalogView] = await Promise.all([
      this.resolveExistingAssets(project.assets),
      this.resolveCatalogViewForProject(project),
    ]);

    const tracks =
      catalogView.tracks.length > 0
        ? catalogView.tracks
        : project.placeholderTracks.map((t) => ({
            id: `${project.slug}-slot-${t.sortOrder}`,
            sortOrder: t.sortOrder,
            title: t.title,
            versionLabel: t.versionLabel,
            releaseDate: t.releaseDate,
            durationSeconds: t.durationSeconds,
            downloadPolicy: t.downloadPolicy,
            previewAudioUrl: null,
            publicDownloadUrl: null,
            streamingUrl: null,
          }));

    let soundIdentity = null;
    try {
      soundIdentity = await getSoundIdentityService().getPublicByProjectSlug(project.slug);
    } catch {
      soundIdentity = null;
    }

    return {
      slug: project.slug,
      displayOrder: project.displayOrder,
      projectCode: project.projectCode,
      name: project.name,
      pageTitle: project.pageTitle,
      tagline: project.tagline,
      aboutBadge: project.aboutBadge,
      aboutHeadline: project.aboutHeadline,
      aboutDescription: project.aboutDescription,
      aboutMetaLeft: project.aboutMetaLeft,
      aboutMetaRight: project.aboutMetaRight,
      aboutCardLabel: project.aboutCardLabel,
      aboutCardSublabel: project.aboutCardSublabel,
      sonicKicker: project.sonicKicker,
      sonicTitle: project.sonicTitle,
      sonicCardLabel: project.sonicCardLabel,
      sonicSignatureLabel: project.sonicSignatureLabel,
      sonicLayout: project.sonicLayout,
      catalogDescription: project.catalogDescription,
      downloadPublicDesc: project.downloadPublicDesc,
      downloadRestrictedDesc: project.downloadRestrictedDesc,
      smartlinkUrl: project.smartlinkUrl,
      smartlinkLabel: project.smartlinkLabel,
      djNetworkDescription: project.djNetworkDescription,
      showUpcomingSection: project.showUpcomingSection,
      theme: project.theme,
      sonicPillars: project.sonicPillars,
      assets,
      streamingLinks: project.streamingLinks,
      platformLinks: catalogView.platformLinks,
      featuredRelease: catalogView.featuredRelease,
      tracks,
      upcomingReleases: catalogView.upcomingReleases,
      soundIdentity,
    };
  }

  public async getCollective(): Promise<PublicCollectiveDTO> {
    const visibleProjects = await Promise.all(
      SEED_PROJECTS.filter((p) => p.isVisibleOnHome)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((project) => this.mapProjectToCard(project))
    );

    const heroInfo = await this.storage.getFileInfo(SEED_COLLECTIVE.heroImageRelativePath);

    return {
      brandName: SEED_COLLECTIVE.brandName,
      subtitle: SEED_COLLECTIVE.subtitle,
      heroKicker: SEED_COLLECTIVE.heroKicker,
      heroTitle: SEED_COLLECTIVE.heroTitle,
      heroDescription: SEED_COLLECTIVE.heroDescription,
      heroBadgeLeft: SEED_COLLECTIVE.heroBadgeLeft,
      heroBadgeRight: SEED_COLLECTIVE.heroBadgeRight,
      heroImage:
        heroInfo && heroInfo.sizeBytes > 0
          ? {
              url: buildPublicMediaUrl(heroInfo.relativePath),
              altText: SEED_COLLECTIVE.heroImageAlt,
              originalName: SEED_COLLECTIVE.heroImageOriginalName,
            }
          : null,
      aboutKicker: SEED_COLLECTIVE.aboutKicker,
      aboutTitle: SEED_COLLECTIVE.aboutTitle,
      aboutDescription: SEED_COLLECTIVE.aboutDescription,
      aboutTagLeft: SEED_COLLECTIVE.aboutTagLeft,
      aboutTagRight: SEED_COLLECTIVE.aboutTagRight,
      footerCopyright: SEED_COLLECTIVE.footerCopyright,
      projects: visibleProjects,
    };
  }

  public async listProjects(): Promise<PublicProjectCardDTO[]> {
    return Promise.all(
      [...SEED_PROJECTS]
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((project) => this.mapProjectToCard(project))
    );
  }

  public async getProjectBySlug(slug: string): Promise<PublicProjectDetailDTO | null> {
    const normalized = slug.trim().toLowerCase();
    const project = SEED_PROJECTS.find((p) => p.slug === normalized);
    return project ? this.mapProjectToDetail(project) : null;
  }

  public async createDjAccessRequest(
    input: CreateDjAccessRequestInput
  ): Promise<DjAccessRequestRecord> {
    const record: DjAccessRequestRecord = {
      id: `req_${crypto.randomBytes(8).toString('hex')}`,
      name: input.name,
      djName: input.djName,
      email: input.email.toLowerCase(),
      portfolioUrl: input.portfolioUrl ?? null,
      message: input.message ?? null,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    let existing: DjAccessRequestRecord[] = [];
    try {
      const content = await fs.readFile(this.requestsFilePath, 'utf-8');
      const parsed = JSON.parse(content) as unknown;
      if (Array.isArray(parsed)) {
        existing = parsed as DjAccessRequestRecord[];
      }
    } catch {
      existing = [];
    }

    existing.unshift(record);
    await fs.mkdir(path.dirname(this.requestsFilePath), {recursive: true});
    await fs.writeFile(this.requestsFilePath, JSON.stringify(existing, null, 2), 'utf-8');

    return record;
  }
}
