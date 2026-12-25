import {useState, type ReactNode} from 'react';
import {
  ArrowLeft,
  Disc3,
  FolderKanban,
  Globe,
  LayoutDashboard,
  ListMusic,
  Menu,
  ShieldAlert,
  Tags,
  Waves,
  X,
} from 'lucide-react';

export interface AdminNavItem {
  key: string;
  label: string;
  path: string;
  Icon: typeof LayoutDashboard;
  active: boolean;
}

interface AdminShellProps {
  currentPath: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  onNavigate: (path: string) => void;
  children: ReactNode;
}

export function AdminShell({
  currentPath,
  title,
  subtitle,
  actions,
  onNavigate,
  children,
}: AdminShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: AdminNavItem[] = [
    {
      key: 'dashboard',
      label: 'Visão Geral',
      path: '/config',
      Icon: LayoutDashboard,
      active: currentPath === '/config',
    },
    {
      key: 'projects',
      label: 'Projetos',
      path: '/config/projetos',
      Icon: FolderKanban,
      active: currentPath.startsWith('/config/projetos'),
    },
    {
      key: 'catalog',
      label: 'Catálogo Musical',
      path: '/config/catalogo',
      Icon: ListMusic,
      active: currentPath.startsWith('/config/catalogo'),
    },
    {
      key: 'recordings',
      label: 'Gravações e ISRC',
      path: '/config/gravacoes',
      Icon: Disc3,
      active: currentPath.startsWith('/config/gravacoes'),
    },
    {
      key: 'releases',
      label: 'Lançamentos',
      path: '/config/lancamentos',
      Icon: Waves,
      active: currentPath.startsWith('/config/lancamentos'),
    },
    {
      key: 'platforms',
      label: 'Plataformas e Links',
      path: '/config/plataformas',
      Icon: Globe,
      active: currentPath.startsWith('/config/plataformas'),
    },
    {
      key: 'version-types',
      label: 'Tipos de Versão',
      path: '/config/tipos-de-versao',
      Icon: Tags,
      active: currentPath.startsWith('/config/tipos-de-versao'),
    },
  ];

  const handleNavClick = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen bg-graphite text-light-ink font-body flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-graphite-border bg-graphite-elevated min-h-screen sticky top-0 h-screen">
        <div className="px-6 h-20 border-b border-graphite-border flex flex-col justify-center gap-0.5">
          <span className="font-display text-sm font-extrabold uppercase tracking-tight text-light-ink">
            AFL · Admin
          </span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
            Music Collective
          </span>
        </div>

        <nav className="flex-1 py-5 px-3 flex flex-col gap-1 overflow-y-auto" aria-label="Menu administrativo">
          {navItems.map((item) => {
            const Icon = item.Icon;
            return (
              <a
                key={item.key}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.path);
                }}
                className={`flex items-center gap-3 px-3 py-2.5 font-mono text-xs uppercase tracking-wider border transition-colors ${
                  item.active
                    ? 'border-signal bg-signal/15 text-light-ink font-bold'
                    : 'border-transparent text-light-ink-muted hover:text-light-ink hover:bg-graphite'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${item.active ? 'text-signal' : ''}`} />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="p-4 border-t border-graphite-border flex flex-col gap-3">
          <div className="flex items-start gap-2 text-[11px] font-mono text-amber-300/90 leading-snug">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>Auth/RBAC pendente; rotas protegidas em produção.</span>
          </div>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('/');
            }}
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao portal
          </a>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-40 h-16 border-b border-graphite-border bg-graphite-elevated/95 backdrop-blur-sm px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="p-2 border border-graphite-border text-light-ink cursor-pointer"
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div>
            <span className="font-display text-sm font-extrabold uppercase tracking-tight">
              AFL · Admin
            </span>
          </div>
        </div>
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('/');
          }}
          className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink"
        >
          Portal
        </a>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-16 z-30 bg-graphite/95 backdrop-blur-sm border-t border-graphite-border p-4 flex flex-col gap-2 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.Icon;
            return (
              <a
                key={item.key}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.path);
                }}
                className={`flex items-center gap-3 px-4 py-3 font-mono text-xs uppercase tracking-wider border ${
                  item.active
                    ? 'border-signal bg-signal/15 text-light-ink font-bold'
                    : 'border-graphite-border bg-graphite-elevated text-light-ink-muted'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </a>
            );
          })}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="border-b border-graphite-border bg-graphite px-5 sm:px-8 py-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-light-ink">
                {title}
              </h1>
              {subtitle && (
                <p className="font-body text-sm text-light-ink-muted max-w-2xl">{subtitle}</p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
          </div>
        </div>

        <main className="flex-1 px-5 sm:px-8 py-8">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
