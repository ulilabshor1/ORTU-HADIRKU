const HASH_PREFIX = 'pbkdf2_v1';
const PBKDF2_ITERATIONS = 100000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isHashedPassword(stored: string): boolean {
  return stored.startsWith(`${HASH_PREFIX}$`) && stored.split('$').length === 3;
}

export async function hashPassword(plainPassword: string, saltHex?: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable for password hashing.');
  }

  const salt = saltHex
    ? hexToBytes(saltHex)
    : globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));

  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(plainPassword),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBuffer = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    DERIVED_BITS
  );

  const derivedHex = bytesToHex(new Uint8Array(derivedBuffer));
  return `${HASH_PREFIX}$${bytesToHex(salt)}$${derivedHex}`;
}

export async function verifyPassword(
  plainPassword: string,
  storedValue: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedValue) return { valid: false, needsRehash: false };

  if (isHashedPassword(storedValue)) {
    const [, saltHex, expectedHex] = storedValue.split('$');
    if (!saltHex || !expectedHex) return { valid: false, needsRehash: false };
    const candidateHash = await hashPassword(plainPassword, saltHex);
    const candidateHex = candidateHash.split('$')[2] || '';
    return {
      valid: timingSafeEqualString(candidateHex, expectedHex),
      needsRehash: false,
    };
  }

  // Legacy plaintext migration support: verify once and flag for immediate rehash
  const matched = timingSafeEqualString(plainPassword, storedValue);
  return {
    valid: matched,
    needsRehash: matched,
  };
}
