import {useState} from 'react';
import {ArrowDown, ArrowRight, ArrowUpRight, Menu, X} from 'lucide-react';
import {ResilientMedia} from '../components/ResilientMedia';
import type {PublicAssetDTO, PublicCollectiveDTO, PublicProjectCardDTO} from '../types/api';

interface HomePageProps {
  data: PublicCollectiveDTO;
  onNavigate: (path: string) => void;
}

function getAsset(assets: PublicAssetDTO[], slot: string): PublicAssetDTO | undefined {
  return assets.find((a) => a.slot === slot);
}

function ProjectCard({
  project,
  onNavigate,
}: {
  project: PublicProjectCardDTO;
  onNavigate: (path: string) => void;
}) {
  const cover = getAsset(project.assets, 'CARD_COVER') ?? getAsset(project.assets, 'CARD_BG');
  const logo = getAsset(project.assets, 'CARD_LOGO');
  const openProject = () => onNavigate(`/${project.slug}`);

  if (project.homeCardVariant === 'FULL_SPLIT_DARK') {
    return (
      <article
        className="lg:col-span-12 group border border-paper-border overflow-hidden cursor-pointer transition-transform duration-300 hover:-translate-y-0.5"
        style={{backgroundColor: project.cardBgColor}}
        onClick={openProject}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
          <div className="lg:col-span-6 p-8 md:p-12 lg:p-14 flex flex-col justify-between gap-8 text-endyx-ink">
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between gap-4 border-b border-endyx-border pb-4">
                <span className="font-mono text-xs tracking-widest uppercase text-endyx-muted">
                  {project.projectCode}
                </span>
                <span
                  className="font-mono text-xs uppercase tracking-widest"
                  style={{color: project.accentColor}}
                >
                  {project.musicalStylesSummary ?? 'IDENTIDADE PRÓPRIA'}
                </span>
              </div>

              {logo ? (
                <div className="h-14 md:h-16 flex items-center">
                  <ResilientMedia
                    src={logo.url}
                    alt={logo.altText}
                    className="max-h-full w-auto object-contain object-left"
                    fallbackBg={project.cardBgColor}
                    fallbackTextColor="#f8f8fa"
                    fallbackLabel={project.name}
                  />
                </div>
              ) : (
                <h3 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight">
                  {project.name}
                </h3>
              )}

              <p className="font-body text-base md:text-lg text-endyx-muted leading-relaxed max-w-xl text-pretty">
                {project.cardDescription}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-endyx-border">
              <span className="font-mono text-xs uppercase tracking-widest text-endyx-muted">
                {project.languagesSummary ?? 'A DEFINIR'}
              </span>
              <span
                className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest px-5 py-3 text-white transition-transform group-hover:translate-x-1"
                style={{backgroundColor: project.accentColor}}
              >
                EXPLORAR PROJETO
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[280px] overflow-hidden border-t lg:border-t-0 lg:border-l border-endyx-border">
            <ResilientMedia
              src={cover?.url}
              alt={cover?.altText ?? project.name}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              fallbackBg="#111214"
              fallbackTextColor="#b4b6be"
              fallbackLabel={project.name}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
            {(cover?.captionLeft || cover?.captionRight) && (
              <div className="absolute bottom-4 left-6 right-6 flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-white/85">
                <span>{cover?.captionLeft}</span>
                <span>{cover?.captionRight}</span>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  }

  if (project.homeCardVariant === 'POSTER_VERTICAL') {
    return (
      <article
        className="lg:col-span-5 group border border-paper-border overflow-hidden flex flex-col justify-between cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 bg-orvixi-card-bg text-orvixi-card-ink"
        onClick={openProject}
      >
        <div className="relative aspect-[4/3] overflow-hidden border-b border-orvixi-forest-border">
          <ResilientMedia
            src={cover?.url}
            alt={cover?.altText ?? project.name}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            fallbackBg="#0c291b"
            fallbackTextColor="#c8d3cb"
            fallbackLabel={project.name}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-orvixi-card-bg/90 via-orvixi-card-bg/20 to-transparent pointer-events-none" />
          <div className="absolute top-4 left-5 right-5 flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-orvixi-card-ink">
            <span className="bg-orvixi-card-bg/85 px-2.5 py-1 border border-orvixi-forest-border">
              {project.projectCode}
            </span>
            {project.languagesSummary && (
              <span className="bg-orvixi-card-bg/85 px-2.5 py-1 text-orvixi-card-gold border border-orvixi-forest-border">
                {project.languagesSummary}
              </span>
            )}
          </div>
        </div>

        <div className="p-8 flex-1 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            {logo ? (
              <div className="h-12 px-3 py-1.5 bg-orvixi-sand-light border border-orvixi-sand-border inline-flex items-center self-start">
                <ResilientMedia
                  src={logo.url}
                  alt={logo.altText}
                  className="max-h-full w-auto object-contain object-left"
                  fallbackBg="#f6efe0"
                  fallbackTextColor="#0b2418"
                  fallbackLabel={project.name}
                />
              </div>
            ) : (
              <h3 className="font-display text-3xl font-extrabold uppercase tracking-tight">
                {project.name}
              </h3>
            )}

            <p className="font-body text-sm md:text-base text-orvixi-card-muted leading-relaxed text-pretty">
              {project.cardDescription}
            </p>
          </div>

          <div className="pt-5 border-t border-orvixi-forest-border flex items-center justify-between gap-4">
            <span className="font-mono text-[11px] uppercase tracking-widest text-orvixi-card-gold">
              {project.musicalStylesSummary ?? 'IDENTIDADE PRÓPRIA'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-widest text-orvixi-card-ink group-hover:text-orvixi-card-gold transition-colors">
              ACESSAR
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </div>
        </div>
      </article>
    );
  }

  if (project.homeCardVariant === 'PLAYFUL_WIDE') {
    const isProvisional = cover?.isProvisional === true;
    return (
      <article
        className="lg:col-span-7 group border-2 border-luninho-card-ink rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 bg-luninho-card-bg text-luninho-card-ink shadow-[6px_6px_0px_#18202c]"
        onClick={openProject}
      >
        <div className="p-8 md:p-10 flex-1 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-luninho-card-sun text-luninho-card-ink border border-luninho-card-ink">
                {project.projectCode}
              </span>
              {isProvisional && (
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-luninho-card-coral text-white border border-luninho-card-ink">
                  Logo temporário
                </span>
              )}
            </div>

            <h3 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-tight leading-tight text-luninho-card-ink">
              {project.name}
            </h3>

            <p className="font-body text-base text-luninho-card-muted leading-relaxed text-pretty">
              {project.cardDescription}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest px-5 py-3 rounded-full bg-luninho-card-sky text-white border-2 border-luninho-card-ink transition-transform group-hover:translate-x-1">
                CONHECER UNIVERSO
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col items-center justify-center">
            <div className="w-full aspect-[16/10] rounded-2xl border-2 border-luninho-card-ink bg-luninho-card-bg overflow-hidden flex items-center justify-center">
              <ResilientMedia
                src={cover?.url}
                alt={cover?.altText ?? project.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                fallbackBg="#fff8e2"
                fallbackTextColor="#18202c"
                fallbackLabel={project.name}
              />
            </div>
          </div>
        </div>

        <div className="px-8 md:px-10 py-4 border-t-2 border-luninho-card-ink bg-luninho-card-sun/35 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] font-bold uppercase tracking-widest text-luninho-card-ink">
          <span>{project.musicalStylesSummary ?? 'INFANTIL & MELÓDICO'}</span>
          <span>{project.languagesSummary ?? 'A DEFINIR'}</span>
        </div>
      </article>
    );
  }

  // ZINE_SPREAD (GRITO 220)
  return (
    <article
      className="lg:col-span-12 group border-2 border-grito-card-bg overflow-hidden cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 bg-grito-card-bg text-grito-card-paper"
      onClick={openProject}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[380px]">
        <div className="lg:col-span-6 relative min-h-[260px] overflow-hidden border-b-2 lg:border-b-0 lg:border-r-2 border-grito-card-red">
          <ResilientMedia
            src={cover?.url}
            alt={cover?.altText ?? project.name}
            className="w-full h-full object-cover grayscale contrast-125 transition-all duration-700 group-hover:grayscale-0 group-hover:scale-105"
            fallbackBg="#151313"
            fallbackTextColor="#c9c1b2"
            fallbackLabel={project.name}
          />
          <div className="absolute inset-0 bg-gradient-to-tr from-grito-card-bg/85 via-grito-card-bg/25 to-transparent pointer-events-none" />
          <div className="absolute top-5 left-5">
            <span className="inline-block -rotate-1 font-mono text-xs font-bold uppercase tracking-widest px-3 py-1.5 bg-grito-card-red text-white border border-grito-card-paper">
              {project.projectCode}
            </span>
          </div>
        </div>

        <div className="lg:col-span-6 p-8 md:p-12 lg:p-14 flex flex-col justify-between gap-8">
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4 border-b border-grito-concrete-border pb-4">
              <span className="font-mono text-xs uppercase tracking-widest text-grito-card-muted">
                {project.musicalStylesSummary ?? 'ROCK / PUNK / ENERGIA CRUA'}
              </span>
              <span className="font-mono text-xs uppercase tracking-widest text-grito-card-red">
                {project.languagesSummary ?? 'A DEFINIR'}
              </span>
            </div>

            {logo ? (
              <div className="h-14 md:h-16 flex items-center">
                <ResilientMedia
                  src={logo.url}
                  alt={logo.altText}
                  className="max-h-full w-auto object-contain object-left"
                  fallbackBg="#151313"
                  fallbackTextColor="#efe8d8"
                  fallbackLabel={project.name}
                />
              </div>
            ) : (
              <h3 className="font-display text-4xl md:text-5xl font-extrabold uppercase tracking-tight">
                {project.name}
              </h3>
            )}

            <p className="font-body text-base md:text-lg text-grito-card-muted leading-relaxed max-w-xl text-pretty">
              {project.cardDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-grito-concrete-border">
            <span className="font-mono text-xs uppercase tracking-widest text-grito-card-muted">
              ZINE EDITION
            </span>
            <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest px-5 py-3 bg-grito-card-paper text-grito-card-bg border-2 border-grito-card-red transition-colors group-hover:bg-grito-card-red group-hover:text-white">
              ABRIR PÁGINA
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function HomePage({data, onNavigate}: HomePageProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleAnchor = (id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({behavior: 'smooth'});
  };

  return (
    <div id="inicio" className="min-h-screen flex flex-col bg-graphite text-light-ink font-body">
      {/* Header público — ZERO links administrativos */}
      <header className="sticky top-0 z-40 border-b border-graphite-border bg-graphite/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 md:px-8 h-20 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleAnchor('inicio')}
            className="flex items-center gap-3 text-left cursor-pointer group shrink-0"
          >
            <span className="font-display text-sm sm:text-base md:text-lg font-extrabold tracking-tight uppercase whitespace-nowrap text-light-ink">
              {data.brandName}
            </span>
            <span className="hidden sm:inline-block font-mono text-[10px] tracking-widest uppercase px-2 py-0.5 border border-graphite-border text-light-ink-muted">
              {data.subtitle}
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-8">
            <button
              type="button"
              onClick={() => handleAnchor('inicio')}
              className="font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink transition-colors cursor-pointer"
            >
              Início
            </button>
            <button
              type="button"
              onClick={() => handleAnchor('projetos')}
              className="font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink transition-colors cursor-pointer"
            >
              Projetos
            </button>
            <button
              type="button"
              onClick={() => handleAnchor('sobre')}
              className="font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink transition-colors cursor-pointer"
            >
              Sobre
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="md:hidden p-2 border border-graphite-border text-light-ink cursor-pointer"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {menuOpen && (
          <nav className="md:hidden border-t border-graphite-border bg-graphite px-6 py-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => handleAnchor('inicio')}
              className="font-mono text-xs uppercase tracking-widest text-left py-2 text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Início
            </button>
            <button
              type="button"
              onClick={() => handleAnchor('projetos')}
              className="font-mono text-xs uppercase tracking-widest text-left py-2 text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Projetos
            </button>
            <button
              type="button"
              onClick={() => handleAnchor('sobre')}
              className="font-mono text-xs uppercase tracking-widest text-left py-2 text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Sobre
            </button>
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section className="border-b border-graphite-border bg-graphite">
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-14 md:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 flex flex-col gap-7">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-px bg-signal" />
                  <span className="font-mono text-xs uppercase tracking-widest text-signal">
                    {data.heroKicker}
                  </span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold uppercase tracking-tight leading-[1.05] text-balance">
                  {data.heroTitle}
                </h1>

                <p className="font-body text-base md:text-lg text-light-ink-muted leading-relaxed max-w-2xl text-pretty">
                  {data.heroDescription}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => handleAnchor('projetos')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    Conhecer projetos
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAnchor('sobre')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 border border-graphite-border text-light-ink font-mono text-xs uppercase tracking-widest cursor-pointer hover:border-light-ink transition-colors"
                  >
                    Sobre o coletivo
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="border border-graphite-border bg-graphite-elevated p-3">
                  <div className="aspect-[4/5] overflow-hidden border border-graphite-border">
                    <ResilientMedia
                      src={data.heroImage?.url}
                      alt={data.heroImage?.altText ?? data.brandName}
                      className="w-full h-full object-cover"
                      fallbackBg="#1b1d21"
                      fallbackTextColor="#b8bcc4"
                      fallbackLabel={data.brandName}
                    />
                  </div>
                  <div className="pt-3 flex items-center justify-between font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                    <span>{data.heroBadgeLeft ?? `${String(data.projects.length).padStart(2, '0')} UNIVERSOS`}</span>
                    <span className="text-light-ink">{data.heroBadgeRight ?? data.subtitle}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Seção Projetos — Alto contraste em papel claro */}
        <section id="projetos" className="bg-paper text-ink border-b border-paper-border">
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 mb-12 border-b border-paper-border">
              <div className="flex flex-col gap-3">
                <span className="font-mono text-xs uppercase tracking-widest text-signal">
                  Catálogo de Universos
                </span>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-extrabold uppercase tracking-tight">
                  Projetos do Coletivo
                </h2>
              </div>
              <p className="font-body text-sm md:text-base text-ink-muted max-w-md text-pretty">
                Cada projeto possui identidade visual, conceito sonoro e catálogo independentes,
                reunidos sob a mesma direção criativa.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {data.projects.map((project) => (
                <ProjectCard key={project.slug} project={project} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        </section>

        {/* Seção Sobre */}
        <section id="sobre" className="bg-graphite text-light-ink border-b border-graphite-border">
          <div className="max-w-7xl mx-auto px-6 md:px-8 py-16 md:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-5 flex flex-col gap-4">
                <span className="font-mono text-xs uppercase tracking-widest text-signal">
                  {data.aboutKicker}
                </span>
                <h2 className="font-display text-3xl md:text-4xl font-extrabold uppercase tracking-tight leading-tight text-balance">
                  {data.aboutTitle}
                </h2>
              </div>

              <div className="lg:col-span-7 flex flex-col gap-8">
                <p className="font-body text-base md:text-lg text-light-ink-muted leading-relaxed text-pretty">
                  {data.aboutDescription}
                </p>

                <div className="pt-6 border-t border-graphite-border flex flex-wrap items-center justify-between gap-4 font-mono text-xs uppercase tracking-widest text-light-ink-muted">
                  <span>{data.aboutTagLeft ?? 'PRODUÇÃO INDEPENDENTE'}</span>
                  <span className="text-light-ink">{data.aboutTagRight ?? data.brandName}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Rodapé minimalista com acesso interno discreto */}
      <footer className="bg-graphite text-light-ink">
        <div className="max-w-7xl mx-auto px-6 md:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <span className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            {data.brandName} / {data.subtitle}
          </span>
          <div className="flex flex-wrap items-center gap-5">
            <span className="font-mono text-xs text-light-ink-muted">{data.footerCopyright}</span>
            <a
              href="/config"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/config');
              }}
              className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted/70 hover:text-light-ink transition-colors"
            >
              Área administrativa
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
