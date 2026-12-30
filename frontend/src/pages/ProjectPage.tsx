import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Disc3,
  Download,
  ExternalLink,
  Headphones,
  Lock,
  Menu,
  Music2,
  Pause,
  Play,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import {AudioPreviewPlayer} from '../components/AudioPreviewPlayer';
import {ResilientMedia} from '../components/ResilientMedia';
import {SonicWaveform} from '../components/SonicWaveform';
import {ToastNotice} from '../components/FeedbackStates';
import type {
  PublicAssetDTO,
  PublicPlatformLinkDTO,
  PublicProjectDetailDTO,
  PublicTrackDTO,
} from '../types/api';

interface ProjectPageProps {
  project: PublicProjectDetailDTO;
  onNavigate: (path: string) => void;
}

function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getSafeTrackPlatformLinks(track: PublicTrackDTO | null): PublicPlatformLinkDTO[] {
  if (!track || !Array.isArray(track.platformLinks)) return [];
  const seenSlugs = new Set<string>();
  const resolved: PublicPlatformLinkDTO[] = [];

  for (const pl of track.platformLinks) {
    if (!isSafeHttpUrl(pl.url)) continue;
    const slug = pl.platformSlug.trim().toLowerCase();
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    resolved.push({
      platformSlug: slug,
      platformName: pl.platformName,
      url: pl.url.trim(),
      sortOrder: Number.isFinite(pl.sortOrder) ? pl.sortOrder : 999,
    });
  }

  return resolved.sort((a, b) => a.sortOrder - b.sortOrder);
}

function getAsset(assets: PublicAssetDTO[], slot: string): PublicAssetDTO | undefined {
  return assets.find((a) => a.slot === slot);
}

function getRadiusClass(scale: PublicProjectDetailDTO['theme']['radiusScale']): string {
  if (scale === 'ROUNDED') return 'rounded-xl';
  if (scale === 'SOFT') return 'rounded-md';
  return 'rounded-none';
}

