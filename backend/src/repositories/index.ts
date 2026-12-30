import {getEnv, requireDatabaseUrl} from '../config/env.js';
import {getPrismaClient} from '../db/prisma.js';
import type {ThemeTokens} from '../db/seedData.js';
import {isPublicRelativePath} from '../storage/storagePaths.js';
import {getSoundIdentityService} from '../soundIdentity/index.js';
import {buildPublicProjectCatalogView} from './publicCatalogMapper.js';
import type {
  CreateDjAccessRequestInput,
  DjAccessRequestRecord,
  PublicCollectiveDTO,
  PublicDataRepository,
  PublicProjectCardDTO,
  PublicProjectDetailDTO,
} from './types.js';

function resolvePublicMediaUrl(relativePath: string, visibility: string): string | null {
  if (visibility !== 'PUBLIC' || !isPublicRelativePath(relativePath)) {
    return null;
  }
  const encoded = relativePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `/api/v1/media/public/${encoded}`;
}

/**
 * Repositório de produção conectado ao PostgreSQL (ou MySQL via schema espelho) com Prisma.
 * Retorna exclusivamente URLs locais do próprio servidor para mídias com visibilidade PUBLIC.
 */
export class PrismaPublicRepository implements PublicDataRepository {
  public async getCollective(): Promise<PublicCollectiveDTO> {
    const prisma = getPrismaClient();
    const settings = await prisma.collectiveSettings.findUnique({
      where: {id: 'default'},
      include: {heroImage: true},
    });
    const projects = await this.listProjects(true);

    if (!settings) {
      throw new Error('CollectiveSettings não inicializado. Execute npm run prisma:seed.');
    }

    const heroUrl = settings.heroImage
      ? resolvePublicMediaUrl(settings.heroImage.relativePath, settings.heroImage.visibility)
      : null;

    return {
      brandName: settings.brandName,
      subtitle: settings.subtitle,
      heroKicker: settings.heroKicker,
      heroTitle: settings.heroTitle,
      heroDescription: settings.heroDescription,
      heroBadgeLeft: settings.heroBadgeLeft,
      heroBadgeRight: settings.heroBadgeRight,
      heroImage:
        settings.heroImage && heroUrl
          ? {
              url: heroUrl,
              altText: settings.heroImageAlt,
              originalName: settings.heroImage.originalName,
            }
          : null,
      aboutKicker: settings.aboutKicker,
      aboutTitle: settings.aboutTitle,
      aboutDescription: settings.aboutDescription,
      aboutTagLeft: settings.aboutTagLeft,
      aboutTagRight: settings.aboutTagRight,
      footerCopyright: settings.footerCopyright,
      projects,
    };
  }

  public async listProjects(onlyHomeVisible = false): Promise<PublicProjectCardDTO[]> {
    const prisma = getPrismaClient();
    const rows = await prisma.project.findMany({
      where: {
        status: 'PUBLISHED',
        ...(onlyHomeVisible ? {isVisibleOnHome: true} : {}),
      },
      orderBy: {displayOrder: 'asc'},
      include: {
        theme: true,
        assets: {include: {mediaAsset: true}},
      },
    });

    return rows.map((row) => {
      const tokens = row.theme?.tokensJson as unknown as ThemeTokens | undefined;
      return {
        slug: row.slug,
        displayOrder: row.displayOrder,
        projectCode: row.projectCode,
        name: row.name,
        cardDescription: row.cardDescription,
        homeCardVariant: row.homeCardVariant,
        musicalStylesSummary: row.musicalStylesSummary,
        languagesSummary: row.languagesSummary,
        accentColor: tokens?.accent ?? '#D9260E',
        cardBgColor: tokens?.bgPrimary ?? '#111214',
        assets: row.assets
          .filter((a) => a.slot === 'CARD_COVER' || a.slot === 'CARD_LOGO' || a.slot === 'CARD_BG')
          .flatMap((a) => {
            const url = resolvePublicMediaUrl(a.mediaAsset.relativePath, a.mediaAsset.visibility);
            if (!url) return [];
            return [
              {
                slot: a.slot,
                url,
                originalName: a.mediaAsset.originalName,
                altText: a.altText,
                captionLeft: a.captionLeft,
                captionRight: a.captionRight,
                isProvisional: a.isProvisional,
              },
            ];
          }),
      };
    });
  }

