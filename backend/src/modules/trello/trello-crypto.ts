import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

// AES-256-GCM for the Trello tokens at rest.
// Stored as "v1:" + base64(iv 12 bytes | auth tag 16 bytes | ciphertext).
const VERSION = 'v1';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

export class TrelloKeyError extends Error {}

// TRELLO_TOKEN_ENC_KEY: 32 random bytes, as 64 hex characters (openssl rand -hex 32) or base64
export function parseEncryptionKey(raw: string | undefined): Buffer {
  const value = raw?.trim() ?? '';
  if (/^[0-9a-f]{64}$/i.test(value)) return Buffer.from(value, 'hex');
  const decoded = Buffer.from(value, 'base64');
  if (value.length > 0 && decoded.length === 32) return decoded;
  throw new TrelloKeyError(
    'TRELLO_TOKEN_ENC_KEY must be 32 bytes: 64 hex characters (openssl rand -hex 32) or base64.',
  );
}

export function encryptToken(plain: string, key: Buffer): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, 'utf8'),
    cipher.final(),
  ]);
  const payload = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
  return `${VERSION}:${payload.toString('base64')}`;
}

// Throws when the value was tampered with or encrypted with another key
export function decryptToken(stored: string, key: Buffer): string {
  const [version, data] = stored.split(':', 2);
  if (version !== VERSION || !data) {
    throw new Error('Unknown encrypted token format.');
  }
  const payload = Buffer.from(data, 'base64');
  const iv = payload.subarray(0, IV_LENGTH);
  const tag = payload.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = payload.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    'utf8',
  );
}
