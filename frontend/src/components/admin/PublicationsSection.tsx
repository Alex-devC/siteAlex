import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCatalogPublication,
  deleteCatalogPublication,
  fetchExternalPlatforms,
  formatApiErrorDetails,
  updateCatalogPublication,
} from '../../api/catalog';
import {ConfirmModal} from './ConfirmModal';
import type {
  ExternalPlatformDTO,
  ExternalPublicationDTO,
  PublicationStatus,
  PublicationType,
  ReleaseDTO,
  TrackDTO,
} from '../../types/catalog';

const PUBLICATION_TYPE_LABELS: Record<PublicationType, string> = {
  STREAMING: 'Streaming',
  DIRECT_RELEASE: 'Lançamento direto',
  EXCLUSIVE: 'Exclusivo',
  PRE_SAVE: 'Pré-save',
  PREVIEW: 'Preview',
  VIDEO: 'Vídeo',
  DOWNLOAD: 'Download',
  OTHER: 'Outro',
};

const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  DRAFT: 'Rascunho',
  SCHEDULED: 'Agendada',
  PUBLISHED: 'Publicada',
  TAKEN_DOWN: 'Retirada',
  ARCHIVED: 'Arquivada',
};

interface PublicationsSectionProps {
  track: TrackDTO;
  releases: ReleaseDTO[];
  onTrackUpdated: (message: string) => Promise<void>;
}

interface PublicationFormState {
  platformId: string;
  publicationType: PublicationType;
  status: PublicationStatus;
  externalUrl: string;
  externalId: string;
  distributorName: string;
  publishedAt: string;
  recordingId: string;
  releaseId: string;
  notes: string;
}

const EMPTY_FORM: PublicationFormState = {
  platformId: '',
  publicationType: 'STREAMING',
  status: 'DRAFT',
  externalUrl: '',
  externalId: '',
  distributorName: '',
  publishedAt: '',
  recordingId: '',
  releaseId: '',
  notes: '',
};

function toDateInput(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'});
}

