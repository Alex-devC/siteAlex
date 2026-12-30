import {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Disc3,
  Download,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  VolumeX,
} from 'lucide-react';

interface PlaybackCommand {
  nonce: number;
  action: 'play' | 'pause';
}

interface AudioPreviewPlayerProps {
  src: string | null;
  title?: string | null;
  versionLabel?: string | null;
  coverUrl?: string | null;
  fallbackDurationSeconds?: number | null;
  downloadUrl?: string | null;
  queuePositionLabel?: string | null;
  canPrev?: boolean;
  canNext?: boolean;
  playbackCommand?: PlaybackCommand | null;
  accent: string;
  accentInk: string;
  borderColor: string;
  mutedColor: string;
  textColor: string;
  roundedClass: string;
  onPrev?: () => void;
  onNext?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  onUnavailable?: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isSafeRelativeOrHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function AudioPreviewPlayer({
  src,
  title,
  versionLabel,
  coverUrl,
  fallbackDurationSeconds,
  downloadUrl,
  queuePositionLabel,
  canPrev = false,
  canNext = false,
  playbackCommand = null,
  accent,
  accentInk,
  borderColor,
  mutedColor,
  textColor,
  roundedClass,
  onPrev,
  onNext,
  onPlayingChange,
  onUnavailable,
}: AudioPreviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastHandledNonceRef = useRef<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);

  const safeSrc = isSafeRelativeOrHttpUrl(src) ? src : null;
  const safeCoverUrl =
    isSafeRelativeOrHttpUrl(coverUrl) && coverUrl !== failedCoverUrl ? coverUrl : null;
  const safeDownloadUrl = isSafeRelativeOrHttpUrl(downloadUrl) ? downloadUrl : null;

  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setErrorMessage(null);
    setIsPlaying(false);
    onPlayingChange?.(false);

