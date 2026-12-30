import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAdminSoundGenre,
  deleteAdminSoundGenre,
  deleteAdminSoundIdentity,
  fetchAdminProjectSoundIdentities,
  fetchAdminSoundGenres,
  fetchAdminSoundIdentity,
  saveAdminSoundIdentity,
  updateAdminSoundGenre,
} from '../../api/soundIdentity';
import {formatApiErrorDetails} from '../../api/catalog';
import {ApiClientError} from '../../api/client';
import {AdminShell} from '../../components/admin/AdminShell';
import {ConfirmModal} from '../../components/admin/ConfirmModal';
import {ToastNotice} from '../../components/FeedbackStates';
import type {
  AdminProjectSoundIdentitySummaryDTO,
  SoundGenreDTO,
  SoundGenreUsageProjectDTO,
  SoundIdentityRegistrationStatus,
  UpsertSoundIdentityPayload,
} from '../../types/soundIdentity';

interface SoundIdentityPageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

type EditorTab = 'essence' | 'genres' | 'production' | 'atmosphere' | 'publish';

const TABS: Array<{id: EditorTab; label: string; shortLabel: string}> = [
  {id: 'essence', label: 'A. Essência sonora', shortLabel: 'A. Essência'},
  {id: 'genres', label: 'B. Gêneros musicais', shortLabel: 'B. Gêneros'},
  {id: 'production', label: 'C. Produção musical', shortLabel: 'C. Produção'},
  {id: 'atmosphere', label: 'D. Atmosfera e experiência', shortLabel: 'D. Atmosfera'},
  {id: 'publish', label: 'E. Publicação', shortLabel: 'E. Publicação'},
];

const EMPTY_FORM: UpsertSoundIdentityPayload = {
  sectionTitle: '',
  essence: '',
  influences: null,
  productionCharacteristics: null,
  vocals: null,
  instrumentation: null,
  atmosphere: null,
  experience: null,
  highlights: [],
  primaryGenreIds: [],
  secondaryGenreIds: [],
  isPublished: false,
};

function StatusBadge({status}: {status: SoundIdentityRegistrationStatus}) {
  if (status === 'PUBLISHED') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest border border-emerald-500/40 text-emerald-300 bg-emerald-950/40">
        Publicado
      </span>
    );
  }
  if (status === 'DRAFT') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-300 bg-amber-950/30">
        Rascunho
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest border border-graphite-border text-light-ink-muted bg-graphite">
      Não cadastrado
    </span>
  );
}

