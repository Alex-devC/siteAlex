export type ProjectSlug = 'endyx' | 'orvixi' | 'luninho-kids' | 'grito-220';

export interface SonicPillar {
  index: string;
  label: string;
  value?: string;
}

export interface TrackItem {
  id: string;
  title: string;
  project: string;
  version: string;
  date: string;
  duration: string;
  access: 'public' | 'dj-network' | 'streaming-only';
}

export interface ProjectData {
  slug: ProjectSlug;
  number: string;
  name: string;
  pageTitle: string;
  shortTagline: string;
  heroCaptionLeft: string;
  heroCaptionRight?: string;
  aboutBadge: string;
  aboutHeadline: string;
  aboutBody: string;
  aboutMetaLeft?: string;
  aboutMetaRight?: string;
  aboutBadgeLabel?: string;
  aboutBadgeSub?: string;
  sonicSectionKicker: string;
  sonicSectionTitle: string;
  sonicCardLabel: string;
  sonicSignatureLabel: string;
  sonicPillars: SonicPillar[];
  catalogDesc: string;
  downloadPublicDesc: string;
  downloadRestrictedDesc: string;
  djNetworkDesc: string;
  images: {
    cardArt: string;
    cardArtAlt: string;
    cardLogo?: string;
    cardLogoAlt?: string;
    heroVisual: string;
    heroVisualAlt: string;
    heroLogo?: string;
    heroLogoAlt?: string;
    aboutVisual: string;
    aboutVisualAlt: string;
  };
  tracks: TrackItem[];
}

export const HOME_HERO_IMAGE = {
  src: 'https://lh3.googleusercontent.com/aida/ALJJyrBhyZNS0GWSrKpTeWLssMCw02O_D_bm3YU2FuPdFbE4bkZgu8gdBgpUhBJK5LF2E1QVGrRtdA7-xttTl0OJnBCJTUzOrYEBAPSG3ZUpCJa29YYQ9ZT5CAaxdFZt5MDzVzb1TVSWSMdJtvMB5mjEiqHdFJDbb6htjL0ivWmfjEGTvLUnHJRUrVYIPSb8U0JxSBcHjETTNMM6wrkfPyPqlPW-K8Jals48AEKuwOiUB6SIMdUpJonE08ctoSdcVw',
  alt: 'Composição gráfica contemporânea de cultura musical, vinil e colagem editorial',
};

export const STREAMING_PLATFORMS = [
  'SPOTIFY',
  'APPLE MUSIC',
  'YOUTUBE MUSIC',
  'AMAZON MUSIC',
  'DEEZER',
  'TIDAL',
] as const;

