import {Download, Headphones, Lock, Shield, Globe} from 'lucide-react';
import type {ContentAccessLevel, TrackStatus, TrackType} from '../../types/catalog';

const STATUS_META: Record<TrackStatus, {label: string; className: string}> = {
  DRAFT: {
    label: 'Rascunho',
    className: 'border-graphite-border text-light-ink-muted bg-graphite',
  },
  PUBLISHED: {
    label: 'Publicada',
    className: 'border-emerald-500/40 text-emerald-300 bg-emerald-950/40',
  },
  ARCHIVED: {
    label: 'Arquivada',
    className: 'border-amber-500/40 text-amber-300 bg-amber-950/30',
  },
};

const ACCESS_META: Record<
  ContentAccessLevel,
  {label: string; className: string; Icon: typeof Globe}
> = {
  PUBLIC: {
    label: 'Público',
    className: 'border-sky-500/40 text-sky-300 bg-sky-950/30',
    Icon: Globe,
  },
  DJ_ONLY: {
    label: 'DJ Network',
    className: 'border-signal/60 text-red-300 bg-signal/15',
    Icon: Shield,
  },
  RESTRICTED: {
    label: 'Restrito',
    className: 'border-graphite-border text-light-ink-muted bg-graphite',
    Icon: Lock,
  },
};

export function TrackTypeBadge({trackType}: {trackType: TrackType}) {
  if (trackType === 'PRIMARY') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest border border-signal/70 bg-signal/15 text-light-ink">
        Principal
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest border border-graphite-border bg-graphite text-light-ink-muted">
      Derivada
    </span>
  );
}

export function TrackStatusBadge({status}: {status: TrackStatus}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest border ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function AccessLevelBadge({accessLevel}: {accessLevel: ContentAccessLevel}) {
  const meta = ACCESS_META[accessLevel];
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest border ${meta.className}`}
    >
      <Icon className="w-3 h-3" />
      {meta.label}
    </span>
  );
}

export function PermissionFlags({
  allowLocalPlayback,
  allowDownload,
}: {
  allowLocalPlayback: boolean;
  allowDownload: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <span
        title={allowLocalPlayback ? 'Reprodução local permitida' : 'Reprodução local bloqueada'}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider border ${
          allowLocalPlayback
            ? 'border-emerald-500/35 text-emerald-300 bg-emerald-950/30'
            : 'border-graphite-border text-light-ink-muted/60 bg-graphite'
        }`}
      >
        <Headphones className="w-3 h-3" />
        <span className="hidden sm:inline">{allowLocalPlayback ? 'Play' : 'Sem play'}</span>
      </span>
      <span
        title={allowDownload ? 'Download permitido' : 'Download bloqueado'}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider border ${
          allowDownload
            ? 'border-emerald-500/35 text-emerald-300 bg-emerald-950/30'
            : 'border-graphite-border text-light-ink-muted/60 bg-graphite'
        }`}
      >
        <Download className="w-3 h-3" />
        <span className="hidden sm:inline">{allowDownload ? 'DL' : 'Sem DL'}</span>
      </span>
    </div>
  );
}
