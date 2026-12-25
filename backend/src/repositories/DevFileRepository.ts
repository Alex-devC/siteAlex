import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {SEED_COLLECTIVE, SEED_PROJECTS, type SeedProject} from '../db/seedData.js';
import type {
  CreateDjAccessRequestInput,
  DjAccessRequestRecord,
  PublicCollectiveDTO,
  PublicDataRepository,
  PublicProjectCardDTO,
  PublicProjectDetailDTO,
} from './types.js';

function mapProjectToCard(project: SeedProject): PublicProjectCardDTO {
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
    assets: project.assets
      .filter((a) => a.slot === 'CARD_COVER' || a.slot === 'CARD_LOGO' || a.slot === 'CARD_BG')
      .map((a) => ({
        slot: a.slot,
        url: a.url,
        originalName: a.originalName,
        altText: a.altText,
        captionLeft: a.captionLeft,
        captionRight: a.captionRight,
        isProvisional: a.isProvisional,
      })),
  };
}

function mapProjectToDetail(project: SeedProject): PublicProjectDetailDTO {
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
    assets: project.assets.map((a) => ({
      slot: a.slot,
      url: a.url,
      originalName: a.originalName,
      altText: a.altText,
      captionLeft: a.captionLeft,
      captionRight: a.captionRight,
      isProvisional: a.isProvisional,
    })),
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

/**
 * Repositório local de desenvolvimento/preview.
 *
 * Usado EXCLUSIVAMENTE quando NODE_ENV !== 'production' e DATABASE_URL ainda
 * não está configurada. Em produção, a API exige DATABASE_URL e usa Prisma.
 */
export class DevFileRepository implements PublicDataRepository {
  private readonly requestsFilePath: string;

  constructor(storageRootAbsolute: string) {
    this.requestsFilePath = path.join(storageRootAbsolute, 'temp', 'dev-dj-requests.json');
  }

  public async getCollective(): Promise<PublicCollectiveDTO> {
    const visibleProjects = SEED_PROJECTS.filter((p) => p.isVisibleOnHome)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(mapProjectToCard);

    return {
      brandName: SEED_COLLECTIVE.brandName,
      subtitle: SEED_COLLECTIVE.subtitle,
      heroKicker: SEED_COLLECTIVE.heroKicker,
      heroTitle: SEED_COLLECTIVE.heroTitle,
      heroDescription: SEED_COLLECTIVE.heroDescription,
      heroBadgeLeft: SEED_COLLECTIVE.heroBadgeLeft,
      heroBadgeRight: SEED_COLLECTIVE.heroBadgeRight,
      heroImage: {
        url: SEED_COLLECTIVE.heroImageUrl,
        altText: SEED_COLLECTIVE.heroImageAlt,
        originalName: SEED_COLLECTIVE.heroImageOriginalName,
      },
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
    return [...SEED_PROJECTS]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(mapProjectToCard);
  }

  public async getProjectBySlug(slug: string): Promise<PublicProjectDetailDTO | null> {
    const normalized = slug.trim().toLowerCase();
    const project = SEED_PROJECTS.find((p) => p.slug === normalized);
    return project ? mapProjectToDetail(project) : null;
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
