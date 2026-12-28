import {useEffect, useState} from 'react';
import {
  ArrowRight,
  Disc3,
  FolderKanban,
  Globe,
  ListMusic,
  Lock,
  Plus,
  Rocket,
  Tags,
  Waves,
} from 'lucide-react';
import {
  fetchCatalogProjects,
  fetchCatalogPublications,
  fetchCatalogRecordings,
  fetchCatalogReleases,
  fetchCatalogTracks,
  fetchExternalPlatforms,
  fetchVersionTypes,
  formatApiErrorDetails,
} from '../../api/catalog';
import {AdminShell} from '../../components/admin/AdminShell';

interface DashboardStats {
  projects: number;
  primaryTracks: number;
  derivedTracks: number;
  recordings: number;
  releases: number;
  platforms: number;
  publications: number;
  versionTypes: number;
}

export function AdminDashboardPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [projects, tracks, recordings, releases, platforms, publications, versionTypes] =
          await Promise.all([
            fetchCatalogProjects(),
            fetchCatalogTracks(),
            fetchCatalogRecordings(),
            fetchCatalogReleases(),
            fetchExternalPlatforms(),
            fetchCatalogPublications(),
            fetchVersionTypes(),
          ]);

        if (!cancelled) {
          setStats({
            projects: projects.length,
            primaryTracks: tracks.filter((t) => t.trackType === 'PRIMARY').length,
            derivedTracks: tracks.filter((t) => t.trackType === 'DERIVED').length,
            recordings: recordings.length,
            releases: releases.length,
            platforms: platforms.length,
            publications: publications.length,
            versionTypes: versionTypes.length,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(formatApiErrorDetails(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const modules = [
    {
      title: 'Catálogo Musical',
      description: 'Gerenciar músicas principais, versões derivadas, busca por projeto, permissões e arquivamento.',
      path: '/config/catalogo',
      Icon: ListMusic,
      status: 'Ativo',
      highlight: true,
      metric: stats
        ? `${stats.primaryTracks} principal(is) · ${stats.derivedTracks} derivada(s)`
        : '—',
    },
    {
      title: 'Projetos',
      description: 'Projetos musicais carregados dinamicamente do backend para separação obrigatória do catálogo.',
      path: '/config/projetos',
      Icon: FolderKanban,
      status: 'Consulta ativa',
      highlight: false,
      metric: stats ? `${stats.projects} projeto(s)` : '—',
    },
    {
      title: 'Gravações e ISRC',
      description: 'Fonogramas independentes com análise de áudio, duração automática, extração de capa e ISRC opcional.',
      path: '/config/gravacoes',
      Icon: Disc3,
      status: 'Ativo',
      highlight: false,
      metric: stats ? `${stats.recordings} gravação(ões)` : '—',
    },
    {
      title: 'Lançamentos',
      description: 'Singles, EPs, álbuns e remix packs com capa oficial vinculados N:N às gravações do catálogo.',
      path: '/config/lancamentos',
      Icon: Waves,
      status: 'Ativo',
      highlight: false,
      metric: stats ? `${stats.releases} lançamento(s)` : '—',
    },
    {
      title: 'Plataformas e Publicações',
      description: 'Distribuição e links externos vinculados individualmente a cada música ou versão.',
      path: '/config/plataformas',
      Icon: Globe,
      status: 'Consulta ativa',
      highlight: false,
      metric: stats ? `${stats.platforms} plataforma(s) · ${stats.publications} link(s)` : '—',
    },
    {
      title: 'Tipos de Versão',
      description: 'Tabela extensível de tipos de versão (Radio Edit, Extended Mix, Festival Version e outros).',
      path: '/config/tipos-de-versao',
      Icon: Tags,
      status: 'Consulta ativa',
      highlight: false,
      metric: stats ? `${stats.versionTypes} tipo(s)` : '—',
    },
  ];

  return (
    <AdminShell
      currentPath={currentPath}
      title="Painel Administrativo"
      subtitle="Gestão do catálogo musical do coletivo com separação estrita por projeto e hierarquia entre músicas principais e versões derivadas."
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/config/catalogo/novo')}
            className="inline-flex items-center gap-2 px-3 py-2.5 border border-graphite-border text-light-ink-muted hover:text-light-ink hover:border-light-ink font-mono text-xs uppercase tracking-widest cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Cadastro avançado (somente faixa)
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/config/publicar')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Rocket className="w-4 h-4" />
            Cadastrar e publicar música
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="border border-amber-500/35 bg-amber-950/20 px-4 py-3 flex items-start gap-3">
          <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <p className="font-body text-xs sm:text-sm text-amber-100/90 leading-relaxed">
            A autenticação e o controle RBAC serão ativados na próxima etapa. As rotas de gestão em{' '}
            <code className="font-mono text-xs">/api/v1/catalog/*</code> permanecem bloqueadas
            automaticamente em produção (HTTP 403).
          </p>
        </div>

        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}

        {loading && (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted py-6">
            Carregando indicadores do catálogo...
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {modules.map((mod) => {
            const Icon = mod.Icon;
            return (
              <a
                key={mod.path}
                href={mod.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(mod.path);
                }}
                className={`group border p-6 flex flex-col justify-between gap-5 transition-colors ${
                  mod.highlight
                    ? 'border-signal/60 bg-graphite-elevated hover:border-signal'
                    : 'border-graphite-border bg-graphite-elevated hover:border-light-ink/40'
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <Icon
                      className={`w-5 h-5 ${mod.highlight ? 'text-signal' : 'text-light-ink-muted'}`}
                    />
                    <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted border border-graphite-border px-2 py-0.5">
                      {mod.status}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold uppercase tracking-tight text-light-ink">
                    {mod.title}
                  </h2>
                  <p className="font-body text-sm text-light-ink-muted leading-relaxed">
                    {mod.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-graphite-border flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-light-ink">{mod.metric}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-signal group-hover:translate-x-0.5 transition-transform">
                    Abrir
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </AdminShell>
  );
}
