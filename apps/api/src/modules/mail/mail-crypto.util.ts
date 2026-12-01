import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { isTestRuntime } from '../../common/runtime-config';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const HEX_64_REGEX = /^[0-9a-fA-F]{64}$/;
const TEST_FALLBACK_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function resolveEncryptionKey(explicitKey?: string): Buffer {
  const raw = (explicitKey ?? process.env.APP_ENCRYPTION_KEY ?? '').trim();
  if (!raw) {
    if (isTestRuntime() || process.env.NODE_ENV === 'development') {
      return Buffer.from(TEST_FALLBACK_KEY, 'hex');
    }
    throw new Error(
      'APP_ENCRYPTION_KEY is not configured. Provide a 64-character hex key (32 bytes) to encrypt mail secrets.',
    );
  }
  if (HEX_64_REGEX.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts plaintext using AES-256-GCM.
 * Output format: `iv:authTag:ciphertext` in lowercase hex.
 */
export function encryptSecret(plaintext: string, explicitKey?: string): string {
  const key = resolveEncryptionKey(explicitKey);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a secret produced by `encryptSecret` (`iv:authTag:ciphertext` in hex).
 */
export function decryptSecret(encoded: string, explicitKey?: string): string {
  const parts = encoded.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivHex, authTagHex, ciphertextHex] = parts;
  if (!ivHex || !authTagHex || ciphertextHex === undefined) {
    throw new Error('Malformed encrypted secret payload');
  }

  const key = resolveEncryptionKey(explicitKey);
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error('Invalid IV or authentication tag length');
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function buildSecretHint(secret: string | null | undefined): string | null {
  if (!secret || secret.trim().length === 0) {
    return null;
  }
  const trimmed = secret.trim();
  if (trimmed.length <= 4) {
    return '••••';
  }
  return `••••${trimmed.slice(-4)}`;
}