function EditorialPreview({
  projectName,
  form,
  genresById,
}: {
  projectName: string;
  form: UpsertSoundIdentityPayload;
  genresById: Map<string, SoundGenreDTO>;
}) {
  const primaryGenres = form.primaryGenreIds
    .map((id) => genresById.get(id))
    .filter((g): g is SoundGenreDTO => Boolean(g));
  const secondaryGenres = form.secondaryGenreIds
    .map((id) => genresById.get(id))
    .filter((g): g is SoundGenreDTO => Boolean(g));

  const detailBlocks = [
    {label: 'Influências', value: form.influences},
    {label: 'Características da produção', value: form.productionCharacteristics},
    {label: 'Vocais', value: form.vocals},
    {label: 'Instrumentação', value: form.instrumentation},
  ].filter((b): b is {label: string; value: string} => Boolean(b.value && b.value.trim()));

  return (
    <div className="border border-graphite-border bg-graphite p-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-graphite-border">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
            Pré-visualização · {projectName}
          </span>
          <h3 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-light-ink">
            {form.sectionTitle.trim() || 'Título da seção'}
          </h3>
        </div>
        <StatusBadge status={form.isPublished ? 'PUBLISHED' : 'DRAFT'} />
      </div>

      {form.essence.trim() ? (
        <p className="font-body text-sm sm:text-base text-light-ink leading-relaxed max-w-3xl">
          {form.essence}
        </p>
      ) : (
        <p className="font-mono text-xs text-light-ink-muted">
          Preencha a essência sonora na aba A.
        </p>
      )}

      {(primaryGenres.length > 0 || secondaryGenres.length > 0) && (
        <div className="flex flex-col gap-3">
          {primaryGenres.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted mr-1">
                Principais:
              </span>
              {primaryGenres.map((g) => (
                <span
                  key={g.id}
                  className="px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider bg-signal text-signal-ink"
                >
                  {g.name}
                </span>
              ))}
            </div>
          )}
          {secondaryGenres.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted mr-1">
                Secundários:
              </span>
              {secondaryGenres.map((g) => (
                <span
                  key={g.id}
                  className="px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider border border-graphite-border text-light-ink-muted bg-graphite-elevated"
                >
                  {g.name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {detailBlocks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {detailBlocks.map((block) => (
            <div
              key={block.label}
              className="border border-graphite-border bg-graphite-elevated p-4 flex flex-col gap-2"
            >
              <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
                {block.label}
              </span>
              <p className="font-body text-sm text-light-ink-muted leading-relaxed">{block.value}</p>
            </div>
          ))}
        </div>
      )}

      {(form.atmosphere?.trim() || form.experience?.trim()) && (
        <div className="border-t border-graphite-border pt-4 flex flex-col gap-3">
          {form.atmosphere?.trim() && (
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
                Atmosfera
              </span>
              <p className="font-body text-sm text-light-ink leading-relaxed">{form.atmosphere}</p>
            </div>
          )}
          {form.experience?.trim() && (
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
                Experiência
              </span>
              <p className="font-body text-sm text-light-ink leading-relaxed">{form.experience}</p>
            </div>
          )}
        </div>
      )}

      {form.highlights.length > 0 && (
        <div className="border-t border-graphite-border pt-4 flex flex-col gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
            Destaques
          </span>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {form.highlights.map((item, idx) => (
              <li
                key={`${item}-${idx}`}
                className="flex items-start gap-2 font-body text-sm text-light-ink"
              >
                <Sparkles className="w-3.5 h-3.5 text-signal shrink-0 mt-1" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SoundIdentityPage({currentPath, onNavigate}: SoundIdentityPageProps) {
  const [summaries, setSummaries] = useState<AdminProjectSoundIdentitySummaryDTO[]>([]);
  const [genres, setGenres] = useState<SoundGenreDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedProject, setSelectedProject] = useState<{
    id: string;
    slug: string;
    name: string;
    hasExisting: boolean;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>('essence');
  const [form, setForm] = useState<UpsertSoundIdentityPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [newHighlight, setNewHighlight] = useState('');

  // Modal de pré-visualização rápida na listagem
  const [previewProject, setPreviewProject] = useState<{
    name: string;
    slug: string;
    form: UpsertSoundIdentityPayload;
  } | null>(null);

  // Modal / painel de gerenciamento de gêneros
  const [showGenresModal, setShowGenresModal] = useState(false);
  const [newGenreName, setNewGenreName] = useState('');
  const [newGenreDesc, setNewGenreDesc] = useState('');
  const [genreBusy, setGenreBusy] = useState(false);
  const [editingGenreId, setEditingGenreId] = useState<string | null>(null);
  const [editingGenreName, setEditingGenreName] = useState('');
  const [editingGenreDesc, setEditingGenreDesc] = useState('');

  // Confirmações destrutivas
  const [confirmDeleteIdentity, setConfirmDeleteIdentity] = useState(false);
  const [deletingIdentity, setDeletingIdentity] = useState(false);
  const [confirmDeleteGenre, setConfirmDeleteGenre] = useState<{
    genre: SoundGenreDTO;
    projects: SoundGenreUsageProjectDTO[];
  } | null>(null);
  const [deletingGenre, setDeletingGenre] = useState(false);

  const genresById = useMemo(() => new Map(genres.map((g) => [g.id, g])), [genres]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    setMigrationPending(false);
    try {
      const [summaryRows, genreRows] = await Promise.all([
        fetchAdminProjectSoundIdentities(),
        fetchAdminSoundGenres(),
      ]);
      setSummaries(summaryRows);
      setGenres(genreRows);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'SOUND_IDENTITY_MIGRATION_PENDING') {
        setMigrationPending(true);
        setErrorMessage(err.message);
      } else {
        setErrorMessage(formatApiErrorDetails(err));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const openEditor = async (summary: AdminProjectSoundIdentitySummaryDTO) => {
    setLoadingDetail(true);
    setErrorMessage(null);
    setActiveTab('essence');
    try {
      const [detail, freshGenres] = await Promise.all([
        fetchAdminSoundIdentity(summary.projectId),
        fetchAdminSoundGenres(),
      ]);
      setGenres(freshGenres);
      setSelectedProject({
        id: detail.project.id,
        slug: detail.project.slug,
        name: detail.project.name,
        hasExisting: Boolean(detail.soundIdentity),
      });
      if (detail.soundIdentity) {
        setForm({
          sectionTitle: detail.soundIdentity.sectionTitle,
          essence: detail.soundIdentity.essence,
          influences: detail.soundIdentity.influences,
          productionCharacteristics: detail.soundIdentity.productionCharacteristics,
          vocals: detail.soundIdentity.vocals,
          instrumentation: detail.soundIdentity.instrumentation,
          atmosphere: detail.soundIdentity.atmosphere,
          experience: detail.soundIdentity.experience,
          highlights: [...detail.soundIdentity.highlights],
          primaryGenreIds: detail.soundIdentity.primaryGenres.map((g) => g.genreId),
          secondaryGenreIds: detail.soundIdentity.secondaryGenres.map((g) => g.genreId),
          isPublished: detail.soundIdentity.isPublished,
        });
      } else {
        setForm({...EMPTY_FORM});
      }
    } catch (err) {
      setErrorMessage(formatApiErrorDetails(err));
    } finally {
      setLoadingDetail(false);
    }
  };

  const openPreview = async (summary: AdminProjectSoundIdentitySummaryDTO) => {
    if (summary.registrationStatus === 'NOT_REGISTERED') {
      setToast(`${summary.projectName} ainda não possui identidade sonora cadastrada.`);
      return;
    }
    try {
      const detail = await fetchAdminSoundIdentity(summary.projectId);
      if (!detail.soundIdentity) {
        setToast(`${summary.projectName} ainda não possui identidade sonora cadastrada.`);
        return;
      }
      setPreviewProject({
        name: detail.project.name,
        slug: detail.project.slug,
        form: {
          sectionTitle: detail.soundIdentity.sectionTitle,
          essence: detail.soundIdentity.essence,
          influences: detail.soundIdentity.influences,
          productionCharacteristics: detail.soundIdentity.productionCharacteristics,
          vocals: detail.soundIdentity.vocals,
          instrumentation: detail.soundIdentity.instrumentation,
          atmosphere: detail.soundIdentity.atmosphere,
          experience: detail.soundIdentity.experience,
          highlights: [...detail.soundIdentity.highlights],
          primaryGenreIds: detail.soundIdentity.primaryGenres.map((g) => g.genreId),
          secondaryGenreIds: detail.soundIdentity.secondaryGenres.map((g) => g.genreId),
          isPublished: detail.soundIdentity.isPublished,
        },
      });
    } catch (err) {
      setToast(formatApiErrorDetails(err));
    }
  };

  const handleSave = async (overridePublished?: boolean) => {
    if (!selectedProject) return;
    if (form.sectionTitle.trim().length < 2) {
      setActiveTab('essence');
      setErrorMessage('Informe o título da seção (mínimo 2 caracteres).');
      return;
    }
    if (form.essence.trim().length < 10) {
      setActiveTab('essence');
      setErrorMessage('Informe a essência sonora (mínimo 10 caracteres).');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    const nextPublished = overridePublished ?? form.isPublished;
    try {
      const saved = await saveAdminSoundIdentity(selectedProject.id, {
        ...form,
        sectionTitle: form.sectionTitle.trim(),
        essence: form.essence.trim(),
        isPublished: nextPublished,
      });
      setForm({
        sectionTitle: saved.sectionTitle,
        essence: saved.essence,
        influences: saved.influences,
        productionCharacteristics: saved.productionCharacteristics,
        vocals: saved.vocals,
        instrumentation: saved.instrumentation,
        atmosphere: saved.atmosphere,
        experience: saved.experience,
        highlights: [...saved.highlights],
        primaryGenreIds: saved.primaryGenres.map((g) => g.genreId),
        secondaryGenreIds: saved.secondaryGenres.map((g) => g.genreId),
        isPublished: saved.isPublished,
      });
      setSelectedProject((prev) => (prev ? {...prev, hasExisting: true} : prev));
      await loadOverview();
      setToast(
        overridePublished === true
          ? `Identidade sonora de ${selectedProject.name} publicada.`
          : overridePublished === false
            ? `Identidade sonora de ${selectedProject.name} movida para rascunho.`
            : `Identidade sonora de ${selectedProject.name} salva com sucesso.`
      );
    } catch (err) {
      setErrorMessage(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIdentity = async () => {
    if (!selectedProject) return;
    setDeletingIdentity(true);
    try {
      await deleteAdminSoundIdentity(selectedProject.id);
      const removedName = selectedProject.name;
      setConfirmDeleteIdentity(false);
      setSelectedProject(null);
      await loadOverview();
      setToast(`Identidade sonora de ${removedName} excluída. O projeto foi preservado.`);
    } catch (err) {
      setErrorMessage(formatApiErrorDetails(err));
    } finally {
      setDeletingIdentity(false);
    }
  };

  const toggleGenreSelection = (genreId: string, type: 'PRIMARY' | 'SECONDARY') => {
    setForm((prev) => {
      if (type === 'PRIMARY') {
        const exists = prev.primaryGenreIds.includes(genreId);
        return {
          ...prev,
          primaryGenreIds: exists
            ? prev.primaryGenreIds.filter((id) => id !== genreId)
            : [...prev.primaryGenreIds, genreId],
          secondaryGenreIds: prev.secondaryGenreIds.filter((id) => id !== genreId),
        };
      }
      const exists = prev.secondaryGenreIds.includes(genreId);
      return {
        ...prev,
        secondaryGenreIds: exists
          ? prev.secondaryGenreIds.filter((id) => id !== genreId)
          : [...prev.secondaryGenreIds, genreId],
        primaryGenreIds: prev.primaryGenreIds.filter((id) => id !== genreId),
      };
    });
  };

  const addHighlight = () => {
    const trimmed = newHighlight.trim();
    if (!trimmed) return;
    if (form.highlights.some((h) => h.toLowerCase() === trimmed.toLowerCase())) {
      setToast('Este destaque já está na lista.');
      return;
    }
    setForm((prev) => ({...prev, highlights: [...prev.highlights, trimmed]}));
    setNewHighlight('');
  };

  const removeHighlight = (index: number) => {
    setForm((prev) => ({...prev, highlights: prev.highlights.filter((_, i) => i !== index)}));
  };

  const handleCreateGenre = async () => {
    const name = newGenreName.trim();
    if (name.length < 2) {
      setToast('Informe ao menos 2 caracteres para o nome do gênero.');
      return;
    }
    setGenreBusy(true);
    setErrorMessage(null);
    try {
      const created = await createAdminSoundGenre({
        name,
        description: newGenreDesc.trim() || null,
      });
      setGenres((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      );
      setNewGenreName('');
      setNewGenreDesc('');
      setToast(`Gênero "${created.name}" cadastrado.`);
    } catch (err) {
      setErrorMessage(formatApiErrorDetails(err));
    } finally {
      setGenreBusy(false);
    }
  };

  const handleSaveGenreEdit = async () => {
    if (!editingGenreId) return;
    setGenreBusy(true);
    setErrorMessage(null);
    try {
      const updated = await updateAdminSoundGenre(editingGenreId, {
        name: editingGenreName.trim(),
        description: editingGenreDesc.trim() || null,
      });
      setGenres((prev) =>
        prev
          .map((g) => (g.id === updated.id ? updated : g))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      );
      setEditingGenreId(null);
      setToast(`Gênero "${updated.name}" atualizado.`);
    } catch (err) {
      setErrorMessage(formatApiErrorDetails(err));
    } finally {
      setGenreBusy(false);
    }
  };

  const requestDeleteGenre = (genre: SoundGenreDTO) => {
    setConfirmDeleteGenre({genre, projects: genre.usedByProjects});
  };

  const handleConfirmDeleteGenre = async () => {
    if (!confirmDeleteGenre) return;
    const {genre, projects} = confirmDeleteGenre;
    setDeletingGenre(true);
    try {
      await deleteAdminSoundGenre(genre.id, projects.length > 0);
      setGenres((prev) => prev.filter((g) => g.id !== genre.id));
      setForm((prev) => ({
        ...prev,
        primaryGenreIds: prev.primaryGenreIds.filter((id) => id !== genre.id),
        secondaryGenreIds: prev.secondaryGenreIds.filter((id) => id !== genre.id),
      }));
      setConfirmDeleteGenre(null);
      await loadOverview();
      setToast(`Gênero "${genre.name}" excluído.`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'GENRE_IN_USE') {
        const details = err.details as {projects?: SoundGenreUsageProjectDTO[]} | undefined;
        setConfirmDeleteGenre({genre, projects: details?.projects ?? genre.usedByProjects});
      } else {
        setErrorMessage(formatApiErrorDetails(err));
        setConfirmDeleteGenre(null);
      }
    } finally {
      setDeletingGenre(false);
    }
  };

  const renderGenreManagerBody = () => (
    <div className="flex flex-col gap-5">
      <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-3">
        <span className="font-mono text-[10px] uppercase tracking-widest text-signal">
          Cadastrar novo gênero reutilizável
        </span>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={newGenreName}
            onChange={(e) => setNewGenreName(e.target.value)}
            placeholder="Ex.: Hard Techno, Dub, Post-Punk"
            className="md:col-span-4 px-3 py-2 bg-graphite-elevated border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
          />
          <input
            type="text"
            value={newGenreDesc}
            onChange={(e) => setNewGenreDesc(e.target.value)}
            placeholder="Descrição opcional"
            className="md:col-span-5 px-3 py-2 bg-graphite-elevated border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
          />
          <button
            type="button"
            disabled={genreBusy}
            onClick={() => void handleCreateGenre()}
            className="md:col-span-3 inline-flex items-center justify-center gap-2 px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar
          </button>
        </div>
      </div>

      <div className="border border-graphite-border overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-graphite-border bg-graphite font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              <th className="py-3 px-4">Nome</th>
              <th className="py-3 px-4">Slug</th>
              <th className="py-3 px-4">Projetos vinculados</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {genres.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-8 px-4 text-center font-mono text-xs text-light-ink-muted"
                >
                  Nenhum gênero cadastrado ainda.
                </td>
              </tr>
            ) : (
              genres.map((genre) => {
                const isEditing = editingGenreId === genre.id;
                return (
                  <tr key={genre.id} className="border-b last:border-b-0 border-graphite-border">
                    <td className="py-3 px-4 text-sm">
                      {isEditing ? (
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            value={editingGenreName}
                            onChange={(e) => setEditingGenreName(e.target.value)}
                            className="px-2.5 py-1.5 bg-graphite border border-signal text-sm text-light-ink focus:outline-none"
                          />
                          <input
                            type="text"
                            value={editingGenreDesc}
                            onChange={(e) => setEditingGenreDesc(e.target.value)}
                            placeholder="Descrição opcional"
                            className="px-2.5 py-1.5 bg-graphite border border-graphite-border text-xs text-light-ink focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col">
                          <span className="font-display font-bold uppercase text-light-ink">
                            {genre.name}
                          </span>
                          {genre.description && (
                            <span className="text-xs text-light-ink-muted">{genre.description}</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-light-ink-muted">
                      {genre.slug}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-light-ink-muted">
                      {genre.usageCount === 0
                        ? 'Sem vínculos'
                        : genre.usedByProjects
                            .map(
                              (p) =>
                                `${p.projectName} (${p.genreType === 'PRIMARY' ? 'Principal' : 'Secundário'})`
                            )
                            .join(', ')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={genreBusy}
                            onClick={() => void handleSaveGenreEdit()}
                            className="p-1.5 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-950/40 cursor-pointer"
                            title="Salvar gênero"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGenreId(null)}
                            className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                            title="Cancelar edição"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGenreId(genre.id);
                              setEditingGenreName(genre.name);
                              setEditingGenreDesc(genre.description ?? '');
                            }}
                            className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                            title="Editar gênero"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteGenre(genre)}
                            className="p-1.5 border border-graphite-border text-light-ink-muted hover:text-signal hover:border-signal cursor-pointer"
                            title="Excluir gênero"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <AdminShell
      currentPath={currentPath}
      title={selectedProject ? `Identidade Sonora · ${selectedProject.name}` : 'Identidade Sonora'}
      subtitle={
        selectedProject
          ? 'Edite a narrativa sonora, gêneros principais/secundários, produção e publicação deste projeto.'
          : 'Gerencie a essência sonora, gêneros reutilizáveis e publicação de cada projeto do coletivo.'
      }
      onNavigate={onNavigate}
      actions={
        selectedProject ? (
          <>
            <button
              type="button"
              onClick={() => {
                setSelectedProject(null);
                setErrorMessage(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar à lista
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={migrationPending}
            onClick={() => setShowGenresModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 border border-graphite-border bg-graphite-elevated text-light-ink font-mono text-xs uppercase tracking-widest hover:border-signal cursor-pointer disabled:opacity-50"
          >
            <AudioLines className="w-3.5 h-3.5 text-signal" />
            Gerenciar gêneros ({genres.length})
          </button>
        )
      }
    >
      <div className="flex flex-col gap-6">
        {migrationPending && (
          <div className="border border-amber-500/50 bg-amber-950/30 p-5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-amber-200">
                Migration pendente de autorização
              </span>
              <p className="font-body text-sm text-amber-100/90 leading-relaxed">
                Os arquivos da migration incremental{' '}
                <code className="font-mono text-xs">20261229200000_add_sound_identity</code> e do
                cadastro inicial já estão prontos. Após autorizar a aplicação no PostgreSQL, este
                painel passará a salvar e publicar diretamente no banco.
              </p>
            </div>
          </div>
        )}

        {errorMessage && !migrationPending && (
          <div className="border border-signal/60 bg-signal/10 px-4 py-3 font-mono text-xs text-red-200 flex items-center justify-between gap-4">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-200 hover:text-white cursor-pointer"
              aria-label="Fechar alerta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading || loadingDetail ? (
          <div className="border border-graphite-border bg-graphite-elevated p-10 text-center font-mono text-xs uppercase tracking-widest text-light-ink-muted">
            Carregando identidade sonora...
          </div>
        ) : !selectedProject ? (
          <div className="border border-graphite-border bg-graphite-elevated overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-graphite-border bg-graphite font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                  <th className="py-4 px-5">Projeto</th>
                  <th className="py-4 px-5">Situação</th>
                  <th className="py-4 px-5">Gêneros principais</th>
                  <th className="py-4 px-5">Publicação</th>
                  <th className="py-4 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {summaries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 px-5 text-center font-mono text-xs text-light-ink-muted"
                    >
                      {migrationPending
                        ? 'Aguardando aplicação da migration de Identidade Sonora no PostgreSQL.'
                        : 'Nenhum projeto encontrado.'}
                    </td>
                  </tr>
                ) : (
                  summaries.map((item) => (
                    <tr
                      key={item.projectId}
                      className="border-b last:border-b-0 border-graphite-border text-sm hover:bg-graphite/60 transition-colors"
                    >
                      <td className="py-4 px-5">
                        <div className="flex flex-col">
                          <span className="font-display font-bold uppercase tracking-tight text-light-ink">
                            {item.projectName}
                          </span>
                          <span className="font-mono text-[11px] text-light-ink-muted">
                            {item.sectionTitle ?? `/${item.projectSlug}`}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <StatusBadge status={item.registrationStatus} />
                      </td>
                      <td className="py-4 px-5 font-mono text-xs tabular-nums text-light-ink">
                        {item.primaryGenreCount}
                      </td>
                      <td className="py-4 px-5 font-mono text-xs uppercase tracking-wider text-light-ink-muted">
                        {item.registrationStatus === 'NOT_REGISTERED'
                          ? '—'
                          : item.isPublished
                            ? 'Visível no portal'
                            : 'Oculto (rascunho)'}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openPreview(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Visualizar
                          </button>
                          <button
                            type="button"
                            onClick={() => void openEditor(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider border border-signal/70 bg-signal/15 text-light-ink hover:bg-signal/25 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-signal" />
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Tabs A-E */}
            <div className="flex flex-wrap border-b border-graphite-border gap-1">
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-3 font-mono text-xs uppercase tracking-wider border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-signal text-light-ink font-bold bg-graphite-elevated'
                        : 'border-transparent text-light-ink-muted hover:text-light-ink'
                    }`}
                  >
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-6">
              {activeTab === 'essence' && (
                <>
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-section-title"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Título da seção *
                    </label>
                    <input
                      id="si-section-title"
                      type="text"
                      value={form.sectionTitle}
                      onChange={(e) => setForm((p) => ({...p, sectionTitle: e.target.value}))}
                      placeholder="Ex.: A Sonic Identity Beyond Boundaries"
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-essence"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Texto de apresentação (essência sonora) *
                    </label>
                    <textarea
                      id="si-essence"
                      rows={4}
                      value={form.essence}
                      onChange={(e) => setForm((p) => ({...p, essence: e.target.value}))}
                      placeholder="Descreva a proposta artística e sonora central do projeto."
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-influences"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Influências musicais
                    </label>
                    <textarea
                      id="si-influences"
                      rows={3}
                      value={form.influences ?? ''}
                      onChange={(e) =>
                        setForm((p) => ({...p, influences: e.target.value || null}))
                      }
                      placeholder="Principais movimentos, referências e culturas musicais."
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>
                </>
              )}

              {activeTab === 'genres' && (
                <div className="flex flex-col gap-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-3">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-signal">
                        Gêneros principais ({form.primaryGenreIds.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {genres.map((genre) => {
                          const selected = form.primaryGenreIds.includes(genre.id);
                          return (
                            <button
                              key={genre.id}
                              type="button"
                              onClick={() => toggleGenreSelection(genre.id, 'PRIMARY')}
                              className={`px-3 py-1.5 font-mono text-xs uppercase tracking-wider border cursor-pointer transition-colors ${
                                selected
                                  ? 'border-signal bg-signal text-signal-ink font-bold'
                                  : 'border-graphite-border bg-graphite-elevated text-light-ink-muted hover:text-light-ink'
                              }`}
                            >
                              {genre.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border border-graphite-border bg-graphite p-4 flex flex-col gap-3">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-light-ink-muted">
                        Gêneros secundários ({form.secondaryGenreIds.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {genres.map((genre) => {
                          const selected = form.secondaryGenreIds.includes(genre.id);
                          const isPrimary = form.primaryGenreIds.includes(genre.id);
                          return (
                            <button
                              key={genre.id}
                              type="button"
                              disabled={isPrimary}
                              onClick={() => toggleGenreSelection(genre.id, 'SECONDARY')}
                              title={
                                isPrimary
                                  ? 'Já selecionado como gênero principal'
                                  : undefined
                              }
                              className={`px-3 py-1.5 font-mono text-xs uppercase tracking-wider border transition-colors ${
                                isPrimary
                                  ? 'border-graphite-border/40 text-light-ink-muted/30 cursor-not-allowed'
                                  : selected
                                    ? 'border-light-ink bg-light-ink text-graphite font-bold cursor-pointer'
                                    : 'border-graphite-border bg-graphite-elevated text-light-ink-muted hover:text-light-ink cursor-pointer'
                              }`}
                            >
                              {genre.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {renderGenreManagerBody()}
                </div>
              )}

              {activeTab === 'production' && (
                <>
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-production"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Características da produção
                    </label>
                    <textarea
                      id="si-production"
                      rows={4}
                      value={form.productionCharacteristics ?? ''}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          productionCharacteristics: e.target.value || null,
                        }))
                      }
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-vocals"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Vocais
                    </label>
                    <textarea
                      id="si-vocals"
                      rows={3}
                      value={form.vocals ?? ''}
                      onChange={(e) => setForm((p) => ({...p, vocals: e.target.value || null}))}
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-instrumentation"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Instrumentação e elementos sonoros
                    </label>
                    <textarea
                      id="si-instrumentation"
                      rows={3}
                      value={form.instrumentation ?? ''}
                      onChange={(e) =>
                        setForm((p) => ({...p, instrumentation: e.target.value || null}))
                      }
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>
                </>
              )}

              {activeTab === 'atmosphere' && (
                <>
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-atmosphere"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Atmosfera
                    </label>
                    <textarea
                      id="si-atmosphere"
                      rows={3}
                      value={form.atmosphere ?? ''}
                      onChange={(e) =>
                        setForm((p) => ({...p, atmosphere: e.target.value || null}))
                      }
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="si-experience"
                      className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted"
                    >
                      Experiência (opcional, separada da atmosfera)
                    </label>
                    <textarea
                      id="si-experience"
                      rows={3}
                      value={form.experience ?? ''}
                      onChange={(e) =>
                        setForm((p) => ({...p, experience: e.target.value || null}))
                      }
                      className="w-full px-3.5 py-2.5 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <span className="font-mono text-[11px] uppercase tracking-widest text-light-ink-muted">
                      Lista de destaques ({form.highlights.length})
                    </span>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newHighlight}
                        onChange={(e) => setNewHighlight(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addHighlight();
                          }
                        }}
                        placeholder="Adicionar destaque sonoro..."
                        className="flex-1 px-3.5 py-2 bg-graphite border border-graphite-border text-sm text-light-ink focus:outline-none focus:border-signal"
                      />
                      <button
                        type="button"
                        onClick={addHighlight}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 border border-signal/70 bg-signal/15 text-light-ink font-mono text-xs uppercase tracking-widest cursor-pointer hover:bg-signal/25"
                      >
                        <Plus className="w-3.5 h-3.5 text-signal" />
                        Adicionar
                      </button>
                    </div>

                    {form.highlights.length > 0 && (
                      <ul className="flex flex-col gap-2">
                        {form.highlights.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2 bg-graphite border border-graphite-border"
                          >
                            <span className="text-sm text-light-ink">{item}</span>
                            <button
                              type="button"
                              onClick={() => removeHighlight(idx)}
                              className="text-light-ink-muted hover:text-signal cursor-pointer"
                              aria-label={`Remover destaque ${item}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'publish' && (
                <div className="flex flex-col gap-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border border-graphite-border bg-graphite p-4">
                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-xs font-bold uppercase tracking-widest text-light-ink">
                        Situação atual:{' '}
                        <span className={form.isPublished ? 'text-emerald-300' : 'text-amber-300'}>
                          {form.isPublished ? 'Publicado' : 'Rascunho'}
                        </span>
                      </span>
                      <span className="font-body text-xs text-light-ink-muted">
                        Apenas identidades publicadas aparecem na página pública do projeto.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {form.isPublished ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSave(false)}
                          className="px-4 py-2 font-mono text-xs uppercase tracking-widest border border-amber-500/50 text-amber-300 hover:bg-amber-950/30 cursor-pointer disabled:opacity-60"
                        >
                          Retirar de publicação
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSave(true)}
                          className="px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-60"
                        >
                          Publicar agora
                        </button>
                      )}

                      {selectedProject.hasExisting && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDeleteIdentity(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs uppercase tracking-widest border border-signal/60 text-red-300 hover:bg-signal/15 cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>

                  <EditorialPreview
                    projectName={selectedProject.name}
                    form={form}
                    genresById={genresById}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Gerenciador de Gêneros */}
      {showGenresModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4 border-b border-graphite-border pb-4">
              <h2 className="font-display text-xl font-bold uppercase tracking-tight text-light-ink">
                Gêneros Musicais Reutilizáveis
              </h2>
              <button
                type="button"
                onClick={() => setShowGenresModal(false)}
                className="text-light-ink-muted hover:text-light-ink cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderGenreManagerBody()}
          </div>
        </div>
      )}

      {/* Modal Pré-visualização */}
      {previewProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4 border-b border-graphite-border pb-4">
              <h2 className="font-display text-xl font-bold uppercase tracking-tight text-light-ink">
                Identidade Sonora · {previewProject.name}
              </h2>
              <div className="flex items-center gap-3">
                {previewProject.form.isPublished && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/${previewProject.slug}`)}
                    className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-signal hover:underline cursor-pointer"
                  >
                    Abrir página pública
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewProject(null)}
                  className="text-light-ink-muted hover:text-light-ink cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <EditorialPreview
              projectName={previewProject.name}
              form={previewProject.form}
              genresById={genresById}
            />
          </div>
        </div>
      )}

      {/* Confirmar exclusão da Identidade Sonora */}
      <ConfirmModal
        open={confirmDeleteIdentity}
        title="Excluir identidade sonora"
        description={`Tem certeza de que deseja excluir a identidade sonora de ${selectedProject?.name ?? 'este projeto'}? O projeto e seu catálogo musical serão preservados integralmente.`}
        confirmLabel="Excluir identidade"
        destructive
        busy={deletingIdentity}
        onConfirm={() => void handleDeleteIdentity()}
        onCancel={() => setConfirmDeleteIdentity(false)}
      />

      {/* Confirmar exclusão de Gênero (com alerta de projetos vinculados) */}
      <ConfirmModal
        open={Boolean(confirmDeleteGenre)}
        title="Excluir gênero musical"
        description={
          confirmDeleteGenre && confirmDeleteGenre.projects.length > 0
            ? `O gênero "${confirmDeleteGenre.genre.name}" está em uso por: ${confirmDeleteGenre.projects.map((p) => `${p.projectName} (${p.genreType === 'PRIMARY' ? 'Principal' : 'Secundário'})`).join(', ')}. Deseja desvincular desses projetos e excluir o gênero?`
            : `Confirma a exclusão permanente do gênero "${confirmDeleteGenre?.genre.name ?? ''}"?`
        }
        confirmLabel={
          confirmDeleteGenre && confirmDeleteGenre.projects.length > 0
            ? 'Desvincular e excluir'
            : 'Excluir gênero'
        }
        destructive
        busy={deletingGenre}
        onConfirm={() => void handleConfirmDeleteGenre()}
        onCancel={() => setConfirmDeleteGenre(null)}
      />

      <ToastNotice message={toast} onClose={() => setToast(null)} />
    </AdminShell>
  );
}
