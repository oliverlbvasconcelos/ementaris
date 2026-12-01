import { createHash, createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getStorageBaseDir } from '../common/runtime-config';

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export interface StorageDriver {
  readonly driverName: 'local' | 's3';
  putObject(key: string, buffer: Buffer, contentType: string): Promise<void>;
  deleteObject(key: string): Promise<void>;
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function buildS3SignedRequest(params: {
  config: S3StorageConfig;
  method: 'PUT' | 'DELETE';
  key: string;
  payload: Buffer;
  contentType?: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, method, key, payload, contentType } = params;
  const now = params.now ?? new Date();

  const endpointUrl = new URL(config.endpoint.replace(/\/+$/, ''));
  const encodedKey = encodeS3Path(key.replace(/^\/+/, ''));

  let host = endpointUrl.host;
  let canonicalUri: string;
  if (config.forcePathStyle) {
    const basePath = endpointUrl.pathname.replace(/\/+$/, '');
    canonicalUri = `${basePath}/${encodeURIComponent(config.bucket)}/${encodedKey}`;
  } else {
    host = `${config.bucket}.${endpointUrl.host}`;
    const basePath = endpointUrl.pathname.replace(/\/+$/, '');
    canonicalUri = `${basePath}/${encodedKey}`;
  }

  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(payload);

  const canonicalHeadersMap: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    canonicalHeadersMap['content-type'] = contentType;
  }

  const sortedHeaderKeys = Object.keys(canonicalHeadersMap).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${canonicalHeadersMap[k]}\n`)
    .join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `${endpointUrl.protocol}//${host}${canonicalUri}`;
  const headers: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
    ...(contentType ? { 'content-type': contentType } : {}),
  };

  return { url, headers };
}

export class LocalStorageDriver implements StorageDriver {
  readonly driverName = 'local' as const;

  constructor(private readonly baseDir: string = path.join(getStorageBaseDir(), 'documents')) {}

  async putObject(key: string, buffer: Buffer): Promise<void> {
    const fullPath = path.join(this.baseDir, key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
  }

  async deleteObject(key: string): Promise<void> {
    const fullPath = path.join(this.baseDir, key);
    await fs.unlink(fullPath).catch(() => undefined);
  }
}

export class S3CompatibleStorageDriver implements StorageDriver {
  readonly driverName = 's3' as const;

  constructor(
    private readonly config: S3StorageConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async putObject(key: string, buffer: Buffer, contentType: string): Promise<void> {
    const signed = buildS3SignedRequest({
      config: this.config,
      method: 'PUT',
      key,
      payload: buffer,
      contentType,
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await this.fetchImpl(signed.url, {
        method: 'PUT',
        headers: signed.headers,
        body: new Uint8Array(buffer),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`S3 upload failed with HTTP ${res.status}`);
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const signed = buildS3SignedRequest({
      config: this.config,
      method: 'DELETE',
      key,
      payload: Buffer.alloc(0),
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      await this.fetchImpl(signed.url, {
        method: 'DELETE',
        headers: signed.headers,
        signal: controller.signal,
      }).catch(() => undefined);
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function resolveStorageDriver(fetchImpl?: typeof fetch): StorageDriver {
  const driver = (process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
  if (driver === 's3') {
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
    return new S3CompatibleStorageDriver(
      { endpoint, region, bucket, accessKeyId, secretAccessKey, forcePathStyle },
      fetchImpl,
    );
  }
  return new LocalStorageDriver();
}
