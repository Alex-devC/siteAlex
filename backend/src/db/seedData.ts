/**
 * Dados estruturais canônicos extraídos fielmente dos 5 artefatos aprovados do Google Stitch.
 *
 * Regras respeitadas:
 * - Nenhum dado musical fictício (faixas, datas e links permanecem em estado neutro "A DEFINIR").
 * - Usado pelo seed do Prisma (PostgreSQL/MySQL) e pelo repositório local de desenvolvimento
 *   quando DATABASE_URL ainda não está configurada.
 * - O frontend NUNCA importa este arquivo; consome exclusivamente a API REST /api/v1/*.
 */

export type ProjectSlug = 'endyx' | 'orvixi' | 'luninho-kids' | 'grito-220';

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

export interface SeedSonicPillar {
  sortOrder: number;
  indexLabel: string;
  title: string;
  value: string | null;
}

export interface SeedAsset {
  slot:
    | 'CARD_COVER'
    | 'CARD_LOGO'
    | 'CARD_BG'
    | 'HERO_LOGO'
    | 'HERO_VISUAL'
    | 'ABOUT_VISUAL';
  url: string;
  originalName: string;
  altText: string;
  captionLeft: string | null;
  captionRight: string | null;
  isProvisional: boolean;
}

export interface SeedTrackPlaceholder {
  sortOrder: number;
  title: string;
  versionLabel: string | null;
  durationSeconds: number | null;
  releaseDate: string | null;
  downloadPolicy: DownloadPolicy;
}

export interface SeedProject {
  slug: ProjectSlug;
  displayOrder: number;
  projectCode: string;
  name: string;
  pageTitle: string;
  tagline: string;
  homeCardVariant: HomeCardVariant;
  cardDescription: string;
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
  musicalStylesSummary: string | null;
  languagesSummary: string | null;
  catalogDescription: string;
  downloadPublicDesc: string;
  downloadRestrictedDesc: string;
  smartlinkUrl: string | null;
  smartlinkLabel: string | null;
  djNetworkDescription: string;
  isVisibleOnHome: boolean;
  showUpcomingSection: boolean;
  theme: {
    waveformVariant: WaveformVariant;
    radiusScale: RadiusScale;
    borderWeight: BorderWeight;
    headerStyle: string;
    tokens: ThemeTokens;
  };
  sonicPillars: SeedSonicPillar[];
  assets: SeedAsset[];
  streamingLinks: Array<{
    platform: StreamingPlatform;
    url: string | null;
    isActive: boolean;
    sortOrder: number;
  }>;
  placeholderTracks: SeedTrackPlaceholder[];
}

export interface SeedCollective {
  id: string;
  brandName: string;
  subtitle: string;
  heroKicker: string;
  heroTitle: string;
  heroDescription: string;
  heroBadgeLeft: string;
  heroBadgeRight: string;
  heroImageUrl: string;
  heroImageAlt: string;
  heroImageOriginalName: string;
  aboutKicker: string;
  aboutTitle: string;
  aboutDescription: string;
  aboutTagLeft: string;
  aboutTagRight: string;
  footerCopyright: string;
}

export const ALL_PLATFORMS: readonly StreamingPlatform[] = [
  'SPOTIFY',
  'APPLE_MUSIC',
  'YOUTUBE_MUSIC',
  'AMAZON_MUSIC',
  'DEEZER',
  'TIDAL',
];

function emptyStreamingLinks() {
  return ALL_PLATFORMS.map((platform, index) => ({
    platform,
    url: null,
    isActive: false,
    sortOrder: index + 1,
  }));
}

export const SEED_COLLECTIVE: SeedCollective = {
  id: 'default',
  brandName: 'ALEX FABIANO LONGO',
  subtitle: 'MUSIC COLLECTIVE',
  heroKicker: 'COLETIVO MUSICAL INDEPENDENTE',
  heroTitle: 'MÚLTIPLOS PROJETOS. DIFERENTES UNIVERSOS. UMA MESMA DIREÇÃO CRIATIVA.',
  heroDescription:
    'Um espaço que reúne projetos musicais independentes, cada um com sua própria identidade, sonoridade e expressão artística.',
  heroBadgeLeft: '04 UNIVERSOS',
  heroBadgeRight: 'MUSIC COLLECTIVE',
  heroImageUrl:
    'https://lh3.googleusercontent.com/aida/ALJJyrBhyZNS0GWSrKpTeWLssMCw02O_D_bm3YU2FuPdFbE4bkZgu8gdBgpUhBJK5LF2E1QVGrRtdA7-xttTl0OJnBCJTUzOrYEBAPSG3ZUpCJa29YYQ9ZT5CAaxdFZt5MDzVzb1TVSWSMdJtvMB5mjEiqHdFJDbb6htjL0ivWmfjEGTvLUnHJRUrVYIPSb8U0JxSBcHjETTNMM6wrkfPyPqlPW-K8Jals48AEKuwOiUB6SIMdUpJonE08ctoSdcVw',
  heroImageAlt:
    'Composição gráfica contemporânea de cultura musical, vinil e colagem editorial',
  heroImageOriginalName: 'hero_collective_v2.jpg',
  aboutKicker: 'POR TRÁS DOS PROJETOS',
  aboutTitle: 'ALEX FABIANO LONGO',
  aboutDescription:
    'Um espaço dedicado à criação, experimentação e desenvolvimento de diferentes identidades musicais.',
  aboutTagLeft: 'DIREÇÃO CRIATIVA',
  aboutTagRight: 'MUSIC COLLECTIVE',
  footerCopyright: '© Alex Fabiano Longo. Todos os direitos reservados.',
};

