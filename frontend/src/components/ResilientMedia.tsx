import {useState} from 'react';
import {ImageOff} from 'lucide-react';

interface ResilientMediaProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackBg?: string;
  fallbackTextColor?: string;
  fallbackLabel?: string;
  loading?: 'eager' | 'lazy';
}

export function ResilientMedia({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackBg = '#1b1d21',
  fallbackTextColor = '#b8bcc4',
  fallbackLabel,
  loading = 'eager',
}: ResilientMediaProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 p-6 text-center ${className}`}
        style={{backgroundColor: fallbackBg, color: fallbackTextColor}}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-7 h-7 opacity-60" strokeWidth={1.5} />
        <span className="font-mono text-[11px] uppercase tracking-widest opacity-80">
          {fallbackLabel ?? alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
