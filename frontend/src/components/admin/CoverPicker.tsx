import {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  fetchLibraryImages,
  formatApiErrorDetails,
} from '../../api/catalog';
import type {
  CatalogProjectSummaryDTO,
  PublicImageLibraryItemDTO,
} from '../../types/catalog';

export type CoverSelectionOrigin = 'embedded' | 'upload' | 'library' | 'existing';

export interface CoverSelectionValue {
  origin: CoverSelectionOrigin;
  previewUrl: string;
  label: string;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  stagingId?: string;
  mediaAssetId?: string;
}

interface CoverPickerProps {
  value: CoverSelectionValue | null;
  projectId?: string;
  projects?: CatalogProjectSummaryDTO[];
  maxSizeMb?: number;
  embeddedAvailable?: {
    previewUrl: string;
    label: string;
    width?: number | null;
    height?: number | null;
    sizeBytes?: number | null;
    stagingId?: string;
  } | null;
  embeddedIssue?: string | null;
  hasAudioContext?: boolean;
  uploading?: boolean;
  onUseEmbedded?: () => void;
  onUploadFile: (file: File) => void;
  onSelectLibraryItem: (item: PublicImageLibraryItemDTO) => void;
  onRemove: () => void;
  helperText?: string;
  extractActionLabel?: string;
  extractingEmbedded?: boolean;
}

