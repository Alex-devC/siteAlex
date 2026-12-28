import {parseFile} from 'music-metadata';
import {
  MAX_COVER_SIZE_BYTES,
  validateCoverImageBuffer,
  type DetectedImageInfo,
} from './imageValidation.js';

export interface ExtractedCoverPicture extends DetectedImageInfo {
  data: Buffer;
  description: string | null;
  pictureType: string | null;
}

export interface ExtractedAudioMetadata {
  container: string | null;
  codec: string | null;
  durationSeconds: number | null;
  durationExactSeconds: number | null;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  channels: number | null;
  lossless: boolean | null;
  tags: {
    title: string | null;
    artist: string | null;
    album: string | null;
    year: number | null;
    genre: string[];
    bpm: number | null;
    comment: string | null;
  };
  embeddedCover: ExtractedCoverPicture | null;
  embeddedCoverIssue: string | null;
}

function normalizeTagString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  return trimmed.length > 0 ? trimmed.slice(0, 300) : null;
}

/**
 * Extrai metadados reais (duração, codec, tags ID3 e capa APIC) de um arquivo de áudio local
 * de forma SOMENTE LEITURA, sem modificar o arquivo original.
 */
export async function extractAudioMetadataFromFile(
  absoluteFilePath: string
): Promise<ExtractedAudioMetadata> {
  const metadata = await parseFile(absoluteFilePath, {
    duration: true,
    skipCovers: false,
  });

  const rawDuration =
    typeof metadata.format.duration === 'number' &&
    Number.isFinite(metadata.format.duration) &&
    metadata.format.duration > 0
      ? metadata.format.duration
      : null;

  const durationSeconds = rawDuration !== null ? Math.round(rawDuration) : null;
  const bitrateKbps =
    typeof metadata.format.bitrate === 'number' &&
    Number.isFinite(metadata.format.bitrate) &&
    metadata.format.bitrate > 0
      ? Math.round(metadata.format.bitrate / 1000)
      : null;

  const genreList = Array.isArray(metadata.common.genres)
    ? metadata.common.genres
        .map((g: unknown) => normalizeTagString(g))
        .filter((g): g is string => Boolean(g))
        .slice(0, 8)
    : [];

  let comment: string | null = null;
  if (Array.isArray(metadata.common.comments) && metadata.common.comments.length > 0) {
    const first = metadata.common.comments[0];
    if (typeof first === 'string') {
      comment = normalizeTagString(first);
    } else if (first && typeof first === 'object' && 'text' in first) {
      comment = normalizeTagString((first as {text?: unknown}).text);
    }
  }

  let embeddedCover: ExtractedCoverPicture | null = null;
  let embeddedCoverIssue: string | null = null;

  const pictures = metadata.common.picture ?? [];
  if (pictures.length > 0) {
    // Prioriza "Cover (front)", caso contrário utiliza a primeira imagem incorporada.
    const preferred =
      pictures.find((p) => (p.type ?? '').toLowerCase().includes('front')) ?? pictures[0];

    try {
      const picBuf = Buffer.isBuffer(preferred.data)
        ? preferred.data
        : Buffer.from(preferred.data);
      const info = validateCoverImageBuffer(picBuf, MAX_COVER_SIZE_BYTES);
      embeddedCover = {
        ...info,
        data: picBuf,
        description: normalizeTagString(preferred.description),
        pictureType: normalizeTagString(preferred.type),
      };
    } catch (err) {
      embeddedCoverIssue =
        err instanceof Error
          ? err.message
          : 'A imagem incorporada no arquivo não pôde ser validada.';
    }
  }

  return {
    container: normalizeTagString(metadata.format.container),
    codec: normalizeTagString(metadata.format.codec),
    durationSeconds,
    durationExactSeconds: rawDuration !== null ? Math.round(rawDuration * 1000) / 1000 : null,
    bitrateKbps,
    sampleRateHz:
      typeof metadata.format.sampleRate === 'number' && Number.isFinite(metadata.format.sampleRate)
        ? metadata.format.sampleRate
        : null,
    channels:
      typeof metadata.format.numberOfChannels === 'number' &&
      Number.isFinite(metadata.format.numberOfChannels)
        ? metadata.format.numberOfChannels
        : null,
    lossless:
      typeof metadata.format.lossless === 'boolean' ? metadata.format.lossless : null,
    tags: {
      title: normalizeTagString(metadata.common.title),
      artist: normalizeTagString(metadata.common.artist),
      album: normalizeTagString(metadata.common.album),
      year:
        typeof metadata.common.year === 'number' && Number.isFinite(metadata.common.year)
          ? metadata.common.year
          : null,
      genre: genreList,
      bpm:
        typeof metadata.common.bpm === 'number' && Number.isFinite(metadata.common.bpm)
          ? Math.round(metadata.common.bpm * 10) / 10
          : null,
      comment,
    },
    embeddedCover,
    embeddedCoverIssue,
  };
}
