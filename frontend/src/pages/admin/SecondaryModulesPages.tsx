import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, Image as ImageIcon, Link2, Lock, Pencil, Plus, Star, Trash2} from 'lucide-react';
import {
  createCatalogRelease,
  deleteCatalogRelease,
  discardStagedAsset,
  extractRecordingCover,
  fetchCatalogProjects,
  fetchCatalogPublications,
  fetchCatalogRecordings,
  fetchCatalogReleases,
  fetchCatalogTracks,
  fetchExternalPlatforms,
  fetchVersionTypes,
  formatApiErrorDetails,
  linkReleaseRecording,
  stageWizardCover,
  unlinkReleaseRecording,
  updateCatalogRelease,
  uploadReleaseCover,
} from '../../api/catalog';
import {AdminShell} from '../../components/admin/AdminShell';
import {ConfirmModal} from '../../components/admin/ConfirmModal';
import {CoverPicker, type CoverSelectionValue} from '../../components/admin/CoverPicker';
import {SmartlinkExtractorPanel} from '../../components/admin/SmartlinkExtractorPanel';
import type {
  CatalogProjectSummaryDTO,
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  PublicImageLibraryItemDTO,
  RecordingDTO,
  ReleaseDTO,
  ReleaseStatus,
  ReleaseType,
  TrackDTO,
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

const RELEASE_TYPE_OPTIONS: Array<{value: ReleaseType; label: string}> = [
  {value: 'SINGLE', label: 'Single'},
  {value: 'EP', label: 'EP'},
  {value: 'ALBUM', label: 'Álbum'},
  {value: 'REMIX_PACK', label: 'Remix Pack'},
  {value: 'OTHER', label: 'Outro'},
];

const RELEASE_STATUS_OPTIONS: Array<{value: ReleaseStatus; label: string}> = [
  {value: 'DRAFT', label: 'Rascunho'},
  {value: 'UPCOMING', label: 'Em breve'},
  {value: 'RELEASED', label: 'Lançado'},
  {value: 'ARCHIVED', label: 'Arquivado'},
];

const RELEASE_STATUS_LABELS: Record<ReleaseStatus, string> = {
  DRAFT: 'Rascunho',
  UPCOMING: 'Em breve',
  RELEASED: 'Lançado',
  ARCHIVED: 'Arquivado',
};

const RELEASE_TYPE_LABELS: Record<ReleaseType, string> = {
  SINGLE: 'Single',
  EP: 'EP',
  ALBUM: 'Álbum',
  REMIX_PACK: 'Remix Pack',
  OTHER: 'Outro',
};

interface ReleaseFormState {
  projectId: string;
  title: string;
  releaseType: ReleaseType | '';
  status: ReleaseStatus;
  releaseDate: string;
  isFeatured: boolean;
  showCountdown: boolean;
  upc: string;
  catalogNumber: string;
  distributorName: string;
  description: string;
  presaveUrl: string;
  smartlinkUrl: string;
}

function emptyReleaseForm(defaultProjectId = ''): ReleaseFormState {
  return {
    projectId: defaultProjectId,
    title: '',
    releaseType: 'SINGLE',
    status: 'RELEASED',
    releaseDate: '',
    isFeatured: false,
    showCountdown: false,
    upc: '',
    catalogNumber: '',
    distributorName: '',
    description: '',
    presaveUrl: '',
    smartlinkUrl: '',
  };
}

function releaseToForm(rel: ReleaseDTO): ReleaseFormState {
  return {
    projectId: rel.projectId,
    title: rel.title,
    releaseType: rel.releaseType ?? '',
    status: rel.status,
    releaseDate: rel.releaseDate ? rel.releaseDate.slice(0, 10) : '',
    isFeatured: rel.isFeatured,
    showCountdown: rel.showCountdown,
    upc: rel.upc ?? '',
    catalogNumber: rel.catalogNumber ?? '',
    distributorName: rel.distributorName ?? '',
    description: rel.description ?? '',
    presaveUrl: rel.presaveUrl ?? '',
    smartlinkUrl: rel.smartlinkUrl ?? '',
  };
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Sem data';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'});
}

