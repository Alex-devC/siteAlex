import {deriveLegacyDownloadPolicy} from '../catalog/catalog.types.js';
import {getEnv} from '../config/env.js';
import {getPrismaClient} from '../db/prisma.js';
import {SEED_COLLECTIVE, SEED_PROJECTS, type ThemeTokens} from '../db/seedData.js';
import {isPublicRelativePath} from '../storage/storagePaths.js';
import {DevFileRepository} from './DevFileRepository.js';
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
              altText: SEED_COLLECTIVE.heroImageAlt,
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
      const seedMatch = SEED_PROJECTS.find((s) => s.slug === row.slug);
      const tokens = row.theme?.tokensJson as unknown as ThemeTokens | undefined;
      return {
        slug: row.slug,
        displayOrder: row.displayOrder,
        projectCode: row.projectCode,
        name: row.name,
        cardDescription: seedMatch?.cardDescription ?? 'Espaço reservado para descrição do projeto.',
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
            releaseRecordings: {
              orderBy: [{discNumber: 'asc'}, {trackNumber: 'asc'}],
              include: {
                recording: {
                  include: {
                    track: {
                      include: {
                        previewAudioAsset: true,
                        publicDownloadAsset: true,
                        publications: {
                          where: {status: 'PUBLISHED'},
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

    const featured = row.releases.find((r) => r.status === 'RELEASED' && r.isFeatured) ?? null;
    const featuredTrack = featured?.releaseRecordings[0]?.recording.track ?? null;
    const releasedTracks = row.releases
      .filter((r) => r.status === 'RELEASED')
      .flatMap((r) =>
        r.releaseRecordings
          .map((rr) => rr.recording.track)
          .filter((t) => t.status === 'PUBLISHED' && t.accessLevel === 'PUBLIC')
      );
    const upcoming = row.showUpcomingSection
      ? row.releases
          .filter((r) => r.status === 'UPCOMING')
          .map((r) => ({
            id: r.id,
            title: r.title,
            status: r.status,
            releaseDate: r.releaseDate ? r.releaseDate.toISOString() : null,
            showCountdown: r.showCountdown,
            presaveUrl: r.presaveUrl,
            coverUrl: r.coverAsset
              ? resolvePublicMediaUrl(r.coverAsset.relativePath, r.coverAsset.visibility)
              : null,
          }))
      : [];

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
      featuredRelease: featured
        ? {
            id: featured.id,
            title: featured.title,
            releaseType: featured.releaseType,
            versionLabel: featuredTrack?.versionLabel ?? null,
            releaseDate: featured.releaseDate ? featured.releaseDate.toISOString() : null,
            coverUrl: featured.coverAsset
              ? resolvePublicMediaUrl(featured.coverAsset.relativePath, featured.coverAsset.visibility)
              : null,
            previewAudioUrl:
              featuredTrack &&
              featuredTrack.allowLocalPlayback &&
              featuredTrack.accessLevel === 'PUBLIC' &&
              featuredTrack.previewAudioAsset
                ? resolvePublicMediaUrl(
                    featuredTrack.previewAudioAsset.relativePath,
                    featuredTrack.previewAudioAsset.visibility
                  )
                : null,
            downloadPolicy: featuredTrack
              ? deriveLegacyDownloadPolicy(featuredTrack.accessLevel, featuredTrack.allowDownload)
              : 'NONE',
          }
        : null,
      tracks: releasedTracks.map((t) => ({
        id: t.id,
        sortOrder: t.sortOrder,
        title: t.title,
        versionLabel: t.versionLabel,
        releaseDate: t.releaseDate ? t.releaseDate.toISOString() : null,
        durationSeconds: t.durationSeconds,
        downloadPolicy: deriveLegacyDownloadPolicy(t.accessLevel, t.allowDownload),
        previewAudioUrl:
          t.allowLocalPlayback && t.previewAudioAsset
            ? resolvePublicMediaUrl(
                t.previewAudioAsset.relativePath,
                t.previewAudioAsset.visibility
              )
            : null,
        publicDownloadUrl:
          t.allowDownload && t.accessLevel === 'PUBLIC' && t.publicDownloadAsset
            ? `/api/v1/tracks/${encodeURIComponent(t.id)}/download`
            : null,
        streamingUrl: t.publications.find((p) => Boolean(p.externalUrl))?.externalUrl ?? null,
      })),
      upcomingReleases: upcoming,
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
  if (env.DATABASE_URL) {
    cachedRepo = new PrismaPublicRepository();
    return cachedRepo;
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL é obrigatória em produção.');
  }

  cachedRepo = new DevFileRepository(env.storageRootAbsolute);
  return cachedRepo;
}
