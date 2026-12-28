import {AppError} from '../middlewares/errorHandler.js';

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export type AllowedImageExtension = (typeof ALLOWED_IMAGE_EXTENSIONS)[number];

export const MAX_COVER_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_COVER_DIMENSION = 8192;

export interface DetectedImageInfo {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: '.jpg' | '.png' | '.webp';
  width: number | null;
  height: number | null;
  sizeBytes: number;
}

/**
 * Detecta o formato real da imagem a partir dos magic bytes.
 * SVG é intencionalmente rejeitado para uploads de capa (evita scripts embutidos / XSS).
 */
export function detectImageMimeFromBytes(
  buffer: Buffer
): {mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; extension: '.jpg' | '.png' | '.webp'} | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return {mimeType: 'image/jpeg', extension: '.jpg'};
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return {mimeType: 'image/png', extension: '.png'};
  }

  // WebP: "RIFF" + 4 bytes size + "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return {mimeType: 'image/webp', extension: '.webp'};
  }

  return null;
}

function parsePngDimensions(buf: Buffer): {width: number; height: number} | null {
  if (buf.length < 24) return null;
  // IHDR chunk starts at offset 12 ("IHDR")
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0) return null;
  return {width, height};
}

function parseJpegDimensions(buf: Buffer): {width: number; height: number} | null {
  if (buf.length < 4) return null;
  let offset = 2; // Skip FF D8
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buf.length) break;
    const marker = buf[offset];
    offset += 1;

    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buf.length) break;

    // Start of Frame (SOF) markers containing width/height
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segmentLength >= 7) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width > 0 && height > 0) {
        return {width, height};
      }
      return null;
    }
    offset += segmentLength;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): {width: number; height: number} | null {
  if (buf.length < 30) return null;
  const chunkType = buf.subarray(12, 16).toString('ascii');

  if (chunkType === 'VP8X' && buf.length >= 30) {
    const width = 1 + buf.readUIntLE(24, 3);
    const height = 1 + buf.readUIntLE(27, 3);
    return width > 0 && height > 0 ? {width, height} : null;
  }

  if (chunkType === 'VP8L' && buf.length >= 25) {
    // 14-bit width and height minus 1 after signature byte 0x2f
    if (buf[20] !== 0x2f) return null;
    const b1 = buf[21];
    const b2 = buf[22];
    const b3 = buf[23];
    const b4 = buf[24];
    const width = 1 + (b1 | ((b2 & 0x3f) << 8));
    const height = 1 + ((b2 >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10));
    return width > 0 && height > 0 ? {width, height} : null;
  }

  if (chunkType === 'VP8 ' && buf.length >= 30) {
    // Lossy VP8 bitstream frame header start code 9D 01 2A at offset 23
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? {width, height} : null;
    }
  }

  return null;
}

export function parseImageDimensions(
  buffer: Buffer,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
): {width: number; height: number} | null {
  switch (mimeType) {
    case 'image/png':
      return parsePngDimensions(buffer);
    case 'image/jpeg':
      return parseJpegDimensions(buffer);
    case 'image/webp':
      return parseWebpDimensions(buffer);
  }
}

/**
 * Valida tamanho, assinatura binária (magic bytes) e dimensões de uma imagem de capa.
 * Retorna informações normalizadas para persistência em MediaAsset.
 */
export function validateCoverImageBuffer(
  buffer: Buffer,
  maxBytes: number = MAX_COVER_SIZE_BYTES
): DetectedImageInfo {
  if (!buffer || buffer.length === 0) {
    throw new AppError('O arquivo de imagem está vazio.', {
      statusCode: 400,
      code: 'EMPTY_IMAGE_FILE',
    });
  }

  if (buffer.length > maxBytes) {
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError(`A imagem de capa excede o limite máximo de ${limitMb} MB.`, {
      statusCode: 413,
      code: 'COVER_TOO_LARGE',
      details: {maxBytes},
    });
  }

  const detected = detectImageMimeFromBytes(buffer);
  if (!detected) {
    throw new AppError(
      'Formato de imagem inválido ou não suportado para capa. Utilize JPG, PNG ou WebP.',
      {statusCode: 400, code: 'UNSUPPORTED_IMAGE_FORMAT'}
    );
  }

  const dimensions = parseImageDimensions(buffer, detected.mimeType);
  if (dimensions) {
    if (dimensions.width > MAX_COVER_DIMENSION || dimensions.height > MAX_COVER_DIMENSION) {
      throw new AppError(
        `As dimensões da imagem (${dimensions.width}×${dimensions.height}px) excedem o limite máximo de ${MAX_COVER_DIMENSION}px.`,
        {statusCode: 400, code: 'IMAGE_DIMENSIONS_EXCEEDED'}
      );
    }
  }

  return {
    mimeType: detected.mimeType,
    extension: detected.extension,
    width: dimensions?.width ?? null,
    height: dimensions?.height ?? null,
    sizeBytes: buffer.length,
  };
}
