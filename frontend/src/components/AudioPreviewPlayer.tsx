import {useEffect, useRef, useState} from 'react';
import {Pause, Play, VolumeX} from 'lucide-react';

interface AudioPreviewPlayerProps {
  src: string | null;
  accent: string;
  accentInk: string;
  borderColor: string;
  mutedColor: string;
  textColor: string;
  roundedClass: string;
  onUnavailable?: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AudioPreviewPlayer({
  src,
  accent,
  accentInk,
  borderColor,
  mutedColor,
  textColor,
  roundedClass,
  onUnavailable,
}: AudioPreviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [src]);

  if (!src) {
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
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        onUnavailable?.();
      }
    }
  };

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className={`flex items-center gap-4 border px-4 py-3 ${roundedClass}`}
      style={{borderColor}}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={() => setIsPlaying(false)}
      />
      <button
        type="button"
        onClick={togglePlayback}
        className={`w-9 h-9 flex items-center justify-center shrink-0 transition-opacity hover:opacity-90 cursor-pointer ${roundedClass}`}
        style={{backgroundColor: accent, color: accentInk}}
        aria-label={isPlaying ? 'Pausar preview' : 'Ouvir preview'}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        <div
          className="h-1.5 w-full overflow-hidden cursor-pointer"
          style={{backgroundColor: borderColor}}
          onClick={(e) => {
            const el = audioRef.current;
            if (!el || duration <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = ratio * duration;
          }}
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full transition-all duration-100"
            style={{width: `${progress}%`, backgroundColor: accent}}
          />
        </div>
        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
          <span style={{color: textColor}}>{formatTime(currentTime)}</span>
          <span style={{color: mutedColor}}>{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}
