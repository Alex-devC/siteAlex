import {useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Disc3,
  FileAudio,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  analyzeRecordingAudio,
  applyRecordingDuration,
  createCatalogRecording,
  deleteCatalogRecording,
  deleteRecordingAudio,
  discardStagedAsset,
  extractRecordingCover,
  fetchRecordingAudioMeta,
  fetchUploadLimits,
  formatApiErrorDetails,
  getRecordingAudioStreamUrl,
  updateCatalogRecording,
  uploadRecordingAudio,
} from '../../api/catalog';
import {ApiClientError} from '../../api/client';
import type {
  RecordingAudioAnalysisDTO,
  RecordingAudioMetaDTO,
  RecordingDTO,
  RecordingStatus,
  TrackDTO,
  UploadLimitsDTO,
} from '../../types/catalog';
import {ConfirmModal} from './ConfirmModal';

const STATUS_LABELS: Record<RecordingStatus, string> = {
  DRAFT: 'Rascunho',
  MASTERED: 'Masterizada',
  RELEASED: 'Lançada',
  ARCHIVED: 'Arquivada',
};

const VISIBILITY_LABELS: Record<RecordingAudioMetaDTO['visibility'], {label: string; className: string}> = {
  PUBLIC: {
    label: 'Público',
    className: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300',
  },
  PRIVATE_DJ: {
    label: 'DJ Network',
    className: 'border-amber-500/40 bg-amber-950/30 text-amber-300',
  },
  ADMIN_ONLY: {
    label: 'Restrito (interno)',
    className: 'border-signal/50 bg-signal/15 text-light-ink',
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extractExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1) return '';
  return fileName.slice(idx).toLowerCase();
}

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

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

interface RecordingAudioPanelProps {
  recording: RecordingDTO;
  track: TrackDTO;
  limits: UploadLimitsDTO | null;
  onChanged: (message: string) => Promise<void>;
}

