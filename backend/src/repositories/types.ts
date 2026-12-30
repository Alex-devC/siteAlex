import type {
  BorderWeight,
  DownloadPolicy,
  HomeCardVariant,
  RadiusScale,
  SonicLayout,
  StreamingPlatform,
  ThemeTokens,
  WaveformVariant,
} from '../db/seedData.js';

export interface PublicAssetDTO {
  slot: string;
  url: string;
  originalName: string;
  altText: string;
  captionLeft: string | null;
  captionRight: string | null;
  isProvisional: boolean;
}

export interface PublicProjectCardDTO {
  slug: string;
  displayOrder: number;
  projectCode: string;
  name: string;
  cardDescription: string | null;
  homeCardVariant: HomeCardVariant;
  musicalStylesSummary: string | null;
  languagesSummary: string | null;
  accentColor: string;
  cardBgColor: string;
  assets: PublicAssetDTO[];
}

export interface PublicCollectiveDTO {
  brandName: string;
  subtitle: string;
  heroKicker: string;
  heroTitle: string;
  heroDescription: string;
  heroBadgeLeft: string | null;
  heroBadgeRight: string | null;
  heroImage: {
    url: string;
    altText: string | null;
    originalName: string;
  } | null;
  aboutKicker: string;
  aboutTitle: string;
  aboutDescription: string;
  aboutTagLeft: string | null;
  aboutTagRight: string | null;
  footerCopyright: string;
  projects: PublicProjectCardDTO[];
}

export interface PublicTrackDTO {
  id: string;
  recordingId?: string | null;
  releaseId?: string | null;
  releaseTitle?: string | null;
  releaseSmartlinkUrl?: string | null;
  sortOrder: number;
  title: string;
  versionLabel: string | null;
  releaseDate: string | null;
  durationSeconds: number | null;
  downloadPolicy: DownloadPolicy;
  coverUrl?: string | null;
  previewAudioUrl: string | null;
  publicDownloadUrl: string | null;
  streamingUrl: string | null;
  platformLinks?: PublicPlatformLinkDTO[];
}

export interface PublicPlatformLinkDTO {
  platformSlug: string;
  platformName: string;
  url: string;
  sortOrder: number;
}

export interface PublicProjectDetailDTO {
  slug: string;
  displayOrder: number;
  projectCode: string;
  name: string;
  pageTitle: string;
  tagline: string;
  aboutBadge: string;
  aboutHeadline: string;
  aboutDescription: string;
  aboutMetaLeft: string | null;
  aboutMetaRight: string | null;
  aboutCardLabel: string | null;
  aboutCardSublabel: string | null;
  sonicKicker: string;
  sonicTitle: string;
  sonicCardLabel: string;
  sonicSignatureLabel: string;
  sonicLayout: SonicLayout;
  catalogDescription: string | null;
  downloadPublicDesc: string | null;
  downloadRestrictedDesc: string | null;
  smartlinkUrl: string | null;
  smartlinkLabel: string | null;
  djNetworkDescription: string | null;
  showUpcomingSection: boolean;
  theme: {
    waveformVariant: WaveformVariant;
    radiusScale: RadiusScale;
    borderWeight: BorderWeight;
    headerStyle: string;
    tokens: ThemeTokens;
  };
  sonicPillars: Array<{
    sortOrder: number;
    indexLabel: string;
    title: string;
    value: string | null;
  }>;
  assets: PublicAssetDTO[];
  streamingLinks: Array<{
    platform: StreamingPlatform;
    url: string | null;
    isActive: boolean;
    sortOrder: number;
  }>;
  platformLinks?: PublicPlatformLinkDTO[];
  featuredRelease: {
    id: string;
    title: string;
    releaseType: string | null;
    versionLabel: string | null;
    releaseDate: string | null;
    coverUrl: string | null;
    previewAudioUrl: string | null;
    publicDownloadUrl?: string | null;
    downloadPolicy: DownloadPolicy;
  } | null;
  tracks: PublicTrackDTO[];
  upcomingReleases: Array<{
    id: string;
    title: string;
    status: string;
    releaseDate: string | null;
    showCountdown: boolean;
    presaveUrl: string | null;
    coverUrl: string | null;
  }>;
  soundIdentity?: import('../soundIdentity/soundIdentity.types.js').PublicSoundIdentityDTO | null;
}

export interface CreateDjAccessRequestInput {
  name: string;
  djName: string;
  email: string;
  portfolioUrl?: string;
  message?: string;
}

export interface DjAccessRequestRecord {
  id: string;
  name: string;
  djName: string;
  email: string;
  portfolioUrl: string | null;
  message: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export interface PublicDataRepository {
  getCollective(): Promise<PublicCollectiveDTO>;
  listProjects(): Promise<PublicProjectCardDTO[]>;
  getProjectBySlug(slug: string): Promise<PublicProjectDetailDTO | null>;
  createDjAccessRequest(input: CreateDjAccessRequestInput): Promise<DjAccessRequestRecord>;
}
