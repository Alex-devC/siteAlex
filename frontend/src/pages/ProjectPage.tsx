import {useState} from 'react';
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
  PublicProjectDetailDTO,
  StreamingPlatform,
} from '../types/api';

interface ProjectPageProps {
  project: PublicProjectDetailDTO;
  onNavigate: (path: string) => void;
}

const PLATFORM_LABELS: Record<StreamingPlatform, string> = {
  SPOTIFY: 'Spotify',
  APPLE_MUSIC: 'Apple Music',
  YOUTUBE_MUSIC: 'YouTube Music',
  AMAZON_MUSIC: 'Amazon Music',
  DEEZER: 'Deezer',
  TIDAL: 'Tidal',
};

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
          className={`border-b ${borderWeight === 'BOLD' ? 'border-b-2' : ''}`}
          style={{
            backgroundColor: sonicBg,
            borderColor: tokens.borderPrimary,
            color: tokens.textPrimary,
          }}
        >
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24">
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
                className={`lg:col-span-4 aspect-square ${borderWidthClass} ${radiusClass} flex flex-col items-center justify-center gap-3 p-6 text-center`}
                style={{borderColor: catalogBorder, backgroundColor: catalogBg}}
              >
                <Disc3 className="w-12 h-12 opacity-40" strokeWidth={1.5} />
                <span className="font-mono text-[11px] uppercase tracking-widest" style={{color: catalogMuted}}>
                  {project.featuredRelease ? project.featuredRelease.title : 'Capa do lançamento'}
                </span>
              </div>

              <div className="lg:col-span-8 flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-widest">
                  <span
                    className={`px-3 py-1 font-bold ${pillRadiusClass}`}
                    style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                  >
                    Destaque
                  </span>
                  <span style={{color: catalogMuted}}>
                    TIPO: {project.featuredRelease?.releaseType ?? 'A DEFINIR'}
                  </span>
                </div>

                <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight">
                  {project.featuredRelease?.title ?? 'TÍTULO DO LANÇAMENTO'}
                </h3>

                <AudioPreviewPlayer
                  src={project.featuredRelease?.previewAudioUrl ?? null}
                  accent={tokens.accent}
                  accentInk={tokens.accentInk}
                  borderColor={catalogBorder}
                  mutedColor={catalogMuted}
                  textColor={catalogInk}
                  roundedClass={radiusClass}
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
                      <th className="py-4 px-5 w-16">#</th>
                      <th className="py-4 px-5">Faixa</th>
                      <th className="py-4 px-5">Versão</th>
                      <th className="py-4 px-5">Duração</th>
                      <th className="py-4 px-5 text-right">Acesso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {project.tracks.map((track) => (
                      <tr
                        key={track.id}
                        className="border-b last:border-b-0 text-sm"
                        style={{borderColor: catalogBorder}}
                      >
                        <td className="py-4 px-5 font-mono text-xs tabular-nums" style={{color: catalogMuted}}>
                          {String(track.sortOrder).padStart(2, '0')}
                        </td>
                        <td className="py-4 px-5 font-display font-bold uppercase tracking-tight">
                          {track.title}
                        </td>
                        <td className="py-4 px-5 font-mono text-xs uppercase" style={{color: catalogMuted}}>
                          {track.versionLabel ?? 'A DEFINIR'}
                        </td>
                        <td className="py-4 px-5 font-mono text-xs tabular-nums" style={{color: catalogMuted}}>
                          {formatDuration(track.durationSeconds)}
                        </td>
                        <td className="py-4 px-5 text-right">
                          {track.downloadPolicy === 'PUBLIC' ? (
                            <span
                              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider"
                              style={{color: tokens.accent}}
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
                    ))}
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
              <div className="flex flex-col gap-3">
                <span className="font-mono text-xs font-bold uppercase tracking-widest" style={{color: tokens.accent}}>
                  Distribuição Digital
                </span>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-extrabold uppercase tracking-tight">
                  Onde Ouvir
                </h2>
              </div>

              {project.smartlinkUrl ? (
                <a
                  href={project.smartlinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-5 py-3 font-mono text-xs font-bold uppercase tracking-widest ${pillRadiusClass}`}
                  style={{backgroundColor: tokens.accent, color: tokens.accentInk}}
                >
                  {project.smartlinkLabel ?? 'Smartlink Oficial'}
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => notify('O Smartlink oficial deste projeto ainda não foi configurado.')}
                  className={`inline-flex items-center gap-2 px-5 py-3 font-mono text-xs uppercase tracking-widest cursor-pointer ${borderWidthClass} ${pillRadiusClass}`}
                  style={{borderColor: tokens.borderPrimary, color: tokens.textMuted}}
                >
                  {project.smartlinkLabel ?? 'Smartlink não configurado'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {project.streamingLinks.map((link) => {
                const label = PLATFORM_LABELS[link.platform];
                const isReady = Boolean(link.url && link.isActive);
                return isReady ? (
                  <a
                    key={link.platform}
                    href={link.url ?? '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${borderWidthClass} ${radiusClass} p-5 flex items-center justify-between gap-4 transition-opacity hover:opacity-85`}
                    style={{borderColor: tokens.borderStrong, backgroundColor: tokens.bgElevated}}
                  >
                    <div className="flex items-center gap-3">
                      <Radio className="w-4 h-4" style={{color: tokens.accent}} />
                      <span className="font-display font-bold uppercase tracking-tight">{label}</span>
                    </div>
                    <ArrowUpRight className="w-4 h-4" style={{color: tokens.accent}} />
                  </a>
                ) : (
                  <button
                    key={link.platform}
                    type="button"
                    onClick={() => notify(`Link de ${label} ainda não configurado para ${project.name}.`)}
                    className={`${borderWidthClass} ${radiusClass} p-5 flex items-center justify-between gap-4 text-left cursor-pointer opacity-75 hover:opacity-100 transition-opacity`}
                    style={{borderColor: tokens.borderPrimary, backgroundColor: tokens.bgSecondary}}
                  >
                    <div className="flex flex-col gap-1">
                      <span className="font-display font-bold uppercase tracking-tight">{label}</span>
                      <span className="font-mono text-[10px] uppercase tracking-widest" style={{color: tokens.textMuted}}>
                        Não configurado
                      </span>
                    </div>
                    <Radio className="w-4 h-4" style={{color: tokens.textMuted}} />
                  </button>
                );
              })}
            </div>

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