function RecordingAudioPanel({recording, track, limits, onChanged}: RecordingAudioPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [meta, setMeta] = useState<RecordingAudioMetaDTO | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictPending, setConflictPending] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [audioVersion, setAudioVersion] = useState<string>(() => recording.updatedAt);
  const [analysis, setAnalysis] = useState<RecordingAudioAnalysisDTO | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [applyingDuration, setApplyingDuration] = useState(false);
  const [extractingCover, setExtractingCover] = useState(false);
  const [selectedReleaseForCover, setSelectedReleaseForCover] = useState('');
  const stagedCoverIdRef = useRef<string | null>(null);

  const allowedExtensions = limits?.allowedAudioExtensions ?? [
    '.mp3',
    '.wav',
    '.flac',
    '.m4a',
    '.ogg',
  ];
  const maxBytes = limits?.maxUploadSizeBytes ?? null;
  const maxMb = limits?.maxUploadSizeMb ?? null;

  const loadMeta = useCallback(async () => {
    if (!recording.audioAssetId) {
      setMeta(null);
      return;
    }
    setLoadingMeta(true);
    try {
      const data = await fetchRecordingAudioMeta(recording.id);
      setMeta(data);
    } catch {
      setMeta(null);
    } finally {
      setLoadingMeta(false);
    }
  }, [recording.id, recording.audioAssetId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (stagedCoverIdRef.current) {
        void discardStagedAsset(stagedCoverIdRef.current).catch(() => {});
        stagedCoverIdRef.current = null;
      }
    };
  }, []);

  const handleAnalyzeAudio = async () => {
    setAnalyzing(true);
    setErrorMsg(null);
    if (stagedCoverIdRef.current) {
      void discardStagedAsset(stagedCoverIdRef.current).catch(() => {});
      stagedCoverIdRef.current = null;
    }
    try {
      const result = await analyzeRecordingAudio(recording.id, true);
      setAnalysis(result);
      stagedCoverIdRef.current = result.embeddedCoverInfo?.stagingId ?? null;
      if (result.linkedReleases.length > 0) {
        setSelectedReleaseForCover(result.linkedReleases[0].releaseId);
      } else {
        setSelectedReleaseForCover('');
      }
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyDetectedDuration = async () => {
    if (!analysis?.metadata.durationSeconds) return;
    setApplyingDuration(true);
    setErrorMsg(null);
    try {
      const result = await applyRecordingDuration(recording.id, {
        onlyIfNull: true,
        applyToTrack: true,
        applyToRecording: true,
        applyToMediaAsset: true,
      });
      setMeta(result.audioAsset);
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              currentDurations: {
                trackDurationSeconds: result.track.durationSeconds,
                recordingDurationSeconds: result.recording.durationSeconds,
                mediaAssetDurationSeconds: result.audioAsset.durationSeconds ?? null,
              },
            }
          : null
      );
      const updatedTargets: string[] = [];
      if (result.updatedTrack) updatedTargets.push('faixa');
      if (result.updatedRecording) updatedTargets.push('gravação');
      if (result.updatedMediaAsset) updatedTargets.push('arquivo de mídia');
      const summary =
        updatedTargets.length > 0
          ? `Duração ${formatDuration(result.detectedDurationSeconds)} preenchida em: ${updatedTargets.join(', ')}. ISRC e arquivo original preservados.`
          : 'Todos os registros já possuíam duração preenchida. Nenhuma alteração foi realizada.';
      await onChanged(summary);
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setApplyingDuration(false);
    }
  };

  const handleExtractCoverToRelease = async () => {
    if (!selectedReleaseForCover) {
      setErrorMsg('Selecione o lançamento que receberá a capa extraída.');
      return;
    }
    setExtractingCover(true);
    setErrorMsg(null);
    try {
      const result = await extractRecordingCover(recording.id, {
        releaseId: selectedReleaseForCover,
        overwrite: false,
      });
      const releaseIdUsed = result.release?.id ?? selectedReleaseForCover;
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              linkedReleases: prev.linkedReleases.map((rel) =>
                rel.releaseId === releaseIdUsed
                  ? {...rel, coverAssetId: result.coverAsset.id}
                  : rel
              ),
            }
          : null
      );
      await onChanged(
        `Capa extraída e vinculada ao lançamento "${result.release?.title ?? 'selecionado'}".`
      );
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setExtractingCover(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setConflictPending(false);
    setProgress(0);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const ext = extractExtension(file.name);
    if (!allowedExtensions.includes(ext)) {
      setSelectedFile(null);
      setErrorMsg(
        `Formato "${ext || 'desconhecido'}" não suportado. Utilize: ${allowedExtensions.join(', ')}.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setErrorMsg('O arquivo selecionado está vazio.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (maxBytes !== null && file.size > maxBytes) {
      setSelectedFile(null);
      setErrorMsg(
        `O arquivo (${formatFileSize(file.size)}) excede o limite máximo configurado de ${maxMb} MB.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const executeUpload = async (overwrite: boolean) => {
    if (!selectedFile) return;
    setUploading(true);
    setErrorMsg(null);
    setConflictPending(false);
    setProgress(0);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await uploadRecordingAudio(recording.id, selectedFile, {
        overwrite,
        onProgress: setProgress,
        signal: controller.signal,
      });
      setMeta(result.audioAsset);
      setAudioVersion(String(Date.now()));
      setSelectedFile(null);
      setShowPicker(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await onChanged(
        overwrite
          ? `Áudio de "${recording.title}" substituído com sucesso.`
          : `Áudio "${result.audioAsset.originalName}" enviado e vinculado a "${recording.title}".`
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'FILE_NAME_CONFLICT') {
        setConflictPending(true);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(formatApiErrorDetails(err));
      }
    } finally {
      setUploading(false);
      abortRef.current = null;
    }
  };

  const handleRemoveAudio = async () => {
    setRemoving(true);
    setErrorMsg(null);
    try {
      await deleteRecordingAudio(recording.id);
      setMeta(null);
      setConfirmRemove(false);
      setSelectedFile(null);
      setShowPicker(false);
      await onChanged(`Arquivo de áudio removido de "${recording.title}".`);
    } catch (err) {
      setConfirmRemove(false);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setRemoving(false);
    }
  };

  const selectedExt = selectedFile ? extractExtension(selectedFile.name) : '';
  const visibilityInfo = meta ? VISIBILITY_LABELS[meta.visibility] : null;

  return (
    <div className="mt-3 pt-3 border-t border-graphite-border flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-light-ink-muted inline-flex items-center gap-1.5">
          <FileAudio className="w-3.5 h-3.5 text-signal" />
          Arquivo de áudio (fonograma)
        </span>
        {recording.audioAssetId && !showPicker && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setConflictPending(false);
                setShowPicker(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest border border-graphite-border text-light-ink hover:border-light-ink cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              Substituir
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest border border-signal/50 text-signal hover:bg-signal/15 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Remover
            </button>
          </div>
        )}
      </div>

      {/* Áudio atualmente vinculado */}
      {loadingMeta ? (
        <p className="font-mono text-[11px] text-light-ink-muted">Carregando dados do arquivo...</p>
      ) : meta ? (
        <div className="border border-graphite-border bg-graphite-elevated p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-body text-sm font-semibold text-light-ink break-all">
                {meta.originalName}
              </p>
              <p className="font-mono text-[10px] text-light-ink-muted mt-0.5">
                {meta.extension.toUpperCase().replace('.', '')} · {formatFileSize(meta.sizeBytes)} ·{' '}
                {meta.relativePath}
              </p>
            </div>
            {visibilityInfo && (
              <span
                className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest shrink-0 ${visibilityInfo.className}`}
              >
                {meta.visibility !== 'PUBLIC' && <Lock className="w-2.5 h-2.5" />}
                {visibilityInfo.label}
              </span>
            )}
          </div>

          <audio
            controls
            preload="metadata"
            src={getRecordingAudioStreamUrl(recording.id, audioVersion)}
            className="w-full h-9"
          >
            Seu navegador não suporta reprodução de áudio HTML5.
          </audio>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-graphite-border">
            <span className="font-mono text-[10px] text-light-ink-muted">
              Duração no arquivo:{' '}
              <strong className="text-light-ink">
                {meta.durationSeconds ? formatDuration(meta.durationSeconds) : 'Não extraída'}
              </strong>
            </span>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void handleAnalyzeAudio()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink hover:border-signal hover:text-signal cursor-pointer disabled:opacity-50"
            >
              {analyzing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3 text-signal" />
              )}
              {analyzing ? 'Analisando...' : 'Analisar áudio armazenado'}
            </button>
          </div>

          {analysis && (
            <div className="border border-graphite-border bg-graphite p-3 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-signal">
                  Resultado da análise (somente leitura)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (stagedCoverIdRef.current) {
                      void discardStagedAsset(stagedCoverIdRef.current).catch(() => {});
                      stagedCoverIdRef.current = null;
                    }
                    setAnalysis(null);
                  }}
                  className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                >
                  Fechar
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <div>
                  <span className="block text-[9px] uppercase tracking-widest text-light-ink-muted">
                    Codec
                  </span>
                  <span className="text-light-ink">
                    {analysis.metadata.codec ?? analysis.metadata.container ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase tracking-widest text-light-ink-muted">
                    Duração real
                  </span>
                  <span className="text-light-ink">
                    {formatDuration(analysis.metadata.durationSeconds)}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase tracking-widest text-light-ink-muted">
                    Bitrate
                  </span>
                  <span className="text-light-ink">
                    {analysis.metadata.bitrateKbps
                      ? `${analysis.metadata.bitrateKbps} kbps`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase tracking-widest text-light-ink-muted">
                    Sample rate
                  </span>
                  <span className="text-light-ink">
                    {analysis.metadata.sampleRateHz
                      ? `${analysis.metadata.sampleRateHz} Hz`
                      : '—'}
                  </span>
                </div>
              </div>

              {(analysis.metadata.tags.title || analysis.metadata.tags.artist) && (
                <div className="text-[11px] text-light-ink-muted border-t border-graphite-border pt-2 flex flex-col gap-0.5">
                  <span className="font-mono text-[9px] uppercase tracking-widest">
                    Tags ID3 detectadas (apenas consulta — não sobrescreve o cadastro)
                  </span>
                  {analysis.metadata.tags.title && (
                    <span>
                      Título no arquivo:{' '}
                      <strong className="text-light-ink">{analysis.metadata.tags.title}</strong>
                    </span>
                  )}
                  {analysis.metadata.tags.artist && (
                    <span>
                      Artista no arquivo:{' '}
                      <strong className="text-light-ink">{analysis.metadata.tags.artist}</strong>
                    </span>
                  )}
                </div>
              )}

              {/* Duração no banco vs detectada */}
              {analysis.metadata.durationSeconds !== null && (
                <div className="border-t border-graphite-border pt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono text-[10px] text-light-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-signal" />
                      Faixa: {formatDuration(analysis.currentDurations.trackDurationSeconds)}
                    </span>
                    <span>
                      Gravação: {formatDuration(analysis.currentDurations.recordingDurationSeconds)}
                    </span>
                    <span>
                      Mídia: {formatDuration(analysis.currentDurations.mediaAssetDurationSeconds)}
                    </span>
                  </div>
                  {(analysis.currentDurations.trackDurationSeconds === null ||
                    analysis.currentDurations.recordingDurationSeconds === null ||
                    analysis.currentDurations.mediaAssetDurationSeconds === null) && (
                    <button
                      type="button"
                      disabled={applyingDuration}
                      onClick={() => void handleApplyDetectedDuration()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                    >
                      {applyingDuration ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {applyingDuration ? 'Preenchendo...' : 'Preencher duração detectada'}
                    </button>
                  )}
                </div>
              )}

              {/* Capa embutida APIC */}
              <div className="border-t border-graphite-border pt-2">
                {analysis.hasEmbeddedCover && analysis.embeddedCoverInfo ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {analysis.embeddedCoverInfo.previewUrl && (
                      <img
                        src={analysis.embeddedCoverInfo.previewUrl}
                        alt="Capa embutida no arquivo de áudio"
                        className="w-16 h-16 object-cover border border-graphite-border shrink-0"
                      />
                    )}
                    <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-300 inline-flex items-center gap-1">
                        <ImageIcon className="w-3 h-3" />
                        Capa embutida detectada (ID3/APIC)
                      </span>
                      <span className="font-mono text-[10px] text-light-ink-muted">
                        {analysis.embeddedCoverInfo.mimeType} ·{' '}
                        {formatFileSize(analysis.embeddedCoverInfo.sizeBytes)}
                        {analysis.embeddedCoverInfo.width && analysis.embeddedCoverInfo.height
                          ? ` · ${analysis.embeddedCoverInfo.width}×${analysis.embeddedCoverInfo.height}px`
                          : ''}
                      </span>
                      {analysis.linkedReleases.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {analysis.linkedReleases.length > 1 && (
                            <select
                              value={selectedReleaseForCover}
                              onChange={(e) => setSelectedReleaseForCover(e.target.value)}
                              className="bg-graphite-elevated border border-graphite-border px-2 py-1 text-[11px] text-light-ink focus:outline-none focus:border-signal"
                            >
                              {analysis.linkedReleases.map((rel) => (
                                <option key={rel.releaseId} value={rel.releaseId}>
                                  {rel.title}
                                  {rel.coverAssetId ? ' (já possui capa)' : ' (sem capa)'}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={extractingCover || !selectedReleaseForCover}
                            onClick={() => void handleExtractCoverToRelease()}
                            className="inline-flex items-center gap-1.5 px-3 py-1 border border-signal text-signal font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-signal/10 cursor-pointer disabled:opacity-50"
                          >
                            {extractingCover ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <ImageIcon className="w-3 h-3" />
                            )}
                            {extractingCover
                              ? 'Extraindo...'
                              : analysis.linkedReleases.length === 1
                                ? `Extrair capa para "${analysis.linkedReleases[0].title}"`
                                : 'Extrair capa para o lançamento'}
                          </button>
                        </div>
                      ) : (
                        <p className="font-mono text-[10px] text-light-ink-muted">
                          Esta gravação ainda não está vinculada a nenhum lançamento para receber a
                          capa.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="font-mono text-[10px] text-light-ink-muted">
                    {analysis.metadata.embeddedCoverIssue
                      ? `Capa embutida indisponível: ${analysis.metadata.embeddedCoverIssue}`
                      : 'Nenhuma capa embutida (ID3/APIC) encontrada neste arquivo de áudio.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {(!track.allowLocalPlayback || track.accessLevel !== 'PUBLIC' || track.status !== 'PUBLISHED') && (
            <p className="font-mono text-[10px] text-amber-300 leading-relaxed">
              Reprodução pública bloqueada pelas permissões desta música/versão. O preview acima
              atende exclusivamente à área administrativa.
            </p>
          )}
        </div>
      ) : recording.audioAssetId ? (
        <div className="border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs font-mono text-amber-200">
          Referência registrada ({recording.audioAssetId}), mas o arquivo físico não foi localizado
          nesta sessão em memória. Envie novamente o arquivo abaixo.
        </div>
      ) : (
        !showPicker && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-graphite-border px-3 py-3">
            <span className="font-body text-xs text-light-ink-muted">
              Nenhum arquivo de áudio anexado a esta gravação.
            </span>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setConflictPending(false);
                setShowPicker(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
            >
              <Upload className="w-3 h-3" />
              Enviar áudio
            </button>
          </div>
        )
      )}

      {/* Formulário de seleção e envio */}
      {showPicker && (
        <div className="border border-graphite-border bg-graphite-elevated p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-light-ink">
                {meta ? 'Substituir arquivo de áudio' : 'Anexar arquivo de áudio'}
              </p>
              <p className="font-body text-[11px] text-light-ink-muted mt-0.5">
                Formatos aceitos: {allowedExtensions.join(', ')}
                {maxMb !== null ? ` · Limite máximo: ${maxMb} MB` : ''}.
              </p>
            </div>
            {!uploading && (
              <button
                type="button"
                onClick={() => {
                  setShowPicker(false);
                  setSelectedFile(null);
                  setErrorMsg(null);
                  setConflictPending(false);
                }}
                aria-label="Fechar envio de áudio"
                className="text-light-ink-muted hover:text-light-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={allowedExtensions.join(',')}
            disabled={uploading}
            onChange={handleFileChange}
            className="block w-full text-xs font-mono text-light-ink-muted file:mr-3 file:py-2 file:px-3 file:border file:border-graphite-border file:bg-graphite file:text-light-ink file:font-mono file:text-[10px] file:uppercase file:tracking-widest file:cursor-pointer hover:file:border-signal"
          />

          {selectedFile && (
            <div className="border border-graphite-border bg-graphite px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-body font-semibold text-light-ink truncate">{selectedFile.name}</p>
                <p className="font-mono text-[10px] text-light-ink-muted">
                  Extensão: {selectedExt.toUpperCase()} · Tamanho: {formatFileSize(selectedFile.size)}
                </p>
              </div>
              {!uploading && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setErrorMsg(null);
                    setConflictPending(false);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          )}

          {uploading && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                <span>Enviando arquivo...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 bg-graphite border border-graphite-border overflow-hidden">
                <div
                  className="h-full bg-signal transition-all duration-150"
                  style={{width: `${progress}%`}}
                />
              </div>
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="self-start font-mono text-[10px] uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
              >
                Cancelar envio
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="border border-signal bg-signal/10 px-3 py-2.5 flex flex-col gap-2">
              <p className="text-xs text-light-ink inline-flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-signal shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </p>
              {selectedFile && !uploading && (
                <div className="flex flex-wrap gap-2">
                  {conflictPending ? (
                    <button
                      type="button"
                      onClick={() => void executeUpload(true)}
                      className="px-3 py-1.5 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
                    >
                      Confirmar substituição
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void executeUpload(false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-graphite-border text-light-ink font-mono text-[10px] uppercase tracking-widest hover:border-light-ink cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Tentar novamente
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {!uploading && selectedFile && !conflictPending && (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void executeUpload(Boolean(meta && meta.originalName === selectedFile.name))}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
              >
                <Upload className="w-3.5 h-3.5" />
                {meta ? 'Enviar e vincular novo áudio' : 'Confirmar envio'}
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmRemove}
        title="Remover arquivo de áudio"
        description={`Deseja desvincular e remover o arquivo "${meta?.originalName ?? ''}" da gravação "${recording.title}"? A gravação e seu ISRC serão preservados.`}
        confirmLabel="Remover áudio"
        destructive
        busy={removing}
        onConfirm={() => void handleRemoveAudio()}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}

interface RecordingsSectionProps {
  track: TrackDTO;
  onTrackUpdated: (message: string) => Promise<void>;
}

export function RecordingsSection({track, onTrackUpdated}: RecordingsSectionProps) {
  const [limits, setLimits] = useState<UploadLimitsDTO | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecordingDTO | null>(null);

  const [title, setTitle] = useState('');
  const [isrc, setIsrc] = useState('');
  const [durationSeconds, setDurationSeconds] = useState('');
  const [recordedAt, setRecordedAt] = useState('');
  const [status, setStatus] = useState<RecordingStatus>('DRAFT');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<RecordingDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchUploadLimits()
      .then((data) => {
        if (!cancelled) setLimits(data);
      })
      .catch(() => {
        if (!cancelled) setLimits(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openCreateForm = () => {
    setEditing(null);
    setTitle(`${track.title} — Master`);
    setIsrc('');
    setDurationSeconds(track.durationSeconds !== null ? String(track.durationSeconds) : '');
    setRecordedAt('');
    setStatus('DRAFT');
    setNotes('');
    setFormError(null);
    setLocalSuccess(null);
    setFormOpen(true);
  };

  const openEditForm = (rec: RecordingDTO) => {
    setEditing(rec);
    setTitle(rec.title);
    setIsrc(rec.isrc ?? '');
    setDurationSeconds(rec.durationSeconds !== null ? String(rec.durationSeconds) : '');
    setRecordedAt(toDateInputValue(rec.recordedAt));
    setStatus(rec.status);
    setNotes(rec.notes ?? '');
    setFormError(null);
    setLocalSuccess(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLocalSuccess(null);

    if (!title.trim()) {
      setFormError('Informe a identificação da gravação.');
      return;
    }

    const parsedDuration =
      durationSeconds.trim().length > 0 ? Number(durationSeconds.trim()) : null;
    if (parsedDuration !== null && (!Number.isInteger(parsedDuration) || parsedDuration < 0)) {
      setFormError('A duração deve ser um número inteiro de segundos maior ou igual a zero.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        trackId: track.id,
        workId: track.workId ?? null,
        title: title.trim(),
        isrc: isrc.trim() || null,
        durationSeconds: parsedDuration,
        recordedAt: recordedAt.trim() || null,
        status,
        notes: notes.trim() || null,
      };

      if (editing) {
        const updated = await updateCatalogRecording(editing.id, payload);
        closeForm();
        setLocalSuccess(`Gravação "${updated.title}" atualizada.`);
        await onTrackUpdated(`Gravação "${updated.title}" atualizada com sucesso.`);
      } else {
        const created = await createCatalogRecording(payload);
        closeForm();
        setLocalSuccess(`Gravação "${created.title}" cadastrada.`);
        await onTrackUpdated(`Gravação "${created.title}" cadastrada com sucesso.`);
      }
    } catch (err) {
      setFormError(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecording = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteCatalogRecording(pendingDelete.id);
      const deletedTitle = pendingDelete.title;
      setPendingDelete(null);
      await onTrackUpdated(`Gravação "${deletedTitle}" excluída.`);
    } catch (err) {
      setPendingDelete(null);
      setDeleteError(formatApiErrorDetails(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-graphite-border pb-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-signal inline-flex items-center gap-2">
          <Disc3 className="w-3.5 h-3.5" />
          05 · Gravações e ISRC
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
            Sem herança automática
          </span>
          {!formOpen && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar gravação
            </button>
          )}
        </div>
      </div>

      <p className="font-body text-xs text-light-ink-muted leading-relaxed">
        Cada gravação (fonograma) pertence explicitamente a esta{' '}
        <strong className="text-light-ink">
          {track.trackType === 'PRIMARY' ? 'música principal' : 'versão derivada'}
        </strong>
        . O ISRC é opcional, nunca gerado automaticamente e nunca herdado entre versões. O arquivo
        de áudio fica vinculado diretamente à gravação.
      </p>

      {localSuccess && (
        <div className="border border-emerald-500/40 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200 inline-flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{localSuccess}</span>
        </div>
      )}

      {deleteError && (
        <div className="border border-signal bg-signal/10 px-3 py-2 text-xs text-light-ink">
          {deleteError}
        </div>
      )}

      {/* Formulário inline de criação/edição */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="border border-signal/50 bg-graphite p-5 flex flex-col gap-4"
          noValidate
        >
          <div className="flex items-center justify-between gap-2 border-b border-graphite-border pb-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-signal">
              {editing ? 'Editar gravação' : 'Nova gravação (fonograma)'}
            </span>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Fechar formulário de gravação"
              className="text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="border border-signal bg-signal/10 px-3 py-2 text-xs text-light-ink">
              {formError}
            </div>
          )}

          <div className="border border-graphite-border bg-graphite-elevated px-3 py-2 text-xs font-mono text-light-ink-muted">
            Vínculo obrigatório:{' '}
            <span className="text-light-ink font-semibold">{track.title}</span> (
            {track.trackType === 'PRIMARY' ? 'Principal' : 'Versão derivada'})
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Identificação da gravação *
              </span>
              <input
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Master Original WAV 24bit"
                className="bg-graphite-elevated border border-graphite-border px-3 py-2.5 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                ISRC (opcional · ISO 3901)
              </span>
              <input
                type="text"
                maxLength={20}
                value={isrc}
                onChange={(e) => setIsrc(e.target.value)}
                placeholder="Deixe em branco se não emitido"
                className="bg-graphite-elevated border border-graphite-border px-3 py-2.5 text-sm font-mono uppercase text-light-ink focus:outline-none focus:border-signal"
              />
              <span className="font-body text-[11px] text-light-ink-muted">
                Informe apenas um código oficial (ex.: 12 caracteres como BRXXX2600001).
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Status *
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RecordingStatus)}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2.5 text-sm text-light-ink focus:outline-none focus:border-signal"
              >
                <option value="DRAFT">Rascunho</option>
                <option value="MASTERED">Masterizada</option>
                <option value="RELEASED">Lançada</option>
                <option value="ARCHIVED">Arquivada</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Duração em segundos (opcional)
              </span>
              <input
                type="number"
                min={0}
                max={86400}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(e.target.value)}
                placeholder="Ex.: 215"
                className="bg-graphite-elevated border border-graphite-border px-3 py-2.5 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Data da gravação (opcional)
              </span>
              <input
                type="date"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="bg-graphite-elevated border border-graphite-border px-3 py-2.5 text-sm text-light-ink focus:outline-none focus:border-signal"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
              Observações técnicas (opcional)
            </span>
            <textarea
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes de mix/master, estúdio ou observações internas..."
              className="bg-graphite-elevated border border-graphite-border px-3 py-2 text-sm text-light-ink focus:outline-none focus:border-signal resize-y"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-graphite-border">
            <button
              type="button"
              onClick={closeForm}
              className="px-4 py-2 font-mono text-[10px] uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-signal text-signal-ink font-mono text-[10px] font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-60"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar gravação' : 'Cadastrar gravação'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de gravações cadastradas */}
      {track.recordings.length === 0 ? (
        <div className="border border-graphite-border bg-graphite p-5 text-sm text-light-ink-muted">
          Nenhuma gravação (fonograma) cadastrada para esta música/versão.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {track.recordings.map((rec) => (
            <div key={rec.id} className="border border-graphite-border bg-graphite p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-body text-sm font-semibold text-light-ink">{rec.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-light-ink-muted">
                    <span>
                      ISRC:{' '}
                      <strong className={rec.isrc ? 'text-light-ink' : 'text-light-ink-muted'}>
                        {rec.isrc ?? 'Não informado'}
                      </strong>
                    </span>
                    <span>Status: {STATUS_LABELS[rec.status] ?? rec.status}</span>
                    <span>Duração: {formatDuration(rec.durationSeconds)}</span>
                    {rec.recordedAt && <span>Gravada em: {formatDate(rec.recordedAt)}</span>}
                  </div>
                  {rec.notes && (
                    <p className="font-body text-xs text-light-ink-muted mt-2 whitespace-pre-line">
                      {rec.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditForm(rec)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-widest border border-graphite-border text-light-ink hover:border-light-ink cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(rec)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-widest border border-signal/50 text-signal hover:bg-signal/15 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Excluir
                  </button>
                </div>
              </div>

              <RecordingAudioPanel
                recording={rec}
                track={track}
                limits={limits}
                onChanged={async (msg) => {
                  setLocalSuccess(msg);
                  await onTrackUpdated(msg);
                }}
              />
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={pendingDelete !== null}
        title="Excluir gravação"
        description={`Deseja excluir a gravação "${pendingDelete?.title ?? ''}"? Caso esteja vinculada a algum lançamento, o backend bloqueará a exclusão.`}
        confirmLabel="Excluir"
        destructive
        busy={deleting}
        onConfirm={() => void handleDeleteRecording()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
