import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Eye,
  Pencil,
  Plus,
  Rocket,
  Search,
  Trash2,
} from 'lucide-react';
import {
  archiveCatalogTrack,
  deleteCatalogTrack,
  fetchCatalogProjects,
  fetchCatalogTracks,
  formatApiErrorDetails,
} from '../../api/catalog';
import {
  AccessLevelBadge,
  PermissionFlags,
  TrackStatusBadge,
  TrackTypeBadge,
} from '../../components/admin/AdminBadges';
import {AdminShell} from '../../components/admin/AdminShell';
import {ConfirmModal} from '../../components/admin/ConfirmModal';
import type {
  CatalogProjectSummaryDTO,
  TrackDTO,
  TrackStatus,
  TrackType,
} from '../../types/catalog';

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

interface CatalogListPageProps {
  currentPath: string;
  initialProjectId?: string;
  flashMessage?: string | null;
  onClearFlash?: () => void;
  onNavigate: (path: string) => void;
}

export function CatalogListPage({
  currentPath,
  initialProjectId = '',
  flashMessage,
  onClearFlash,
  onNavigate,
}: CatalogListPageProps) {
  const [projects, setProjects] = useState<CatalogProjectSummaryDTO[]>([]);
  const [tracks, setTracks] = useState<TrackDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(flashMessage ?? null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
  const [selectedType, setSelectedType] = useState<'' | TrackType>('');
  const [selectedStatus, setSelectedStatus] = useState<'' | TrackStatus>('');

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'archive' | 'delete';
    track: TrackDTO;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (flashMessage) {
      setSuccessMsg(flashMessage);
      onClearFlash?.();
    }
  }, [flashMessage, onClearFlash]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetchCatalogProjects()
      .then((list) => {
        if (!cancelled) setProjects(list);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadTracks = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchCatalogTracks({
        ...(selectedProjectId ? {projectId: selectedProjectId} : {}),
        ...(selectedType ? {trackType: selectedType} : {}),
        ...(selectedStatus ? {status: selectedStatus} : {}),
        ...(debouncedSearch ? {search: debouncedSearch} : {}),
        includeVersions: true,
      });
      setTracks(data);
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, selectedType, selectedStatus, debouncedSearch]);

  useEffect(() => {
    void loadTracks();
  }, [loadTracks]);

  const toggleExpand = (trackId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
      } else {
        next.add(trackId);
      }
      return next;
    });
  };

  /**
   * Agrupa rigorosamente por projeto musical sem misturar projetos.
   * Quando o filtro não é exclusivamente "DERIVED", versões derivadas ficam aninhadas
   * dentro da música principal correspondente (evitando duplicá-las como principais independentes).
   */
  const groupedByProject = useMemo(() => {
    const projectOrder = new Map(projects.map((p, idx) => [p.id, idx]));
    const groups = new Map<
      string,
      {project: CatalogProjectSummaryDTO; primaryTracks: TrackDTO[]; standaloneDerived: TrackDTO[]}
    >();

    const primaryIdsPresent = new Set(
      tracks.filter((t) => t.trackType === 'PRIMARY').map((t) => t.id)
    );

    for (const track of tracks) {
      const proj = track.project ?? {
        id: track.projectId,
        slug: track.projectId,
        name: track.projectId,
        projectCode: '',
        status: '',
      };

      let group = groups.get(proj.id);
      if (!group) {
        group = {project: proj, primaryTracks: [], standaloneDerived: []};
        groups.set(proj.id, group);
      }

      if (track.trackType === 'PRIMARY') {
        group.primaryTracks.push(track);
      } else if (selectedType === 'DERIVED' || !track.parentTrackId || !primaryIdsPresent.has(track.parentTrackId)) {
        // Exibida separadamente apenas se o usuário filtrou só derivadas ou se a mãe não está no resultado da busca/filtro.
        group.standaloneDerived.push(track);
      }
    }

    return [...groups.values()].sort(
      (a, b) => (projectOrder.get(a.project.id) ?? 999) - (projectOrder.get(b.project.id) ?? 999)
    );
  }, [tracks, projects, selectedType]);

  const handleConfirmedAction = async () => {
    if (!confirmAction) return;
    setActionBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (confirmAction.kind === 'archive') {
        await archiveCatalogTrack(confirmAction.track.id);
        setSuccessMsg(`"${confirmAction.track.title}" foi arquivada.`);
      } else {
        await deleteCatalogTrack(confirmAction.track.id);
        setSuccessMsg(`"${confirmAction.track.title}" foi excluída.`);
      }
      setConfirmAction(null);
      await loadTracks();
    } catch (err) {
      setConfirmAction(null);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <AdminShell
      currentPath={currentPath}
      title="Catálogo Musical"
      subtitle="Músicas principais e versões derivadas agrupadas por projeto musical. Expanda uma música principal para visualizar suas versões."
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onNavigate(
                selectedProjectId
                  ? `/config/catalogo/novo?projectId=${encodeURIComponent(selectedProjectId)}`
                  : '/config/catalogo/novo'
              )
            }
            className="inline-flex items-center gap-2 px-3 py-2.5 border border-graphite-border text-light-ink-muted hover:text-light-ink hover:border-light-ink font-mono text-xs uppercase tracking-widest cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova faixa simples
          </button>
          <button
            type="button"
            onClick={() =>
              onNavigate(
                selectedProjectId
                  ? `/config/publicar?projectId=${encodeURIComponent(selectedProjectId)}`
                  : '/config/publicar'
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Rocket className="w-4 h-4" />
            Cadastrar e publicar música
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {successMsg && (
          <div className="border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200 flex items-center justify-between gap-4">
            <span>{successMsg}</span>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="font-mono text-[11px] uppercase tracking-widest text-emerald-300 hover:underline cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink flex items-center justify-between gap-4">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Filtros aplicados no backend */}
        <div className="border border-graphite-border bg-graphite-elevated p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <label className="lg:col-span-5 flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              Pesquisar por título
            </span>
            <div className="relative">
              <Search className="w-4 h-4 text-light-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Ex.: Sinal de Pulso, Festival..."
                className="w-full bg-graphite border border-graphite-border pl-9 pr-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </div>
          </label>

          <label className="lg:col-span-3 flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              Projeto musical
            </span>
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
            >
              <option value="">Todos os projetos</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="lg:col-span-2 flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              Tipo
            </span>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as '' | TrackType)}
              className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
            >
              <option value="">Todos</option>
              <option value="PRIMARY">Principal</option>
              <option value="DERIVED">Versão derivada</option>
            </select>
          </label>

          <label className="lg:col-span-2 flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              Situação
            </span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as '' | TrackStatus)}
              className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
            >
              <option value="">Todas</option>
              <option value="DRAFT">Rascunho</option>
              <option value="PUBLISHED">Publicada</option>
              <option value="ARCHIVED">Arquivada</option>
            </select>
          </label>
        </div>

        {/* Conteúdo */}
        {loading ? (
          <div className="border border-graphite-border bg-graphite-elevated p-10 text-center font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando catálogo musical...
          </div>
        ) : groupedByProject.length === 0 ? (
          <div className="border border-graphite-border bg-graphite-elevated p-10 flex flex-col items-center justify-center gap-4 text-center">
            <p className="font-display text-lg font-bold uppercase tracking-tight text-light-ink">
              Nenhuma música encontrada
            </p>
            <p className="font-body text-sm text-light-ink-muted max-w-md">
              Não há registros para os filtros atuais. Cadastre uma música principal vinculada a um
              projeto para começar a organizar o catálogo.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/config/catalogo/novo')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
            >
              <Plus className="w-4 h-4" />
              Cadastrar primeira música
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {groupedByProject.map(({project, primaryTracks, standaloneDerived}) => (
              <section
                key={project.id}
                className="border border-graphite-border bg-graphite-elevated"
                aria-label={`Projeto ${project.name}`}
              >
                <div className="px-5 py-3.5 border-b border-graphite-border bg-graphite flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-2 h-2 bg-signal inline-block" aria-hidden="true" />
                    <h2 className="font-display text-base font-extrabold uppercase tracking-tight text-light-ink">
                      {project.name}
                    </h2>
                    {project.projectCode && (
                      <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                        {project.projectCode}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                    {primaryTracks.length} principal(is)
                    {standaloneDerived.length > 0
                      ? ` · ${standaloneDerived.length} derivada(s) filtrada(s)`
                      : ''}
                  </span>
                </div>

                <div className="divide-y divide-graphite-border">
                  {primaryTracks.map((track) => {
                    const versions = track.versions ?? [];
                    const isExpanded = expandedIds.has(track.id);

                    return (
                      <div key={track.id}>
                        {/* Linha da Música Principal */}
                        <div className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-graphite/50 transition-colors">
                          <div className="flex items-start gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleExpand(track.id)}
                              disabled={versions.length === 0}
                              aria-expanded={isExpanded}
                              aria-label={
                                versions.length === 0
                                  ? 'Sem versões derivadas'
                                  : isExpanded
                                    ? 'Recolher versões derivadas'
                                    : 'Expandir versões derivadas'
                              }
                              className={`mt-0.5 p-1 border shrink-0 transition-colors ${
                                versions.length > 0
                                  ? 'border-graphite-border text-light-ink hover:border-signal cursor-pointer'
                                  : 'border-transparent text-light-ink-muted/30 cursor-default'
                              }`}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>

                            <div className="min-w-0 flex flex-col gap-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/config/catalogo/${track.id}`)}
                                  className="font-display text-base font-bold text-light-ink hover:text-signal transition-colors text-left cursor-pointer truncate"
                                >
                                  {track.title}
                                </button>
                                <TrackTypeBadge trackType="PRIMARY" />
                                {track.versionType && (
                                  <span className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted">
                                    {track.versionType.name}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-light-ink-muted">
                                <TrackStatusBadge status={track.status} />
                                <AccessLevelBadge accessLevel={track.accessLevel} />
                                <PermissionFlags
                                  allowLocalPlayback={track.allowLocalPlayback}
                                  allowDownload={track.allowDownload}
                                />
                                <span className="font-mono text-[11px]">
                                  {formatDuration(track.durationSeconds)}
                                </span>
                                {versions.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(track.id)}
                                    className="font-mono text-[11px] text-signal hover:underline cursor-pointer"
                                  >
                                    {versions.length} versão(ões)
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-9 lg:pl-0 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(
                                  `/config/catalogo/novo?projectId=${encodeURIComponent(track.projectId)}&trackType=DERIVED&parentTrackId=${encodeURIComponent(track.id)}`
                                )
                              }
                              title="Adicionar versão derivada"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider border border-graphite-border text-light-ink-muted hover:text-light-ink hover:border-signal cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              Versão
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate(`/config/catalogo/${track.id}`)}
                              title="Ver detalhes"
                              className="p-2 border border-graphite-border text-light-ink-muted hover:text-light-ink hover:border-light-ink/50 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate(`/config/catalogo/${track.id}/editar`)}
                              title="Editar"
                              className="p-2 border border-graphite-border text-light-ink-muted hover:text-light-ink hover:border-light-ink/50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {track.status !== 'ARCHIVED' && (
                              <button
                                type="button"
                                onClick={() => setConfirmAction({kind: 'archive', track})}
                                title="Arquivar"
                                className="p-2 border border-graphite-border text-light-ink-muted hover:text-amber-300 hover:border-amber-500/50 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmAction({kind: 'delete', track})}
                              title="Excluir"
                              className="p-2 border border-graphite-border text-light-ink-muted hover:text-signal hover:border-signal cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Playlist expansível das Versões Derivadas */}
                        {isExpanded && versions.length > 0 && (
                          <div className="bg-graphite border-t border-graphite-border divide-y divide-graphite-border/70">
                            {versions.map((ver) => (
                              <div
                                key={ver.id}
                                className="pl-10 sm:pl-14 pr-4 sm:pr-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-graphite-elevated/60 transition-colors"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <CornerDownRight className="w-4 h-4 text-signal/70 shrink-0 mt-0.5" />
                                  <div className="min-w-0 flex flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => onNavigate(`/config/catalogo/${ver.id}`)}
                                        className="font-body text-sm font-semibold text-light-ink hover:text-signal transition-colors text-left cursor-pointer"
                                      >
                                        {ver.title}
                                      </button>
                                      {ver.versionType && (
                                        <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 border border-graphite-border bg-graphite-elevated text-light-ink-muted">
                                          {ver.versionType.name}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <TrackStatusBadge status={ver.status} />
                                      <AccessLevelBadge accessLevel={ver.accessLevel} />
                                      <PermissionFlags
                                        allowLocalPlayback={ver.allowLocalPlayback}
                                        allowDownload={ver.allowDownload}
                                      />
                                      <span className="font-mono text-[11px] text-light-ink-muted">
                                        {formatDuration(ver.durationSeconds)}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 pl-6 lg:pl-0 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onNavigate(`/config/catalogo/${ver.id}`)}
                                    title="Ver detalhes da versão"
                                    className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onNavigate(`/config/catalogo/${ver.id}/editar`)}
                                    title="Editar versão"
                                    className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  {ver.status !== 'ARCHIVED' && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAction({kind: 'archive', track: ver})}
                                      title="Arquivar versão"
                                      className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-amber-300 cursor-pointer"
                                    >
                                      <Archive className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setConfirmAction({kind: 'delete', track: ver})}
                                    title="Excluir versão"
                                    className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-signal cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {standaloneDerived.map((ver) => (
                    <div
                      key={ver.id}
                      className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-graphite/50"
                    >
                      <div className="min-w-0 flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/config/catalogo/${ver.id}`)}
                            className="font-body text-sm font-semibold text-light-ink hover:text-signal cursor-pointer text-left"
                          >
                            {ver.title}
                          </button>
                          <TrackTypeBadge trackType="DERIVED" />
                          {ver.versionType && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted">
                              {ver.versionType.name}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <TrackStatusBadge status={ver.status} />
                          <AccessLevelBadge accessLevel={ver.accessLevel} />
                          <PermissionFlags
                            allowLocalPlayback={ver.allowLocalPlayback}
                            allowDownload={ver.allowDownload}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/config/catalogo/${ver.id}`)}
                          className="p-2 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                          title="Ver detalhes"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/config/catalogo/${ver.id}/editar`)}
                          className="p-2 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction({kind: 'delete', track: ver})}
                          className="p-2 border border-graphite-border text-light-ink-muted hover:text-signal cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmAction !== null}
        title={confirmAction?.kind === 'delete' ? 'Excluir música' : 'Arquivar música'}
        description={
          confirmAction?.kind === 'delete'
            ? `Tem certeza de que deseja excluir "${confirmAction.track.title}"? Caso existam versões derivadas ou gravações vinculadas, o backend bloqueará a operação para preservar a integridade.`
            : `Deseja arquivar "${confirmAction?.track.title ?? ''}"? Ela deixará de aparecer como ativa nas listagens públicas.`
        }
        confirmLabel={confirmAction?.kind === 'delete' ? 'Excluir' : 'Arquivar'}
        destructive={confirmAction?.kind === 'delete'}
        busy={actionBusy}
        onConfirm={() => void handleConfirmedAction()}
        onCancel={() => setConfirmAction(null)}
      />
    </AdminShell>
  );
}