export const PROJECTS: ProjectData[] = [
  {
    slug: 'endyx',
    number: 'PROJETO 01',
    name: 'ENDYX',
    pageTitle: 'ENDYX — Alex Fabiano Longo | Music Collective',
    shortTagline: 'Electronic music. Cinematic identity. Independent creation.',
    heroCaptionLeft: 'ENDYX OFFICIAL IDENTITY',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'BEYOND THE SOUND',
    aboutBody:
      'ENDYX é um projeto de criação musical que explora diferentes possibilidades da música eletrônica, combinando experimentação sonora, atmosfera cinematográfica e identidade visual futurista.',
    sonicSectionKicker: 'IDENTIDADE SONORA',
    sonicSectionTitle: 'THE SOUND OF ENDYX',
    sonicCardLabel: 'SONIC ARCHITECTURE',
    sonicSignatureLabel: 'ENDYX AUDIO SIGNATURE',
    sonicPillars: [
      { index: '01', label: 'EXPERIMENTAÇÃO SONORA' },
      { index: '02', label: 'ATMOSFERA CINEMATOGRÁFICA' },
      { index: '03', label: 'IDENTIDADE VISUAL FUTURISTA' },
    ],
    catalogDesc:
      'Descoberta, audição e distribuição oficial das produções do projeto ENDYX.',
    downloadPublicDesc:
      'Arquivos de áudio padrão, versões estendidas e materiais promocionais quando liberados para acesso público.',
    downloadRestrictedDesc:
      'Stems, instrumentais, vocais e pacotes de remix disponibilizados exclusivamente para DJs autorizados na rede.',
    djNetworkDesc:
      'Materiais promocionais exclusivos, stems e versões para DJs disponíveis mediante autorização na área dedicada da DJ Network.',
    images: {
      cardArt:
        'https://lh3.googleusercontent.com/aida/ALJJyrDL-YHn5_Xl188xz0FUuvzOCB_DqIyfqA9Z5FOyF-apNPfrRPYBRn4YkO82m5T5qPDJI1IOQzhQs2JM8vBlpjykM-OmbK4IwVNb3r9lWOsJdNQbpVpkC6-27LgcmjK0PIQCBEYOAAdxyi3ksq82knRqE35GvqA9EEGRlguK72_e6UuyOShLvEvTPHD0pi8sZeUhdA5EniiYQV-VVEwJaEBZC2xGNO1xaEb4-2z5xgbBcYjewpsdN5E',
      cardArtAlt:
        'Mascote oficial ENDYX X-01 em mesa de DJ com iluminação em preto, branco e vermelho',
      cardLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrBo6_ZqAueW_jra5vwhfXfH1CwXkmmAmUYVqEWzSRdjMT-mf_0-YbMTFrr7kvq2NRbZigHOdqmU7MEFK2KhxnrGAm0cKFi94M2U0sH5kS3tJDWraXHdcbRueL6PXXwtsdmTweS8P2oLvBCnmGv0gc-aLI_c4qBjiY3PYigyOiZ-whJgP1BNVCqxF3iEWpHKBcTNQwXF4NCgd5P3Qs88Vb-gE-r93qaQM3X4Z5i-3o0NjwBR',
      cardLogoAlt: 'Logo oficial ENDYX X-01',
      heroLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrAKQeuctrvOAaEVteLpuuewWCkWx8-b9SD8Ld0oJET8fozqLQrNXoOEaCRoJlNtObctXY4jof4Zyi1R7adnr1y7eztGlMJ4UDIbDzEQhF-_rflsiH70vBwjXyiuxtFFkkar4DeuYsI6UcGOqocdZcBYWoQOKIPuhSzldUZKnZJqpElAI95eaUn7qqzDpTHMmrzF8ktTNUBDLR2h30dUTKzlGtZqHlM6td8VtTiFxs5rPI47fsAafPYp9g',
      heroLogoAlt: 'Logo oficial ENDYX',
      heroVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrAtixX1VrIHlBGO74cW5yqGggz0eHig9peVoXcYmJJc-GRMGBmbf6B5IkFkCygPnreGH900BH8mvXKffpn5KUIuoepfTBefl6ezrJKZjXFEpm0dADSR-q3jeSWyk36ccyfAARqKu7c_0YTiQ_h8cpT6v1RPBiHrSIiKvg712P1JlSkAQmKOWxXlVWE0oCMROwuu7rbIWOkm8lbHIEfKb7okNm9wR9Hvnu-9MyQ-JGC9nWHMpKbkJlLXmnIL',
      heroVisualAlt:
        'Mascote oficial ENDYX em pose icônica com iluminação vermelha cinematográfica',
      aboutVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrDEP-CzkzdxzzmNi_Cusyx-wvWXRQYDsVUqarhMh1CMVftIMZ6bGB_jOozzr0IkLr9bsZMrd808_HyjueuraSaMbjkELbAj2yyRszoaLnQDLcpQC7ncq0nZgCJtPxqh2vSLCdTrmsstnbbdgLzCLABuLCjcAfp0DMGK4ugRM7v9f1ucPnKshqsvyu3wfk9HjcnAO7Esnj-9-nv6wGrdxOy8dwjlOHoSUz9y2HWhJuW1cTjAftEiOdruV0k',
      aboutVisualAlt:
        'Mascote oficial ENDYX X-01 de braços cruzados com capacete e visor vermelho',
    },
    tracks: [
      {
        id: 'endyx-01',
        title: 'FAIXA 01 — A DEFINIR',
        project: 'ENDYX',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'public',
      },
      {
        id: 'endyx-02',
        title: 'FAIXA 02 — A DEFINIR',
        project: 'ENDYX',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'dj-network',
      },
      {
        id: 'endyx-03',
        title: 'FAIXA 03 — A DEFINIR',
        project: 'ENDYX',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'streaming-only',
      },
    ],
  },
  {
    slug: 'orvixi',
    number: 'PROJETO 02',
    name: 'ORVIXI',
    pageTitle: 'ORVIXI — Alex Fabiano Longo | Music Collective',
    shortTagline:
      'Reggae & Ska Moderno. Música em português. Uma identidade própria.',
    heroCaptionLeft: 'REGGAE & SKA MODERNO',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'A VIBE DO ORVIXI',
    aboutBody:
      'ORVIXI é um projeto musical que explora a energia do reggae e do ska moderno, trazendo uma identidade própria e uma expressão musical em português.',
    sonicSectionKicker: 'IDENTIDADE SONORA',
    sonicSectionTitle: 'THE SOUND OF ORVIXI',
    sonicCardLabel: 'RITMO & MOVIMENTO',
    sonicSignatureLabel: 'ORVIXI SONIC SIGNATURE',
    sonicPillars: [
      { index: '01', label: 'REGGAE' },
      { index: '02', label: 'SKA' },
      { index: '03', label: 'MODERN SOUND' },
      { index: '04', label: 'PORTUGUÊS' },
    ],
    catalogDesc:
      'Descoberta, audição e distribuição oficial das produções do projeto ORVIXI.',
    downloadPublicDesc:
      'Arquivos de áudio públicos, versões promocionais e versões estendidas quando liberadas pelo projeto.',
    downloadRestrictedDesc:
      'Instrumentais, stems, pacotes de remix e materiais exclusivos destinados a usuários autorizados da DJ Network.',
    djNetworkDesc:
      'Materiais promocionais e downloads exclusivos do projeto ORVIXI destinados a DJs autorizados na rede.',
    images: {
      cardArt:
        'https://lh3.googleusercontent.com/aida/ALJJyrCVhrCgVHq6n8iUHSRsuuPYQor5L7YxFUX1_2z9AH_vIXBCjo6K9BIRPkga1bOvEN0lOa7Pl1q-p6YQql9Yr-ianOKE0K1qjNff3xhsmbO-Bv13YhGjVY4fr0qyVAwTwahnSG5ULt4XAqFwuJ5Ek_rFKvov2UePzDPmqkvttkd4anFxkpJRDtjdue8fhS8Rqr1_ibBDoa6ifGTKFkzOP6jZeDB5iHC266zfoc-jGsMWpZx9LEBGkKFD',
      cardArtAlt:
        'Atmosfera tropical com palmeiras e pôr do sol dourado em verde escuro para Orvixi',
      cardLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrA0uITiovL8ZJt7l8Kfwl-HAw0S79tJNZFXqJrndWjc48MiH5U5M2YWrdHXytZI5N9fy1H2v_DJB6-zOVfdvg_IsQv8uuG7YsVpzjUYWOQwAOlLLsqaIokxP4g0UmEYyd4_weXksUg0hGeF9OnhYTzwD3l1csJahk0RMvWZQ8h1Cn3UZ_yCkF_IbQDUUnLW_YO51xF7T2C406hMWeMC_FKVAC_y7UkPyGIX6frHRuE46q4XovOuJfarKw',
      cardLogoAlt: 'Logo oficial ORVIXI',
      heroLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrA0uITiovL8ZJt7l8Kfwl-HAw0S79tJNZFXqJrndWjc48MiH5U5M2YWrdHXytZI5N9fy1H2v_DJB6-zOVfdvg_IsQv8uuG7YsVpzjUYWOQwAOlLLsqaIokxP4g0UmEYyd4_weXksUg0hGeF9OnhYTzwD3l1csJahk0RMvWZQ8h1Cn3UZ_yCkF_IbQDUUnLW_YO51xF7T2C406hMWeMC_FKVAC_y7UkPyGIX6frHRuE46q4XovOuJfarKw',
      heroLogoAlt: 'Logotipo oficial ORVIXI',
      heroVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrAfVNILka8aYI2NjBfgQ4_x0fc234pQQ5xMWJ-Mztet-wALv9CYbG5AvsHC6zPd5-xIFAIvr2KfjmZm-WccXnRupSDtn01aEU7kfAvhJMisEVbJX26pKTnQnsjn0yhcfs2uN9ZgZyA3KCNhAaM_fCFWKC6PcV2sHYZADZJJyMlfScF3fkwFX3KqzedyH32AYh8xHQKmV3F9MT2UVhcTtHXTrAotJCwS0WIvjF5j7b9bbX0F229psih_mESYAK6V',
      heroVisualAlt: 'Palmeiras tropicais brasileiras ao pôr do sol dourado',
      aboutVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrDnfoxBs9zmKUiOPEoXeBo9Shspo5beZdroshlVeFa5qlgn-t5hBuIrFwYDeVdgo7vtrV_4DNTLtmKClFUns-yg7pgF6gTGNxsR_QtZj8M3LPRCfs7Edu2wPZsTeahtUWlKORrabEPtTfWvpZTofpohPLkr2phsb_iSnLh7JuA_jgcg2LVAphDusZCS03I_ijOuPcKV2zyPXieSALUtAnUVpim5h_Uga3h1QD_9NbMgdqpEqAzWleHVtAK--Q',
      aboutVisualAlt:
        'Instrumentos musicais brasileiros, discos de vinil e folhagens tropicais sob luz natural dourada',
    },
    tracks: [
      {
        id: 'orvixi-01',
        title: 'FAIXA 01 — A DEFINIR',
        project: 'ORVIXI',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'public',
      },
      {
        id: 'orvixi-02',
        title: 'FAIXA 02 — A DEFINIR',
        project: 'ORVIXI',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'dj-network',
      },
      {
        id: 'orvixi-03',
        title: 'FAIXA 03 — A DEFINIR',
        project: 'ORVIXI',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'streaming-only',
      },
    ],
  },
  {
    slug: 'luninho-kids',
    number: 'PROJETO 03',
    name: 'LUNINHO KIDS',
    pageTitle: 'LUNINHO KIDS — Alex Fabiano Longo | Music Collective',
    shortTagline:
      'Música infantil. Imaginação, leveza e alegria em cada nota.',
    heroCaptionLeft: 'UNIVERSO INFANTIL & MUSICAL',
    heroCaptionRight: 'LÚDICO & CRIATIVO',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'MÚSICA FEITA PARA SONHAR ACORDADO.',
    aboutBody:
      'Luninho Kids é um projeto musical infantil independente que une sensibilidade, diversão e identidade própria dentro do coletivo.',
    aboutMetaLeft: 'IMAGINAÇÃO • LEVEZA • MELODIA',
    aboutMetaRight: 'ALEX FABIANO LONGO COLLECTIVE',
    aboutBadgeLabel: 'LUNINHO KIDS',
    aboutBadgeSub: 'PROJETO MUSICAL INFANTIL',
    sonicSectionKicker: 'IDENTIDADE SONORA',
    sonicSectionTitle: 'THE SOUND OF LUNINHO KIDS',
    sonicCardLabel: 'MELODIA & RITMO INFANTIL',
    sonicSignatureLabel: 'LUNINHO KIDS SONIC SIGNATURE',
    sonicPillars: [
      { index: '01', label: '01 · GÊNEROS MUSICAIS', value: 'A DEFINIR' },
      { index: '02', label: '02 · FAIXA ETÁRIA', value: 'A DEFINIR' },
      { index: '03', label: '03 · CARACTERÍSTICAS', value: 'A DEFINIR' },
      { index: '04', label: '04 · IDIOMAS', value: 'A DEFINIR' },
    ],
    catalogDesc:
      'Descoberta, audição e distribuição oficial das produções do projeto Luninho Kids.',
    downloadPublicDesc:
      'Arquivos de áudio públicos, versões promocionais e versões estendidas quando liberadas pelo projeto.',
    downloadRestrictedDesc:
      'Instrumentais, stems, pacotes de remix e materiais exclusivos destinados a usuários autorizados da DJ Network.',
    djNetworkDesc:
      'Materiais promocionais e downloads exclusivos do projeto Luninho Kids destinados a DJs autorizados na rede.',
    images: {
      cardArt:
        'https://lh3.googleusercontent.com/aida/ALJJyrAb5WP3OfplZR5tPSt2v8k473yVSXAR5zxfQ1lG7f8pOyWoEJYJO6lyBW-rTpyo07pX58JMLKLpONRP6eD76F0YlPpuXJxOVL02mjYXKsb6gURx63oW_Cs-YimmRx-W2h3-pRo228THkrM9z5ZcGCE0cOqyjqp8F-mjUoW_drPogtmMFJkmDER8g73JgpjI0z0GIG2SiTNHD2uKjSwWleleV4zwJXH1viLr4BfXz7EKI32wTM0cdNHM-g',
      cardArtAlt:
        'Arte visual alegre, colorida e musical para o projeto infantil Luninho Kids',
      heroLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrBLHxNvi7PheQZZJlTpPY6xwlnEh8SCJ66JkRcimI9flle-pNavK9pH7ce7vNkkB6686N1DvtL_aO3Zoc9RURQUcmF_iaSxL86tzB3r8E-b7Wvm-CLFhEImoFyDEMKVG-sdf5zPklUm7OO2-BYv0XV6sd5RSiObyWNf5GObc17AwzJlfJzIK-znUEJNIlorDt7a5uOZ01qeGsY9ZKUiOi4ejiNgPsTFn2FUl1qP64QWd6ZSyFHH6HdpUpGWGfg',
      heroLogoAlt:
        'Modelo ilustrativo do mascote Luninho Kids: lua sorridente com perninhas e traços infantis',
      heroVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrCB2vZXPg3ZyV5ZHflQofYUPXagMBSnZCaYmU1CcdM952NefWfIJg6cpu7SEhD_tpyX_x9FJI2OIzw_a4d-4mG7g63ouObSrclFD_PPkrpecISUEli0ylHFCGhPcIDCl6e-aZTM5w7v7CvMFc6CeMNn04IEUMvZiGmw-EApAq9BtWHBV5WuQUUXbDEvUmjR1k0nBytXpgBj25Qzh-di1YkayGVuXoVg_Tb9Tz-nXBYzxAhIPPR9-jZ1JtnNZg',
      heroVisualAlt:
        'Ilustração lúdica de céu estrelado e nuvens suaves do universo Luninho Kids',
      aboutVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrD3PvEl8ZsVxoo5z_admKeRsrSfEEnAz3bMYtnCSeL45f6SMnQzFFS6jjPO2fMyCMK4PhAmhEpQ_oEHvUWHYBPebDcDNvdKU0LYIifgQtMmAuvDRJ9KEfsGaAqUdZhR3WN7FjBpaHZE0LXqUKqOwxAEd9k-COVNrSyFvDWovpEtQdNXocoL7XssiB05hbNAuxYQLFZzkanHyPF2ltNpm6DBDlwUdQQ5sorI6_JHxEXDXCMMKFHeYqnvqV6yvQg',
      aboutVisualAlt:
        'Ilustração musical infantil com xilofone, ukulele e notas musicais',
    },
    tracks: [
      {
        id: 'luninho-01',
        title: 'FAIXA 01 — A DEFINIR',
        project: 'LUNINHO KIDS',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'public',
      },
      {
        id: 'luninho-02',
        title: 'FAIXA 02 — A DEFINIR',
        project: 'LUNINHO KIDS',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'dj-network',
      },
      {
        id: 'luninho-03',
        title: 'FAIXA 03 — A DEFINIR',
        project: 'LUNINHO KIDS',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'streaming-only',
      },
    ],
  },
  {
    slug: 'grito-220',
    number: 'PROJETO 04',
    name: 'GRITO 220',
    pageTitle: 'GRITO 220 — Alex Fabiano Longo | Music Collective',
    shortTagline: 'Música independente. Atitude sem concessões.',
    heroCaptionLeft: 'PUNK / ALTERNATIVE / UNDERGROUND',
    heroCaptionRight: 'CULTURA URBANA',
    aboutBadge: 'SOBRE O PROJETO',
    aboutHeadline: 'SEM FILTROS. SEM RÓTULOS.',
    aboutBody:
      'GRITO 220 é um projeto musical independente que carrega uma identidade visual alternativa, urbana e de forte personalidade.',
    aboutMetaLeft: 'ATITUDE • REBELDIA • AUTENTICIDADE',
    aboutMetaRight: 'ALEX FABIANO LONGO COLLECTIVE',
    aboutBadgeLabel: 'GRITO 220',
    aboutBadgeSub: 'EXPRESSÃO INDEPENDENTE',
    sonicSectionKicker: 'IDENTIDADE SONORA',
    sonicSectionTitle: 'THE SOUND OF GRITO 220',
    sonicCardLabel: 'PULSO & PRESSÃO SONORA',
    sonicSignatureLabel: 'GRITO 220 SONIC SIGNATURE',
    sonicPillars: [
      { index: '01', label: '01 · GÊNEROS MUSICAIS', value: 'A DEFINIR' },
      { index: '02', label: '02 · SUBGÊNEROS', value: 'A DEFINIR' },
      { index: '03', label: '03 · CARACTERÍSTICAS', value: 'A DEFINIR' },
      { index: '04', label: '04 · IDIOMAS', value: 'A DEFINIR' },
    ],
    catalogDesc:
      'Descoberta, audição e distribuição oficial das produções do projeto GRITO 220.',
    downloadPublicDesc:
      'Arquivos de áudio públicos, versões promocionais e versões estendidas quando liberadas pelo projeto.',
    downloadRestrictedDesc:
      'Instrumentais, stems, pacotes de remix e materiais exclusivos destinados a usuários autorizados da DJ Network.',
    djNetworkDesc:
      'Materiais promocionais e downloads exclusivos do projeto GRITO 220 destinados a DJs autorizados na rede.',
    images: {
      cardArt:
        'https://lh3.googleusercontent.com/aida/ALJJyrALKxZ2Ae4wPUljCj2v7St0mWTheC1AoydBQZNehgyO-EVf9PmO3ap6wH-VtjTz9dtSwNN5fpy2Z4DLjeWLSlodrIo---38sm4i8gtFFBpU0tXHFXygnIpnRQxuG9ziGSgCG8M9aGcFXlvf6VCTa1e58Vof7fIDlQo81FLRbaEoXLuwsAwEE68fZ-kP4ibDuVvofgvpPkGpWshzEIflNaWJme1poIubg0a-86ZbfxHZ9oe8PqthEw',
      cardArtAlt:
        'Textura urbana punk com papel rasgado, concreto e tinta spray vermelha',
      cardLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrBCJgnov0FvfdcgjfGRBLoAlHA4mP8IPkxBIw35Z5MXKmGaS_Y8_Ocailoi-alE96zNH9Y615HRsgqL5sHUHd5yA1pnpoetFEIhYcZesMYJBIGiNEWKqBWvuCSjh7cab5No5TIs5nnyIPTofZVRVbgh1JLqdYayhnNDqJDLIgFP639bYaqA8NAC76UQBTDb8gAqvoEKleu3WQUW2b2VtlKlr-GYb59br-3IVUn9vBspwpMZ_wVRbisJSg',
      cardLogoAlt: 'Emblema oficial punk e skate GRITO 220',
      heroLogo:
        'https://lh3.googleusercontent.com/aida/ALJJyrBCJgnov0FvfdcgjfGRBLoAlHA4mP8IPkxBIw35Z5MXKmGaS_Y8_Ocailoi-alE96zNH9Y615HRsgqL5sHUHd5yA1pnpoetFEIhYcZesMYJBIGiNEWKqBWvuCSjh7cab5No5TIs5nnyIPTofZVRVbgh1JLqdYayhnNDqJDLIgFP639bYaqA8NAC76UQBTDb8gAqvoEKleu3WQUW2b2VtlKlr-GYb59br-3IVUn9vBspwpMZ_wVRbisJSg',
      heroLogoAlt: 'Emblema oficial GRITO 220',
      heroVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrCS2A80nFpQDKIkvZyISarQd3A2suL1Rb2vmnUCVA5nRyCrSlI40Sv1CZIp43PNbYEVmk_hlwpYKJSQxZqWkbpUyi7H75Bvh-ojl-STzgCjINO5kcgYXhNeq5zVXVVMzb6hwXRadcbkkehsajI5W36JIiuiql5nAzRSb_YaHctwP1rGpvbcZOz2qBDYUhkhI_rTOv-ob7ZihRfEI9UsNTKR2a7kyHtTnpcypVTpwZLc7EYSF4pe5Ry4flU',
      heroVisualAlt:
        'Colagem urbana de cartazes punk, textura de concreto e grafismo de rua',
      aboutVisual:
        'https://lh3.googleusercontent.com/aida/ALJJyrCgJf3V2y5Pl6THvTSb7jbnYOtXoBTm5t8zov-ZxCey5i8haheQBJor-Z2uaD4G4Yn_2DXWk0NbxfqmkVzhdLhzMYGxZ2wQcZgVtg4a4QltI2zL6641OaVDSfA2pWh_wAaEeCQmw0yB78VClFxm_f-uhF54Wcsu5vd4Hea2VuVrHRQHQs4Bv3sq9NiwXPqH1pVbMZMxY-j87_lZZIBO4j-VG2i064LDQAZGEzT5aGGhcaRd4rGJI3DmfZU',
      aboutVisualAlt:
        'Composição editorial estilo fanzine independente sobre concreto escuro',
    },
    tracks: [
      {
        id: 'grito-01',
        title: 'FAIXA 01 — A DEFINIR',
        project: 'GRITO 220',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'public',
      },
      {
        id: 'grito-02',
        title: 'FAIXA 02 — A DEFINIR',
        project: 'GRITO 220',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'dj-network',
      },
      {
        id: 'grito-03',
        title: 'FAIXA 03 — A DEFINIR',
        project: 'GRITO 220',
        version: 'VERSÃO A DEFINIR',
        date: '--/--/----',
        duration: '--:--',
        access: 'streaming-only',
      },
    ],
  },
];

export function getProjectBySlug(slug: string): ProjectData | undefined {
  return PROJECTS.find((p) => p.slug === slug);
}
