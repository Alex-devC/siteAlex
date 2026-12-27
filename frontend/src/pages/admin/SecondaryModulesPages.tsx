import {useEffect, useState} from 'react';
import {ArrowRight, Lock} from 'lucide-react';
import {
  fetchCatalogProjects,
  fetchCatalogPublications,
  fetchCatalogRecordings,
  fetchCatalogReleases,
  fetchExternalPlatforms,
  fetchVersionTypes,
  formatApiErrorDetails,
} from '../../api/catalog';
import {AdminShell} from '../../components/admin/AdminShell';
import type {
  CatalogProjectSummaryDTO,
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  RecordingDTO,
  ReleaseDTO,
  VersionTypeDTO,
} from '../../types/catalog';

function ModuleNotice({text}: {text: string}) {
  return (
    <div className="border border-graphite-border bg-graphite px-4 py-3 text-xs font-mono text-light-ink-muted leading-relaxed">
      {text}
    </div>
  );
}

export function AdminProjectsPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<CatalogProjectSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCatalogProjects()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell
      currentPath={currentPath}
      title="Projetos Musicais"
      subtitle="Projetos carregados dinamicamente do backend. Cada música e versão derivada pertence obrigatoriamente a um único projeto."
      onNavigate={onNavigate}
    >
      <div className="flex flex-col gap-5">
        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}
        {loading ? (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando projetos...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((p) => (
              <div
                key={p.id}
                className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-signal">
                      {p.projectCode}
                    </p>
                    <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight text-light-ink">
                      {p.name}
                    </h2>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-widest border border-graphite-border px-2 py-0.5 text-light-ink-muted">
                    {p.status}
                  </span>
                </div>
                <p className="font-mono text-xs text-light-ink-muted">Rota pública: /{p.slug}</p>
                <div className="pt-3 border-t border-graphite-border flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(`/config/catalogo?projectId=${encodeURIComponent(p.id)}`)
                    }
                    className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-signal hover:underline cursor-pointer"
                  >
                    Ver músicas deste projeto
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/${p.slug}`)}
                    className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                  >
                    Abrir página pública
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export function AdminRecordingsPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<RecordingDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCatalogRecordings()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell
      currentPath={currentPath}
      title="Gravações e ISRC"
      subtitle="Visualização real dos fonogramas cadastrados via API."
      onNavigate={onNavigate}
    >
      <div className="flex flex-col gap-5">
        <ModuleNotice text="Para cadastrar, editar, informar ISRC ou enviar o arquivo de áudio de uma gravação (fonograma), abra a música ou versão correspondente e utilize a seção 05 · Gravações e ISRC." />
        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}
        {loading ? (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando gravações...
          </div>
        ) : items.length === 0 ? (
          <div className="border border-graphite-border bg-graphite-elevated p-8 text-center font-body text-sm text-light-ink-muted">
            Nenhuma gravação (fonograma) cadastrada ainda.
          </div>
        ) : (
          <div className="border border-graphite-border bg-graphite-elevated divide-y divide-graphite-border">
            {items.map((rec) => (
              <div key={rec.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-body text-sm font-semibold text-light-ink">{rec.title}</p>
                  <p className="font-mono text-xs text-light-ink-muted">
                    ISRC: {rec.isrc ?? 'Não informado'} · Status: {rec.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/config/catalogo/${rec.trackId}`)}
                  className="font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                >
                  Gerenciar gravação
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export function AdminReleasesPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<ReleaseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCatalogReleases()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell
      currentPath={currentPath}
      title="Lançamentos"
      subtitle="Singles, EPs, álbuns e remix packs vinculados N:N às gravações."
      onNavigate={onNavigate}
    >
      <div className="flex flex-col gap-5">
        <ModuleNotice text="Módulo em consulta nesta etapa. O formulário completo de gestão de lançamentos será implementado na próxima etapa." />
        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}
        {loading ? (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando lançamentos...
          </div>
        ) : items.length === 0 ? (
          <div className="border border-graphite-border bg-graphite-elevated p-8 text-center font-body text-sm text-light-ink-muted">
            Nenhum lançamento cadastrado ainda.
          </div>
        ) : (
          <div className="border border-graphite-border bg-graphite-elevated divide-y divide-graphite-border">
            {items.map((rel) => (
              <div key={rel.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-body text-sm font-semibold text-light-ink">{rel.title}</p>
                  <p className="font-mono text-xs text-light-ink-muted">
                    {rel.project?.name ?? rel.projectId} · {rel.releaseType ?? 'A definir'} ·{' '}
                    {rel.status}
                  </p>
                </div>
                <span className="font-mono text-xs text-light-ink-muted">
                  {rel.recordings.length} gravação(ões)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export function AdminPlatformsPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [platforms, setPlatforms] = useState<ExternalPlatformDTO[]>([]);
  const [publications, setPublications] = useState<ExternalPublicationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchExternalPlatforms(), fetchCatalogPublications()])
      .then(([pl, pub]) => {
        if (!cancelled) {
          setPlatforms(pl);
          setPublications(pub);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell
      currentPath={currentPath}
      title="Plataformas e Publicações"
      subtitle="Plataformas extensíveis e publicações externas vinculadas a cada música ou versão."
      onNavigate={onNavigate}
    >
      <div className="flex flex-col gap-6">
        <ModuleNotice text="Módulo em consulta nesta etapa. O gerenciamento completo de plataformas e links externos será implementado na próxima etapa." />
        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}
        {loading ? (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando plataformas...
          </div>
        ) : (
          <>
            <section className="flex flex-col gap-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                Plataformas cadastradas ({platforms.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {platforms.map((pl) => (
                  <div
                    key={pl.id}
                    className="border border-graphite-border bg-graphite-elevated px-4 py-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-body text-sm font-semibold text-light-ink">{pl.name}</p>
                      <p className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        {pl.category ?? 'Plataforma'} · {pl.slug}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                Publicações externas ({publications.length})
              </h2>
              {publications.length === 0 ? (
                <div className="border border-graphite-border bg-graphite-elevated p-6 text-sm text-light-ink-muted">
                  Nenhuma publicação externa registrada ainda.
                </div>
              ) : (
                <div className="border border-graphite-border bg-graphite-elevated divide-y divide-graphite-border">
                  {publications.map((pub) => (
                    <div key={pub.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-light-ink">
                        {pub.platform.name} · {pub.publicationType} · {pub.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/config/catalogo/${pub.trackId}`)}
                        className="font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                      >
                        Ver música
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AdminShell>
  );
}

export function AdminVersionTypesPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<VersionTypeDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchVersionTypes()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell
      currentPath={currentPath}
      title="Tipos de Versão"
      subtitle="Lista dinâmica e extensível armazenada no banco de dados (não é um enum fechado)."
      onNavigate={onNavigate}
    >
      <div className="flex flex-col gap-5">
        <ModuleNotice text="Módulo em consulta nesta etapa. O formulário administrativo para criar e editar tipos de versão será implementado na próxima etapa (a API REST já suporta CRUD completo)." />
        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}
        {loading ? (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando tipos de versão...
          </div>
        ) : (
          <div className="border border-graphite-border bg-graphite-elevated divide-y divide-graphite-border">
            {items.map((vt) => (
              <div key={vt.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-body text-sm font-semibold text-light-ink">{vt.name}</p>
                  <p className="font-body text-xs text-light-ink-muted">
                    {vt.description ?? 'Sem descrição'}
                  </p>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted border border-graphite-border px-2 py-0.5">
                  {vt.slug}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}

export function AdminLoginNoticePage({onNavigate}: {onNavigate: (path: string) => void}) {
  return (
    <div className="min-h-screen bg-graphite text-light-ink font-body flex items-center justify-center p-6">
      <div className="w-full max-w-lg border border-graphite-border bg-graphite-elevated p-8 flex flex-col gap-5">
        <div className="flex items-center gap-3 text-signal">
          <Lock className="w-5 h-5" />
          <span className="font-mono text-xs font-bold uppercase tracking-widest">
            Acesso Administrativo
          </span>
        </div>
        <h1 className="font-display text-2xl font-extrabold uppercase tracking-tight">
          Autenticação em preparação
        </h1>
        <p className="font-body text-sm text-light-ink-muted leading-relaxed">
          Nenhum login fictício ou senha fixa foi adicionado. As operações administrativas em{' '}
          <code className="font-mono text-xs">/api/v1/catalog/*</code> permanecem bloqueadas em
          produção (HTTP 403) até que a autenticação por sessão segura e RBAC seja ativada.
        </p>
        <div className="flex flex-wrap gap-3 pt-2 border-t border-graphite-border">
          <button
            type="button"
            onClick={() => onNavigate('/config')}
            className="px-4 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
          >
            Ir ao painel (dev)
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-4 py-2.5 border border-graphite-border font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
          >
            Voltar ao portal
          </button>
        </div>
      </div>
    </div>
  );
}