export const SEED_PROJECTS: SeedProject[] = [
  {
    slug: 'endyx',
    displayOrder: 1,
    projectCode: 'PROJETO 01',
    name: 'ENDYX',
    pageTitle: 'ENDYX — Alex Fabiano Longo | Music Collective',
    tagline: 'Electronic music. Cinematic identity. Independent creation.',
    homeCardVariant: 'FULL_SPLIT_DARK',
    cardDescription: 'Espaço reservado para descrição do projeto.',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'BEYOND THE SOUND',
    aboutDescription:
      'ENDYX é um projeto de criação musical que explora diferentes possibilidades da música eletrônica, combinando experimentação sonora, atmosfera cinematográfica e identidade visual futurista.',
    aboutMetaLeft: null,
    aboutMetaRight: null,
    aboutCardLabel: null,
    aboutCardSublabel: null,
    sonicKicker: 'IDENTIDADE SONORA',
    sonicTitle: 'THE SOUND OF ENDYX',
    sonicCardLabel: 'SONIC ARCHITECTURE',
    sonicSignatureLabel: 'ENDYX AUDIO SIGNATURE',
    sonicLayout: 'STACKED',
    musicalStylesSummary: null,
    languagesSummary: null,
    catalogDescription:
      'Descoberta, audição e distribuição oficial das produções do projeto ENDYX.',
    downloadPublicDesc:
      'Arquivos de áudio padrão, versões estendidas e materiais promocionais quando liberados para acesso público.',
    downloadRestrictedDesc:
      'Stems, instrumentais, vocais e pacotes de remix disponibilizados exclusivamente para DJs autorizados na rede.',
    smartlinkUrl: null,
    smartlinkLabel: null,
    djNetworkDescription:
      'Materiais promocionais exclusivos, stems e versões para DJs disponíveis mediante autorização na área dedicada da DJ Network.',
    isVisibleOnHome: true,
    showUpcomingSection: true,
    theme: {
      waveformVariant: 'BARS',
      radiusScale: 'SHARP',
      borderWeight: 'THIN',
      headerStyle: 'logo-only',
      tokens: {
        bgPrimary: '#09090B',
        bgSecondary: '#111214',
        bgElevated: '#181A1F',
        borderPrimary: '#2A2D35',
        borderStrong: '#2A2D35',
        textPrimary: '#F8F8FA',
        textMuted: '#B4B6BE',
        surfaceLight: '#111214',
        surfaceLightAlt: '#181A1F',
        borderLight: '#2A2D35',
        inkOnLight: '#F8F8FA',
        inkMutedOnLight: '#B4B6BE',
        accent: '#D91422',
        accentHover: '#FF1E2D',
        accentInk: '#FFFFFF',
        accentSecondary: '#FF1E2D',
        heroBgClass: 'dark-grid',
        aboutSectionTone: 'dark',
        sonicSectionTone: 'dark',
        catalogSectionTone: 'dark',
        streamingSectionTone: 'dark',
        upcomingSectionTone: 'elevated',
        djSectionTone: 'dark',
        headerTone: 'dark',
        headerBorderAccent: false,
        kickerTilt: false,
      },
    },
    sonicPillars: [
      {sortOrder: 1, indexLabel: '01', title: 'EXPERIMENTAÇÃO SONORA', value: null},
      {sortOrder: 2, indexLabel: '02', title: 'ATMOSFERA CINEMATOGRÁFICA', value: null},
      {sortOrder: 3, indexLabel: '03', title: 'IDENTIDADE VISUAL FUTURISTA', value: null},
    ],
    assets: [
      {
        slot: 'CARD_COVER',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrDL-YHn5_Xl188xz0FUuvzOCB_DqIyfqA9Z5FOyF-apNPfrRPYBRn4YkO82m5T5qPDJI1IOQzhQs2JM8vBlpjykM-OmbK4IwVNb3r9lWOsJdNQbpVpkC6-27LgcmjK0PIQCBEYOAAdxyi3ksq82knRqE35GvqA9EEGRlguK72_e6UuyOShLvEvTPHD0pi8sZeUhdA5EniiYQV-VVEwJaEBZC2xGNO1xaEb4-2z5xgbBcYjewpsdN5E',
        originalName: 'endyx_card_art.jpg',
        altText:
          'Mascote oficial ENDYX X-01 em mesa de DJ com iluminação em preto, branco e vermelho',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'CARD_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrBo6_ZqAueW_jra5vwhfXfH1CwXkmmAmUYVqEWzSRdjMT-mf_0-YbMTFrr7kvq2NRbZigHOdqmU7MEFK2KhxnrGAm0cKFi94M2U0sH5kS3tJDWraXHdcbRueL6PXXwtsdmTweS8P2oLvBCnmGv0gc-aLI_c4qBjiY3PYigyOiZ-whJgP1BNVCqxF3iEWpHKBcTNQwXF4NCgd5P3Qs88Vb-gE-r93qaQM3X4Z5i-3o0NjwBR',
        originalName: 'endyx_logo.jpg',
        altText: 'Logo oficial ENDYX X-01',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'HERO_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrAKQeuctrvOAaEVteLpuuewWCkWx8-b9SD8Ld0oJET8fozqLQrNXoOEaCRoJlNtObctXY4jof4Zyi1R7adnr1y7eztGlMJ4UDIbDzEQhF-_rflsiH70vBwjXyiuxtFFkkar4DeuYsI6UcGOqocdZcBYWoQOKIPuhSzldUZKnZJqpElAI95eaUn7qqzDpTHMmrzF8ktTNUBDLR2h30dUTKzlGtZqHlM6td8VtTiFxs5rPI47fsAafPYp9g',
        originalName: 'endyx_logo_hero.jpg',
        altText: 'ENDYX',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'HERO_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrAtixX1VrIHlBGO74cW5yqGggz0eHig9peVoXcYmJJc-GRMGBmbf6B5IkFkCygPnreGH900BH8mvXKffpn5KUIuoepfTBefl6ezrJKZjXFEpm0dADSR-q3jeSWyk36ccyfAARqKu7c_0YTiQ_h8cpT6v1RPBiHrSIiKvg712P1JlSkAQmKOWxXlVWE0oCMROwuu7rbIWOkm8lbHIEfKb7okNm9wR9Hvnu-9MyQ-JGC9nWHMpKbkJlLXmnIL',
        originalName: 'endyx_hero_mascot.jpg',
        altText:
          'Mascote oficial ENDYX em pose icônica com iluminação vermelha cinematográfica',
        captionLeft: 'ENDYX OFFICIAL IDENTITY',
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'ABOUT_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrDEP-CzkzdxzzmNi_Cusyx-wvWXRQYDsVUqarhMh1CMVftIMZ6bGB_jOozzr0IkLr9bsZMrd808_HyjueuraSaMbjkELbAj2yyRszoaLnQDLcpQC7ncq0nZgCJtPxqh2vSLCdTrmsstnbbdgLzCLABuLCjcAfp0DMGK4ugRM7v9f1ucPnKshqsvyu3wfk9HjcnAO7Esnj-9-nv6wGrdxOy8dwjlOHoSUz9y2HWhJuW1cTjAftEiOdruV0k',
        originalName: 'endyx_about_pose.jpg',
        altText:
          'Mascote oficial ENDYX X-01 de braços cruzados com capacete e visor vermelho',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
    ],
    streamingLinks: emptyStreamingLinks(),
    placeholderTracks: [
      {
        sortOrder: 1,
        title: 'FAIXA 01 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'PUBLIC',
      },
      {
        sortOrder: 2,
        title: 'FAIXA 02 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'DJ_NETWORK',
      },
      {
        sortOrder: 3,
        title: 'FAIXA 03 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'NONE',
      },
    ],
  },
  {
    slug: 'orvixi',
    displayOrder: 2,
    projectCode: 'PROJETO 02',
    name: 'ORVIXI',
    pageTitle: 'ORVIXI — Alex Fabiano Longo | Music Collective',
    tagline:
      'Reggae & Ska Moderno. Música em português. Uma identidade própria.',
    homeCardVariant: 'POSTER_VERTICAL',
    cardDescription: 'Espaço reservado para descrição do projeto.',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'A VIBE DO ORVIXI',
    aboutDescription:
      'ORVIXI é um projeto musical que explora a energia do reggae e do ska moderno, trazendo uma identidade própria e uma expressão musical em português.',
    aboutMetaLeft: null,
    aboutMetaRight: null,
    aboutCardLabel: null,
    aboutCardSublabel: null,
    sonicKicker: 'IDENTIDADE SONORA',
    sonicTitle: 'THE SOUND OF ORVIXI',
    sonicCardLabel: 'RITMO & MOVIMENTO',
    sonicSignatureLabel: 'ORVIXI SONIC SIGNATURE',
    sonicLayout: 'GRID_2X2',
    musicalStylesSummary: null,
    languagesSummary: null,
    catalogDescription:
      'Descoberta, audição e distribuição oficial das produções do projeto ORVIXI.',
    downloadPublicDesc:
      'Arquivos de áudio públicos, versões promocionais e versões estendidas quando liberadas pelo projeto.',
    downloadRestrictedDesc:
      'Instrumentais, stems, pacotes de remix e materiais exclusivos destinados a usuários autorizados da DJ Network.',
    smartlinkUrl: null,
    smartlinkLabel: null,
    djNetworkDescription:
      'Materiais promocionais e downloads exclusivos do projeto ORVIXI destinados a DJs autorizados na rede.',
    isVisibleOnHome: true,
    showUpcomingSection: true,
    theme: {
      waveformVariant: 'ORGANIC',
      radiusScale: 'SHARP',
      borderWeight: 'THIN',
      headerStyle: 'logo-only',
      tokens: {
        bgPrimary: '#0B2418',
        bgSecondary: '#113222',
        bgElevated: '#18422D',
        borderPrimary: '#265B40',
        borderStrong: '#D8C8AA',
        textPrimary: '#F7F2E7',
        textMuted: '#C8D6CD',
        surfaceLight: '#F6EFE0',
        surfaceLightAlt: '#EDE2CC',
        borderLight: '#D8C8AA',
        inkOnLight: '#0B2418',
        inkMutedOnLight: '#3A5445',
        accent: '#E09F3E',
        accentHover: '#E5A93C',
        accentInk: '#0B2418',
        accentSecondary: '#D97736',
        heroBgClass: 'light-gradient',
        aboutSectionTone: 'dark',
        sonicSectionTone: 'elevated',
        catalogSectionTone: 'light',
        streamingSectionTone: 'dark',
        upcomingSectionTone: 'elevated',
        djSectionTone: 'light',
        headerTone: 'light',
        headerBorderAccent: false,
        kickerTilt: false,
      },
    },
    sonicPillars: [
      {sortOrder: 1, indexLabel: '01', title: 'REGGAE', value: null},
      {sortOrder: 2, indexLabel: '02', title: 'SKA', value: null},
      {sortOrder: 3, indexLabel: '03', title: 'MODERN SOUND', value: null},
      {sortOrder: 4, indexLabel: '04', title: 'PORTUGUÊS', value: null},
    ],
    assets: [
      {
        slot: 'CARD_COVER',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrCVhrCgVHq6n8iUHSRsuuPYQor5L7YxFUX1_2z9AH_vIXBCjo6K9BIRPkga1bOvEN0lOa7Pl1q-p6YQql9Yr-ianOKE0K1qjNff3xhsmbO-Bv13YhGjVY4fr0qyVAwTwahnSG5ULt4XAqFwuJ5Ek_rFKvov2UePzDPmqkvttkd4anFxkpJRDtjdue8fhS8Rqr1_ibBDoa6ifGTKFkzOP6jZeDB5iHC266zfoc-jGsMWpZx9LEBGkKFD',
        originalName: 'project_orvixi.jpg',
        altText:
          'Atmosfera tropical com palmeiras e pôr do sol dourado em verde escuro para Orvixi',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'CARD_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrA0uITiovL8ZJt7l8Kfwl-HAw0S79tJNZFXqJrndWjc48MiH5U5M2YWrdHXytZI5N9fy1H2v_DJB6-zOVfdvg_IsQv8uuG7YsVpzjUYWOQwAOlLLsqaIokxP4g0UmEYyd4_weXksUg0hGeF9OnhYTzwD3l1csJahk0RMvWZQ8h1Cn3UZ_yCkF_IbQDUUnLW_YO51xF7T2C406hMWeMC_FKVAC_y7UkPyGIX6frHRuE46q4XovOuJfarKw',
        originalName: 'logo-tropical-orvixi-com-palmeira-e-p-r-8d738d.png',
        altText: 'Logo oficial ORVIXI',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'HERO_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrA0uITiovL8ZJt7l8Kfwl-HAw0S79tJNZFXqJrndWjc48MiH5U5M2YWrdHXytZI5N9fy1H2v_DJB6-zOVfdvg_IsQv8uuG7YsVpzjUYWOQwAOlLLsqaIokxP4g0UmEYyd4_weXksUg0hGeF9OnhYTzwD3l1csJahk0RMvWZQ8h1Cn3UZ_yCkF_IbQDUUnLW_YO51xF7T2C406hMWeMC_FKVAC_y7UkPyGIX6frHRuE46q4XovOuJfarKw',
        originalName: 'logo-tropical-orvixi-com-palmeira-e-p-r-8d738d.png',
        altText: 'Logotipo oficial ORVIXI',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'HERO_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrAfVNILka8aYI2NjBfgQ4_x0fc234pQQ5xMWJ-Mztet-wALv9CYbG5AvsHC6zPd5-xIFAIvr2KfjmZm-WccXnRupSDtn01aEU7kfAvhJMisEVbJX26pKTnQnsjn0yhcfs2uN9ZgZyA3KCNhAaM_fCFWKC6PcV2sHYZADZJJyMlfScF3fkwFX3KqzedyH32AYh8xHQKmV3F9MT2UVhcTtHXTrAotJCwS0WIvjF5j7b9bbX0F229psih_mESYAK6V',
        originalName: 'orvixi_hero_tropical.jpg',
        altText: 'Palmeiras tropicais brasileiras ao pôr do sol dourado',
        captionLeft: 'REGGAE & SKA MODERNO',
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'ABOUT_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrDnfoxBs9zmKUiOPEoXeBo9Shspo5beZdroshlVeFa5qlgn-t5hBuIrFwYDeVdgo7vtrV_4DNTLtmKClFUns-yg7pgF6gTGNxsR_QtZj8M3LPRCfs7Edu2wPZsTeahtUWlKORrabEPtTfWvpZTofpohPLkr2phsb_iSnLh7JuA_jgcg2LVAphDusZCS03I_ijOuPcKV2zyPXieSALUtAnUVpim5h_Uga3h1QD_9NbMgdqpEqAzWleHVtAK--Q',
        originalName: 'orvixi_vibe_studio.jpg',
        altText:
          'Instrumentos musicais brasileiros, discos de vinil e folhagens tropicais sob luz natural dourada',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
    ],
    streamingLinks: emptyStreamingLinks(),
    placeholderTracks: [
      {
        sortOrder: 1,
        title: 'FAIXA 01 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'PUBLIC',
      },
      {
        sortOrder: 2,
        title: 'FAIXA 02 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'DJ_NETWORK',
      },
      {
        sortOrder: 3,
        title: 'FAIXA 03 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'NONE',
      },
    ],
  },
  {
    slug: 'luninho-kids',
    displayOrder: 3,
    projectCode: 'PROJETO 03',
    name: 'LUNINHO KIDS',
    pageTitle: 'LUNINHO KIDS — Alex Fabiano Longo | Music Collective',
    tagline: 'Música infantil. Imaginação, leveza e alegria em cada nota.',
    homeCardVariant: 'PLAYFUL_WIDE',
    cardDescription: 'Espaço reservado para descrição do projeto.',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'MÚSICA FEITA PARA SONHAR ACORDADO.',
    aboutDescription:
      'Luninho Kids é um projeto musical infantil independente que une sensibilidade, diversão e identidade própria dentro do coletivo.',
    aboutMetaLeft: 'IMAGINAÇÃO • LEVEZA • MELODIA',
    aboutMetaRight: 'ALEX FABIANO LONGO COLLECTIVE',
    aboutCardLabel: 'LUNINHO KIDS',
    aboutCardSublabel: 'PROJETO MUSICAL INFANTIL',
    sonicKicker: 'IDENTIDADE SONORA',
    sonicTitle: 'THE SOUND OF LUNINHO KIDS',
    sonicCardLabel: 'MELODIA & RITMO INFANTIL',
    sonicSignatureLabel: 'LUNINHO KIDS SONIC SIGNATURE',
    sonicLayout: 'GRID_2X2',
    musicalStylesSummary: null,
    languagesSummary: null,
    catalogDescription:
      'Descoberta, audição e distribuição oficial das produções do projeto Luninho Kids.',
    downloadPublicDesc:
      'Arquivos de áudio públicos, versões promocionais e versões estendidas quando liberadas pelo projeto.',
    downloadRestrictedDesc:
      'Instrumentais, stems, pacotes de remix e materiais exclusivos destinados a usuários autorizados da DJ Network.',
    smartlinkUrl: null,
    smartlinkLabel: null,
    djNetworkDescription:
      'Materiais promocionais e downloads exclusivos do projeto Luninho Kids destinados a DJs autorizados na rede.',
    isVisibleOnHome: true,
    showUpcomingSection: true,
    theme: {
      waveformVariant: 'MELODY',
      radiusScale: 'ROUNDED',
      borderWeight: 'THIN',
      headerStyle: 'mascot-and-title',
      tokens: {
        bgPrimary: '#101636',
        bgSecondary: '#17204D',
        bgElevated: '#202C66',
        borderPrimary: '#32418A',
        borderStrong: '#18202C',
        textPrimary: '#FAF6EB',
        textMuted: '#CFD7F5',
        surfaceLight: '#FAF6EB',
        surfaceLightAlt: '#F0E8D4',
        borderLight: '#D8CCB0',
        inkOnLight: '#101636',
        inkMutedOnLight: '#3B4673',
        accent: '#F2B705',
        accentHover: '#FFC928',
        accentInk: '#101636',
        accentSecondary: '#48B8A0',
        heroBgClass: 'dark',
        aboutSectionTone: 'light',
        sonicSectionTone: 'elevated',
        catalogSectionTone: 'light',
        streamingSectionTone: 'dark',
        upcomingSectionTone: 'elevated',
        djSectionTone: 'light',
        headerTone: 'dark',
        headerBorderAccent: false,
        kickerTilt: false,
      },
    },
    sonicPillars: [
      {sortOrder: 1, indexLabel: '01', title: '01 · GÊNEROS MUSICAIS', value: 'A DEFINIR'},
      {sortOrder: 2, indexLabel: '02', title: '02 · FAIXA ETÁRIA', value: 'A DEFINIR'},
      {sortOrder: 3, indexLabel: '03', title: '03 · CARACTERÍSTICAS', value: 'A DEFINIR'},
      {sortOrder: 4, indexLabel: '04', title: '04 · IDIOMAS', value: 'A DEFINIR'},
    ],
    assets: [
      {
        slot: 'CARD_COVER',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrAb5WP3OfplZR5tPSt2v8k473yVSXAR5zxfQ1lG7f8pOyWoEJYJO6lyBW-rTpyo07pX58JMLKLpONRP6eD76F0YlPpuXJxOVL02mjYXKsb6gURx63oW_Cs-YimmRx-W2h3-pRo228THkrM9z5ZcGCE0cOqyjqp8F-mjUoW_drPogtmMFJkmDER8g73JgpjI0z0GIG2SiTNHD2uKjSwWleleV4zwJXH1viLr4BfXz7EKI32wTM0cdNHM-g',
        originalName: 'project_luninho.jpg',
        altText:
          'Arte visual alegre, colorida e musical para o projeto infantil Luninho Kids',
        captionLeft: null,
        captionRight: null,
        isProvisional: true,
      },
      {
        slot: 'HERO_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrBLHxNvi7PheQZZJlTpPY6xwlnEh8SCJ66JkRcimI9flle-pNavK9pH7ce7vNkkB6686N1DvtL_aO3Zoc9RURQUcmF_iaSxL86tzB3r8E-b7Wvm-CLFhEImoFyDEMKVG-sdf5zPklUm7OO2-BYv0XV6sd5RSiObyWNf5GObc17AwzJlfJzIK-znUEJNIlorDt7a5uOZ01qeGsY9ZKUiOi4ejiNgPsTFn2FUl1qP64QWd6ZSyFHH6HdpUpGWGfg',
        originalName: 'luninho_mascot_logo.jpg',
        altText:
          'Modelo ilustrativo do mascote Luninho Kids: lua sorridente com perninhas e traços infantis',
        captionLeft: 'MODELO PROVISÓRIO DO LOGO',
        captionRight: 'Pronto para receber a arte oficial do mascote Luninho.',
        isProvisional: true,
      },
      {
        slot: 'HERO_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrCB2vZXPg3ZyV5ZHflQofYUPXagMBSnZCaYmU1CcdM952NefWfIJg6cpu7SEhD_tpyX_x9FJI2OIzw_a4d-4mG7g63ouObSrclFD_PPkrpecISUEli0ylHFCGhPcIDCl6e-aZTM5w7v7CvMFc6CeMNn04IEUMvZiGmw-EApAq9BtWHBV5WuQUUXbDEvUmjR1k0nBytXpgBj25Qzh-di1YkayGVuXoVg_Tb9Tz-nXBYzxAhIPPR9-jZ1JtnNZg',
        originalName: 'luninho_hero_world.jpg',
        altText:
          'Ilustração lúdica de céu estrelado e nuvens suaves do universo Luninho Kids',
        captionLeft: 'UNIVERSO INFANTIL & MUSICAL',
        captionRight: 'LÚDICO & CRIATIVO',
        isProvisional: false,
      },
      {
        slot: 'ABOUT_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrD3PvEl8ZsVxoo5z_admKeRsrSfEEnAz3bMYtnCSeL45f6SMnQzFFS6jjPO2fMyCMK4PhAmhEpQ_oEHvUWHYBPebDcDNvdKU0LYIifgQtMmAuvDRJ9KEfsGaAqUdZhR3WN7FjBpaHZE0LXqUKqOwxAEd9k-COVNrSyFvDWovpEtQdNXocoL7XssiB05hbNAuxYQLFZzkanHyPF2ltNpm6DBDlwUdQQ5sorI6_JHxEXDXCMMKFHeYqnvqV6yvQg',
        originalName: 'luninho_about_music.jpg',
        altText: 'Ilustração musical infantil com xilofone, ukulele e notas musicais',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
    ],
    streamingLinks: emptyStreamingLinks(),
    placeholderTracks: [
      {
        sortOrder: 1,
        title: 'FAIXA 01 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'PUBLIC',
      },
      {
        sortOrder: 2,
        title: 'FAIXA 02 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'DJ_NETWORK',
      },
      {
        sortOrder: 3,
        title: 'FAIXA 03 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'NONE',
      },
    ],
  },
  {
    slug: 'grito-220',
    displayOrder: 4,
    projectCode: 'PROJETO 04',
    name: 'GRITO 220',
    pageTitle: 'GRITO 220 — Alex Fabiano Longo | Music Collective',
    tagline: 'Música independente. Atitude sem concessões.',
    homeCardVariant: 'ZINE_SPREAD',
    cardDescription: 'Espaço reservado para descrição do projeto.',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'SEM FILTROS. SEM RÓTULOS.',
    aboutDescription:
      'GRITO 220 é um projeto musical independente que carrega uma identidade visual alternativa, urbana e de forte personalidade.',
    aboutMetaLeft: 'ATITUDE • REBELDIA • AUTENTICIDADE',
    aboutMetaRight: 'ALEX FABIANO LONGO COLLECTIVE',
    aboutCardLabel: 'GRITO 220',
    aboutCardSublabel: 'EXPRESSÃO INDEPENDENTE',
    sonicKicker: 'IDENTIDADE SONORA',
    sonicTitle: 'THE SOUND OF GRITO 220',
    sonicCardLabel: 'PULSO & PRESSÃO SONORA',
    sonicSignatureLabel: 'GRITO 220 SONIC SIGNATURE',
    sonicLayout: 'GRID_2X2',
    musicalStylesSummary: null,
    languagesSummary: null,
    catalogDescription:
      'Descoberta, audição e distribuição oficial das produções do projeto GRITO 220.',
    downloadPublicDesc:
      'Arquivos de áudio públicos, versões promocionais e versões estendidas quando liberadas pelo projeto.',
    downloadRestrictedDesc:
      'Instrumentais, stems, pacotes de remix e materiais exclusivos destinados a usuários autorizados da DJ Network.',
    smartlinkUrl: null,
    smartlinkLabel: null,
    djNetworkDescription:
      'Materiais promocionais e downloads exclusivos do projeto GRITO 220 destinados a DJs autorizados na rede.',
    isVisibleOnHome: true,
    showUpcomingSection: true,
    theme: {
      waveformVariant: 'PUNK',
      radiusScale: 'SHARP',
      borderWeight: 'BOLD',
      headerStyle: 'emblem-only',
      tokens: {
        bgPrimary: '#09090A',
        bgSecondary: '#131316',
        bgElevated: '#1C1C20',
        borderPrimary: '#34343B',
        borderStrong: '#09090A',
        textPrimary: '#F4F1EA',
        textMuted: '#C2BEB5',
        surfaceLight: '#EFECE4',
        surfaceLightAlt: '#E2DDD3',
        borderLight: '#BEB7A7',
        inkOnLight: '#09090A',
        inkMutedOnLight: '#403F46',
        accent: '#C41622',
        accentHover: '#FF424E',
        accentInk: '#FBF9F5',
        accentSecondary: '#FF424E',
        heroBgClass: 'dark',
        aboutSectionTone: 'light',
        sonicSectionTone: 'elevated',
        catalogSectionTone: 'light',
        streamingSectionTone: 'dark',
        upcomingSectionTone: 'elevated',
        djSectionTone: 'light',
        headerTone: 'dark',
        headerBorderAccent: true,
        kickerTilt: true,
      },
    },
    sonicPillars: [
      {sortOrder: 1, indexLabel: '01', title: '01 · GÊNEROS MUSICAIS', value: 'A DEFINIR'},
      {sortOrder: 2, indexLabel: '02', title: '02 · SUBGÊNEROS', value: 'A DEFINIR'},
      {sortOrder: 3, indexLabel: '03', title: '03 · CARACTERÍSTICAS', value: 'A DEFINIR'},
      {sortOrder: 4, indexLabel: '04', title: '04 · IDIOMAS', value: 'A DEFINIR'},
    ],
    assets: [
      {
        slot: 'CARD_BG',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrALKxZ2Ae4wPUljCj2v7St0mWTheC1AoydBQZNehgyO-EVf9PmO3ap6wH-VtjTz9dtSwNN5fpy2Z4DLjeWLSlodrIo---38sm4i8gtFFBpU0tXHFXygnIpnRQxuG9ziGSgCG8M9aGcFXlvf6VCTa1e58Vof7fIDlQo81FLRbaEoXLuwsAwEE68fZ-kP4ibDuVvofgvpPkGpWshzEIflNaWJme1poIubg0a-86ZbfxHZ9oe8PqthEw',
        originalName: 'grito_card_bg.jpg',
        altText: 'Textura urbana punk com papel rasgado, concreto e tinta spray vermelha',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'CARD_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrBCJgnov0FvfdcgjfGRBLoAlHA4mP8IPkxBIw35Z5MXKmGaS_Y8_Ocailoi-alE96zNH9Y615HRsgqL5sHUHd5yA1pnpoetFEIhYcZesMYJBIGiNEWKqBWvuCSjh7cab5No5TIs5nnyIPTofZVRVbgh1JLqdYayhnNDqJDLIgFP639bYaqA8NAC76UQBTDb8gAqvoEKleu3WQUW2b2VtlKlr-GYb59br-3IVUn9vBspwpMZ_wVRbisJSg',
        originalName: 'emblema-punk-grito-220-1bdecc.png',
        altText: 'Emblema oficial punk e skate GRITO 220',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'HERO_LOGO',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrBCJgnov0FvfdcgjfGRBLoAlHA4mP8IPkxBIw35Z5MXKmGaS_Y8_Ocailoi-alE96zNH9Y615HRsgqL5sHUHd5yA1pnpoetFEIhYcZesMYJBIGiNEWKqBWvuCSjh7cab5No5TIs5nnyIPTofZVRVbgh1JLqdYayhnNDqJDLIgFP639bYaqA8NAC76UQBTDb8gAqvoEKleu3WQUW2b2VtlKlr-GYb59br-3IVUn9vBspwpMZ_wVRbisJSg',
        originalName: 'emblema-punk-grito-220-1bdecc.png',
        altText: 'Emblema oficial GRITO 220',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
      {
        slot: 'HERO_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrCS2A80nFpQDKIkvZyISarQd3A2suL1Rb2vmnUCVA5nRyCrSlI40Sv1CZIp43PNbYEVmk_hlwpYKJSQxZqWkbpUyi7H75Bvh-ojl-STzgCjINO5kcgYXhNeq5zVXVVMzb6hwXRadcbkkehsajI5W36JIiuiql5nAzRSb_YaHctwP1rGpvbcZOz2qBDYUhkhI_rTOv-ob7ZihRfEI9UsNTKR2a7kyHtTnpcypVTpwZLc7EYSF4pe5Ry4flU',
        originalName: 'grito_hero_poster.jpg',
        altText: 'Colagem urbana de cartazes punk, textura de concreto e grafismo de rua',
        captionLeft: 'PUNK / ALTERNATIVE / UNDERGROUND',
        captionRight: 'CULTURA URBANA',
        isProvisional: false,
      },
      {
        slot: 'ABOUT_VISUAL',
        url: 'https://lh3.googleusercontent.com/aida/ALJJyrCgJf3V2y5Pl6THvTSb7jbnYOtXoBTm5t8zov-ZxCey5i8haheQBJor-Z2uaD4G4Yn_2DXWk0NbxfqmkVzhdLhzMYGxZ2wQcZgVtg4a4QltI2zL6641OaVDSfA2pWh_wAaEeCQmw0yB78VClFxm_f-uhF54Wcsu5vd4Hea2VuVrHRQHQs4Bv3sq9NiwXPqH1pVbMZMxY-j87_lZZIBO4j-VG2i064LDQAZGEzT5aGGhcaRd4rGJI3DmfZU',
        originalName: 'grito_about_zine.jpg',
        altText: 'Composição editorial estilo fanzine independente sobre concreto escuro',
        captionLeft: null,
        captionRight: null,
        isProvisional: false,
      },
    ],
    streamingLinks: emptyStreamingLinks(),
    placeholderTracks: [
      {
        sortOrder: 1,
        title: 'FAIXA 01 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'PUBLIC',
      },
      {
        sortOrder: 2,
        title: 'FAIXA 02 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'DJ_NETWORK',
      },
      {
        sortOrder: 3,
        title: 'FAIXA 03 — A DEFINIR',
        versionLabel: null,
        durationSeconds: null,
        releaseDate: null,
        downloadPolicy: 'NONE',
      },
    ],
  },
];
