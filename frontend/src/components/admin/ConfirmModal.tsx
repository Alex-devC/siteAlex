import {AlertTriangle, X} from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md border border-graphite-border bg-graphite-elevated p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 ${destructive ? 'text-signal' : 'text-amber-400'}`}
            />
            <h2
              id="confirm-modal-title"
              className="font-display text-lg font-bold uppercase tracking-tight text-light-ink"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="text-light-ink-muted hover:text-light-ink cursor-pointer disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="font-body text-sm text-light-ink-muted leading-relaxed">{description}</p>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-graphite-border">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 font-mono text-xs uppercase tracking-widest border border-graphite-border text-light-ink-muted hover:text-light-ink cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-90 ${
              destructive
                ? 'bg-signal text-signal-ink'
                : 'bg-light-ink text-graphite'
            }`}
          >
            {busy ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