function getPillRadiusClass(scale: PublicProjectDetailDTO['theme']['radiusScale']): string {
  if (scale === 'ROUNDED') return 'rounded-full';
  if (scale === 'SOFT') return 'rounded-md';
  return 'rounded-none';
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ProjectPage({project, onNavigate}: ProjectPageProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeTrackIndex, setActiveTrackIndex] = useState<number | null>(null);
  const [isPlayerPlaying, setIsPlayerPlaying] = useState(false);
  const [playbackCommand, setPlaybackCommand] = useState<{
    nonce: number;
    action: 'play' | 'pause';
  } | null>(null);
  const [failedFeaturedCoverUrl, setFailedFeaturedCoverUrl] = useState<string | null>(null);
  const [failedTrackCoverIds, setFailedTrackCoverIds] = useState<Record<string, string>>({});
  const commandNonceRef = useRef(0);

  // Reinicia fila quando o usuário navega para outro projeto (nunca mistura catálogos).
  useEffect(() => {
    const initialPlayableIndex = project.tracks.findIndex((t) => Boolean(t.previewAudioUrl));
    setActiveTrackIndex(initialPlayableIndex >= 0 ? initialPlayableIndex : null);
    setIsPlayerPlaying(false);
    setPlaybackCommand(null);
    setFailedFeaturedCoverUrl(null);
    setFailedTrackCoverIds({});
  }, [project.slug, project.tracks]);

  const activeTrack =
    activeTrackIndex !== null && project.tracks[activeTrackIndex]
      ? project.tracks[activeTrackIndex]
      : null;

  const findAdjacentPlayableIndex = (fromIndex: number | null, direction: -1 | 1): number => {
    if (project.tracks.length === 0) return -1;
    const start = fromIndex === null ? (direction === 1 ? 0 : project.tracks.length - 1) : fromIndex + direction;
    for (let i = start; i >= 0 && i < project.tracks.length; i += direction) {
      if (project.tracks[i]?.previewAudioUrl) return i;
    }
    return -1;
  };

  const prevPlayableIndex = findAdjacentPlayableIndex(activeTrackIndex, -1);
  const nextPlayableIndex = findAdjacentPlayableIndex(activeTrackIndex, 1);

  const issuePlaybackCommand = (action: 'play' | 'pause') => {
    commandNonceRef.current += 1;
    setPlaybackCommand({nonce: commandNonceRef.current, action});
  };

  const handleSelectTrack = (index: number) => {
    const target = project.tracks[index];
    if (!target) return;
    if (activeTrackIndex === index) return;
    setActiveTrackIndex(index);
    setIsPlayerPlaying(false);
  };

  const handleToggleTrack = (index: number) => {
    const target = project.tracks[index];
    if (!target) return;
    if (!target.previewAudioUrl) {
      handleSelectTrack(index);
      notify('O preview de áudio desta faixa ainda não foi publicado no catálogo.');
      return;
    }
    if (activeTrackIndex === index) {
      issuePlaybackCommand(isPlayerPlaying ? 'pause' : 'play');
      return;
    }
    setActiveTrackIndex(index);
    issuePlaybackCommand('play');
  };

  const handlePrevTrack = () => {
    if (prevPlayableIndex < 0) return;
    setActiveTrackIndex(prevPlayableIndex);
    issuePlaybackCommand('play');
  };

  const handleNextTrack = () => {
    if (nextPlayableIndex < 0) return;
    setActiveTrackIndex(nextPlayableIndex);
    issuePlaybackCommand('play');
  };

  const currentPlayerSrc = activeTrack
    ? activeTrack.previewAudioUrl
    : (project.featuredRelease?.previewAudioUrl ?? null);
  const currentPlayerTitle = activeTrack
    ? activeTrack.title
    : (project.featuredRelease?.title ?? null);
  const currentPlayerVersion = activeTrack
    ? activeTrack.versionLabel
    : (project.featuredRelease?.versionLabel ?? null);
  const currentRawCoverUrl = activeTrack
    ? (activeTrack.coverUrl ?? null)
    : (project.featuredRelease?.coverUrl ?? null);
  const currentSafeCoverUrl =
    currentRawCoverUrl && currentRawCoverUrl !== failedFeaturedCoverUrl ? currentRawCoverUrl : null;
  const currentDownloadUrl = activeTrack
    ? activeTrack.downloadPolicy === 'PUBLIC'
      ? activeTrack.publicDownloadUrl
      : null
    : project.featuredRelease?.downloadPolicy === 'PUBLIC'
      ? (project.featuredRelease.publicDownloadUrl ?? null)
      : null;
  const queuePositionLabel =
    activeTrackIndex !== null && project.tracks.length > 0
      ? `Faixa ${String(activeTrackIndex + 1).padStart(2, '0')} de ${String(project.tracks.length).padStart(2, '0')}`
      : null;

  const activeTrackPlatformLinks = useMemo(
    () => getSafeTrackPlatformLinks(activeTrack),
    [activeTrack]
  );
  const activeSmartlinkUrl = activeTrack
    ? isSafeHttpUrl(activeTrack.releaseSmartlinkUrl)
      ? activeTrack.releaseSmartlinkUrl.trim()
      : null
    : isSafeHttpUrl(project.smartlinkUrl)
      ? project.smartlinkUrl.trim()
      : null;

  const {tokens, radiusScale, borderWeight, waveformVariant} = project.theme;
  const radiusClass = getRadiusClass(radiusScale);
  const pillRadiusClass = getPillRadiusClass(radiusScale);
  const borderWidthClass = borderWeight === 'BOLD' ? 'border-2' : 'border';

  const heroLogo = getAsset(project.assets, 'HERO_LOGO');
  const heroVisual = getAsset(project.assets, 'HERO_VISUAL');
  const aboutVisual = getAsset(project.assets, 'ABOUT_VISUAL');

  const isLightHeader = tokens.headerTone === 'light';
  const headerBg = isLightHeader ? tokens.surfaceLight : tokens.bgPrimary;
  const headerInk = isLightHeader ? tokens.inkOnLight : tokens.textPrimary;
  const headerMuted = isLightHeader ? tokens.inkMutedOnLight : tokens.textMuted;
  const headerBorder = tokens.headerBorderAccent
    ? tokens.accent
    : isLightHeader
      ? tokens.borderLight
      : tokens.borderPrimary;

  const isLightHero = tokens.heroBgClass === 'light-gradient';
  const heroInk = isLightHero ? tokens.inkOnLight : tokens.textPrimary;
  const heroMuted = isLightHero ? tokens.inkMutedOnLight : tokens.textMuted;
  const heroBorder = isLightHero ? tokens.borderLight : tokens.borderPrimary;

  const isLightAbout = tokens.aboutSectionTone === 'light';
  const aboutBg = isLightAbout ? tokens.surfaceLight : tokens.bgSecondary;
  const aboutInk = isLightAbout ? tokens.inkOnLight : tokens.textPrimary;
  const aboutMuted = isLightAbout ? tokens.inkMutedOnLight : tokens.textMuted;
  const aboutBorder = isLightAbout ? tokens.borderLight : tokens.borderPrimary;

  const sonicBg = tokens.sonicSectionTone === 'elevated' ? tokens.bgElevated : tokens.bgPrimary;

  const isLightCatalog = tokens.catalogSectionTone === 'light';
  const catalogBg = isLightCatalog ? tokens.surfaceLight : tokens.bgSecondary;
  const catalogSurface = isLightCatalog ? tokens.surfaceLightAlt : tokens.bgElevated;
  const catalogInk = isLightCatalog ? tokens.inkOnLight : tokens.textPrimary;
  const catalogMuted = isLightCatalog ? tokens.inkMutedOnLight : tokens.textMuted;
  const catalogBorder = isLightCatalog ? tokens.borderLight : tokens.borderPrimary;

  const isLightDj = tokens.djSectionTone === 'light';
  const djBg = isLightDj ? tokens.surfaceLight : tokens.bgSecondary;
  const djInk = isLightDj ? tokens.inkOnLight : tokens.textPrimary;
  const djMuted = isLightDj ? tokens.inkMutedOnLight : tokens.textMuted;
  const djBorder = isLightDj ? tokens.borderLight : tokens.borderPrimary;

  const notify = (msg: string) => setToastMessage(msg);

  const handleAnchor = (id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({behavior: 'smooth'});
  };

  return (
    <div
      id="inicio"
      className="min-h-screen flex flex-col font-body"
      style={{backgroundColor: tokens.bgPrimary, color: tokens.textPrimary}}
    >
      {/* 1. Sticky Header dinâmico — ZERO links administrativos */}
      <header
        className={`sticky top-0 z-40 backdrop-blur-sm ${borderWeight === 'BOLD' ? 'border-b-2' : 'border-b'}`}
        style={{
          backgroundColor: headerBg,
          borderColor: headerBorder,
          color: headerInk,
        }}
      >
        <div className="max-w-7xl mx-auto px-6 md:px-8 h-20 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest px-2.5 py-1.5 ${borderWidthClass} ${pillRadiusClass} transition-opacity hover:opacity-80 cursor-pointer shrink-0`}
              style={{borderColor: isLightHeader ? tokens.borderLight : tokens.borderPrimary, color: headerMuted}}
              title="Voltar ao coletivo"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Coletivo</span>
            </button>

            <button
              type="button"
              onClick={() => handleAnchor('inicio')}
              className="flex items-center gap-3 cursor-pointer min-w-0"
            >
              {heroLogo ? (
                <ResilientMedia
                  src={heroLogo.url}
                  alt={heroLogo.altText}
                  className="h-8 md:h-9 w-auto object-contain"
                  fallbackBg={headerBg}
                  fallbackTextColor={headerInk}
                  fallbackLabel={project.name}
                />
              ) : (
                <span className="font-display text-lg font-extrabold uppercase tracking-tight truncate">
                  {project.name}
                </span>
              )}
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-7">
            {[
              {id: 'inicio', label: 'Início'},
              {id: 'sobre', label: 'Sobre'},
              {id: 'lancamentos', label: 'Lançamentos'},
              {id: 'musica', label: 'Música'},
              {id: 'contato', label: 'Contato'},
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleAnchor(item.id)}
                className="font-mono text-xs uppercase tracking-widest hover:opacity-100 opacity-75 transition-opacity cursor-pointer"
                style={{color: headerInk}}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className={`lg:hidden p-2 ${borderWidthClass} ${radiusClass} cursor-pointer`}
            style={{borderColor: isLightHeader ? tokens.borderLight : tokens.borderPrimary, color: headerInk}}
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {menuOpen && (
          <nav
            className="lg:hidden border-t px-6 py-4 flex flex-col gap-3"
            style={{backgroundColor: headerBg, borderColor: headerBorder}}
          >
            {[
              {id: 'inicio', label: 'Início'},
              {id: 'sobre', label: 'Sobre'},
              {id: 'lancamentos', label: 'Lançamentos'},
              {id: 'musica', label: 'Música'},
              {id: 'contato', label: 'Contato'},
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleAnchor(item.id)}
                className="font-mono text-xs uppercase tracking-widest text-left py-2 opacity-80 hover:opacity-100 cursor-pointer"
                style={{color: headerInk}}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* 2. Hero Dinâmico */}
        <section
          className={`relative border-b overflow-hidden ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{
            backgroundColor: isLightHero ? tokens.surfaceLight : tokens.bgPrimary,
            backgroundImage: isLightHero
              ? `linear-gradient(135deg, ${tokens.surfaceLight} 0%, ${tokens.surfaceLightAlt} 100%)`
              : tokens.heroBgClass === 'dark-grid'
                ? `linear-gradient(to right, ${tokens.borderPrimary}33 1px, transparent 1px), linear-gradient(to bottom, ${tokens.borderPrimary}33 1px, transparent 1px)`
                : undefined,
            backgroundSize: tokens.heroBgClass === 'dark-grid' ? '48px 48px' : undefined,
            borderColor: heroBorder,
            color: heroInk,
          }}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 flex flex-col gap-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`inline-block font-mono text-xs font-bold uppercase tracking-widest px-3 py-1.5 ${pillRadiusClass} ${tokens.kickerTilt ? '-rotate-1' : ''}`}
                    style={{
                      backgroundColor: tokens.accent,
                      color: tokens.accentInk,
                    }}
                  >
                    {project.projectCode}
                  </span>
                  {heroLogo?.isProvisional && (
                    <span
                      className={`font-mono text-[11px] font-bold uppercase tracking-widest px-3 py-1 ${borderWidthClass} ${pillRadiusClass}`}
                      style={{borderColor: tokens.accentSecondary, color: tokens.accentSecondary}}
                    >
                      Modelo provisório do logo
                    </span>
                  )}
                </div>

                <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold uppercase tracking-tight leading-[0.98]">
                  {project.name}
                </h1>

                <p
                  className="font-body text-lg md:text-xl leading-relaxed max-w-2xl text-pretty"
                  style={{color: heroMuted}}
                >
                  {project.tagline}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => handleAnchor('lancamentos')}
                    className={`inline-flex items-center gap-2 px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-widest cursor-pointer transition-opacity hover:opacity-90 ${pillRadiusClass}`}
                    style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                  >
                    Ver lançamentos
                    <Disc3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAnchor('musica')}
                    className={`inline-flex items-center gap-2 px-6 py-3.5 font-mono text-xs uppercase tracking-widest cursor-pointer transition-opacity hover:opacity-80 ${borderWidthClass} ${pillRadiusClass}`}
                    style={{borderColor: heroBorder, color: heroInk}}
                  >
                    Onde ouvir
                    <Headphones className="w-4 h-4" />
                  </button>
                </div>

                <div
                  className={`mt-4 p-4 ${borderWidthClass} ${radiusClass}`}
                  style={{
                    borderColor: heroBorder,
                    backgroundColor: isLightHero ? `${tokens.surfaceLight}cc` : `${tokens.bgElevated}cc`,
                  }}
                >
                  <div className="flex items-center justify-between gap-4 mb-2 font-mono text-[10px] uppercase tracking-widest">
                    <span style={{color: heroMuted}}>{project.sonicSignatureLabel}</span>
                    <span style={{color: tokens.accent}}>{project.name}</span>
                  </div>
                  <SonicWaveform
                    variant={waveformVariant}
                    accent={tokens.accent}
                    secondary={tokens.accentSecondary}
                    borderColor={heroBorder}
                  />
                </div>
              </div>

              <div className="lg:col-span-5">
                <div
                  className={`${borderWidthClass} p-3 ${radiusClass}`}
                  style={{
                    borderColor: tokens.borderStrong,
                    backgroundColor: isLightHero ? tokens.surfaceLight : tokens.bgElevated,
                  }}
                >
                  <div className={`aspect-[4/5] overflow-hidden ${radiusClass} ${borderWidthClass}`} style={{borderColor: heroBorder}}>
                    <ResilientMedia
                      src={heroVisual?.url}
                      alt={heroVisual?.altText ?? project.name}
                      className="w-full h-full object-cover"
                      fallbackBg={tokens.bgSecondary}
                      fallbackTextColor={tokens.textMuted}
                      fallbackLabel={project.name}
                    />
                  </div>
                  <div className="pt-3 flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-widest">
                    <span style={{color: heroMuted}}>{heroVisual?.captionLeft ?? project.projectCode}</span>
                    <span style={{color: tokens.accent}}>{heroVisual?.captionRight ?? 'OFICIAL'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Sobre o Projeto */}
        <section
          id="sobre"
          className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{backgroundColor: aboutBg, borderColor: aboutBorder, color: aboutInk}}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-5">
                <div className={`${borderWidthClass} p-3 ${radiusClass}`} style={{borderColor: aboutBorder}}>
                  <div className={`aspect-square overflow-hidden ${radiusClass}`}>
                    <ResilientMedia
                      src={aboutVisual?.url}
                      alt={aboutVisual?.altText ?? project.name}
                      className="w-full h-full object-cover"
                      fallbackBg={aboutBg}
                      fallbackTextColor={aboutMuted}
                      fallbackLabel={project.name}
                    />
                  </div>
                  {(project.aboutCardLabel || project.aboutCardSublabel) && (
                    <div className="pt-3 flex items-center justify-between font-mono text-[11px] uppercase tracking-widest">
                      <span style={{color: aboutInk}}>{project.aboutCardLabel}</span>
                      <span style={{color: aboutMuted}}>{project.aboutCardSublabel}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col gap-6">
                <span
                  className="font-mono text-xs font-bold uppercase tracking-widest"
                  style={{color: tokens.accent}}
                >
                  {project.aboutBadge}
                </span>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-extrabold uppercase tracking-tight leading-tight text-balance">
                  {project.aboutHeadline}
                </h2>
                <p
                  className="font-body text-base md:text-lg leading-relaxed text-pretty"
                  style={{color: aboutMuted}}
                >
                  {project.aboutDescription}
                </p>

                <div
                  className="pt-6 border-t flex flex-wrap items-center justify-between gap-4 font-mono text-xs uppercase tracking-widest"
                  style={{borderColor: aboutBorder, color: aboutMuted}}
                >
                  <span>{project.aboutMetaLeft ?? project.projectCode}</span>
                  <span style={{color: aboutInk}}>{project.aboutMetaRight ?? 'ALEX FABIANO LONGO'}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Identidade Sonora */}
        <section
          id="identidade-sonora"
          className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{
            backgroundColor: sonicBg,
            borderColor: tokens.borderPrimary,
            color: tokens.textPrimary,
          }}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24">
            {project.soundIdentity ? (
              (() => {
                const si = project.soundIdentity;
                const detailBlocks = [
                  {indexLabel: '01', title: 'Influências', value: si.influences},
                  {indexLabel: '02', title: 'Produção', value: si.productionCharacteristics},
                  {indexLabel: '03', title: 'Vocais', value: si.vocals},
                  {indexLabel: '04', title: 'Instrumentação', value: si.instrumentation},
                ].filter((b): b is {indexLabel: string; title: string; value: string} =>
                  Boolean(b.value && b.value.trim())
                );
                const hasEditorialMood = Boolean(
                  (si.atmosphere && si.atmosphere.trim()) || (si.experience && si.experience.trim())
                );

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    <div className="lg:col-span-5 flex flex-col gap-5">
                      <span
                        className="font-mono text-xs font-bold uppercase tracking-widest"
                        style={{color: tokens.accent}}
                      >
                        {project.sonicKicker}
                      </span>
                      <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-tight leading-tight text-balance">
                        {si.sectionTitle}
                      </h2>
                      <p
                        className="font-body text-base leading-relaxed text-pretty"
                        style={{color: tokens.textMuted}}
                      >
                        {si.essence}
                      </p>

                      {(si.primaryGenres.length > 0 || si.secondaryGenres.length > 0) && (
                        <div className="flex flex-col gap-3 pt-2">
                          {si.primaryGenres.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              {si.primaryGenres.map((genre) => (
                                <span
                                  key={genre.id}
                                  className={`px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest ${pillRadiusClass}`}
                                  style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                                >
                                  {genre.name}
                                </span>
                              ))}
                            </div>
                          )}
                          {si.secondaryGenres.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              {si.secondaryGenres.map((genre) => (
                                <span
                                  key={genre.id}
                                  className={`px-3 py-1 font-mono text-[11px] uppercase tracking-widest ${borderWidthClass} ${pillRadiusClass}`}
                                  style={{
                                    borderColor: tokens.borderPrimary,
                                    color: tokens.textMuted,
                                    backgroundColor: tokens.bgPrimary,
                                  }}
                                >
                                  {genre.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-7 flex flex-col gap-5">
                      {detailBlocks.length > 0 && (
                        <div
                          className={
                            project.sonicLayout === 'GRID_2X2'
                              ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
                              : 'flex flex-col gap-4'
                          }
                        >
                          {detailBlocks.map((block) => (
                            <div
                              key={block.title}
                              className={`${borderWidthClass} ${radiusClass} p-6 flex flex-col gap-3`}
                              style={{
                                borderColor: tokens.borderPrimary,
                                backgroundColor: tokens.bgPrimary,
                              }}
                            >
                              <div className="flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-widest">
                                <span style={{color: tokens.accent}}>{block.indexLabel}</span>
                                <span style={{color: tokens.textMuted}}>{block.title}</span>
                              </div>
                              <p
                                className="font-body text-sm leading-relaxed text-pretty"
                                style={{color: tokens.textPrimary}}
                              >
                                {block.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {hasEditorialMood && (
                        <div
                          className={`${borderWidthClass} ${radiusClass} p-6 flex flex-col gap-4`}
                          style={{
                            borderColor: tokens.borderStrong,
                            backgroundColor: tokens.bgPrimary,
                          }}
                        >
                          {si.atmosphere && si.atmosphere.trim() && (
                            <div className="flex flex-col gap-2">
                              <span
                                className="font-mono text-[11px] font-bold uppercase tracking-widest"
                                style={{color: tokens.accent}}
                              >
                                Atmosfera & Experiência
                              </span>
                              <p
                                className="font-display text-lg md:text-xl font-bold leading-snug text-pretty"
                                style={{color: tokens.textPrimary}}
                              >
                                {si.atmosphere}
                              </p>
                            </div>
                          )}
                          {si.experience && si.experience.trim() && (
                            <p
                              className="font-body text-sm leading-relaxed text-pretty pt-2 border-t"
                              style={{
                                color: tokens.textMuted,
                                borderColor: tokens.borderPrimary,
                              }}
                            >
                              {si.experience}
                            </p>
                          )}
                        </div>
                      )}

                      {si.highlights.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {si.highlights.map((highlight, idx) => (
                            <div
                              key={`${highlight}-${idx}`}
                              className={`flex items-start gap-3 px-4 py-3 ${borderWidthClass} ${radiusClass}`}
                              style={{
                                borderColor: tokens.borderPrimary,
                                backgroundColor: tokens.bgPrimary,
                              }}
                            >
                              <span
                                className="font-mono text-[11px] font-bold tabular-nums shrink-0 mt-0.5"
                                style={{color: tokens.accent}}
                              >
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span
                                className="font-body text-sm leading-snug"
                                style={{color: tokens.textPrimary}}
                              >
                                {highlight}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <div className="lg:col-span-4 flex flex-col gap-4">
                  <span
                    className="font-mono text-xs font-bold uppercase tracking-widest"
                    style={{color: tokens.accent}}
                  >
                    {project.sonicKicker}
                  </span>
                  <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-tight leading-tight">
                    {project.sonicTitle}
                  </h2>
                  <p className="font-mono text-xs uppercase tracking-widest pt-2" style={{color: tokens.textMuted}}>
                    {project.sonicCardLabel}
                  </p>
                </div>

                <div
                  className={`lg:col-span-8 ${
                    project.sonicLayout === 'GRID_2X2'
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
                      : 'flex flex-col gap-4'
                  }`}
                >
                  {project.sonicPillars.map((pillar) => (
                    <div
                      key={pillar.sortOrder}
                      className={`${borderWidthClass} ${radiusClass} p-6 flex flex-col gap-3`}
                      style={{
                        borderColor: tokens.borderPrimary,
                        backgroundColor: tokens.bgPrimary,
                      }}
                    >
                      <div className="flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-widest">
                        <span style={{color: tokens.accent}}>{pillar.indexLabel}</span>
                        <span style={{color: tokens.textMuted}}>{pillar.title}</span>
                      </div>
                      <p className="font-display text-xl md:text-2xl font-bold uppercase tracking-tight">
                        {pillar.value ?? 'A DEFINIR'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 5. Lançamentos & Catálogo */}
        <section
          id="lancamentos"
          className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{backgroundColor: catalogBg, borderColor: catalogBorder, color: catalogInk}}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24 flex flex-col gap-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b" style={{borderColor: catalogBorder}}>
              <div className="flex flex-col gap-3">
                <span className="font-mono text-xs font-bold uppercase tracking-widest" style={{color: tokens.accent}}>
                  Discografia & Catálogo
                </span>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-extrabold uppercase tracking-tight">
                  Lançamentos
                </h2>
              </div>
              {project.catalogDescription && (
                <p className="font-body text-sm md:text-base max-w-md text-pretty" style={{color: catalogMuted}}>
                  {project.catalogDescription}
                </p>
              )}
            </div>

            {/* Destaque */}
            <div
              className={`${borderWidthClass} ${radiusClass} p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center`}
              style={{borderColor: catalogBorder, backgroundColor: catalogSurface}}
            >
              <div
                className={`lg:col-span-4 aspect-square ${borderWidthClass} ${radiusClass} overflow-hidden flex flex-col items-center justify-center gap-3 text-center`}
                style={{borderColor: catalogBorder, backgroundColor: catalogBg}}
              >
                {currentSafeCoverUrl ? (
                  <img
                    src={currentSafeCoverUrl}
                    alt={
                      currentPlayerTitle
                        ? `Capa de ${currentPlayerTitle}`
                        : project.featuredRelease?.title ?? 'Capa do lançamento'
                    }
                    className="w-full h-full object-cover"
                    onError={() => setFailedFeaturedCoverUrl(currentRawCoverUrl)}
                  />
                ) : (
                  <div className="p-6 flex flex-col items-center justify-center gap-3">
                    <Disc3 className="w-12 h-12 opacity-40" strokeWidth={1.5} />
                    <span className="font-mono text-[11px] uppercase tracking-widest" style={{color: catalogMuted}}>
                      {currentPlayerTitle ?? project.featuredRelease?.title ?? 'Capa do lançamento'}
                    </span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-8 flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-widest">
                  <span
                    className={`px-3 py-1 font-bold ${pillRadiusClass}`}
                    style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                  >
                    {isPlayerPlaying ? 'Tocando agora' : 'Destaque'}
                  </span>
                  <span style={{color: catalogMuted}}>
                    TIPO: {project.featuredRelease?.releaseType ?? 'A DEFINIR'}
                  </span>
                </div>

                <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight">
                  {currentPlayerTitle ?? project.featuredRelease?.title ?? 'TÍTULO DO LANÇAMENTO'}
                </h3>

                <AudioPreviewPlayer
                  src={currentPlayerSrc}
                  title={currentPlayerTitle}
                  versionLabel={currentPlayerVersion}
                  coverUrl={currentRawCoverUrl}
                  fallbackDurationSeconds={activeTrack?.durationSeconds ?? null}
                  downloadUrl={currentDownloadUrl}
                  queuePositionLabel={queuePositionLabel}
                  canPrev={prevPlayableIndex >= 0}
                  canNext={nextPlayableIndex >= 0}
                  playbackCommand={playbackCommand}
                  accent={tokens.accent}
                  accentInk={tokens.accentInk}
                  borderColor={catalogBorder}
                  mutedColor={catalogMuted}
                  textColor={catalogInk}
                  roundedClass={radiusClass}
                  onPrev={handlePrevTrack}
                  onNext={handleNextTrack}
                  onPlayingChange={setIsPlayerPlaying}
                  onUnavailable={() =>
                    notify('O preview de áudio deste lançamento ainda não foi publicado no catálogo.')
                  }
                />
              </div>
            </div>

            {/* Tabela de faixas */}
            <div className={`${borderWidthClass} ${radiusClass} overflow-hidden`} style={{borderColor: catalogBorder}}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr
                      className="border-b font-mono text-[11px] uppercase tracking-widest"
                      style={{borderColor: catalogBorder, backgroundColor: catalogSurface, color: catalogMuted}}
                    >
                      <th className="py-4 px-5 w-24">#</th>
                      <th className="py-4 px-5">Faixa</th>
                      <th className="py-4 px-5">Versão</th>
                      <th className="py-4 px-5">Duração</th>
                      <th className="py-4 px-5 text-right">Acesso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {project.tracks.map((track, idx) => {
                      const isActive = activeTrackIndex === idx;
                      const isTrackPlaying = isActive && isPlayerPlaying;
                      const hasAudio = Boolean(track.previewAudioUrl);
                      const rowCoverUrl =
                        track.coverUrl && failedTrackCoverIds[track.id] !== track.coverUrl
                          ? track.coverUrl
                          : null;

                      return (
                        <tr
                          key={`${track.id}:${track.recordingId ?? idx}`}
                          onClick={() => handleSelectTrack(idx)}
                          className="border-b last:border-b-0 text-sm transition-colors cursor-pointer"
                          style={{
                            borderColor: catalogBorder,
                            backgroundColor: isActive ? catalogSurface : undefined,
                          }}
                        >
                          <td className="py-4 px-5 font-mono text-xs tabular-nums">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleTrack(idx);
                                }}
                                className={`w-8 h-8 flex items-center justify-center shrink-0 border transition-opacity ${
                                  hasAudio ? 'hover:opacity-90 cursor-pointer' : 'opacity-40 cursor-not-allowed'
                                } ${radiusClass}`}
                                style={
                                  isActive && hasAudio
                                    ? {
                                        backgroundColor: tokens.accent,
                                        borderColor: tokens.accent,
                                        color: tokens.accentInk,
                                      }
                                    : {
                                        borderColor: catalogBorder,
                                        color: catalogInk,
                                      }
                                }
                                aria-label={
                                  isTrackPlaying
                                    ? `Pausar ${track.title}`
                                    : `Reproduzir ${track.title}`
                                }
                                title={
                                  !hasAudio
                                    ? 'Áudio não disponível'
                                    : isTrackPlaying
                                      ? 'Pausar'
                                      : 'Reproduzir'
                                }
                              >
                                {isTrackPlaying ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 ml-0.5" />
                                )}
                              </button>
                              <span style={{color: isActive ? tokens.accent : catalogMuted}}>
                                {String(track.sortOrder).padStart(2, '0')}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-9 h-9 shrink-0 overflow-hidden border flex items-center justify-center ${radiusClass}`}
                                style={{borderColor: catalogBorder, backgroundColor: catalogBg}}
                              >
                                {rowCoverUrl ? (
                                  <img
                                    src={rowCoverUrl}
                                    alt={`Capa de ${track.title}`}
                                    className="w-full h-full object-cover"
                                    onError={() =>
                                      setFailedTrackCoverIds((prev) => ({
                                        ...prev,
                                        [track.id]: track.coverUrl ?? '',
                                      }))
                                    }
                                  />
                                ) : (
                                  <Disc3 className="w-4 h-4 opacity-40" style={{color: catalogMuted}} />
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectTrack(idx);
                                }}
                                className="font-display font-bold uppercase tracking-tight truncate text-left cursor-pointer hover:opacity-85 transition-opacity"
                                style={{color: isActive ? tokens.accent : catalogInk}}
                              >
                                {track.title}
                              </button>
                            </div>
                          </td>
                          <td className="py-4 px-5 font-mono text-xs uppercase" style={{color: catalogMuted}}>
                            {track.versionLabel ?? 'A DEFINIR'}
                          </td>
                          <td className="py-4 px-5 font-mono text-xs tabular-nums" style={{color: catalogMuted}}>
                            {formatDuration(track.durationSeconds)}
                          </td>
                          <td className="py-4 px-5 text-right">
                            {track.downloadPolicy === 'PUBLIC' && track.publicDownloadUrl ? (
                              <a
                                href={track.publicDownloadUrl}
                                download
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider hover:opacity-80 transition-opacity"
                                style={{color: tokens.accent}}
                                title={`Baixar ${track.title}`}
                              >
                                <Download className="w-3.5 h-3.5" />
                                Baixar MP3
                              </a>
                            ) : track.downloadPolicy === 'PUBLIC' ? (
                              <span
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider"
                                style={{color: catalogMuted}}
                              >
                                <Download className="w-3.5 h-3.5" />
                                Público
                              </span>
                            ) : track.downloadPolicy === 'DJ_NETWORK' ? (
                              <span
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider"
                                style={{color: catalogMuted}}
                              >
                                <Lock className="w-3.5 h-3.5" />
                                DJ Network
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider"
                                style={{color: catalogMuted}}
                              >
                                <Music2 className="w-3.5 h-3.5" />
                                Streaming
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Streaming & Downloads */}
        <section
          id="musica"
          className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{backgroundColor: tokens.bgPrimary, borderColor: tokens.borderPrimary, color: tokens.textPrimary}}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24 flex flex-col gap-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="flex flex-col gap-3 min-w-0">
                <span className="font-mono text-xs font-bold uppercase tracking-widest" style={{color: tokens.accent}}>
                  Distribuição Digital
                </span>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-extrabold uppercase tracking-tight">
                  Onde Ouvir
                </h2>
                {activeTrack ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 min-w-0">
                    <span className="font-display text-base sm:text-lg font-bold uppercase tracking-tight truncate">
                      {activeTrack.title}
                      {activeTrack.versionLabel ? ` (${activeTrack.versionLabel})` : ''}
                    </span>
                    <span className="font-mono text-xs uppercase tracking-widest" style={{color: tokens.textMuted}}>
                      {project.name}
                    </span>
                    <span
                      className="font-mono text-[10px] uppercase tracking-widest"
                      style={{color: isPlayerPlaying ? tokens.accent : tokens.textMuted}}
                    >
                      · {isPlayerPlaying ? 'Tocando agora' : 'Selecionada'}
                    </span>
                  </div>
                ) : (
                  <p className="font-mono text-xs uppercase tracking-widest pt-1" style={{color: tokens.textMuted}}>
                    {project.name}
                  </p>
                )}
              </div>

              {activeSmartlinkUrl && (
                <a
                  href={activeSmartlinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-widest shrink-0 ${pillRadiusClass}`}
                  style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                >
                  {project.smartlinkLabel ?? 'Smartlink Oficial'}
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>

            {!activeTrack ? (
              <div
                className={`${borderWidthClass} ${radiusClass} p-6 font-mono text-xs uppercase tracking-widest`}
                style={{borderColor: tokens.borderPrimary, color: tokens.textMuted}}
              >
                Selecione uma música para encontrar onde ouvir.
              </div>
            ) : activeTrackPlatformLinks.length === 0 ? (
              <div
                className={`${borderWidthClass} ${radiusClass} p-6 font-mono text-xs uppercase tracking-widest`}
                style={{borderColor: tokens.borderPrimary, color: tokens.textMuted}}
              >
                Links de streaming ainda não disponíveis.
              </div>
            ) : (
              <div
                key={`${activeTrack.id}:${activeTrack.recordingId ?? ''}:${activeTrack.releaseId ?? ''}`}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {activeTrackPlatformLinks.map((link) => (
                  <a
                    key={link.platformSlug}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${borderWidthClass} ${radiusClass} p-5 flex items-center justify-between gap-4 transition-opacity hover:opacity-85`}
                    style={{borderColor: tokens.borderStrong, backgroundColor: tokens.bgElevated}}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Radio className="w-4 h-4 shrink-0" style={{color: tokens.accent}} />
                      <span className="font-display font-bold uppercase tracking-tight truncate">
                        {link.platformName}
                      </span>
                    </div>
                    <ArrowUpRight className="w-4 h-4 shrink-0" style={{color: tokens.accent}} />
                  </a>
                ))}
              </div>
            )}

            {/* Cards Público vs DJ Network */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div
                className={`${borderWidthClass} ${radiusClass} p-7 flex flex-col gap-4`}
                style={{borderColor: tokens.borderPrimary, backgroundColor: tokens.bgElevated}}
              >
                <div className="flex items-center gap-3">
                  <Download className="w-5 h-5" style={{color: tokens.accent}} />
                  <h3 className="font-display text-xl font-bold uppercase tracking-tight">
                    Downloads Públicos
                  </h3>
                </div>
                <p className="font-body text-sm leading-relaxed" style={{color: tokens.textMuted}}>
                  {project.downloadPublicDesc ??
                    'Materiais liberados diretamente ao público serão exibidos nesta área quando publicados.'}
                </p>
              </div>

              <div
                className={`${borderWidthClass} ${radiusClass} p-7 flex flex-col gap-4`}
                style={{borderColor: tokens.borderStrong, backgroundColor: tokens.bgSecondary}}
              >
                <div className="flex items-center gap-3">
                  <Lock className="w-5 h-5" style={{color: tokens.accent}} />
                  <h3 className="font-display text-xl font-bold uppercase tracking-tight">
                    Download: Quando Autorizado
                  </h3>
                </div>
                <p className="font-body text-sm leading-relaxed" style={{color: tokens.textMuted}}>
                  {project.downloadRestrictedDesc ??
                    'Stems, instrumentais e versões promocionais são exclusivos para membros aprovados da DJ Network.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Próximos Lançamentos (condicional) */}
        {project.showUpcomingSection && (
          <section
            className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
            style={{
              backgroundColor: tokens.bgElevated,
              borderColor: tokens.borderPrimary,
              color: tokens.textPrimary,
            }}
          >
            <div className="max-w-7xl mx-auto px-6 md:px-8 py-14 md:py-20 flex flex-col gap-8">
              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5" style={{color: tokens.accent}} />
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight">
                  Próximos Lançamentos
                </h2>
              </div>

              {project.upcomingReleases.length === 0 ? (
                <div
                  className={`${borderWidthClass} ${radiusClass} p-8 font-mono text-xs uppercase tracking-widest`}
                  style={{borderColor: tokens.borderPrimary, color: tokens.textMuted}}
                >
                  Oculto quando não configurado — novos agendamentos serão publicados aqui.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {project.upcomingReleases.map((up) => (
                    <div
                      key={up.id}
                      className={`${borderWidthClass} ${radiusClass} p-6 flex flex-col gap-3`}
                      style={{borderColor: tokens.borderPrimary, backgroundColor: tokens.bgPrimary}}
                    >
                      <span className="font-mono text-[11px] uppercase tracking-widest" style={{color: tokens.accent}}>
                        {up.status}
                      </span>
                      <h3 className="font-display text-xl font-bold uppercase">{up.title}</h3>
                      <span className="font-mono text-xs" style={{color: tokens.textMuted}}>
                        {up.releaseDate ?? 'Data a definir'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* 8. Entrada discreta DJ Network (preservada dos designs Stitch — sem formulário embutido) */}
        <section
          id="contato"
          className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{backgroundColor: djBg, borderColor: djBorder, color: djInk}}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-14 md:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 flex flex-col gap-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5" style={{color: tokens.accent}} />
                  <span
                    className="font-mono text-xs font-bold uppercase tracking-widest"
                    style={{color: tokens.accent}}
                  >
                    DJ Network
                  </span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight">
                  Acesso restrito para DJs, curadores e imprensa
                </h2>
                <p className="font-body text-sm md:text-base max-w-2xl leading-relaxed" style={{color: djMuted}}>
                  {project.djNetworkDescription ??
                    'Solicite credenciamento para análise administrativa. Contas são ativadas apenas mediante convite aprovado.'}
                </p>
              </div>

              <div className="lg:col-span-4 flex lg:justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('/dj-network')}
                  className={`inline-flex items-center gap-2 px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-widest cursor-pointer transition-opacity hover:opacity-90 ${pillRadiusClass}`}
                  style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                >
                  Solicitar acesso DJ
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer com acesso interno discreto */}
      <footer style={{backgroundColor: tokens.bgPrimary, color: tokens.textMuted}}>
        <div className="max-w-7xl mx-auto px-6 md:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest hover:opacity-100 opacity-80 transition-opacity cursor-pointer"
            style={{color: tokens.textPrimary}}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao coletivo
          </button>
          <div className="flex flex-wrap items-center gap-5">
            <span className="font-mono text-xs uppercase tracking-widest">
              {project.name} · ALEX FABIANO LONGO Music Collective
            </span>
            <a
              href="/config"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/config');
              }}
              className="font-mono text-[11px] uppercase tracking-widest opacity-60 hover:opacity-100 transition-opacity"
              style={{color: tokens.textMuted}}
            >
              Área administrativa
            </a>
          </div>
        </div>
      </footer>

      <ToastNotice message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
