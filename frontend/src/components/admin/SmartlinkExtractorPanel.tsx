import {useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  extractReleaseSmartlink,
  formatApiErrorDetails,
  importReleaseSmartlinkPublications,
} from '../../api/catalog';
import type {
  SmartlinkExtractedItemDTO,
  SmartlinkExtractionResultDTO,
  SmartlinkImportResultDTO,
} from '../../types/catalog';

interface SmartlinkExtractorPanelProps {
  releaseId: string;
  smartlinkUrl: string;
  defaultTrackId?: string | null;
  onImported?: (result: SmartlinkImportResultDTO) => Promise<void> | void;
}

interface EditableExtractedRow extends SmartlinkExtractedItemDTO {
  selected: boolean;
  editedUrl: string;
}

const EXTRACTION_METHOD_LABELS: Record<SmartlinkExtractionResultDTO['extractionMethod'], string> = {
  linkfire_tracking: 'Dados estruturados Somvibe/Linkfire',
  json_ld: 'Dados estruturados JSON-LD',
  next_data: 'Dados estruturados Next.js',
  html_anchor: 'Links encontrados no HTML',
  none: 'Nenhum método encontrou links',
};

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function SmartlinkExtractorPanel({
  releaseId,
  smartlinkUrl,
  defaultTrackId = null,
  onImported,
}: SmartlinkExtractorPanelProps) {
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<SmartlinkExtractionResultDTO | null>(null);
  const [rows, setRows] = useState<EditableExtractedRow[]>([]);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('');

  const handleExtract = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const trimmed = smartlinkUrl.trim();
    if (!trimmed) {
      setErrorMsg('Informe ou salve uma URL de Smartlink antes de extrair as plataformas.');
      return;
    }
    if (!isSafeHttpUrl(trimmed)) {
      setErrorMsg('A URL do Smartlink deve iniciar com http:// ou https://.');
      return;
    }

    setExtracting(true);
    try {
      const data = await extractReleaseSmartlink(releaseId, trimmed);
      setExtraction(data);
      setRows(
        data.results.map((item) => ({
          ...item,
          selected: item.action !== 'unchanged',
          editedUrl: item.externalUrl,
        }))
      );
      const preferredTrack =
        (defaultTrackId && data.trackOptions.some((t) => t.trackId === defaultTrackId)
          ? defaultTrackId
          : null) ??
        data.suggestedTrackId ??
        '';
      setSelectedTrackId(preferredTrack);
    } catch (err) {
      setExtraction(null);
      setRows([]);
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setExtracting(false);
    }
  };

  const toggleRow = (slug: string) => {
    setRows((prev) =>
      prev.map((row) => (row.platformSlug === slug ? {...row, selected: !row.selected} : row))
    );
  };

  const updateRowUrl = (slug: string, value: string) => {
    setRows((prev) =>
      prev.map((row) => (row.platformSlug === slug ? {...row, editedUrl: value} : row))
    );
  };

  const selectedRows = rows.filter((r) => r.selected);

  const handleConfirmImport = async () => {
    if (!extraction) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (selectedRows.length === 0) {
      setErrorMsg('Selecione ao menos uma plataforma para importar.');
      return;
    }
    if (extraction.trackOptions.length > 0 && !selectedTrackId) {
      setErrorMsg('Selecione a música do lançamento que receberá os links.');
      return;
    }
    for (const row of selectedRows) {
      if (!isSafeHttpUrl(row.editedUrl)) {
        setErrorMsg(`A URL de "${row.platformName}" deve iniciar com http:// ou https://.`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await importReleaseSmartlinkPublications(releaseId, {
        trackId: selectedTrackId || undefined,
        distributorName: extraction.distributorName ?? undefined,
        items: selectedRows.map((row) => ({
          platformId: row.platformId,
          platformSlug: row.platformSlug,
          platformName: row.platformName,
          category: row.category,
          sortOrder: row.sortOrder,
          externalUrl: row.editedUrl.trim(),
          existingPublicationId: row.existingPublicationId,
          status: 'PUBLISHED',
        })),
      });

      const parts: string[] = [];
      if (res.createdCount > 0) parts.push(`${res.createdCount} criada(s)`);
      if (res.updatedCount > 0) parts.push(`${res.updatedCount} atualizada(s)`);
      if (res.unchangedCount > 0) parts.push(`${res.unchangedCount} já atualizada(s)`);
      setSuccessMsg(`Publicações externas salvas com sucesso: ${parts.join(', ')}.`);
      setExtraction(null);
      setRows([]);
      await onImported?.(res);
    } catch (err) {
      setErrorMsg(formatApiErrorDetails(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border border-graphite-border bg-graphite/70 p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-signal inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Extrator de plataformas do Smartlink
          </p>
          <p className="font-body text-xs text-light-ink-muted mt-0.5">
            Identifica os links individuais da página (ex.: Somvibe) e permite revisar antes de
            salvar nas publicações externas. Não altera Smartlink, pré-save, UPC ou ISRC.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExtract()}
          disabled={extracting || !smartlinkUrl.trim()}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-signal bg-signal/10 text-signal font-mono text-[11px] font-bold uppercase tracking-widest cursor-pointer hover:bg-signal hover:text-signal-ink transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          {extracting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Link2 className="w-3.5 h-3.5" />
          )}
          Extrair plataformas do Smartlink
        </button>
      </div>

      {errorMsg && (
        <div className="border border-signal bg-signal/10 px-3 py-2 text-xs text-light-ink flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-signal shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {extraction && (
        <div className="border border-signal/40 bg-graphite-elevated p-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-graphite-border pb-3">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-light-ink">
                Prévia de importação — nenhuma alteração foi salva ainda
              </span>
              <span className="font-mono text-[11px] text-light-ink-muted break-all">
                Origem: {extraction.finalUrl} · {EXTRACTION_METHOD_LABELS[extraction.extractionMethod]}
                {extraction.redirectCount > 0 ? ` · ${extraction.redirectCount} redirecionamento(s)` : ''}
              </span>
              {extraction.sourceTitle && (
                <span className="font-body text-xs text-light-ink">
                  Página identificada: <strong>{extraction.sourceTitle}</strong>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setExtraction(null);
                setRows([]);
              }}
              className="text-light-ink-muted hover:text-light-ink cursor-pointer"
              aria-label="Fechar prévia do Smartlink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {extraction.warnings.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {extraction.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200"
                >
                  {w}
                </div>
              ))}
            </div>
          )}

          {extraction.ignored.length > 0 && (
            <div className="border border-graphite-border bg-graphite/60 px-3 py-2 flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                Itens ignorados ({extraction.ignored.length})
              </span>
              {extraction.ignored.map((ig, idx) => (
                <p key={idx} className="font-body text-xs text-light-ink-muted">
                  <strong>{ig.serviceName}:</strong> {ig.reason}
                </p>
              ))}
            </div>
          )}

          {rows.length > 0 && (
            <>
              {extraction.trackOptions.length > 0 && (
                <label className="flex flex-col gap-1.5 max-w-md">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                    Música de destino neste lançamento *
                  </span>
                  <select
                    value={selectedTrackId}
                    onChange={(e) => setSelectedTrackId(e.target.value)}
                    className="bg-graphite border border-graphite-border px-3 py-2 text-xs text-light-ink focus:border-signal focus:outline-none"
                  >
                    {extraction.trackOptions.length > 1 && (
                      <option value="">Selecione a música...</option>
                    )}
                    {extraction.trackOptions.map((opt) => (
                      <option key={opt.trackId} value={opt.trackId}>
                        {opt.title}
                        {opt.isrc ? ` · ${opt.isrc}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="flex flex-col gap-2">
                {rows.map((row) => (
                  <div
                    key={row.platformSlug}
                    className="border border-graphite-border bg-graphite p-3 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={() => toggleRow(row.platformSlug)}
                          className="accent-signal"
                        />
                        <span className="font-body text-sm font-semibold text-light-ink">
                          {row.platformName}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-widest text-light-ink-muted">
                          ({row.serviceName})
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        {!row.platformExists && (
                          <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border border-amber-500/40 text-amber-200">
                            Plataforma será criada
                          </span>
                        )}
                        {row.action === 'create' && (
                          <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border border-emerald-500/40 text-emerald-200">
                            Nova publicação
                          </span>
                        )}
                        {row.action === 'update' && (
                          <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border border-signal/60 text-signal">
                            Atualizar existente
                          </span>
                        )}
                        {row.action === 'unchanged' && (
                          <span className="font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border border-graphite-border text-light-ink-muted">
                            Já atualizada
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="url"
                        value={row.editedUrl}
                        onChange={(e) => updateRowUrl(row.platformSlug, e.target.value)}
                        className="flex-1 bg-graphite-elevated border border-graphite-border px-2.5 py-1.5 text-xs font-mono text-light-ink focus:border-signal focus:outline-none"
                      />
                      {isSafeHttpUrl(row.editedUrl) && (
                        <a
                          href={row.editedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-graphite-border font-mono text-[10px] uppercase tracking-widest text-light-ink hover:border-light-ink shrink-0"
                        >
                          Testar link
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {row.existingUrl && row.existingUrl !== row.editedUrl.trim() && (
                      <p className="font-mono text-[10px] text-light-ink-muted break-all">
                        URL atual salva: {row.existingUrl}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-graphite-border">
                <button
                  type="button"
                  onClick={() => {
                    setExtraction(null);
                    setRows([]);
                  }}
                  className="px-4 py-2 border border-graphite-border font-mono text-xs uppercase tracking-widest text-light-ink-muted hover:text-light-ink cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmImport()}
                  disabled={saving || selectedRows.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-signal text-signal-ink font-mono text-xs font-bold uppercase tracking-widest cursor-pointer hover:opacity-90 disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirmar e salvar selecionadas ({selectedRows.length})
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
