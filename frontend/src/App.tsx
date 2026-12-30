import {useCallback, useEffect, useState} from 'react';
import {ApiClientError, fetchCollective, fetchProjectBySlug} from './api/client';
import {ErrorView, LoadingView} from './components/FeedbackStates';
import {AdminDashboardPage} from './pages/admin/AdminDashboardPage';
import {CatalogListPage} from './pages/admin/CatalogListPage';
import {
  AdminLoginNoticePage,
  AdminPlatformsPage,
  AdminProjectsPage,
  AdminRecordingsPage,
  AdminReleasesPage,
  AdminVersionTypesPage,
} from './pages/admin/SecondaryModulesPages';
import {PublishTrackWizardPage} from './pages/admin/PublishTrackWizardPage';
import {SoundIdentityPage} from './pages/admin/SoundIdentityPage';
import {TrackDetailPage} from './pages/admin/TrackDetailPage';
import {TrackEditHubPage} from './pages/admin/TrackEditHubPage';
import {TrackFormPage} from './pages/admin/TrackFormPage';
import {DjNetworkPage} from './pages/DjNetworkPage';
import {HomePage} from './pages/HomePage';
import {ProjectPage} from './pages/ProjectPage';
import type {PublicCollectiveDTO, PublicProjectDetailDTO} from './types/api';
import type {TrackType} from './types/catalog';

const BASE_DOCUMENT_TITLE = 'ALEX FABIANO LONGO — Music Collective';

interface RouteLocation {
  path: string;
  search: string;
}

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned.length > 0 ? cleaned.toLowerCase() : '/';
}

function parseRouteTarget(to: string): RouteLocation {
  const qIndex = to.indexOf('?');
  if (qIndex === -1) {
    return {path: normalizePath(to), search: ''};
  }
  return {
    path: normalizePath(to.slice(0, qIndex)),
    search: to.slice(qIndex),
  };
}

