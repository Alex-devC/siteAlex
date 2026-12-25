import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {SEED_COLLECTIVE, SEED_PROJECTS, type SeedAsset, type SeedProject} from '../db/seedData.js';
import {LocalStorageProvider} from '../storage/LocalStorageProvider.js';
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

  private async mapProjectToDetail(project: SeedProject): Promise<PublicProjectDetailDTO> {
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
      assets: await this.resolveExistingAssets(project.assets),
      streamingLinks: project.streamingLinks,
      featuredRelease: null,
      tracks: project.placeholderTracks.map((t) => ({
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
      })),
      upcomingReleases: [],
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