export function AdminReleasesPage({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<ReleaseDTO[]>([]);
  const [projects, setProjects] = useState<CatalogProjectSummaryDTO[]>([]);
  const [recordings, setRecordings] = useState<RecordingDTO[]>([]);
  const [tracks, setTracks] = useState<TrackDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingReleaseId, setEditingReleaseId] = useState<string | null>(null);
  const [form, setForm] = useState<ReleaseFormState>(() => emptyReleaseForm());
  const [coverValue, setCoverValue] = useState<CoverSelectionValue | null>(null);
  const [coverExplicitlyRemoved, setCoverExplicitlyRemoved] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [extractingCover, setExtractingCover] = useState(false);
  const [pendingStagedCoverId, setPendingStagedCoverId] = useState<string | null>(null);
  const pendingCoverFileRef = useRef<File | null>(null);

  const [linkingReleaseId, setLinkingReleaseId] = useState<string | null>(null);
  const [selectedRecordingId, setSelectedRecordingId] = useState('');
  const [discNumber, setDiscNumber] = useState('1');
  const [trackNumber, setTrackNumber] = useState('1');

  const [deleteTarget, setDeleteTarget] = useState<ReleaseDTO | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<{
    releaseId: string;
    releaseTitle: string;
    recordingId: string;
    recordingTitle: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [relData, projData, recData, trackData] = await Promise.all([
        fetchCatalogReleases(),
        fetchCatalogProjects(),
        fetchCatalogRecordings(),
        fetchCatalogTracks({includeVersions: false}),
      ]);
      setItems(relData);
      setProjects(projData);
      setRecordings(recData);
      setTracks(trackData);
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const tracksById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);

  const editingRelease = useMemo(
    () => (editingReleaseId ? items.find((r) => r.id === editingReleaseId) ?? null : null),
    [editingReleaseId, items]
  );

  const editingLinkedRecordingWithAudio = useMemo(() => {
    if (!editingRelease) return null;
    for (const link of editingRelease.recordings) {
      const fullRec = recordings.find((r) => r.id === link.recordingId);
      if (fullRec?.audioAssetId) return fullRec;
    }
    return null;
  }, [editingRelease, recordings]);

  const discardPendingCover = () => {
    pendingCoverFileRef.current = null;
    if (pendingStagedCoverId) {
      void discardStagedAsset(pendingStagedCoverId).catch(() => {});
      setPendingStagedCoverId(null);
    }
  };

  const openCreateForm = () => {
    discardPendingCover();
    setEditingReleaseId(null);
    setForm(emptyReleaseForm(projects[0]?.id ?? ''));
    setCoverValue(null);
    setCoverExplicitlyRemoved(false);
    setFormOpen(true);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const openEditForm = (rel: ReleaseDTO) => {
    discardPendingCover();
    setEditingReleaseId(rel.id);
    setForm(releaseToForm(rel));
    setCoverValue(
      rel.coverAsset?.publicUrl
        ? {
            origin: 'existing',
            previewUrl: rel.coverAsset.publicUrl,
            label: rel.coverAsset.originalName,
            width: rel.coverAsset.width,
            height: rel.coverAsset.height,
            sizeBytes: rel.coverAsset.sizeBytes,
            mediaAssetId: rel.coverAsset.id,
          }
        : null
    );
    setCoverExplicitlyRemoved(false);
    setFormOpen(true);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const closeForm = () => {
    discardPendingCover();
    setFormOpen(false);
    setEditingReleaseId(null);
    setCoverValue(null);
    setCoverExplicitlyRemoved(false);
  };

  const handleCoverUploadFile = async (file: File) => {
    setCoverBusy(true);
    setErrorMsg(null);
    try {
      if (editingReleaseId) {
        const res = await uploadReleaseCover(editingReleaseId, file, false);
        setCoverValue({
          origin: 'upload',
          previewUrl: res.coverAsset.publicUrl ?? '',
          label: res.coverAsset.originalName,
          width: res.coverAsset.width,
          height: res.coverAsset.height,
          sizeBytes: res.coverAsset.sizeBytes,
          mediaAssetId: res.coverAsset.id,
        });
        setCoverExplicitlyRemoved(false);
        setSuccessMsg('Capa enviada e vinculada ao lançamento.');
        await loadData();
      } else {
        discardPendingCover();
        const staged = await stageWizardCover(file);
        pendingCoverFileRef.current = file;
        setPendingStagedCoverId(staged.stagingId);
        setCoverValue({
          origin: 'upload',
          previewUrl: staged.previewUrl,
          label: staged.originalName,
          width: staged.width,
          height: staged.height,
          sizeBytes: staged.sizeBytes,
          stagingId: staged.stagingId,
        });
        setCoverExplicitlyRemoved(false);
      }
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setCoverBusy(false);
    }
  };

  const handleSelectLibraryCover = (item: PublicImageLibraryItemDTO) => {
    discardPendingCover();
    setCoverValue({
      origin: 'library',
      previewUrl: item.publicUrl,
      label: item.originalName,
      width: item.width,
      height: item.height,
      sizeBytes: item.sizeBytes,
      mediaAssetId: item.id,
    });
    setCoverExplicitlyRemoved(false);
  };

  const handleRemoveCover = () => {
    discardPendingCover();
    setCoverValue(null);
    setCoverExplicitlyRemoved(true);
  };

  const handleExtractCoverFromLinkedAudio = async () => {
    if (!editingReleaseId || !editingLinkedRecordingWithAudio) return;
    setExtractingCover(true);
    setErrorMsg(null);
    try {
      const res = await extractRecordingCover(editingLinkedRecordingWithAudio.id, {
        releaseId: editingReleaseId,
        overwrite: false,
      });
      setCoverValue({
        origin: 'embedded',
        previewUrl: res.coverAsset.publicUrl ?? '',
        label: res.coverAsset.originalName,
        width: res.coverAsset.width,
        height: res.coverAsset.height,
        sizeBytes: res.coverAsset.sizeBytes,
        mediaAssetId: res.coverAsset.id,
      });
      setCoverExplicitlyRemoved(false);
      setSuccessMsg('Capa extraída do áudio vinculado e aplicada ao lançamento.');
      await loadData();
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setExtractingCover(false);
    }
  };

  const handleSaveRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.projectId || !form.title.trim()) {
      setErrorMsg('Informe o projeto e o título do lançamento.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const coverAssetIdPatch: string | null | undefined = coverExplicitlyRemoved
      ? null
      : coverValue?.mediaAssetId
        ? coverValue.mediaAssetId
        : undefined;

    const payload = {
      projectId: form.projectId,
      title: form.title.trim(),
      releaseType: form.releaseType || null,
      status: form.status,
      releaseDate: form.releaseDate ? form.releaseDate : null,
      isFeatured: form.isFeatured,
      showCountdown: form.showCountdown,
      upc: form.upc.trim() || null,
      catalogNumber: form.catalogNumber.trim() || null,
      distributorName: form.distributorName.trim() || null,
      description: form.description.trim() || null,
      presaveUrl: form.presaveUrl.trim() || null,
      smartlinkUrl: form.smartlinkUrl.trim() || null,
      ...(coverAssetIdPatch !== undefined ? {coverAssetId: coverAssetIdPatch} : {}),
    };

    try {
      if (editingReleaseId) {
        await updateCatalogRelease(editingReleaseId, payload);
        setSuccessMsg(`Lançamento "${payload.title}" atualizado.`);
      } else {
        const created = await createCatalogRelease(payload);
        if (pendingCoverFileRef.current) {
          await uploadReleaseCover(created.id, pendingCoverFileRef.current, false);
          discardPendingCover();
          setSuccessMsg(`Lançamento "${payload.title}" criado com a capa enviada.`);
        } else {
          setSuccessMsg(`Lançamento "${payload.title}" criado.`);
        }
      }
      closeForm();
      await loadData();
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const openLinkRecordingForm = (rel: ReleaseDTO) => {
    const linkedIds = new Set(rel.recordings.map((r) => r.recordingId));
    const available = recordings.filter((rec) => !linkedIds.has(rec.id));
    const sameProject = available.filter((rec) => tracksById.get(rec.trackId)?.projectId === rel.projectId);
    const nextTrack = Math.max(0, ...rel.recordings.map((r) => r.trackNumber)) + 1;
    setLinkingReleaseId(rel.id);
    setSelectedRecordingId((sameProject[0] ?? available[0])?.id ?? '');
    setDiscNumber('1');
    setTrackNumber(String(nextTrack));
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleLinkRecording = async (e: React.FormEvent, releaseId: string) => {
    e.preventDefault();
    if (!selectedRecordingId) {
      setErrorMsg('Selecione uma gravação para vincular.');
      return;
    }
    const parsedDisc = Number.parseInt(discNumber, 10);
    const parsedTrack = Number.parseInt(trackNumber, 10);
    if (!Number.isFinite(parsedDisc) || parsedDisc < 1 || !Number.isFinite(parsedTrack) || parsedTrack < 1) {
      setErrorMsg('Disco e número da faixa devem ser inteiros maiores ou iguais a 1.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await linkReleaseRecording(releaseId, {
        recordingId: selectedRecordingId,
        discNumber: parsedDisc,
        trackNumber: parsedTrack,
      });
      setLinkingReleaseId(null);
      setSuccessMsg('Gravação vinculada ao lançamento.');
      await loadData();
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteCatalogRelease(deleteTarget.id);
      setSuccessMsg(`Lançamento "${deleteTarget.title}" excluído.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setDeleteTarget(null);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await unlinkReleaseRecording(unlinkTarget.releaseId, unlinkTarget.recordingId);
      setSuccessMsg(
        `Gravação "${unlinkTarget.recordingTitle}" desvinculada de "${unlinkTarget.releaseTitle}".`
      );
      setUnlinkTarget(null);
      await loadData();
    } catch (err) {
      setUnlinkTarget(null);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      currentPath={currentPath}
      title="Lançamentos"
      subtitle="Singles, EPs, álbuns e remix packs vinculados N:N às gravações."
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center gap-2 px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
        >
          <Plus className="w-3.5 h-3.5" />
          Novo lançamento
        </button>
      }
    >
      <div className="flex flex-col gap-5">
        <ModuleNotice text="Regra de publicação na página pública do projeto: Música (Publicada + Pública) → Gravação (fonograma) → Lançamento (Lançado). Marque 'Destaque' no lançamento para exibi-lo na área de destaque principal." />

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

        {formOpen && (
          <form
            onSubmit={(e) => void handleSaveRelease(e)}
            className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4"
          >
            <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal border-b border-graphite-border pb-3">
              {editingReleaseId ? 'Editar lançamento' : 'Novo lançamento'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Projeto *
                </span>
                <select
                  value={form.projectId}
                  onChange={(e) => setForm((prev) => ({...prev, projectId: e.target.value}))}
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
                  required
                >
                  <option value="">Selecione um projeto</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.projectCode})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-1 lg:col-span-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Título *
                </span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({...prev, title: e.target.value}))}
                  placeholder="Ex.: Nome oficial do single, EP ou álbum"
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
                  required
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Tipo
                </span>
                <select
                  value={form.releaseType}
                  onChange={(e) =>
                    setForm((prev) => ({...prev, releaseType: e.target.value as ReleaseType | ''}))
                  }
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
                >
                  <option value="">Não especificado</option>
                  {RELEASE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Status *
                </span>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((prev) => ({...prev, status: e.target.value as ReleaseStatus}))
                  }
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
                  required
                >
                  {RELEASE_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Data de lançamento
                </span>
                <input
                  type="date"
                  value={form.releaseDate}
                  onChange={(e) => setForm((prev) => ({...prev, releaseDate: e.target.value}))}
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:outline-none focus:border-signal"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  UPC / EAN
                </span>
                <input
                  type="text"
                  value={form.upc}
                  onChange={(e) => setForm((prev) => ({...prev, upc: e.target.value}))}
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:outline-none focus:border-signal"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Número de catálogo
                </span>
                <input
                  type="text"
                  value={form.catalogNumber}
                  onChange={(e) => setForm((prev) => ({...prev, catalogNumber: e.target.value}))}
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:outline-none focus:border-signal"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Distribuidora
                </span>
                <input
                  type="text"
                  value={form.distributorName}
                  onChange={(e) => setForm((prev) => ({...prev, distributorName: e.target.value}))}
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  URL de Pre-save
                </span>
                <input
                  type="url"
                  value={form.presaveUrl}
                  onChange={(e) => setForm((prev) => ({...prev, presaveUrl: e.target.value}))}
                  placeholder="https://..."
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:outline-none focus:border-signal"
                />
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  URL Smartlink
                </span>
                <input
                  type="url"
                  value={form.smartlinkUrl}
                  onChange={(e) => setForm((prev) => ({...prev, smartlinkUrl: e.target.value}))}
                  placeholder="https://..."
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm font-mono text-light-ink focus:outline-none focus:border-signal"
                />
              </label>

              <label className="flex flex-col gap-1.5 md:col-span-2 lg:col-span-3">
                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                  Descrição
                </span>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({...prev, description: e.target.value}))}
                  className="bg-graphite border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal"
                />
              </label>
            </div>

            {editingReleaseId && (
              <SmartlinkExtractorPanel
                releaseId={editingReleaseId}
                smartlinkUrl={form.smartlinkUrl}
                onImported={async () => {
                  await loadData();
                }}
              />
            )}

            <div className="pt-4 border-t border-graphite-border flex flex-col gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-signal">
                Capa oficial do lançamento
              </span>
              <CoverPicker
                value={coverValue}
                projectId={form.projectId}
                projects={projects}
                uploading={coverBusy}
                extractingEmbedded={extractingCover}
                hasAudioContext={Boolean(editingLinkedRecordingWithAudio)}
                extractActionLabel="Extrair capa do áudio vinculado"
                onUseEmbedded={
                  editingReleaseId && editingLinkedRecordingWithAudio
                    ? () => void handleExtractCoverFromLinkedAudio()
                    : undefined
                }
                onUploadFile={(file) => void handleCoverUploadFile(file)}
                onSelectLibraryItem={handleSelectLibraryCover}
                onRemove={handleRemoveCover}
                helperText={
                  editingReleaseId
                    ? 'A capa é salva em Release.coverAssetId. Uploads manuais e extrações ID3/APIC são aplicados imediatamente ao lançamento.'
                    : 'Você pode escolher uma imagem da biblioteca ou enviar um arquivo JPG/PNG/WebP — ele será vinculado assim que o lançamento for criado.'
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-graphite-border">
              <label className="inline-flex items-center gap-2 text-sm text-light-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm((prev) => ({...prev, isFeatured: e.target.checked}))}
                  className="accent-signal"
                />
                Exibir como destaque principal do projeto
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-light-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showCountdown}
                  onChange={(e) => setForm((prev) => ({...prev, showCountdown: e.target.checked}))}
                  className="accent-signal"
                />
                Exibir contagem regressiva (quando Em breve)
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? 'Salvando...'
                  : editingReleaseId
                    ? 'Salvar alterações'
                    : 'Criar lançamento'}
              </button>
              <button
                type="button"
                onClick={closeForm}
                className="px-5 py-2.5 border border-graphite-border font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando lançamentos...
          </div>
        ) : items.length === 0 ? (
          <div className="border border-graphite-border bg-graphite-elevated p-8 text-center flex flex-col items-center gap-3">
            <p className="font-body text-sm text-light-ink-muted">
              Nenhum lançamento cadastrado ainda.
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 px-4 py-2 border border-signal text-signal font-mono text-xs uppercase tracking-widest hover:bg-signal/10 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar primeiro lançamento
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {items.map((rel) => {
              const linkedIds = new Set(rel.recordings.map((r) => r.recordingId));
              const availableRecordings = recordings
                .filter((rec) => !linkedIds.has(rec.id))
                .sort((a, b) => {
                  const aSame = tracksById.get(a.trackId)?.projectId === rel.projectId ? 0 : 1;
                  const bSame = tracksById.get(b.trackId)?.projectId === rel.projectId ? 0 : 1;
                  return aSame - bSame;
                });

              return (
                <div
                  key={rel.id}
                  className="border border-graphite-border bg-graphite-elevated p-5 flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 border border-graphite-border bg-graphite shrink-0 overflow-hidden flex items-center justify-center">
                        {rel.coverAsset?.publicUrl ? (
                          <img
                            src={rel.coverAsset.publicUrl}
                            alt={`Capa do lançamento ${rel.title}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-light-ink-muted/50" />
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-extrabold uppercase tracking-tight text-light-ink">
                            {rel.title}
                          </h3>
                          <span className="font-mono text-[10px] uppercase tracking-widest border border-graphite-border px-2 py-0.5 text-light-ink-muted">
                            {rel.project?.name ?? rel.projectId}
                          </span>
                          {rel.releaseType && (
                            <span className="font-mono text-[10px] uppercase tracking-widest border border-graphite-border px-2 py-0.5 text-light-ink-muted">
                              {RELEASE_TYPE_LABELS[rel.releaseType]}
                            </span>
                          )}
                          <span
                            className={`font-mono text-[10px] uppercase tracking-widest border px-2 py-0.5 ${
                              rel.status === 'RELEASED'
                                ? 'border-emerald-500/50 text-emerald-300'
                                : rel.status === 'UPCOMING'
                                  ? 'border-amber-500/50 text-amber-300'
                                  : 'border-graphite-border text-light-ink-muted'
                            }`}
                          >
                            {RELEASE_STATUS_LABELS[rel.status]}
                          </span>
                          {rel.isFeatured && (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest border border-signal/60 px-2 py-0.5 text-signal">
                              <Star className="w-3 h-3" />
                              Destaque
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-xs text-light-ink-muted">
                          Data: {formatShortDate(rel.releaseDate)}
                          {rel.upc ? ` · UPC ${rel.upc}` : ''}
                          {rel.catalogNumber ? ` · Cat. ${rel.catalogNumber}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(rel)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-graphite-border font-mono text-[11px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rel)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-signal/50 font-mono text-[11px] uppercase tracking-widest text-signal hover:bg-signal/15 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Excluir
                      </button>
                    </div>
                  </div>

                  {/* Gravações vinculadas */}
                  <div className="border-t border-graphite-border pt-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-light-ink-muted">
                        Gravações vinculadas ({rel.recordings.length})
                      </span>
                      {linkingReleaseId !== rel.id && (
                        <button
                          type="button"
                          onClick={() => openLinkRecordingForm(rel)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          Vincular gravação
                        </button>
                      )}
                    </div>

                    {linkingReleaseId === rel.id && (
                      <form
                        onSubmit={(e) => void handleLinkRecording(e, rel.id)}
                        className="border border-graphite-border bg-graphite p-4 flex flex-col gap-3"
                      >
                        {availableRecordings.length === 0 ? (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-light-ink-muted">
                              Não há outras gravações disponíveis para vincular. Crie uma gravação
                              na seção <strong className="text-light-ink">05 · Gravações e ISRC</strong>{' '}
                              da música correspondente.
                            </p>
                            <button
                              type="button"
                              onClick={() => setLinkingReleaseId(null)}
                              className="px-3 py-1.5 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                            >
                              Fechar
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                              <label className="flex flex-col gap-1 md:col-span-8">
                                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                                  Gravação (fonograma)
                                </span>
                                <select
                                  value={selectedRecordingId}
                                  onChange={(e) => setSelectedRecordingId(e.target.value)}
                                  className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-xs text-light-ink focus:outline-none focus:border-signal"
                                  required
                                >
                                  {availableRecordings.map((rec) => {
                                    const parentTrack = tracksById.get(rec.trackId);
                                    const projLabel =
                                      parentTrack?.project?.name ?? parentTrack?.projectId ?? 'Projeto';
                                    const sameProj = parentTrack?.projectId === rel.projectId;
                                    return (
                                      <option key={rec.id} value={rec.id}>
                                        {sameProj ? '' : `[Outro projeto: ${projLabel}] `}
                                        {rec.title} — {parentTrack?.title ?? 'Música'} ({projLabel})
                                        {rec.isrc ? ` · ISRC ${rec.isrc}` : ''}
                                      </option>
                                    );
                                  })}
                                </select>
                              </label>
                              <label className="flex flex-col gap-1 md:col-span-2">
                                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                                  Disco
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={discNumber}
                                  onChange={(e) => setDiscNumber(e.target.value)}
                                  className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-xs font-mono text-light-ink focus:outline-none focus:border-signal"
                                  required
                                />
                              </label>
                              <label className="flex flex-col gap-1 md:col-span-2">
                                <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                                  Faixa
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  max={999}
                                  value={trackNumber}
                                  onChange={(e) => setTrackNumber(e.target.value)}
                                  className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-xs font-mono text-light-ink focus:outline-none focus:border-signal"
                                  required
                                />
                              </label>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="submit"
                                disabled={saving}
                                className="px-4 py-2 bg-signal text-signal-ink font-mono text-[11px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                              >
                                {saving ? 'Vinculando...' : 'Confirmar vínculo'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setLinkingReleaseId(null)}
                                className="px-4 py-2 border border-graphite-border font-mono text-[11px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          </>
                        )}
                      </form>
                    )}

                    {rel.recordings.length === 0 ? (
                      <p className="text-xs text-light-ink-muted">
                        Nenhuma gravação vinculada a este lançamento.
                      </p>
                    ) : (
                      <div className="divide-y divide-graphite-border border border-graphite-border bg-graphite">
                        {rel.recordings.map((item) => {
                          const parentTrack = tracksById.get(item.recording.trackId);
                          return (
                            <div
                              key={item.id}
                              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-mono text-light-ink-muted">
                                  Disco {item.discNumber} · Faixa {item.trackNumber}
                                </span>
                                <span className="text-light-ink font-semibold">
                                  {item.recording.title}
                                </span>
                                {parentTrack && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigate(`/config/catalogo/${parentTrack.id}`)}
                                    className="font-mono text-[10px] uppercase tracking-wider text-signal hover:underline cursor-pointer"
                                  >
                                    {parentTrack.title}
                                  </button>
                                )}
                                {item.recording.isrc && (
                                  <span className="font-mono text-[10px] text-light-ink-muted">
                                    ISRC {item.recording.isrc}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setUnlinkTarget({
                                    releaseId: rel.id,
                                    releaseTitle: rel.title,
                                    recordingId: item.recordingId,
                                    recordingTitle: item.recording.title,
                                  })
                                }
                                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-light-ink-muted hover:text-signal cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Desvincular
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Excluir lançamento"
        description={`Tem certeza de que deseja excluir o lançamento "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Excluir"
        destructive
        busy={saving}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={unlinkTarget !== null}
        title="Desvincular gravação"
        description={`Remover "${unlinkTarget?.recordingTitle ?? ''}" do lançamento "${unlinkTarget?.releaseTitle ?? ''}"?`}
        confirmLabel="Desvincular"
        destructive
        busy={saving}
        onConfirm={() => void handleConfirmUnlink()}
        onCancel={() => setUnlinkTarget(null)}
      />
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
