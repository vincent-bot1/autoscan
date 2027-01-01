/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Offline AES-256-GCM + PBKDF2-SHA256 encrypted JSON backup utilities using the Web Crypto API.
 * Passphrases never leave the browser or device.
 */

export interface EncryptedBackupEnvelope {
  format: 'autoscan-pro-encrypted-backup';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
}

const PBKDF2_ITERATIONS = 100000;

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackupText(text: string): boolean {
  try {
    const parsed = JSON.parse(text);
    return (
      Boolean(parsed) &&
      parsed.format === 'autoscan-pro-encrypted-backup' &&
      typeof parsed.ciphertext === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.iv === 'string'
    );
  } catch {
    return false;
  }
}

export async function encryptBackupJson(plainJson: string, passphrase: string): Promise<string> {
  const trimmed = passphrase.trim();
  if (trimmed.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(trimmed, salt, PBKDF2_ITERATIONS);
  const enc = new TextEncoder();
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(plainJson)
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'autoscan-pro-encrypted-backup',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    createdAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupJson(encryptedText: string, passphrase: string): Promise<string> {
  const parsed = JSON.parse(encryptedText) as EncryptedBackupEnvelope;
  if (parsed?.format !== 'autoscan-pro-encrypted-backup' || !parsed.ciphertext || !parsed.salt || !parsed.iv) {
    throw new Error('File is not a valid encrypted AutoScan Pro backup.');
  }
  const trimmed = passphrase.trim();
  if (!trimmed) {
    throw new Error('Enter the backup passphrase to unlock this file.');
  }
  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.ciphertext);
  const iterations = typeof parsed.iterations === 'number' && parsed.iterations > 0 ? parsed.iterations : PBKDF2_ITERATIONS;

  const key = await deriveAesKey(trimmed, salt, iterations);
  try {
    const plainBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Wrong passphrase or corrupted encrypted backup.');
  }
}
