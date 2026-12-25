import {AlertCircle, ArrowLeft, Info, RotateCcw, X} from 'lucide-react';

export function LoadingView({label = 'Carregando conteúdo...'}: {label?: string}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-graphite text-light-ink px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="w-8 h-8 border-2 border-graphite-border border-t-signal animate-spin" />
        <p className="font-mono text-xs uppercase tracking-widest text-light-ink-muted">{label}</p>
      </div>
    </div>
  );
}

interface ErrorViewProps {
  title: string;
  message: string;
  onRetry?: () => void;
  onBackHome?: () => void;
}

export function ErrorView({title, message, onRetry, onBackHome}: ErrorViewProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-graphite text-light-ink px-6">
      <div className="max-w-lg w-full border border-graphite-border bg-graphite-elevated p-8 flex flex-col gap-6">
        <div className="flex items-center gap-3 text-signal">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span className="font-mono text-xs uppercase tracking-widest">Aviso</span>
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight">{title}</h1>
          <p className="font-body text-sm text-light-ink-muted leading-relaxed">{message}</p>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-signal text-signal-ink font-mono text-xs uppercase tracking-wider cursor-pointer hover:opacity-90 transition-opacity"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>
          )}
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-graphite-border text-light-ink font-mono text-xs uppercase tracking-wider cursor-pointer hover:border-light-ink transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar ao coletivo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ToastNoticeProps {
  message: string | null;
  onClose: () => void;
}

export function ToastNotice({message, onClose}: ToastNoticeProps) {
  if (!message) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-md border border-graphite-border bg-graphite text-light-ink px-5 py-4 flex items-start gap-3 shadow-xl">
      <Info className="w-4 h-4 text-signal shrink-0 mt-0.5" />
      <p className="font-body text-sm leading-snug flex-1">{message}</p>
      <button
        type="button"
        onClick={onClose}
        className="text-light-ink-muted hover:text-light-ink cursor-pointer"
        aria-label="Fechar aviso"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