const ORIGIN_LABELS: Record<CoverSelectionOrigin, string> = {
  embedded: 'Arquivo de áudio (ID3/APIC)',
  upload: 'Upload manual',
  library: 'Biblioteca de imagens',
  existing: 'Capa atual do lançamento',
};

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CoverPicker({
  value,
  projectId = '',
  projects = [],
  maxSizeMb = 15,
  embeddedAvailable = null,
  embeddedIssue = null,
  hasAudioContext = false,
  uploading = false,
  onUseEmbedded,
  onUploadFile,
  onSelectLibraryItem,
  onRemove,
  helperText = 'A capa é vinculada exclusivamente ao lançamento (Release). Recomendado formato quadrado (JPG, PNG ou WebP).',
  extractActionLabel = 'Usar capa do áudio (ID3/APIC)',
  extractingEmbedded = false,
}: CoverPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryFilterProjectId, setLibraryFilterProjectId] = useState(projectId);
  const [libraryItems, setLibraryItems] = useState<PublicImageLibraryItemDTO[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  useEffect(() => {
    setLibraryFilterProjectId(projectId);
  }, [projectId]);

  useEffect(() => {
    if (!libraryOpen) return;
    let cancelled = false;
    const load = async () => {
      setLibraryLoading(true);
      setLibraryError(null);
      try {
        const items = await fetchLibraryImages(libraryFilterProjectId || undefined);
        if (!cancelled) {
          setLibraryItems(items);
        }
      } catch (err) {
        if (!cancelled) {
          setLibraryError(formatApiErrorDetails(err));
        }
      } finally {
        if (!cancelled) {
          setLibraryLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [libraryOpen, libraryFilterProjectId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onUploadFile(file);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-start">
        {/* Preview quadrado */}
        <div className="flex flex-col gap-2">
          <div className="w-full max-w-[200px] aspect-square border border-graphite-border bg-graphite flex items-center justify-center overflow-hidden relative">
            {value?.previewUrl ? (
              <img
                src={value.previewUrl}
                alt="Pré-visualização da capa do lançamento"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 text-center px-4">
                <ImageIcon className="w-8 h-8 text-light-ink-muted/60" />
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted">
                  Sem capa selecionada
                </span>
              </div>
            )}
            {(uploading || extractingEmbedded) && (
              <div className="absolute inset-0 bg-graphite/80 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 text-signal animate-spin" />
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-ink">
                  {extractingEmbedded ? 'Extraindo…' : 'Enviando…'}
                </span>
              </div>
            )}
          </div>

          {value && (
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center w-fit px-2 py-0.5 border border-signal/50 bg-signal/10 font-mono text-[10px] uppercase tracking-wider text-signal">
                {ORIGIN_LABELS[value.origin]}
              </span>
              <span className="font-mono text-[10px] text-light-ink-muted truncate" title={value.label}>
                {value.label}
              </span>
              {(value.width && value.height) || value.sizeBytes ? (
                <span className="font-mono text-[10px] text-light-ink-muted">
                  {value.width && value.height ? `${value.width}×${value.height}px` : ''}
                  {value.width && value.height && value.sizeBytes ? ' · ' : ''}
                  {value.sizeBytes ? formatFileSize(value.sizeBytes) : ''}
                </span>
              ) : null}
            </div>
          )}
        </div>

        {/* Controles */}
        <div className="flex flex-col gap-3">
          <p className="font-body text-xs text-light-ink-muted leading-relaxed">{helperText}</p>

          <div className="flex flex-wrap gap-2.5">
            {embeddedAvailable && onUseEmbedded && (
              <button
                type="button"
                onClick={onUseEmbedded}
                disabled={uploading || extractingEmbedded}
                className="inline-flex items-center gap-2 px-3.5 py-2 border border-signal bg-signal/15 text-signal hover:bg-signal/25 font-mono text-[11px] uppercase tracking-wider font-bold cursor-pointer disabled:opacity-50 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {extractActionLabel}
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || extractingEmbedded}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-graphite-border bg-graphite hover:border-light-ink-muted text-light-ink font-mono text-[11px] uppercase tracking-wider cursor-pointer disabled:opacity-50 transition-colors"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {value ? 'Substituir imagem' : 'Enviar imagem (JPG, PNG, WebP)'}
            </button>

            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              disabled={uploading || extractingEmbedded}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-graphite-border bg-graphite hover:border-light-ink-muted text-light-ink font-mono text-[11px] uppercase tracking-wider cursor-pointer disabled:opacity-50 transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Escolher da biblioteca
            </button>

            {value && (
              <button
                type="button"
                onClick={onRemove}
                disabled={uploading || extractingEmbedded}
                className="inline-flex items-center gap-2 px-3.5 py-2 border border-red-500/40 bg-red-500/10 text-red-200 hover:bg-red-500/20 font-mono text-[11px] uppercase tracking-wider cursor-pointer disabled:opacity-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover capa
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          <span className="font-mono text-[10px] text-light-ink-muted uppercase tracking-wider">
            Formatos aceitos: JPG, PNG ou WebP · Limite: {maxSizeMb} MB · SVG não permitido para capa
          </span>

          {hasAudioContext && !embeddedAvailable && (
            <div className="border border-graphite-border bg-graphite px-3.5 py-2.5 flex items-start gap-2.5 text-xs font-body text-light-ink-muted">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <span>
                {embeddedIssue
                  ? `A capa incorporada não pôde ser utilizada: ${embeddedIssue}`
                  : 'Nenhuma capa incorporada (APIC/ID3) foi encontrada no arquivo de áudio. Você pode enviar uma imagem manualmente ou escolher da biblioteca.'}
              </span>
            </div>
          )}

          {embeddedAvailable && (
            <div className="border border-signal/30 bg-signal/5 px-3.5 py-2.5 flex items-center gap-3 text-xs">
              <img
                src={embeddedAvailable.previewUrl}
                alt="Capa detectada no arquivo de áudio"
                className="w-10 h-10 object-cover border border-signal/40 shrink-0"
              />
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-signal font-bold">
                  Capa incorporada detectada no MP3
                </p>
                <p className="font-body text-xs text-light-ink-muted truncate">
                  {embeddedAvailable.label}
                  {embeddedAvailable.width && embeddedAvailable.height
                    ? ` · ${embeddedAvailable.width}×${embeddedAvailable.height}px`
                    : ''}
                  {embeddedAvailable.sizeBytes
                    ? ` · ${formatFileSize(embeddedAvailable.sizeBytes)}`
                    : ''}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Biblioteca de imagens */}
      {libraryOpen && (
        <div
          className="fixed inset-0 z-50 bg-graphite/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Biblioteca de imagens"
        >
          <div className="w-full max-w-4xl max-h-[85vh] bg-graphite-elevated border border-graphite-border flex flex-col">
            <div className="px-6 py-4 border-b border-graphite-border flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-extrabold uppercase tracking-tight text-light-ink">
                  Biblioteca de Imagens
                </h3>
                <p className="font-body text-xs text-light-ink-muted">
                  Selecione uma imagem pública já cadastrada no armazenamento oficial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="p-2 border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer"
                aria-label="Fechar biblioteca"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 border-b border-graphite-border bg-graphite flex flex-wrap items-center gap-3">
              <label className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted">
                Projeto:
              </label>
              <select
                value={libraryFilterProjectId}
                onChange={(e) => setLibraryFilterProjectId(e.target.value)}
                className="bg-graphite-elevated border border-graphite-border px-3 py-1.5 font-mono text-xs text-light-ink"
              >
                <option value="">Todas as imagens públicas</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="font-mono text-[10px] uppercase tracking-wider text-light-ink-muted ml-auto">
                {libraryItems.length} imagem(ns)
              </span>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {libraryLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 font-mono text-xs uppercase text-light-ink-muted">
                  <Loader2 className="w-4 h-4 animate-spin text-signal" />
                  Carregando biblioteca…
                </div>
              ) : libraryError ? (
                <div className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
                  {libraryError}
                </div>
              ) : libraryItems.length === 0 ? (
                <div className="py-12 text-center font-body text-sm text-light-ink-muted">
                  Nenhuma imagem raster encontrada para este filtro.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {libraryItems.map((item) => {
                    const selected = value?.mediaAssetId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectLibraryItem(item);
                          setLibraryOpen(false);
                        }}
                        className={`text-left border bg-graphite transition-colors cursor-pointer group ${
                          selected
                            ? 'border-signal ring-1 ring-signal'
                            : 'border-graphite-border hover:border-light-ink-muted'
                        }`}
                      >
                        <div className="aspect-square overflow-hidden bg-graphite-elevated relative">
                          <img
                            src={item.publicUrl}
                            alt={item.originalName}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                          />
                          {selected && (
                            <span className="absolute top-2 right-2 w-6 h-6 bg-signal text-signal-ink flex items-center justify-center">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="p-2.5 flex flex-col gap-0.5">
                          <span
                            className="font-mono text-[10px] text-light-ink truncate"
                            title={item.originalName}
                          >
                            {item.originalName}
                          </span>
                          <span className="font-mono text-[9px] text-light-ink-muted">
                            {item.width && item.height ? `${item.width}×${item.height}px · ` : ''}
                            {formatFileSize(item.sizeBytes)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
