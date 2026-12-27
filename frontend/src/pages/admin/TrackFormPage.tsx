import {useEffect, useState, type FormEvent} from 'react';
import {ArrowLeft, Check, Search, X} from 'lucide-react';
import {
  createCatalogTrack,
  fetchCatalogProjects,
  fetchCatalogTrackById,
  fetchVersionTypes,
  formatApiErrorDetails,
  searchPrimaryTracks,
  updateCatalogTrack,
} from '../../api/catalog';
import {AdminShell} from '../../components/admin/AdminShell';
import type {
  CatalogProjectSummaryDTO,
  ContentAccessLevel,
  TrackDTO,
  TrackStatus,
  TrackType,
  VersionTypeDTO,
} from '../../types/catalog';

interface TrackFormPageProps {
  currentPath: string;
  mode: 'create' | 'edit';
  trackId?: string;
  prefill?: {
    projectId?: string;
    trackType?: TrackType;
    parentTrackId?: string;
  };
  onSuccess: (track: TrackDTO, message: string) => void;
  onNavigate: (path: string) => void;
}

export function TrackFormPage({
  currentPath,
  mode,
  trackId,
  prefill,
  onSuccess,
  onNavigate,
}: TrackFormPageProps) {
  const [projects, setProjects] = useState<CatalogProjectSummaryDTO[]>([]);
  const [versionTypes, setVersionTypes] = useState<VersionTypeDTO[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [projectChangeNotice, setProjectChangeNotice] = useState<string | null>(null);

  const [projectId, setProjectId] = useState(prefill?.projectId ?? '');
  const [title, setTitle] = useState('');
  const [trackType, setTrackType] = useState<TrackType>(prefill?.trackType ?? 'PRIMARY');
  const [versionTypeId, setVersionTypeId] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [description, setDescription] = useState('');
  const [durationSeconds, setDurationSeconds] = useState('');
  const [status, setStatus] = useState<TrackStatus>('DRAFT');
  const [accessLevel, setAccessLevel] = useState<ContentAccessLevel>('RESTRICTED');
  const [allowLocalPlayback, setAllowLocalPlayback] = useState(false);
  const [allowDownload, setAllowDownload] = useState(false);

  // Busca e seleção de música-mãe (somente PRIMARY e do mesmo projeto)
  const [selectedParent, setSelectedParent] = useState<TrackDTO | null>(null);
  const [parentSearchTerm, setParentSearchTerm] = useState('');
  const [parentResults, setParentResults] = useState<TrackDTO[]>([]);
  const [searchingParents, setSearchingParents] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadInitial = async () => {
      setLoadingInit(true);
      setErrorMsg(null);
      try {
        const [projList, vtList] = await Promise.all([
          fetchCatalogProjects(),
          fetchVersionTypes(true),
        ]);
        if (cancelled) return;
        setProjects(projList);
        setVersionTypes(vtList);

        if (mode === 'edit' && trackId) {
          const existing = await fetchCatalogTrackById(trackId, false);
          if (cancelled) return;
          setProjectId(existing.projectId);
          setTitle(existing.title);
          setTrackType(existing.trackType);
          setVersionTypeId(existing.versionTypeId ?? '');
          setVersionLabel(existing.versionLabel ?? '');
          setDescription(existing.description ?? '');
          setDurationSeconds(
            existing.durationSeconds !== null ? String(existing.durationSeconds) : ''
          );
          setStatus(existing.status);
          setAccessLevel(existing.accessLevel);
          setAllowLocalPlayback(existing.allowLocalPlayback);
          setAllowDownload(existing.allowDownload);
          if (existing.trackType === 'DERIVED' && existing.parentTrackId) {
            try {
              const parent = await fetchCatalogTrackById(existing.parentTrackId, false);
              if (!cancelled) setSelectedParent(parent);
            } catch {
              if (!cancelled) setSelectedParent(null);
            }
          }
        } else if (prefill?.parentTrackId) {
          const parent = await fetchCatalogTrackById(prefill.parentTrackId, false);
          if (cancelled) return;
          if (parent.trackType === 'PRIMARY') {
            setSelectedParent(parent);
            setProjectId(parent.projectId);
            setTrackType('DERIVED');
          }
        }
      } catch (err) {
        if (!cancelled) setErrorMsg(formatApiErrorDetails(err));
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    };
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [mode, trackId, prefill?.parentTrackId]);

  // Busca dinâmica de músicas principais restrita ao projeto selecionado
  useEffect(() => {
    if (trackType !== 'DERIVED' || !projectId) {
      setParentResults([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingParents(true);
      try {
        const list = await searchPrimaryTracks({
          projectId,
          search: parentSearchTerm,
        });
        if (!cancelled) {
          setParentResults(list.filter((t) => t.id !== trackId && t.trackType === 'PRIMARY'));
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(formatApiErrorDetails(err));
          setParentResults([]);
        }
      } finally {
        if (!cancelled) setSearchingParents(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trackType, projectId, parentSearchTerm, trackId]);

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    setProjectChangeNotice(null);

    // Regra obrigatória: alterar o projeto após selecionar música-mãe limpa a seleção.
    if (selectedParent && selectedParent.projectId !== nextProjectId) {
      setSelectedParent(null);
      setParentSearchTerm('');
      setProjectChangeNotice(
        'A música-mãe anteriormente selecionada pertencia a outro projeto e foi removida. Selecione uma música principal compatível com o novo projeto.'
      );
    }
  };

  const handleTrackTypeChange = (nextType: TrackType) => {
    setTrackType(nextType);
    if (nextType === 'PRIMARY') {
      setSelectedParent(null);
      setParentSearchTerm('');
      setProjectChangeNotice(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!projectId) {
      setErrorMsg('Selecione um projeto musical obrigatório.');
      return;
    }

    if (!title.trim()) {
      setErrorMsg('Informe o título da música.');
      return;
    }

    if (trackType === 'DERIVED') {
      if (!selectedParent) {
        setErrorMsg('Uma versão derivada precisa estar vinculada a uma música principal.');
        return;
      }
      if (selectedParent.projectId !== projectId) {
        setErrorMsg('A música principal selecionada pertence a outro projeto musical.');
        return;
      }
    }

    const parsedDuration =
      durationSeconds.trim().length > 0 ? Number(durationSeconds.trim()) : null;
    if (parsedDuration !== null && (!Number.isInteger(parsedDuration) || parsedDuration < 0)) {
      setErrorMsg('A duração deve ser um número inteiro de segundos maior ou igual a zero.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        projectId,
        trackType,
        parentTrackId: trackType === 'DERIVED' ? selectedParent!.id : null,
        versionTypeId: versionTypeId || null,
        title: title.trim(),
        versionLabel: versionLabel.trim() || null,
        description: description.trim() || null,
        durationSeconds: parsedDuration,
        status,
        accessLevel,
        allowLocalPlayback,
        allowDownload,
      };

      const saved =
        mode === 'edit' && trackId
          ? await updateCatalogTrack(trackId, payload)
          : await createCatalogTrack(payload);

      onSuccess(
        saved,
        mode === 'edit'
          ? `Música "${saved.title}" atualizada com sucesso.`
          : `Música "${saved.title}" cadastrada com sucesso.`
      );
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProject = projects.find((p) => p.id === projectId) ?? null;

  return (
    <AdminShell
      currentPath={currentPath}
      title={mode === 'edit' ? 'Editar Música' : 'Cadastrar Música'}
      subtitle="Defina o projeto musical, o tipo (principal ou versão derivada), metadados e permissões independentes."
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => onNavigate('/config/catalogo')}
          className="inline-flex items-center gap-2 px-4 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Voltar ao catálogo
        </button>
      }
    >
      {loadingInit ? (
        <div className="border border-graphite-border bg-graphite-elevated p-10 text-center font-mono text-xs uppercase tracking-widest text-light-ink-muted">
          Carregando formulário...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="max-w-4xl border border-graphite-border bg-graphite-elevated p-6 sm:p-8 flex flex-col gap-6"
          noValidate
        >
          {errorMsg && (
            <div className="border border-signal bg-signal/10 px-4 py-3 text-sm text-light-ink">
              {errorMsg}
            </div>
          )}

          {projectChangeNotice && (
            <div className="border border-amber-500/40 bg-amber-950/25 px-4 py-3 text-sm text-amber-200">
              {projectChangeNotice}
            </div>
          )}

          {/* Bloco 1: Projeto & Tipo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Projeto musical *
              </span>
              <select
                required
                value={projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
              >
                <option value="">Selecione um projeto...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Tipo de música *
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleTrackTypeChange('PRIMARY')}
                  className={`px-3 py-3 font-mono text-xs uppercase tracking-widest border cursor-pointer transition-colors ${
                    trackType === 'PRIMARY'
                      ? 'border-signal bg-signal/20 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted hover:text-light-ink'
                  }`}
                >
                  Principal
                </button>
                <button
                  type="button"
                  onClick={() => handleTrackTypeChange('DERIVED')}
                  className={`px-3 py-3 font-mono text-xs uppercase tracking-widest border cursor-pointer transition-colors ${
                    trackType === 'DERIVED'
                      ? 'border-signal bg-signal/20 text-light-ink font-bold'
                      : 'border-graphite-border bg-graphite text-light-ink-muted hover:text-light-ink'
                  }`}
                >
                  Versão derivada
                </button>
              </div>
            </div>
          </div>

          {/* Bloco condicional: Busca e seleção de música-mãe */}
          {trackType === 'DERIVED' && (
            <div className="border border-signal/40 bg-graphite p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-signal">
                  Música principal (mãe) *
                </span>
                <p className="font-body text-xs text-light-ink-muted">
                  A busca lista exclusivamente músicas principais do projeto{' '}
                  <strong className="text-light-ink">
                    {selectedProject ? selectedProject.name : 'selecionado'}
                  </strong>
                  .
                </p>
              </div>

              {!projectId ? (
                <div className="border border-graphite-border bg-graphite-elevated px-4 py-3 text-xs font-mono text-amber-300">
                  Selecione primeiro o projeto musical para localizar a música principal.
                </div>
              ) : selectedParent ? (
                <div className="border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-body text-sm font-semibold text-light-ink truncate">
                        {selectedParent.title}
                      </p>
                      <p className="font-mono text-[10px] uppercase tracking-widest text-emerald-300">
                        Projeto: {selectedParent.project?.name ?? selectedProject?.name} · Principal
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedParent(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                    Trocar
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-light-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={parentSearchTerm}
                      onChange={(e) => setParentSearchTerm(e.target.value)}
                      placeholder="Buscar música principal pelo título..."
                      className="w-full bg-graphite-elevated border border-graphite-border pl-9 pr-4 py-2.5 text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="border border-graphite-border bg-graphite-elevated max-h-56 overflow-y-auto divide-y divide-graphite-border">
                    {searchingParents ? (
                      <div className="px-4 py-3 font-mono text-xs text-light-ink-muted">
                        Buscando músicas principais...
                      </div>
                    ) : parentResults.length === 0 ? (
                      <div className="px-4 py-3 font-body text-xs text-light-ink-muted">
                        Nenhuma música principal encontrada em{' '}
                        <strong className="text-light-ink">{selectedProject?.name}</strong>.
                      </div>
                    ) : (
                      parentResults.map((candidate) => (
                        <button
                          key={candidate.id}
                          type="button"
                          onClick={() => {
                            setSelectedParent(candidate);
                            setProjectChangeNotice(null);
                          }}
                          className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-graphite transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="font-body text-sm font-semibold text-light-ink truncate">
                              {candidate.title}
                            </p>
                            <p className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                              {candidate.project?.name ?? selectedProject?.name}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] uppercase tracking-widest text-signal shrink-0">
                            Selecionar
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bloco 2: Identificação */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
            <label className="sm:col-span-8 flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Título *
              </span>
              <input
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  trackType === 'DERIVED'
                    ? 'Ex.: Música 1 — Festival Version'
                    : 'Ex.: Música 1'
                }
                className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </label>

            <label className="sm:col-span-4 flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Tipo de versão
              </span>
              <select
                value={versionTypeId}
                onChange={(e) => setVersionTypeId(e.target.value)}
                className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
              >
                <option value="">Não especificado</option>
                {versionTypes.map((vt) => (
                  <option key={vt.id} value={vt.id}>
                    {vt.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <label className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Rótulo exibido (opcional)
              </span>
              <input
                type="text"
                maxLength={120}
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Ex.: Festival Edit v2"
                className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Duração em segundos
              </span>
              <input
                type="number"
                min={0}
                max={86400}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
                placeholder="Ex.: 215"
                className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                Situação *
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TrackStatus)}
                className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal"
              >
                <option value="DRAFT">Rascunho</option>
                <option value="PUBLISHED">Publicada</option>
                <option value="ARCHIVED">Arquivada</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
              Descrição (opcional)
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notas editoriais, contexto da versão ou observações internas..."
              className="bg-graphite border border-graphite-border px-4 py-3 text-sm text-light-ink focus:outline-none focus:border-signal resize-y"
            />
          </label>

          {/* Bloco 3: Permissões Independentes */}
          <div className="border-t border-graphite-border pt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-light-ink">
                Permissões e disponibilidade (independentes)
              </span>
              <p className="font-body text-xs text-light-ink-muted">
                Estas configurações são validadas e respeitadas diretamente pelo backend.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex flex-col gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Nível de acesso
                </span>
                <select
                  value={accessLevel}
                  onChange={(e) => setAccessLevel(e.target.value as ContentAccessLevel)}
                  className="bg-graphite border border-graphite-border px-3 py-2.5 text-sm text-light-ink focus:outline-none focus:border-signal"
                >
                  <option value="RESTRICTED">Restrito (interno)</option>
                  <option value="DJ_ONLY">Exclusivo DJ Network</option>
                  <option value="PUBLIC">Público</option>
                </select>
              </label>

              <label className="border border-graphite-border bg-graphite px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex flex-col gap-0.5">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink">
                    Reprodução local
                  </span>
                  <span className="font-body text-[11px] text-light-ink-muted">
                    {allowLocalPlayback ? 'Permitida' : 'Bloqueada'}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={allowLocalPlayback}
                  onChange={(e) => setAllowLocalPlayback(e.target.checked)}
                  className="w-4 h-4 accent-signal cursor-pointer"
                />
              </label>

              <label className="border border-graphite-border bg-graphite px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
                <span className="flex flex-col gap-0.5">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-light-ink">
                    Download
                  </span>
                  <span className="font-body text-[11px] text-light-ink-muted">
                    {allowDownload ? 'Permitido' : 'Bloqueado'}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                  className="w-4 h-4 accent-signal cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="border border-graphite-border bg-graphite px-4 py-3 text-xs font-body text-light-ink-muted leading-relaxed">
            <strong className="text-light-ink">ISRC e arquivo de áudio:</strong> após salvar esta
            música ou versão, abra os detalhes dela para cadastrar as{' '}
            <strong className="text-light-ink">Gravações (fonogramas)</strong>, informar o ISRC
            (se houver) e enviar o arquivo de áudio correspondente.
          </div>

          <div className="pt-4 border-t border-graphite-border flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/config/catalogo')}
              className="px-5 py-3 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              {submitting
                ? 'Salvando...'
                : mode === 'edit'
                  ? 'Salvar alterações'
                  : 'Cadastrar música'}
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