export default function App() {
  const [route, setRoute] = useState<RouteLocation>(() => ({
    path: normalizePath(window.location.pathname),
    search: window.location.search,
  }));
  const [collective, setCollective] = useState<PublicCollectiveDTO | null>(null);
  const [project, setProject] = useState<PublicProjectDetailDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<{title: string; message: string} | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [adminFlash, setAdminFlash] = useState<string | null>(null);

  const navigate = useCallback((to: string) => {
    const target = parseRouteTarget(to);
    const currentFull = `${normalizePath(window.location.pathname)}${window.location.search}`;
    const targetFull = `${target.path}${target.search}`;

    if (currentFull === targetFull) {
      window.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    window.history.pushState({}, '', targetFull);
    setRoute(target);
    window.scrollTo({top: 0, behavior: 'auto'});
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute({
        path: normalizePath(window.location.pathname),
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const currentPath = route.path;

  useEffect(() => {
    let cancelled = false;

    const loadRouteData = async () => {
      setErrorState(null);

      if (currentPath === '/dj-network' || currentPath === '/dj-network/login') {
        setLoading(false);
        document.title = `DJ Network — ${BASE_DOCUMENT_TITLE}`;
        return;
      }

      if (currentPath === '/config' || currentPath.startsWith('/config/')) {
        setLoading(false);
        document.title = `Administração — ${BASE_DOCUMENT_TITLE}`;
        return;
      }

      setLoading(true);
      try {
        if (currentPath === '/') {
          const data = await fetchCollective();
          if (!cancelled) {
            setCollective(data);
            setProject(null);
            document.title = BASE_DOCUMENT_TITLE;
          }
        } else {
          const slug = currentPath.slice(1);
          const data = await fetchProjectBySlug(slug);
          if (!cancelled) {
            setProject(data);
            document.title = data.pageTitle;
          }
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiClientError && err.status === 404) {
            setErrorState({
              title: 'Página não encontrada',
              message: 'O projeto ou endereço solicitado não existe ou ainda não está publicado.',
            });
          } else {
            setErrorState({
              title: 'Falha ao carregar dados',
              message:
                err instanceof ApiClientError
                  ? err.message
                  : 'Não foi possível conectar à API do coletivo agora.',
            });
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadRouteData();
    return () => {
      cancelled = true;
    };
  }, [currentPath, reloadNonce]);

  // --- Rotas DJ Network ---
  if (currentPath === '/dj-network') {
    return <DjNetworkPage mode="request" onNavigate={navigate} />;
  }
  if (currentPath === '/dj-network/login') {
    return <DjNetworkPage mode="login" onNavigate={navigate} />;
  }

  // --- Rotas Administrativas (/config/*) ---
  if (currentPath === '/config/login') {
    return <AdminLoginNoticePage onNavigate={navigate} />;
  }
  if (currentPath === '/config') {
    return <AdminDashboardPage currentPath={currentPath} onNavigate={navigate} />;
  }
  if (currentPath === '/config/publicar') {
    const params = new URLSearchParams(route.search);
    const rawType = params.get('trackType');
    const trackType: TrackType | undefined =
      rawType === 'DERIVED' || rawType === 'PRIMARY' ? rawType : undefined;
    return (
      <PublishTrackWizardPage
        currentPath={currentPath}
        prefill={{
          projectId: params.get('projectId') ?? undefined,
          trackId: params.get('trackId') ?? undefined,
          parentTrackId: params.get('parentTrackId') ?? undefined,
          trackType,
        }}
        onComplete={(trackId, msg) => {
          setAdminFlash(msg);
          navigate(`/config/catalogo/${trackId}`);
        }}
        onNavigate={navigate}
      />
    );
  }
  if (currentPath === '/config/projetos') {
    return <AdminProjectsPage currentPath={currentPath} onNavigate={navigate} />;
  }
  if (currentPath === '/config/identidade-sonora') {
    return <SoundIdentityPage currentPath={currentPath} onNavigate={navigate} />;
  }
  if (currentPath === '/config/gravacoes') {
    return <AdminRecordingsPage currentPath={currentPath} onNavigate={navigate} />;
  }
  if (currentPath === '/config/lancamentos') {
    return <AdminReleasesPage currentPath={currentPath} onNavigate={navigate} />;
  }
  if (currentPath === '/config/plataformas') {
    return <AdminPlatformsPage currentPath={currentPath} onNavigate={navigate} />;
  }
  if (currentPath === '/config/tipos-de-versao') {
    return <AdminVersionTypesPage currentPath={currentPath} onNavigate={navigate} />;
  }

  if (currentPath === '/config/catalogo') {
    const params = new URLSearchParams(route.search);
    return (
      <CatalogListPage
        currentPath={currentPath}
        initialProjectId={params.get('projectId') ?? ''}
        flashMessage={adminFlash}
        onClearFlash={() => setAdminFlash(null)}
        onNavigate={navigate}
      />
    );
  }

  if (currentPath === '/config/catalogo/novo') {
    const params = new URLSearchParams(route.search);
    const rawType = params.get('trackType');
    const trackType: TrackType | undefined =
      rawType === 'DERIVED' || rawType === 'PRIMARY' ? rawType : undefined;
    return (
      <TrackFormPage
        currentPath={currentPath}
        mode="create"
        prefill={{
          projectId: params.get('projectId') ?? undefined,
          trackType,
          parentTrackId: params.get('parentTrackId') ?? undefined,
        }}
        onSuccess={(saved, msg) => {
          setAdminFlash(msg);
          navigate(`/config/catalogo/${saved.id}`);
        }}
        onNavigate={navigate}
      />
    );
  }

  const editMatch = currentPath.match(/^\/config\/catalogo\/([^/]+)\/editar$/);
  if (editMatch) {
    const rawId = decodeURIComponent(editMatch[1]);
    const params = new URLSearchParams(route.search);
    return (
      <TrackEditHubPage
        currentPath={currentPath}
        trackId={rawId}
        initialTab={params.get('tab') ?? undefined}
        onNavigate={navigate}
      />
    );
  }

  const detailMatch = currentPath.match(/^\/config\/catalogo\/([^/]+)$/);
  if (detailMatch) {
    const rawId = decodeURIComponent(detailMatch[1]);
    return (
      <TrackDetailPage
        currentPath={currentPath}
        trackId={rawId}
        flashMessage={adminFlash}
        onClearFlash={() => setAdminFlash(null)}
        onNavigate={navigate}
      />
    );
  }

  // Fallback para qualquer subrota desconhecida em /config/*
  if (currentPath.startsWith('/config/')) {
    return <AdminDashboardPage currentPath="/config" onNavigate={navigate} />;
  }

  // --- Rotas Públicas ---
  if (loading) {
    return <LoadingView />;
  }

  if (errorState) {
    return (
      <ErrorView
        title={errorState.title}
        message={errorState.message}
        onRetry={() => setReloadNonce((n) => n + 1)}
        onBackHome={() => navigate('/')}
      />
    );
  }

  if (currentPath === '/' && collective) {
    return <HomePage data={collective} onNavigate={navigate} />;
  }

  if (project) {
    return <ProjectPage project={project} onNavigate={navigate} />;
  }

  return <LoadingView />;
}
