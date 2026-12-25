import {useCallback, useEffect, useState} from 'react';
import {ApiClientError, fetchCollective, fetchProjectBySlug} from './api/client';
import {ErrorView, LoadingView} from './components/FeedbackStates';
import {DjNetworkPage} from './pages/DjNetworkPage';
import {HomePage} from './pages/HomePage';
import {ProjectPage} from './pages/ProjectPage';
import type {PublicCollectiveDTO, PublicProjectDetailDTO} from './types/api';

const BASE_DOCUMENT_TITLE = 'ALEX FABIANO LONGO — Music Collective';

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned.length > 0 ? cleaned.toLowerCase() : '/';
}

function ConfigPlaceholder({onNavigate}: {onNavigate: (path: string) => void}) {
  return (
    <ErrorView
      title="Área Administrativa"
      message="Acesso reservado por URL direta (/config e /config/login). A autenticação por sessão segura, aprovação de convites da DJ Network (Gmail/SMTP) e gestão de mídia serão ativadas na próxima etapa."
      onBackHome={() => onNavigate('/')}
    />
  );
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [collective, setCollective] = useState<PublicCollectiveDTO | null>(null);
  const [project, setProject] = useState<PublicProjectDetailDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<{title: string; message: string} | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const navigate = useCallback((to: string) => {
    const normalized = normalizePath(to);
    if (normalized === normalizePath(window.location.pathname)) {
      window.scrollTo({top: 0, behavior: 'smooth'});
      return;
    }
    window.history.pushState({}, '', normalized);
    setCurrentPath(normalized);
    window.scrollTo({top: 0, behavior: 'auto'});
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadRouteData = async () => {
      setErrorState(null);

      if (
        currentPath === '/dj-network' ||
        currentPath === '/dj-network/login' ||
        currentPath === '/config' ||
        currentPath === '/config/login'
      ) {
        setLoading(false);
        document.title =
          currentPath.startsWith('/dj-network')
            ? `DJ Network — ${BASE_DOCUMENT_TITLE}`
            : `Configuração — ${BASE_DOCUMENT_TITLE}`;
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

  if (currentPath === '/dj-network') {
    return <DjNetworkPage mode="request" onNavigate={navigate} />;
  }
  if (currentPath === '/dj-network/login') {
    return <DjNetworkPage mode="login" onNavigate={navigate} />;
  }
  if (currentPath === '/config' || currentPath === '/config/login') {
    return <ConfigPlaceholder onNavigate={navigate} />;
  }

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
