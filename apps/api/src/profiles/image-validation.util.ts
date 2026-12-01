import { BadRequestException } from '@nestjs/common';

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ValidatedImage {
  buffer: Buffer;
  mimeType: AllowedImageMime;
  extension: 'jpg' | 'png' | 'webp';
}

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_IMAGE_BYTES = 32;
const MAX_DIMENSION = 8192;

function detectMimeFromMagicBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function validateAndStripPng(buf: Buffer): Buffer {
  if (buf.length < 33) {
    throw new BadRequestException('Arquivo PNG corrompido ou incompleto.');
  }
  // Verify IHDR chunk starts at byte 8
  const ihdrType = buf.toString('ascii', 12, 16);
  if (ihdrType !== 'IHDR') {
    throw new BadRequestException('Cabeçalho PNG inválido.');
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width === 0 || height === 0 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new BadRequestException('Dimensões da imagem PNG inválidas.');
  }

  // Strip non-essential text/EXIF metadata chunks while preserving image data
  const chunks: Buffer[] = [buf.subarray(0, 8)];
  let offset = 8;
  let sawIend = false;
  const stripTypes = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const totalChunkSize = 12 + length;
    if (offset + totalChunkSize > buf.length) {
      throw new BadRequestException('Estrutura do arquivo PNG corrompida.');
    }
    if (!stripTypes.has(type)) {
      chunks.push(buf.subarray(offset, offset + totalChunkSize));
    }
    if (type === 'IEND') {
      sawIend = true;
      break;
    }
    offset += totalChunkSize;
  }

  if (!sawIend) {
    throw new BadRequestException('Arquivo PNG truncado (sem marcador IEND).');
  }

  return Buffer.concat(chunks);
}

function validateAndStripJpeg(buf: Buffer): Buffer {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new BadRequestException('Arquivo JPEG inválido.');
  }

  const parts: Buffer[] = [buf.subarray(0, 2)];
  let offset = 2;
  let sawSos = false;

  while (offset < buf.length) {
    if (buf[offset] !== 0xff) {
      throw new BadRequestException('Estrutura do arquivo JPEG corrompida.');
    }
    while (offset < buf.length && buf[offset] === 0xff) {
      offset++;
    }
    if (offset >= buf.length) break;

    const marker = buf[offset]!;
    offset++;

    // EOI
    if (marker === 0xd9) {
      parts.push(Buffer.from([0xff, 0xd9]));
      break;
    }

    // SOS (Start of Scan): copy remainder of compressed stream verbatim
    if (marker === 0xda) {
      sawSos = true;
      parts.push(buf.subarray(offset - 2));
      break;
    }

    // Standalone markers without length
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(Buffer.from([0xff, marker]));
      continue;
    }

    if (offset + 2 > buf.length) {
      throw new BadRequestException('Segmento JPEG truncado.');
    }
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) {
      throw new BadRequestException('Tamanho de segmento JPEG inválido.');
    }

    // Strip EXIF (APP1 0xE1), IPTC/Photoshop (APP13 0xED), and COM (0xFE)
    const isMetadataSegment = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!isMetadataSegment) {
      parts.push(buf.subarray(offset - 2, offset + segLen));
    }
    offset += segLen;
  }

  if (!sawSos) {
    throw new BadRequestException('Arquivo JPEG corrompido ou sem dados de imagem.');
  }

  return Buffer.concat(parts);
}

function validateWebp(buf: Buffer): Buffer {
  if (buf.length < 16) {
    throw new BadRequestException('Arquivo WebP corrompido ou incompleto.');
  }
  const riffSize = buf.readUInt32LE(4);
  if (riffSize + 8 > buf.length + 1) {
    throw new BadRequestException('Arquivo WebP truncado.');
  }
  const chunkHeader = buf.toString('ascii', 12, 16);
  if (!['VP8 ', 'VP8L', 'VP8X'].includes(chunkHeader)) {
    throw new BadRequestException('Formato interno WebP inválido.');
  }
  return buf;
}

export function validateAndSanitizeImageUpload(file: {
  buffer?: Buffer;
  size?: number;
  mimetype?: string;
} | undefined): ValidatedImage {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException('Nenhum arquivo de imagem foi enviado.');
  }

  if (file.buffer.length < MIN_IMAGE_BYTES) {
    throw new BadRequestException('O arquivo enviado está vazio ou corrompido.');
  }

  if (file.buffer.length > MAX_IMAGE_BYTES) {
    throw new BadRequestException('A imagem excede o limite máximo permitido de 2 MB.');
  }

  const detectedMime = detectMimeFromMagicBytes(file.buffer);
  if (!detectedMime) {
    throw new BadRequestException(
      'Formato de imagem não suportado. Envie um arquivo válido em JPEG, PNG ou WebP.',
    );
  }

  if (detectedMime === 'image/png') {
    return {
      buffer: validateAndStripPng(file.buffer),
      mimeType: 'image/png',
      extension: 'png',
    };
  }

  if (detectedMime === 'image/jpeg') {
    return {
      buffer: validateAndStripJpeg(file.buffer),
      mimeType: 'image/jpeg',
      extension: 'jpg',
    };
  }

  return {
    buffer: validateWebp(file.buffer),
    mimeType: 'image/webp',
    extension: 'webp',
  };
}
