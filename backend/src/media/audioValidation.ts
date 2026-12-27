import path from 'node:path';
import {Readable} from 'node:stream';
import {AppError} from '../middlewares/errorHandler.js';

export const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.flac', '.m4a', '.ogg'] as const;
export type AllowedAudioExtension = (typeof ALLOWED_AUDIO_EXTENSIONS)[number];

export const AUDIO_MIME_BY_EXTENSION: Record<AllowedAudioExtension, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
};

export function getAudioExtension(fileName: string): AllowedAudioExtension | null {
  const ext = path.extname(fileName).toLowerCase();
  if ((ALLOWED_AUDIO_EXTENSIONS as readonly string[]).includes(ext)) {
    return ext as AllowedAudioExtension;
  }
  return null;
}

/**
 * Valida a assinatura real (magic bytes) dos primeiros bytes do arquivo de áudio
 * para impedir que arquivos não-áudio (HTML, scripts, executáveis) sejam aceitos
 * apenas trocando a extensão.
 */
export function hasValidAudioSignature(ext: AllowedAudioExtension, header: Buffer): boolean {
  if (header.length < 4) return false;

  switch (ext) {
    case '.mp3': {
      // Tag ID3v2 ("ID3") ou frame sync MPEG Audio (11 bits em 1)
      const hasId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;
      const hasFrameSync = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
      return hasId3 || hasFrameSync;
    }
    case '.wav': {
      if (header.length < 12) return false;
      const riff = header.subarray(0, 4).toString('ascii') === 'RIFF';
      const wave = header.subarray(8, 12).toString('ascii') === 'WAVE';
      return riff && wave;
    }
    case '.flac': {
      return header.subarray(0, 4).toString('ascii') === 'fLaC';
    }
    case '.m4a': {
      if (header.length < 8) return false;
      return header.subarray(4, 8).toString('ascii') === 'ftyp';
    }
    case '.ogg': {
      return header.subarray(0, 4).toString('ascii') === 'OggS';
    }
  }
}

async function* validateAudioGenerator(
  source: Readable,
  extension: AllowedAudioExtension,
  maxBytes: number
): AsyncGenerator<Buffer> {
  let totalBytes = 0;
  let headerChecked = false;
  let headerBuffer = Buffer.alloc(0);

  for await (const chunk of source) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;

    if (totalBytes > maxBytes) {
      const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      throw new AppError(
        `O arquivo excede o limite máximo configurado de ${limitMb} MB.`,
        {statusCode: 413, code: 'FILE_TOO_LARGE', details: {maxBytes}}
      );
    }

    if (!headerChecked) {
      const needed = 16 - headerBuffer.length;
      headerBuffer = Buffer.concat([headerBuffer, buf.subarray(0, Math.max(0, needed))]);
      if (headerBuffer.length >= 12) {
        headerChecked = true;
        if (!hasValidAudioSignature(extension, headerBuffer)) {
          throw new AppError(
            `O conteúdo do arquivo não corresponde a um áudio ${extension.toUpperCase()} válido.`,
            {statusCode: 400, code: 'INVALID_AUDIO_CONTENT'}
          );
        }
      }
    }

    yield buf;
  }

  if (totalBytes === 0) {
    throw new AppError('O arquivo de áudio enviado está vazio.', {
      statusCode: 400,
      code: 'EMPTY_AUDIO_FILE',
    });
  }

  if (!headerChecked && !hasValidAudioSignature(extension, headerBuffer)) {
    throw new AppError(
      `O conteúdo do arquivo não corresponde a um áudio ${extension.toUpperCase()} válido.`,
      {statusCode: 400, code: 'INVALID_AUDIO_CONTENT'}
    );
  }
}

/**
 * Cria um Readable lazy que só começa a consumir o stream HTTP quando o
 * pipeline do StorageProvider estiver pronto — elimina condições de corrida
 * e propagação de erros não capturados.
 */
export function createValidatedAudioReadable(params: {
  source: Readable;
  extension: AllowedAudioExtension;
  maxBytes: number;
}): Readable {
  return Readable.from(
    validateAudioGenerator(params.source, params.extension, params.maxBytes),
    {objectMode: false}
  );
}

/**
 * Interpreta cabeçalho HTTP Range: bytes=start-end.
 * Retorna null quando não houver cabeçalho Range.
 */
export function parseByteRangeHeader(
  rangeHeader: string | undefined,
  fileSize: number
): {start: number; end: number} | 'invalid' | null {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match || fileSize <= 0) return 'invalid';

  const startStr = match[1];
  const endStr = match[2];

  if (!startStr && !endStr) return 'invalid';

  if (!startStr && endStr) {
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return 'invalid';
    const start = Math.max(0, fileSize - suffixLength);
    return {start, end: fileSize - 1};
  }

  const start = Number.parseInt(startStr, 10);
  const end = endStr ? Number.parseInt(endStr, 10) : fileSize - 1;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= fileSize ||
    end < start
  ) {
    return 'invalid';
  }

  return {start, end: Math.min(end, fileSize - 1)};
}
