import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, validateAndSanitizeImageUpload } from './image-validation.util';

function makeMinimalValidPng(includeTextChunk = false): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // IHDR chunk (13 bytes: width=4, height=4, bitDepth=8, colorType=2, comp=0, filter=0, interlace=0)
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(4, 0);
  ihdrData.writeUInt32BE(4, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  const ihdr = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x0d]),
    Buffer.from('IHDR', 'ascii'),
    ihdrData,
    Buffer.alloc(4), // CRC placeholder
  ]);

  const textData = Buffer.from('Comment\0SecretEXIFData', 'ascii');
  const textLen = Buffer.alloc(4);
  textLen.writeUInt32BE(textData.length, 0);
  const textChunk = Buffer.concat([
    textLen,
    Buffer.from('tEXt', 'ascii'),
    textData,
    Buffer.alloc(4),
  ]);

  const iend = Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x00]),
    Buffer.from('IEND', 'ascii'),
    Buffer.alloc(4),
  ]);

  return includeTextChunk ? Buffer.concat([sig, ihdr, textChunk, iend]) : Buffer.concat([sig, ihdr, iend]);
}

function makeMinimalValidJpeg(includeExif = false): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  // APP1 EXIF segment
  const exifPayload = Buffer.from('Exif\0\0FAKE_GPS_DATA', 'ascii');
  const app1Len = Buffer.alloc(2);
  app1Len.writeUInt16BE(exifPayload.length + 2, 0);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), app1Len, exifPayload]);
  // SOS + scan data + EOI
  const sos = Buffer.concat([
    Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]),
    Buffer.from([0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa]),
    Buffer.from([0xff, 0xd9]),
  ]);

  return includeExif ? Buffer.concat([soi, app1, sos]) : Buffer.concat([soi, sos]);
}

describe('validateAndSanitizeImageUpload', () => {
  it('accepts valid PNG and strips ancillary tEXt metadata chunks', () => {
    const pngWithMeta = makeMinimalValidPng(true);
    expect(pngWithMeta.includes(Buffer.from('SecretEXIFData'))).toBe(true);

    const result = validateAndSanitizeImageUpload({
      buffer: pngWithMeta,
      size: pngWithMeta.length,
      mimetype: 'image/png',
    });

    expect(result.mimeType).toBe('image/png');
    expect(result.extension).toBe('png');
    expect(result.buffer.includes(Buffer.from('SecretEXIFData'))).toBe(false);
  });

  it('accepts valid JPEG and strips APP1 EXIF metadata', () => {
    const jpgWithExif = makeMinimalValidJpeg(true);
    expect(jpgWithExif.includes(Buffer.from('FAKE_GPS_DATA'))).toBe(true);

    const result = validateAndSanitizeImageUpload({
      buffer: jpgWithExif,
      size: jpgWithExif.length,
      mimetype: 'image/jpeg',
    });

    expect(result.mimeType).toBe('image/jpeg');
    expect(result.extension).toBe('jpg');
    expect(result.buffer.includes(Buffer.from('FAKE_GPS_DATA'))).toBe(false);
  });

  it('rejects non-image payload even if client claims image/png MIME type', () => {
    const fakeScript = Buffer.from('<script>alert("xss")</script>'.repeat(5), 'utf8');
    expect(() =>
      validateAndSanitizeImageUpload({
        buffer: fakeScript,
        size: fakeScript.length,
        mimetype: 'image/png',
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects corrupted PNG missing IEND marker', () => {
    const validPng = makeMinimalValidPng(false);
    const truncated = validPng.subarray(0, validPng.length - 6);
    expect(() =>
      validateAndSanitizeImageUpload({
        buffer: truncated,
        size: truncated.length,
        mimetype: 'image/png',
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects files exceeding 2 MB limit', () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 10);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(() =>
      validateAndSanitizeImageUpload({
        buffer: oversized,
        size: oversized.length,
        mimetype: 'image/jpeg',
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects missing or empty upload', () => {
    expect(() => validateAndSanitizeImageUpload(undefined)).toThrow(BadRequestException);
    expect(() =>
      validateAndSanitizeImageUpload({ buffer: Buffer.alloc(0), size: 0 }),
    ).toThrow(BadRequestException);
  });
});
