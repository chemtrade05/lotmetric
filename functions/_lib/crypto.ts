const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

const encoder = new TextEncoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string): Promise<string> {
  return bytesToHex(await sha256Bytes(input));
}

export function generateOpaqueToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Constant-time comparison over fixed-length SHA-256 digests to prevent timing leaks
 * and length-oracle side channels across both Cloudflare Workers and Node Web Crypto.
 */
export async function constantTimeEqualStrings(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  const subtleWithTse = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (x: ArrayBufferView | ArrayBuffer, y: ArrayBufferView | ArrayBuffer) => boolean;
  };
  if (typeof subtleWithTse.timingSafeEqual === 'function') {
    return subtleWithTse.timingSafeEqual(hashA, hashB);
  }
  let diff = 0;
  for (let i = 0; i < hashA.length; i++) {
    diff |= hashA[i] ^ hashB[i];
  }
  return diff === 0;
}

export async function hashPassword(
  password: string,
  providedSaltHex?: string,
): Promise<{ hashHex: string; saltHex: string }> {
  const saltBytes = providedSaltHex
    ? hexToBytes(providedSaltHex)
    : (() => {
        const s = new Uint8Array(SALT_BYTES);
        crypto.getRandomValues(s);
        return s;
      })();

  if (!saltBytes || saltBytes.length !== SALT_BYTES) {
    throw new Error('Invalid password salt');
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );

  return {
    hashHex: bytesToHex(new Uint8Array(derived)),
    saltHex: bytesToHex(saltBytes),
  };
}

export async function verifyPassword(
  password: string,
  storedHashHex: string,
  storedSaltHex: string,
): Promise<boolean> {
  try {
    const { hashHex } = await hashPassword(password, storedSaltHex);
    return constantTimeEqualStrings(hashHex, storedHashHex);
  } catch {
    return false;
  }
}

export async function signHmacSha256Hex(rawBody: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyHmacSha256(
  rawBody: string,
  providedSignatureHex: string,
  secret: string,
): Promise<boolean> {
  if (!providedSignatureHex || !secret) return false;
  const expected = await signHmacSha256Hex(rawBody, secret);
  return constantTimeEqualStrings(providedSignatureHex.trim().toLowerCase(), expected.toLowerCase());
}
