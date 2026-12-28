import {useCallback, useEffect, useMemo, useState} from 'react';
import {Disc3, Image as ImageIcon, Link2, Plus, Trash2} from 'lucide-react';
import {
  fetchCatalogReleases,
  formatApiErrorDetails,
  linkReleaseRecording,
  unlinkReleaseRecording,
} from '../../api/catalog';
import type {ReleaseDTO, ReleaseStatus, TrackDTO} from '../../types/catalog';
import {ConfirmModal} from './ConfirmModal';

const RELEASE_STATUS_LABEL: Record<ReleaseStatus, string> = {
  DRAFT: 'Rascunho',
  UPCOMING: 'Em breve',
  RELEASED: 'Lançado',
  ARCHIVED: 'Arquivado',
};

interface TrackReleasesSectionProps {
  track: TrackDTO;
  onNavigate: (path: string) => void;
  onTrackUpdated: (message: string) => Promise<void>;
}

export function TrackReleasesSection({
  track,
  onNavigate,
  onTrackUpdated,
}: TrackReleasesSectionProps) {
  const [projectReleases, setProjectReleases] = useState<ReleaseDTO[]>([]);
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [selectedRecordingId, setSelectedRecordingId] = useState('');
  const [selectedReleaseId, setSelectedReleaseId] = useState('');
  const [discNumber, setDiscNumber] = useState('1');
  const [trackNumber, setTrackNumber] = useState('1');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<{
    releaseId: string;
    releaseTitle: string;
    recordingId: string;
    recordingTitle: string;
  } | null>(null);

  const loadProjectReleases = useCallback(async () => {
    setLoadingReleases(true);
    try {
      const data = await fetchCatalogReleases({projectId: track.projectId});
      setProjectReleases(data);
    } catch {
      setProjectReleases([]);
    } finally {
      setLoadingReleases(false);
    }
  }, [track.projectId]);

  useEffect(() => {
    void loadProjectReleases();
  }, [loadProjectReleases]);

  const releaseById = useMemo(
    () => new Map(projectReleases.map((r) => [r.id, r])),
    [projectReleases]
  );

  const relatedReleases = useMemo(
    () =>
      track.recordings.flatMap((rec) =>
        rec.releaseLinks.map((rl) => {
          const fullRelease = releaseById.get(rl.releaseId);
          return {
            ...rl,
            recordingId: rec.id,
            recordingTitle: rec.title,
            isrc: rec.isrc,
            status: fullRelease?.status ?? null,
            isFeatured: fullRelease?.isFeatured ?? false,
            coverUrl: fullRelease?.coverAsset?.publicUrl ?? null,
          };
        })
      ),
    [track.recordings, releaseById]
  );

  const openLinkForm = () => {
    setErrorMsg(null);
    const defaultRec = track.recordings[0]?.id ?? '';
    const defaultRel = projectReleases[0]?.id ?? '';
    setSelectedRecordingId(defaultRec);
    setSelectedReleaseId(defaultRel);
    const rel = projectReleases.find((r) => r.id === defaultRel);
    const nextTrack = rel
      ? Math.max(0, ...rel.recordings.map((item) => item.trackNumber)) + 1
      : 1;
    setDiscNumber('1');
    setTrackNumber(String(nextTrack));
    setShowLinkForm(true);
  };

  const handleReleaseChange = (nextReleaseId: string) => {
    setSelectedReleaseId(nextReleaseId);
    const rel = projectReleases.find((r) => r.id === nextReleaseId);
    if (rel) {
      const nextTrack = Math.max(0, ...rel.recordings.map((item) => item.trackNumber)) + 1;
      setTrackNumber(String(nextTrack));
    }
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecordingId || !selectedReleaseId) {
      setErrorMsg('Selecione uma gravação e um lançamento para criar o vínculo.');
      return;
    }
    const parsedDisc = Number.parseInt(discNumber, 10);
    const parsedTrack = Number.parseInt(trackNumber, 10);
    if (!Number.isFinite(parsedDisc) || parsedDisc < 1 || !Number.isFinite(parsedTrack) || parsedTrack < 1) {
      setErrorMsg('Disco e número da faixa devem ser números inteiros maiores ou iguais a 1.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await linkReleaseRecording(selectedReleaseId, {
        recordingId: selectedRecordingId,
        discNumber: parsedDisc,
        trackNumber: parsedTrack,
      });
      setShowLinkForm(false);
      await loadProjectReleases();
      await onTrackUpdated('Gravação vinculada ao lançamento.');
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await unlinkReleaseRecording(unlinkTarget.releaseId, unlinkTarget.recordingId);
      setUnlinkTarget(null);
      await loadProjectReleases();
      await onTrackUpdated('Vínculo com o lançamento removido.');
    } catch (err) {
      setUnlinkTarget(null);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-border pb-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal inline-flex items-center gap-2">
          <Disc3 className="w-3.5 h-3.5" />
          06 · Lançamentos
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {track.recordings.length > 0 && projectReleases.length > 0 && !showLinkForm && (
            <button
              type="button"
              onClick={openLinkForm}
              className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-signal hover:underline cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              Vincular gravação
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/config/lancamentos')}
            className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Gerenciar lançamentos
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="border border-signal bg-signal/10 px-4 py-3 text-xs text-light-ink">
          {errorMsg}
        </div>
      )}

      {showLinkForm && (
        <form
          onSubmit={(e) => void handleLinkSubmit(e)}
          className="border border-graphite-border bg-graphite p-4 flex flex-col gap-3"
        >
          <p className="font-mono text-[11px] uppercase tracking-widest text-light-ink">
            Vincular gravação a um lançamento de {track.project?.name ?? track.projectId}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Gravação (fonograma)
              </span>
              <select
                value={selectedRecordingId}
                onChange={(e) => setSelectedRecordingId(e.target.value)}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-xs text-light-ink focus:outline-none focus:border-signal"
                required
              >
                {track.recordings.map((rec) => (
                  <option key={rec.id} value={rec.id}>
                    {rec.title} {rec.isrc ? `(${rec.isrc})` : '(sem ISRC)'}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Lançamento
              </span>
              <select
                value={selectedReleaseId}
                onChange={(e) => handleReleaseChange(e.target.value)}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-xs text-light-ink focus:outline-none focus:border-signal"
                required
              >
                {projectReleases.map((rel) => (
                  <option key={rel.id} value={rel.id}>
                    {rel.title} · {RELEASE_STATUS_LABEL[rel.status]}
                    {rel.isFeatured ? ' · Destaque' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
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
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Número da faixa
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
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-signal text-signal-ink font-mono text-[11px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
            >
              {saving ? 'Vinculando...' : 'Confirmar vínculo'}
            </button>
            <button
              type="button"
              onClick={() => setShowLinkForm(false)}
              className="px-4 py-2 border border-graphite-border font-mono text-[11px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {relatedReleases.length === 0 ? (
        <p className="font-body text-sm text-light-ink-muted">
          Nenhuma gravação desta música está vinculada a um lançamento.
          {!loadingReleases && projectReleases.length === 0 && (
            <>
              {' '}
              Cadastre um lançamento em <strong className="text-light-ink">Lançamentos</strong>{' '}
              com status <span className="font-mono text-xs">RELEASED</span> para publicar na página
              pública do projeto.
            </>
          )}
        </p>
      ) : (
        <div className="divide-y divide-graphite-border border border-graphite-border bg-graphite">
          {relatedReleases.map((rel) => (
            <div
              key={rel.id}
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 border border-graphite-border bg-graphite-elevated shrink-0 overflow-hidden flex items-center justify-center">
                  {rel.coverUrl ? (
                    <img
                      src={rel.coverUrl}
                      alt={`Capa de ${rel.releaseTitle}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-light-ink-muted/50" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-light-ink font-semibold">{rel.releaseTitle}</span>
                    {rel.status && (
                      <span className="font-mono text-[10px] uppercase tracking-widest border border-graphite-border px-1.5 py-0.5 text-light-ink-muted">
                        {RELEASE_STATUS_LABEL[rel.status]}
                      </span>
                    )}
                    {rel.isFeatured && (
                      <span className="font-mono text-[10px] uppercase tracking-widest border border-signal/60 px-1.5 py-0.5 text-signal">
                        Destaque
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-light-ink-muted mt-0.5">
                    Disco {rel.discNumber} · Faixa {rel.trackNumber} · {rel.recordingTitle}
                    {rel.isrc ? ` · ISRC ${rel.isrc}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setUnlinkTarget({
                    releaseId: rel.releaseId,
                    releaseTitle: rel.releaseTitle,
                    recordingId: rel.recordingId,
                    recordingTitle: rel.recordingTitle,
                  })
                }
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-light-ink-muted hover:text-signal cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Desvincular
              </button>
            </div>
          ))}
        </div>
      )}

      <p className="font-body text-[11px] text-light-ink-muted leading-relaxed pt-1 border-t border-graphite-border">
        Para aparecer na página pública do projeto, a música deve estar como{' '}
        <strong className="text-light-ink">Publicada</strong> +{' '}
        <strong className="text-light-ink">Pública</strong> e possuir uma gravação vinculada a um
        lançamento <strong className="text-light-ink">Lançado</strong> (marque{' '}
        <span className="font-mono">Destaque</span> no lançamento para exibi-lo na área principal).
      </p>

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
    </section>
  );
}
