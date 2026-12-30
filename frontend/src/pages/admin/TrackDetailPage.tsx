import {useCallback, useEffect, useState} from 'react';
import {
  Archive,
  ArrowLeft,
  CornerDownRight,
  ExternalLink,
  FolderKanban,
  Globe,
  Pencil,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react';
import {
  archiveCatalogTrack,
  deleteCatalogTrack,
  fetchCatalogTrackById,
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
import {RecordingsSection} from '../../components/admin/RecordingsSection';
import {TrackReleasesSection} from '../../components/admin/TrackReleasesSection';
import type {TrackDTO} from '../../types/catalog';

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0) return 'Não informada';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')} (${seconds}s)`;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Não informada';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

interface TrackDetailPageProps {
  currentPath: string;
  trackId: string;
  flashMessage?: string | null;
  onClearFlash?: () => void;
  onNavigate: (path: string) => void;
}

export function TrackDetailPage({
  currentPath,
  trackId,
  flashMessage,
  onClearFlash,
  onNavigate,
}: TrackDetailPageProps) {
  const [track, setTrack] = useState<TrackDTO | null>(null);
  const [parentTrack, setParentTrack] = useState<TrackDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(flashMessage ?? null);
  const [confirmAction, setConfirmAction] = useState<'archive' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'recordings' | 'versions' | 'releases' | 'publications'
  >('overview');

  useEffect(() => {
    if (flashMessage) {
      setSuccessMsg(flashMessage);
      onClearFlash?.();
    }
  }, [flashMessage, onClearFlash]);

  const loadTrack = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchCatalogTrackById(trackId, true);
      setTrack(data);
      if (data.trackType === 'DERIVED' && data.parentTrackId) {
        try {
          const parent = await fetchCatalogTrackById(data.parentTrackId, false);
          setParentTrack(parent);
        } catch {
          setParentTrack(null);
        }
      } else {
        setParentTrack(null);
      }
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
      setTrack(null);
    } finally {
      setLoading(false);
    }
  }, [trackId]);

  useEffect(() => {
    void loadTrack();
  }, [loadTrack]);

  const handleConfirmed = async () => {
    if (!track || !confirmAction) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (confirmAction === 'archive') {
        await archiveCatalogTrack(track.id);
        setConfirmAction(null);
        setSuccessMsg(`"${track.title}" foi arquivada.`);
        await loadTrack();
      } else {
        await deleteCatalogTrack(track.id);
        setConfirmAction(null);
        onNavigate('/config/catalogo');
      }
    } catch (err) {
      setConfirmAction(null);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminShell
      currentPath={currentPath}
      title={track ? track.title : 'Detalhes da Música'}
      subtitle={
        track
          ? `${track.trackType === 'PRIMARY' ? 'Música principal' : 'Versão derivada'} · ${track.project?.name ?? track.projectId}`
          : 'Visualização completa do registro no catálogo musical.'
      }
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/config/catalogo')}
            className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Catálogo
          </button>
          {track && (
            <>
              <button
                type="button"
                onClick={() => onNavigate(`/config/catalogo/${track.id}/editar`)}
                className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink hover:border-light-ink cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar
              </button>
              {track.trackType === 'PRIMARY' && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `/config/catalogo/novo?projectId=${encodeURIComponent(track.projectId)}&trackType=DERIVED&parentTrackId=${encodeURIComponent(track.id)}`
                    )
                  }
                  className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink hover:border-light-ink cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova versão
                </button>
              )}
              {(() => {
                const hasLinkedRelease = track.recordings.some((r) => r.releaseLinks.length > 0);
                if (track.recordings.length === 0 || !hasLinkedRelease) {
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/config/publicar?trackId=${encodeURIComponent(track.id)}`)
                      }
                      className="inline-flex items-center gap-2 px-3 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      Completar cadastro / lançamento
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() => onNavigate('/config/lancamentos')}
                    className="inline-flex items-center gap-2 px-3 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    Gerenciar lançamento
                  </button>
                );
              })()}
              {track.status !== 'ARCHIVED' && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('archive')}
                  className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-amber-500/40 text-amber-300 hover:bg-amber-950/30 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  Arquivar
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmAction('delete')}
                className="inline-flex items-center gap-2 px-3 py-2 font-mono text-xs uppercase tracking-widest border border-signal/60 text-signal hover:bg-signal/15 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {successMsg && (
          <div className="border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
            {successMsg}
          </div>
        )}

        {errorMsg && (
          <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="border border-graphite-border bg-graphite-elevated p-10 text-center font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando detalhes da música...
          </div>
        ) : !track ? (
          <div className="border border-graphite-border bg-graphite-elevated p-10 text-center">
            <p className="font-display text-lg font-bold uppercase text-light-ink">
              Registro não encontrado
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Faixa de resumo rápido */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="border border-graphite-border bg-graphite-elevated px-4 py-3">
                <span className="block font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Duração
                </span>
                <span className="font-mono text-sm font-bold text-light-ink mt-0.5 block">
                  {track.durationSeconds !== null ? formatDuration(track.durationSeconds) : '—'}
                </span>
              </div>
              <div className="border border-graphite-border bg-graphite-elevated px-4 py-3">
                <span className="block font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Gravações
                </span>
                <span className="font-mono text-sm font-bold text-light-ink mt-0.5 block">
                  {track.recordings.length}
                </span>
              </div>
              <div className="border border-graphite-border bg-graphite-elevated px-4 py-3">
                <span className="block font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Versões
                </span>
                <span className="font-mono text-sm font-bold text-light-ink mt-0.5 block">
                  {track.versions?.length ?? 0}
                </span>
              </div>
              <div className="border border-graphite-border bg-graphite-elevated px-4 py-3">
                <span className="block font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Lançamento
                </span>
                <span className="font-mono text-sm font-bold text-light-ink mt-0.5 block">
                  {(() => {
                    const count = new Set(
                      track.recordings.flatMap((r) => r.releaseLinks.map((l) => l.releaseId))
                    ).size;
                    return count > 0 ? `${count} vinculado(s)` : 'Nenhum';
                  })()}
                </span>
              </div>
            </div>

            {/* Navegação por abas */}
            <div className="border-b border-graphite-border flex flex-wrap gap-1 overflow-x-auto">
              {[
                {id: 'overview' as const, label: 'Visão geral'},
                {
                  id: 'recordings' as const,
                  label: `Gravações e Áudio (${track.recordings.length})`,
                },
                {id: 'versions' as const, label: `Versões (${track.versions?.length ?? 0})`},
                {
                  id: 'releases' as const,
                  label: `Lançamentos (${
                    new Set(
                      track.recordings.flatMap((r) => r.releaseLinks.map((l) => l.releaseId))
                    ).size
                  })`,
                },
                {id: 'publications' as const, label: `Publicações (${track.publications.length})`},
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-widest border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-signal text-signal bg-graphite-elevated/60'
                      : 'border-transparent text-light-ink-muted hover:text-light-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Coluna Principal */}
            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* 1. Informações Gerais */}
              <section
                className={`border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4 ${
                  activeTab !== 'overview' ? 'hidden' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-border pb-3">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                    01 · Informações gerais
                  </h2>
                  <div className="flex items-center gap-2">
                    <TrackTypeBadge trackType={track.trackType} />
                    <TrackStatusBadge status={track.status} />
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Título
                    </dt>
                    <dd className="text-light-ink font-semibold mt-0.5">{track.title}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Tipo de versão
                    </dt>
                    <dd className="text-light-ink mt-0.5">
                      {track.versionType?.name ?? 'Não especificado'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Rótulo exibido
                    </dt>
                    <dd className="text-light-ink mt-0.5">
                      {track.versionLabel ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Duração
                    </dt>
                    <dd className="text-light-ink font-mono text-xs mt-1">
                      {formatDuration(track.durationSeconds)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Composição (Obra)
                    </dt>
                    <dd className="text-light-ink mt-0.5">
                      {track.work
                        ? `${track.work.title}${track.work.iswc ? ` · ISWC ${track.work.iswc}` : ''}`
                        : 'Não vinculada'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Criada em
                    </dt>
                    <dd className="text-light-ink font-mono text-xs mt-1">
                      {formatDate(track.createdAt)}
                    </dd>
                  </div>
                </dl>

                {track.description && (
                  <div className="pt-3 border-t border-graphite-border">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                      Descrição
                    </span>
                    <p className="font-body text-sm text-light-ink-muted mt-1 leading-relaxed whitespace-pre-line">
                      {track.description}
                    </p>
                  </div>
                )}
              </section>

              {/* 3. Música principal / música-mãe */}
              <section
                className={`border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-3 ${
                  activeTab !== 'overview' && activeTab !== 'versions' ? 'hidden' : ''
                }`}
              >
                <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal border-b border-graphite-border pb-3">
                  03 · Música principal (mãe)
                </h2>
                {track.trackType === 'PRIMARY' ? (
                  <p className="font-body text-sm text-light-ink-muted">
                    Esta é uma música principal de origem e não possui música-mãe.
                  </p>
                ) : parentTrack ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/config/catalogo/${parentTrack.id}`)}
                    className="border border-graphite-border bg-graphite px-4 py-3 flex items-center justify-between gap-3 hover:border-signal transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CornerDownRight className="w-4 h-4 text-signal shrink-0" />
                      <div className="min-w-0">
                        <p className="font-body text-sm font-semibold text-light-ink truncate">
                          {parentTrack.title}
                        </p>
                        <p className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                          {parentTrack.project?.name ?? track.project?.name} · Principal
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-signal shrink-0">
                      Abrir
                    </span>
                  </button>
                ) : (
                  <p className="font-mono text-xs text-light-ink-muted">
                    ID da música-mãe: {track.parentTrackId ?? 'Não disponível'}
                  </p>
                )}
              </section>

              {/* 4. Versões relacionadas */}
              <section
                className={`border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4 ${
                  activeTab !== 'overview' && activeTab !== 'versions' ? 'hidden' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-border pb-3">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                    04 · Versões relacionadas
                  </h2>
                  {track.trackType === 'PRIMARY' && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          `/config/catalogo/novo?projectId=${encodeURIComponent(track.projectId)}&trackType=DERIVED&parentTrackId=${encodeURIComponent(track.id)}`
                        )
                      }
                      className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar versão
                    </button>
                  )}
                </div>

                {track.trackType === 'DERIVED' ? (
                  <p className="font-body text-sm text-light-ink-muted">
                    Versões derivadas não podem possuir subversões. Consulte a música principal para
                    visualizar todas as versões do agrupamento.
                  </p>
                ) : (track.versions?.length ?? 0) === 0 ? (
                  <p className="font-body text-sm text-light-ink-muted">
                    Nenhuma versão derivada vinculada a esta música principal.
                  </p>
                ) : (
                  <div className="divide-y divide-graphite-border border border-graphite-border bg-graphite">
                    {track.versions!.map((ver) => (
                      <button
                        key={ver.id}
                        type="button"
                        onClick={() => onNavigate(`/config/catalogo/${ver.id}`)}
                        className="w-full px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-graphite-elevated transition-colors text-left cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <CornerDownRight className="w-3.5 h-3.5 text-signal/70 shrink-0" />
                          <span className="font-body text-sm font-semibold text-light-ink">
                            {ver.title}
                          </span>
                          {ver.versionType && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted">
                              ({ver.versionType.name})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 pl-5 sm:pl-0">
                          <TrackStatusBadge status={ver.status} />
                          <AccessLevelBadge accessLevel={ver.accessLevel} />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* 5. Gravações e ISRC */}
              <div className={activeTab !== 'overview' && activeTab !== 'recordings' ? 'hidden' : ''}>
                <RecordingsSection
                  track={track}
                  onTrackUpdated={async (msg) => {
                    setSuccessMsg(msg);
                    await loadTrack();
                  }}
                />
              </div>

              {/* 6. Lançamentos */}
              <div className={activeTab !== 'overview' && activeTab !== 'releases' ? 'hidden' : ''}>
                <TrackReleasesSection
                  track={track}
                  onNavigate={onNavigate}
                  onTrackUpdated={async (msg) => {
                    setSuccessMsg(msg);
                    await loadTrack();
                  }}
                />
              </div>

              {/* 7. Publicações externas */}
              <section
                className={`border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-3 ${
                  activeTab !== 'overview' && activeTab !== 'publications' ? 'hidden' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-border pb-3">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal inline-flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5" />
                    07 · Publicações externas
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(`/config/catalogo/${track.id}/editar?tab=publications`)
                    }
                    className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    Gerenciar
                  </button>
                </div>
                {track.publications.length === 0 ? (
                  <p className="font-body text-sm text-light-ink-muted">
                    Nenhuma publicação externa registrada para esta música/versão.
                  </p>
                ) : (
                  <div className="divide-y divide-graphite-border border border-graphite-border bg-graphite">
                    {track.publications.map((pub) => (
                      <div key={pub.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-body text-sm font-semibold text-light-ink">
                            {pub.platform.name}
                            {pub.distributorName ? ` · ${pub.distributorName}` : ''}
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                            {pub.publicationType} · {pub.status}
                            {pub.publishedAt ? ` · ${formatDate(pub.publishedAt)}` : ''}
                          </p>
                        </div>
                        {pub.externalUrl && (
                          <a
                            href={pub.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-signal hover:underline"
                          >
                            Abrir link
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Coluna Lateral */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              {/* 2. Projeto relacionado */}
              <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal border-b border-graphite-border pb-3 inline-flex items-center gap-2">
                  <FolderKanban className="w-3.5 h-3.5" />
                  02 · Projeto relacionado
                </h2>
                {track.project ? (
                  <div className="flex flex-col gap-2">
                    <p className="font-display text-xl font-extrabold uppercase tracking-tight text-light-ink">
                      {track.project.name}
                    </p>
                    <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                      {track.project.projectCode} · /{track.project.slug}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/config/catalogo?projectId=${encodeURIComponent(track.projectId)}`)
                      }
                      className="mt-2 self-start font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                    >
                      Filtrar catálogo deste projeto
                    </button>
                  </div>
                ) : (
                  <p className="font-mono text-xs text-light-ink-muted">{track.projectId}</p>
                )}
              </section>

              {/* 8. Permissões */}
              <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 border-b border-graphite-border pb-3">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal">
                    08 · Permissões
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(`/config/catalogo/${track.id}/editar?tab=permissions`)
                    }
                    className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    Editar
                  </button>
                </div>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Acesso
                    </span>
                    <AccessLevelBadge accessLevel={track.accessLevel} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink-muted">
                      Controles
                    </span>
                    <PermissionFlags
                      allowLocalPlayback={track.allowLocalPlayback}
                      allowDownload={track.allowDownload}
                    />
                  </div>
                  <p className="font-body text-xs text-light-ink-muted leading-relaxed pt-2 border-t border-graphite-border">
                    Aplicadas independentemente pelo backend em consultas públicas e futuras rotas
                    autenticadas da DJ Network.
                  </p>
                </div>
              </section>

              {/* 9. Arquivos de mídia associados */}
              <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal border-b border-graphite-border pb-3">
                  09 · Arquivos de mídia
                </h2>
                <dl className="flex flex-col gap-2.5 text-xs font-mono">
                  <div className="flex justify-between gap-2">
                    <dt className="text-light-ink-muted">Áudio master</dt>
                    <dd className="text-light-ink truncate">{track.audioAssetId ?? 'Nenhum'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-light-ink-muted">Preview</dt>
                    <dd className="text-light-ink truncate">
                      {track.previewAudioAssetId ?? 'Nenhum'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-light-ink-muted">Download público</dt>
                    <dd className="text-light-ink truncate">
                      {track.publicDownloadAssetId ?? 'Nenhum'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-light-ink-muted">Capa própria</dt>
                    <dd className="text-light-ink truncate">{track.coverAssetId ?? 'Nenhuma'}</dd>
                  </div>
                </dl>
                <p className="font-body text-[11px] text-light-ink-muted pt-2 border-t border-graphite-border">
                  Os arquivos de áudio dos fonogramas são enviados diretamente na seção{' '}
                  <strong className="text-light-ink">05 · Gravações e ISRC</strong>.
                </p>
              </section>
            </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmAction !== null}
        title={confirmAction === 'delete' ? 'Excluir música' : 'Arquivar música'}
        description={
          confirmAction === 'delete'
            ? `Tem certeza de que deseja excluir "${track?.title ?? ''}"? Caso haja versões derivadas ou gravações vinculadas, o backend bloqueará a exclusão.`
            : `Deseja arquivar "${track?.title ?? ''}"?`
        }
        confirmLabel={confirmAction === 'delete' ? 'Excluir' : 'Arquivar'}
        destructive={confirmAction === 'delete'}
        busy={busy}
        onConfirm={() => void handleConfirmed()}
        onCancel={() => setConfirmAction(null)}
      />
    </AdminShell>
  );
}