    const el = audioRef.current;
    if (!el) return;
    if (safeSrc) {
      el.load();
    } else {
      el.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeSrc]);

  useEffect(() => {
    if (!playbackCommand || playbackCommand.nonce === lastHandledNonceRef.current) {
      return;
    }
    const commandNonce = playbackCommand.nonce;
    lastHandledNonceRef.current = commandNonce;

    const el = audioRef.current;
    if (!el || !safeSrc) {
      setIsPlaying(false);
      onPlayingChange?.(false);
      return;
    }

    if (playbackCommand.action === 'pause') {
      el.pause();
      setIsPlaying(false);
      onPlayingChange?.(false);
      return;
    }

    setErrorMessage(null);
    const attemptPlay = async () => {
      try {
        await el.play();
        if (lastHandledNonceRef.current !== commandNonce) return;
        setIsPlaying(true);
        onPlayingChange?.(true);
      } catch (err) {
        if (lastHandledNonceRef.current !== commandNonce) return;
        const isAbort = err instanceof Error && err.name === 'AbortError';
        if (isAbort) return;
        setIsPlaying(false);
        onPlayingChange?.(false);
        setErrorMessage('Não foi possível iniciar a reprodução desta faixa.');
      }
    };
    void attemptPlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbackCommand, safeSrc]);

  if (!safeSrc) {
    return (
      <div
        className={`flex items-center justify-between gap-4 border px-4 py-3 ${roundedClass}`}
        style={{borderColor}}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onUnavailable}
            className={`w-9 h-9 flex items-center justify-center shrink-0 border transition-opacity hover:opacity-80 cursor-pointer ${roundedClass}`}
            style={{borderColor, color: mutedColor}}
            aria-label="Preview de áudio não configurado"
          >
            <VolumeX className="w-4 h-4" />
          </button>
          <span
            className="font-mono text-xs uppercase tracking-wider truncate"
            style={{color: mutedColor}}
          >
            Preview de áudio não configurado
          </span>
        </div>
        <span className="font-mono text-xs tabular-nums shrink-0" style={{color: mutedColor}}>
          --:--
        </span>
      </div>
    );
  }

  const togglePlayback = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (!el.paused && !el.ended) {
      el.pause();
      setIsPlaying(false);
      onPlayingChange?.(false);
      return;
    }
    setErrorMessage(null);
    try {
      await el.play();
      setIsPlaying(true);
      onPlayingChange?.(true);
    } catch {
      setIsPlaying(false);
      onPlayingChange?.(false);
      setErrorMessage('Não foi possível reproduzir este arquivo de áudio.');
      onUnavailable?.();
    }
  };

  const handleEnded = () => {
    if (canNext && onNext) {
      onNext();
      return;
    }
    setIsPlaying(false);
    onPlayingChange?.(false);
  };

  const handleAudioError = () => {
    setIsPlaying(false);
    onPlayingChange?.(false);
    setErrorMessage('Arquivo de áudio indisponível ou inacessível no momento.');
  };

  const effectiveDuration =
    duration > 0
      ? duration
      : fallbackDurationSeconds && fallbackDurationSeconds > 0
        ? fallbackDurationSeconds
        : 0;
  const progress =
    effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;

  return (
    <div className={`border px-4 py-3 flex flex-col gap-3 ${roundedClass}`} style={{borderColor}}>
      <audio
        ref={audioRef}
        src={safeSrc}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => {
          setErrorMessage(null);
          setIsPlaying(true);
          onPlayingChange?.(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          onPlayingChange?.(false);
        }}
        onEnded={handleEnded}
        onError={handleAudioError}
      />

      {(title || safeCoverUrl || queuePositionLabel || safeDownloadUrl) && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 shrink-0 overflow-hidden border flex items-center justify-center ${roundedClass}`}
              style={{borderColor}}
            >
              {safeCoverUrl ? (
                <img
                  src={safeCoverUrl}
                  alt={title ? `Capa de ${title}` : 'Capa da faixa em reprodução'}
                  className="w-full h-full object-cover"
                  onError={() => setFailedCoverUrl(coverUrl ?? null)}
                />
              ) : (
                <Disc3 className="w-4 h-4 opacity-50" style={{color: mutedColor}} />
              )}
            </div>
            <div className="min-w-0 flex flex-col">
              <span
                className="font-display text-sm font-bold uppercase tracking-tight truncate"
                style={{color: textColor}}
              >
                {title ?? 'Faixa selecionada'}
              </span>
              <span
                className="font-mono text-[10px] uppercase tracking-widest truncate"
                style={{color: mutedColor}}
              >
                {[versionLabel, queuePositionLabel].filter(Boolean).join(' · ') || 'Preview oficial'}
              </span>
            </div>
          </div>

          {safeDownloadUrl && (
            <a
              href={safeDownloadUrl}
              download
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-widest shrink-0 transition-opacity hover:opacity-80 ${roundedClass}`}
              style={{borderColor, color: accent}}
              title="Baixar arquivo MP3 autorizado"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Baixar</span>
            </a>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              disabled={!canPrev}
              className={`w-8 h-8 flex items-center justify-center border transition-opacity ${
                canPrev ? 'hover:opacity-80 cursor-pointer' : 'opacity-35 cursor-not-allowed'
              } ${roundedClass}`}
              style={{borderColor, color: textColor}}
              aria-label="Faixa anterior"
              title="Faixa anterior"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={togglePlayback}
            className={`w-9 h-9 flex items-center justify-center shrink-0 transition-opacity hover:opacity-90 cursor-pointer ${roundedClass}`}
            style={{backgroundColor: accent, color: accentInk}}
            aria-label={isPlaying ? 'Pausar música' : 'Reproduzir música'}
            title={isPlaying ? 'Pausar' : 'Reproduzir'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          {onNext && (
            <button
              type="button"
              onClick={onNext}
              disabled={!canNext}
              className={`w-8 h-8 flex items-center justify-center border transition-opacity ${
                canNext ? 'hover:opacity-80 cursor-pointer' : 'opacity-35 cursor-not-allowed'
              } ${roundedClass}`}
              style={{borderColor, color: textColor}}
              aria-label="Próxima faixa"
              title="Próxima faixa"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex-1 flex flex-col gap-1.5 min-w-0">
          <div
            className="h-1.5 w-full overflow-hidden cursor-pointer"
            style={{backgroundColor: borderColor}}
            onClick={(e) => {
              const el = audioRef.current;
              const seekDuration = duration > 0 ? duration : 0;
              if (!el || seekDuration <= 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              el.currentTime = ratio * seekDuration;
            }}
            role="progressbar"
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progresso da reprodução"
          >
            <div
              className="h-full transition-all duration-100"
              style={{width: `${progress}%`, backgroundColor: accent}}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
            <span style={{color: textColor}}>{formatTime(currentTime)}</span>
            <span style={{color: mutedColor}}>{formatTime(effectiveDuration)}</span>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          className="flex items-center gap-2 font-mono text-[11px]"
          style={{color: accent}}
          role="alert"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