function normalizeUrlInput(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function PublicationsSection({track, releases, onTrackUpdated}: PublicationsSectionProps) {
  const [platforms, setPlatforms] = useState<ExternalPlatformDTO[]>([]);
  const [loadingPlatforms, setLoadingPlatforms] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPub, setEditingPub] = useState<ExternalPublicationDTO | null>(null);
  const [form, setForm] = useState<PublicationFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ExternalPublicationDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPlatforms = useCallback(async () => {
    setLoadingPlatforms(true);
    try {
      const list = await fetchExternalPlatforms();
      setPlatforms(list);
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setLoadingPlatforms(false);
    }
  }, []);

  useEffect(() => {
    void loadPlatforms();
  }, [loadPlatforms]);

  const linkedReleaseOptions = useMemo(() => {
    const linkedIds = new Set(
      track.recordings.flatMap((rec) => rec.releaseLinks.map((l) => l.releaseId))
    );
    const matching = releases.filter((r) => linkedIds.has(r.id));
    return matching.length > 0 ? matching : releases;
  }, [releases, track.recordings]);

  const openCreate = () => {
    setEditingPub(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setForm({
      ...EMPTY_FORM,
      platformId: platforms[0]?.id ?? '',
      recordingId: track.recordings.length === 1 ? track.recordings[0].id : '',
      releaseId:
        linkedReleaseOptions.length === 1 &&
        track.recordings.some((r) =>
          r.releaseLinks.some((l) => l.releaseId === linkedReleaseOptions[0].id)
        )
          ? linkedReleaseOptions[0].id
          : '',
    });
    setFormOpen(true);
  };

  const openEdit = (pub: ExternalPublicationDTO) => {
    setEditingPub(pub);
    setErrorMsg(null);
    setSuccessMsg(null);
    setForm({
      platformId: pub.platformId,
      publicationType: (pub.publicationType as PublicationType) || 'STREAMING',
      status: pub.status,
      externalUrl: pub.externalUrl ?? '',
      externalId: pub.externalId ?? '',
      distributorName: pub.distributorName ?? '',
      publishedAt: toDateInput(pub.publishedAt),
      recordingId: pub.recordingId ?? '',
      releaseId: pub.releaseId ?? '',
      notes: pub.notes ?? '',
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!form.platformId) {
      setErrorMsg('Selecione a plataforma externa.');
      return;
    }

    const urlValue = normalizeUrlInput(form.externalUrl);
    if (urlValue) {
      try {
        const parsed = new URL(urlValue);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setErrorMsg('A URL externa deve iniciar com http:// ou https://.');
          return;
        }
      } catch {
        setErrorMsg('Informe uma URL externa válida (http:// ou https://).');
        return;
      }
    }

    setSaving(true);
    try {
      if (editingPub) {
        await updateCatalogPublication(editingPub.id, {
          platformId: form.platformId,
          publicationType: form.publicationType,
          status: form.status,
          externalUrl: urlValue,
          externalId: form.externalId.trim() || null,
          distributorName: form.distributorName.trim() || null,
          publishedAt: form.publishedAt.trim() || null,
          recordingId: form.recordingId || null,
          releaseId: form.releaseId || null,
          notes: form.notes.trim() || null,
        });
        setFormOpen(false);
        setEditingPub(null);
        setSuccessMsg('Publicação externa atualizada no PostgreSQL.');
        await onTrackUpdated('Publicação externa atualizada com sucesso.');
      } else {
        await createCatalogPublication({
          trackId: track.id,
          platformId: form.platformId,
          publicationType: form.publicationType,
          status: form.status,
          externalUrl: urlValue,
          externalId: form.externalId.trim() || null,
          distributorName: form.distributorName.trim() || null,
          publishedAt: form.publishedAt.trim() || null,
          recordingId: form.recordingId || null,
          releaseId: form.releaseId || null,
          notes: form.notes.trim() || null,
        });
        setFormOpen(false);
        setSuccessMsg('Publicação externa adicionada no PostgreSQL.');
        await onTrackUpdated('Publicação externa adicionada com sucesso.');
      }
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteCatalogPublication(confirmDelete.id);
      setConfirmDelete(null);
      setSuccessMsg('Publicação externa removida.');
      await onTrackUpdated('Publicação externa removida com sucesso.');
    } catch (err) {
      setConfirmDelete(null);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-border pb-3">
        <div>
          <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal inline-flex items-center gap-2">
            <Globe className="w-3.5 h-3.5" />
            Publicações externas ({track.publications.length})
          </h2>
          <p className="font-body text-xs text-light-ink-muted mt-1">
            Gerencie os links e registros desta música/versão em plataformas de streaming e
            distribuição.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={loadingPlatforms || platforms.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-signal text-signal-ink font-mono text-[11px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          Nova publicação
        </button>
      </div>

      {successMsg && (
        <div className="border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200 inline-flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="border border-signal bg-signal/10 px-4 py-2.5 text-xs text-light-ink">
          {errorMsg}
        </div>
      )}

      {!loadingPlatforms && platforms.length === 0 && (
        <div className="border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
          Nenhuma plataforma externa cadastrada. Cadastre plataformas em /config/plataformas.
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="border border-signal/50 bg-graphite p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between border-b border-graphite-border pb-2.5">
            <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-light-ink">
              {editingPub ? 'Editar publicação externa' : 'Nova publicação externa'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingPub(null);
              }}
              className="text-light-ink-muted hover:text-light-ink cursor-pointer"
              aria-label="Fechar formulário"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Plataforma *
              </span>
              <select
                value={form.platformId}
                onChange={(e) => setForm((p) => ({...p, platformId: e.target.value}))}
                required
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              >
                <option value="">Selecione...</option>
                {platforms.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Tipo de publicação
              </span>
              <select
                value={form.publicationType}
                onChange={(e) =>
                  setForm((p) => ({...p, publicationType: e.target.value as PublicationType}))
                }
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              >
                {(Object.keys(PUBLICATION_TYPE_LABELS) as PublicationType[]).map((key) => (
                  <option key={key} value={key}>
                    {PUBLICATION_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Status
              </span>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({...p, status: e.target.value as PublicationStatus}))
                }
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              >
                {(Object.keys(PUBLICATION_STATUS_LABELS) as PublicationStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {PUBLICATION_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                URL externa (https://...)
              </span>
              <input
                type="url"
                value={form.externalUrl}
                onChange={(e) => setForm((p) => ({...p, externalUrl: e.target.value}))}
                placeholder="https://open.spotify.com/track/..."
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                ID externo na plataforma
              </span>
              <input
                type="text"
                value={form.externalId}
                onChange={(e) => setForm((p) => ({...p, externalId: e.target.value}))}
                placeholder="Opcional"
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink font-mono focus:border-signal focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Distribuidora
              </span>
              <input
                type="text"
                value={form.distributorName}
                onChange={(e) => setForm((p) => ({...p, distributorName: e.target.value}))}
                placeholder="Opcional"
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Data de publicação
              </span>
              <input
                type="date"
                value={form.publishedAt}
                onChange={(e) => setForm((p) => ({...p, publishedAt: e.target.value}))}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink font-mono focus:border-signal focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Gravação vinculada (opcional)
              </span>
              <select
                value={form.recordingId}
                onChange={(e) => setForm((p) => ({...p, recordingId: e.target.value}))}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              >
                <option value="">Nenhuma gravação específica</option>
                {track.recordings.map((rec) => (
                  <option key={rec.id} value={rec.id}>
                    {rec.title}
                    {rec.isrc ? ` · ${rec.isrc}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Lançamento vinculado (opcional)
              </span>
              <select
                value={form.releaseId}
                onChange={(e) => setForm((p) => ({...p, releaseId: e.target.value}))}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
              >
                <option value="">Nenhum lançamento específico</option>
                {linkedReleaseOptions.map((rel) => (
                  <option key={rel.id} value={rel.id}>
                    {rel.title} ({rel.status})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              Observações
            </span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({...p, notes: e.target.value}))}
              placeholder="Anotações internas sobre a publicação"
              className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:border-signal focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-graphite-border">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingPub(null);
              }}
              className="px-4 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {editingPub ? 'Salvar alterações' : 'Adicionar publicação'}
            </button>
          </div>
        </form>
      )}

      {track.publications.length === 0 ? (
        <div className="border border-dashed border-graphite-border bg-graphite/50 px-5 py-8 text-center">
          <p className="font-body text-sm text-light-ink-muted">
            Nenhuma publicação externa registrada para esta música/versão.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-graphite-border border border-graphite-border bg-graphite">
          {track.publications.map((pub) => {
            const linkedRec = pub.recordingId
              ? track.recordings.find((r) => r.id === pub.recordingId)
              : null;
            const linkedRel = pub.releaseId
              ? releases.find((r) => r.id === pub.releaseId)
              : null;

            return (
              <div
                key={pub.id}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-body text-sm font-semibold text-light-ink">
                      {pub.platform.name}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border border-graphite-border text-light-ink-muted">
                      {PUBLICATION_TYPE_LABELS[pub.publicationType as PublicationType] ??
                        pub.publicationType}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border border-graphite-border text-light-ink">
                      {PUBLICATION_STATUS_LABELS[pub.status] ?? pub.status}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-light-ink-muted break-words">
                    {pub.distributorName ? `Dist.: ${pub.distributorName} · ` : ''}
                    Data: {formatDate(pub.publishedAt)}
                    {pub.externalId ? ` · ID: ${pub.externalId}` : ''}
                    {linkedRec ? ` · Gravação: ${linkedRec.title}` : ''}
                    {linkedRel ? ` · Lançamento: ${linkedRel.title}` : ''}
                  </p>
                  {pub.externalUrl && (
                    <a
                      href={pub.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-signal hover:underline break-all"
                    >
                      {pub.externalUrl}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                  {pub.notes && (
                    <p className="font-body text-xs text-light-ink-muted">{pub.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(pub)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink hover:border-light-ink cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(pub)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-signal/50 font-mono text-[10px] uppercase tracking-widest text-signal hover:bg-signal/15 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remover
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={confirmDelete !== null}
        title="Remover publicação externa"
        description={`Tem certeza de que deseja remover a publicação em "${confirmDelete?.platform.name ?? ''}"?`}
        confirmLabel="Remover"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDelete(null)}
      />
    </section>
  );
}
