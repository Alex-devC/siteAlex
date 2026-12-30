export type HomeCardVariant =
  | 'FULL_SPLIT_DARK'
  | 'POSTER_VERTICAL'
  | 'PLAYFUL_WIDE'
  | 'ZINE_SPREAD';

export type SonicLayout = 'STACKED' | 'GRID_2X2';
export type WaveformVariant = 'BARS' | 'ORGANIC' | 'MELODY' | 'PUNK';
export type RadiusScale = 'SHARP' | 'SOFT' | 'ROUNDED';
export type BorderWeight = 'THIN' | 'BOLD';
export type StreamingPlatform =
  | 'SPOTIFY'
  | 'APPLE_MUSIC'
  | 'YOUTUBE_MUSIC'
  | 'AMAZON_MUSIC'
  | 'DEEZER'
  | 'TIDAL';

export type DownloadPolicy = 'NONE' | 'PUBLIC' | 'DJ_NETWORK';

export interface ThemeTokens {
  bgPrimary: string;
  bgSecondary: string;
  bgElevated: string;
  borderPrimary: string;
  borderStrong: string;
  textPrimary: string;
  textMuted: string;
  surfaceLight: string;
  surfaceLightAlt: string;
  borderLight: string;
  inkOnLight: string;
  inkMutedOnLight: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  accentSecondary: string;
  heroBgClass: 'dark' | 'light-gradient' | 'dark-grid';
  aboutSectionTone: 'dark' | 'light';
  sonicSectionTone: 'dark' | 'elevated';
  catalogSectionTone: 'dark' | 'light';
  streamingSectionTone: 'dark';
  upcomingSectionTone: 'elevated';
  djSectionTone: 'dark' | 'light';
  headerTone: 'dark' | 'light';
  headerBorderAccent: boolean;
  kickerTilt: boolean;
}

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

export interface PublicPlatformLinkDTO {
  platformSlug: string;
  platformName: string;
  url: string;
  sortOrder: number;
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
  platformLinks?: Array<{
    platformSlug: string;
    platformName: string;
    url: string;
    sortOrder: number;
  }>;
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
  soundIdentity?: PublicSoundIdentityDTO | null;
}

export interface PublicSoundIdentityGenreDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface PublicSoundIdentityDTO {
  projectSlug: string;
  projectName: string;
  sectionTitle: string;
  essence: string;
  influences: string | null;
  productionCharacteristics: string | null;
  vocals: string | null;
  instrumentation: string | null;
  atmosphere: string | null;
  experience: string | null;
  highlights: string[];
  primaryGenres: PublicSoundIdentityGenreDTO[];
  secondaryGenres: PublicSoundIdentityGenreDTO[];
  updatedAt: string;
}

export interface CreateDjAccessRequestPayload {
  name: string;
  djName: string;
  email: string;
  portfolioUrl?: string;
  message?: string;
}

export interface DjAccessRequestResponse {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  message: string;
}