  public async getProjectBySlug(slug: string): Promise<PublicProjectDetailDTO | null> {
    const prisma = getPrismaClient();
    const row = await prisma.project.findFirst({
      where: {slug: slug.trim().toLowerCase(), status: 'PUBLISHED'},
      include: {
        theme: true,
        sonicPillars: {orderBy: {sortOrder: 'asc'}},
        streamingLinks: {orderBy: {sortOrder: 'asc'}},
        assets: {include: {mediaAsset: true}},
        releases: {
          where: {status: {in: ['RELEASED', 'UPCOMING']}},
          include: {
            coverAsset: true,
            publications: {
              where: {status: 'PUBLISHED'},
              include: {
                platform: true,
                track: {select: {status: true, accessLevel: true}},
              },
              orderBy: {createdAt: 'asc'},
            },
            releaseRecordings: {
              orderBy: [{discNumber: 'asc'}, {trackNumber: 'asc'}],
              include: {
                recording: {
                  include: {
                    audioAsset: true,
                    track: {
                      include: {
                        coverAsset: true,
                        previewAudioAsset: true,
                        publicDownloadAsset: true,
                        publications: {
                          where: {status: 'PUBLISHED'},
                          include: {platform: true},
                          orderBy: {createdAt: 'asc'},
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: {releaseDate: 'desc'},
        },
      },
    });

    if (!row || !row.theme) {
      return null;
    }

    const catalogView = buildPublicProjectCatalogView({
      projectId: row.id,
      showUpcomingSection: row.showUpcomingSection,
      releases: row.releases.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        title: r.title,
        releaseType: r.releaseType,
        status: r.status,
        isFeatured: r.isFeatured,
        releaseDate: r.releaseDate ? r.releaseDate.toISOString() : null,
        showCountdown: r.showCountdown,
        presaveUrl: r.presaveUrl,
        smartlinkUrl: r.smartlinkUrl,
        coverUrl: r.coverAsset
          ? resolvePublicMediaUrl(r.coverAsset.relativePath, r.coverAsset.visibility)
          : null,
        recordings: r.releaseRecordings.map((rr) => {
          const t = rr.recording.track;
          return {
            discNumber: rr.discNumber,
            trackNumber: rr.trackNumber,
            recordingId: rr.recording.id,
            recordingStatus: rr.recording.status,
            recordingAudioVisibility: rr.recording.audioAsset?.visibility ?? null,
            track: {
              id: t.id,
              projectId: t.projectId,
              sortOrder: t.sortOrder,
              title: t.title,
              versionLabel: t.versionLabel,
              releaseDate: t.releaseDate ? t.releaseDate.toISOString() : null,
              durationSeconds: t.durationSeconds,
              status: t.status,
              accessLevel: t.accessLevel,
              allowLocalPlayback: t.allowLocalPlayback,
              allowDownload: t.allowDownload,
              coverUrl: t.coverAsset
                ? resolvePublicMediaUrl(t.coverAsset.relativePath, t.coverAsset.visibility)
                : null,
              previewAudioUrl: t.previewAudioAsset
                ? resolvePublicMediaUrl(
                    t.previewAudioAsset.relativePath,
                    t.previewAudioAsset.visibility
                  )
                : null,
              hasPublicDownloadAsset: Boolean(
                t.publicDownloadAsset && t.publicDownloadAsset.visibility === 'PUBLIC'
              ),
              streamingUrl: t.publications.find((p) => Boolean(p.externalUrl))?.externalUrl ?? null,
            },
          };
        }),
        publications: [
          ...r.publications.map((p) => ({
            trackId: p.trackId,
            recordingId: p.recordingId,
            releaseId: p.releaseId,
            platformSlug: p.platform.slug,
            platformName: p.platform.name,
            platformSortOrder: p.platform.sortOrder,
            externalUrl: p.externalUrl,
            status: p.status,
            trackStatus: p.track.status,
            trackAccessLevel: p.track.accessLevel,
          })),
          ...r.releaseRecordings.flatMap((rr) =>
            rr.recording.track.publications.map((p) => ({
              trackId: p.trackId,
              recordingId: p.recordingId,
              releaseId: p.releaseId,
              platformSlug: p.platform.slug,
              platformName: p.platform.name,
              platformSortOrder: p.platform.sortOrder,
              externalUrl: p.externalUrl,
              status: p.status,
              trackStatus: rr.recording.track.status,
              trackAccessLevel: rr.recording.track.accessLevel,
            }))
          ),
        ],
      })),
    });

    return {
      slug: row.slug,
      displayOrder: row.displayOrder,
      projectCode: row.projectCode,
      name: row.name,
      pageTitle: row.pageTitle,
      tagline: row.tagline,
      aboutBadge: row.aboutBadge,
      aboutHeadline: row.aboutHeadline,
      aboutDescription: row.aboutDescription,
      aboutMetaLeft: row.aboutMetaLeft,
      aboutMetaRight: row.aboutMetaRight,
      aboutCardLabel: row.aboutCardLabel,
      aboutCardSublabel: row.aboutCardSublabel,
      sonicKicker: row.sonicKicker,
      sonicTitle: row.sonicTitle,
      sonicCardLabel: row.sonicCardLabel,
      sonicSignatureLabel: row.sonicSignatureLabel,
      sonicLayout: row.sonicLayout,
      catalogDescription: row.catalogDescription,
      downloadPublicDesc: row.downloadPublicDesc,
      downloadRestrictedDesc: row.downloadRestrictedDesc,
      smartlinkUrl: row.smartlinkUrl,
      smartlinkLabel: row.smartlinkLabel,
      djNetworkDescription: row.djNetworkDescription,
      showUpcomingSection: row.showUpcomingSection,
      theme: {
        waveformVariant: row.theme.waveformVariant,
        radiusScale: row.theme.radiusScale,
        borderWeight: row.theme.borderWeight,
        headerStyle: row.theme.headerStyle,
        tokens: row.theme.tokensJson as unknown as ThemeTokens,
      },
      sonicPillars: row.sonicPillars.map((p) => ({
        sortOrder: p.sortOrder,
        indexLabel: p.indexLabel,
        title: p.title,
        value: p.value,
      })),
      assets: row.assets.flatMap((a) => {
        const url = resolvePublicMediaUrl(a.mediaAsset.relativePath, a.mediaAsset.visibility);
        if (!url) return [];
        return [
          {
            slot: a.slot,
            url,
            originalName: a.mediaAsset.originalName,
            altText: a.altText,
            captionLeft: a.captionLeft,
            captionRight: a.captionRight,
            isProvisional: a.isProvisional,
          },
        ];
      }),
      streamingLinks: row.streamingLinks.map((l) => ({
        platform: l.platform,
        url: l.url,
        isActive: l.isActive,
        sortOrder: l.sortOrder,
      })),
      platformLinks: catalogView.platformLinks,
      featuredRelease: catalogView.featuredRelease,
      tracks: catalogView.tracks,
      upcomingReleases: catalogView.upcomingReleases,
      soundIdentity: await getSoundIdentityService().getPublicByProjectSlug(row.slug),
    };
  }

  public async createDjAccessRequest(
    input: CreateDjAccessRequestInput
  ): Promise<DjAccessRequestRecord> {
    const prisma = getPrismaClient();
    const created = await prisma.djAccessRequest.create({
      data: {
        name: input.name,
        djName: input.djName,
        email: input.email.toLowerCase(),
        portfolioUrl: input.portfolioUrl ?? null,
        message: input.message ?? null,
        status: 'PENDING',
      },
    });

    return {
      id: created.id,
      name: created.name,
      djName: created.djName,
      email: created.email,
      portfolioUrl: created.portfolioUrl,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }
}

let cachedRepo: PublicDataRepository | null = null;

export function getPublicRepository(): PublicDataRepository {
  if (cachedRepo) {
    return cachedRepo;
  }

  const env = getEnv();
  requireDatabaseUrl(env);
  cachedRepo = new PrismaPublicRepository();
  return cachedRepo;
}

export function setPublicRepositoryForTests(repo: PublicDataRepository | null): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setPublicRepositoryForTests() só pode ser usado com NODE_ENV=test.');
  }
  cachedRepo = repo;
}

export function resetPublicRepositoryForTests(): void {
  cachedRepo = null;
}
