import { Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getStorageBaseDir } from '../common/runtime-config';
import {
  S3CompatibleStorageDriver,
  type S3StorageConfig,
  buildS3SignedRequest,
} from '../documents/storage.driver';

@Injectable()
export class MediaStorageService {
  private readonly localMediaDir = path.join(getStorageBaseDir(), 'media');

  private getS3Config(): S3StorageConfig | null {
    const driver = (process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
    if (driver !== 's3') return null;

    const endpoint = process.env.S3_ENDPOINT?.trim();
    const bucket = process.env.S3_BUCKET?.trim();
    const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    const region = process.env.S3_REGION?.trim() || 'us-east-1';
    const forcePathStyle = process.env.S3_FORCE_PATH_STYLE !== 'false';

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY',
      );
    }

    return { endpoint, region, bucket, accessKeyId, secretAccessKey, forcePathStyle };
  }

  generateSafeKey(folder: 'avatars' | 'logos', entityId: string, extension: 'jpg' | 'png' | 'webp'): string {
    const safeEntity = entityId.replace(/[^a-zA-Z0-9_-]/g, '');
    const token = randomBytes(16).toString('hex');
    return `${folder}/${safeEntity}/${token}.${extension}`;
  }

  buildPublicUrl(storageKey: string | null | undefined): string | null {
    if (!storageKey) return null;
    const publicBase = process.env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
    if (publicBase) {
      return `${publicBase}/${storageKey}`;
    }
    const apiPrefix = (process.env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '');
    return `/${apiPrefix}/media/${storageKey}`;
  }

  async putObject(storageKey: string, buffer: Buffer, contentType: string): Promise<void> {
    const s3Config = this.getS3Config();
    if (s3Config) {
      const driver = new S3CompatibleStorageDriver(s3Config);
      await driver.putObject(`media/${storageKey}`, buffer, contentType);
      return;
    }

    const fullPath = this.resolveLocalSafePath(storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
  }

  async deleteObject(storageKey: string | null | undefined): Promise<void> {
    if (!storageKey) return;
    const s3Config = this.getS3Config();
    if (s3Config) {
      const driver = new S3CompatibleStorageDriver(s3Config);
      await driver.deleteObject(`media/${storageKey}`).catch(() => undefined);
      return;
    }

    const fullPath = this.resolveLocalSafePath(storageKey);
    await fs.unlink(fullPath).catch(() => undefined);
  }

  async getObject(storageKey: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const ext = path.extname(storageKey).toLowerCase();
    const mimeType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

    const s3Config = this.getS3Config();
    if (s3Config) {
      const signed = buildS3SignedRequest({
        config: s3Config,
        method: 'GET' as unknown as 'PUT',
        key: `media/${storageKey}`,
        payload: Buffer.alloc(0),
      });
      const res = await fetch(signed.url, { headers: signed.headers });
      if (!res.ok) {
        throw new NotFoundException('Imagem não encontrada.');
      }
      const arr = await res.arrayBuffer();
      return { buffer: Buffer.from(arr), mimeType };
    }

    const fullPath = this.resolveLocalSafePath(storageKey);
    try {
      const buffer = await fs.readFile(fullPath);
      return { buffer, mimeType };
    } catch {
      throw new NotFoundException('Imagem não encontrada.');
    }
  }

  private resolveLocalSafePath(storageKey: string): string {
    const normalized = storageKey.replace(/^\/+/, '');
    if (
      normalized.includes('..') ||
      !/^(avatars|logos)\/[a-zA-Z0-9_-]+\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(normalized)
    ) {
      throw new NotFoundException('Caminho de mídia inválido.');
    }
    const resolved = path.resolve(this.localMediaDir, normalized);
    const rootResolved = path.resolve(this.localMediaDir);
    if (!resolved.startsWith(rootResolved + path.sep)) {
      throw new NotFoundException('Caminho de mídia inválido.');
    }
    return resolved;
  }
}
