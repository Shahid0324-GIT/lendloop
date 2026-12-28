/**
 * Bidirectional HMAC-SHA256 webhook signing and verification.
 * Uses only Web Crypto API (`globalThis.crypto.subtle`) so it works identically
 * inside Convex's runtime and in Node.js tests without extra dependencies.
 *
 * Canonical signing string:
 *   `${timestampMs}.${rawBody}`
 * Header format:
 *   X-LendLoop-Timestamp: <unix epoch ms>
 *   X-LendLoop-Signature: sha256=<lowercase hex>
 *
 * For GET endpoints with no body, callers sign an empty body concatenated with
 * the canonical path so a signature for one endpoint cannot be replayed on another:
 *   `${timestampMs}.GET:${pathname}`
 */

export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const SIGNATURE_PREFIX = "sha256=";
export const MAX_SIGNATURE_AGE_MS = 5 * 60 * 1000; // 5 minutes replay window

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/** Constant-time string equality to prevent timing side-channels. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  if (!secret || secret.length < 16) {
    throw new Error("Webhook HMAC secret must be configured (min 16 chars).");
  }
  return globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function computeHmacSignature(
  secret: string,
  timestampMs: string,
  message: string,
): Promise<string> {
  const key = await importHmacKey(secret);
  const data = encoder.encode(`${timestampMs}.${message}`);
  const mac = await globalThis.crypto.subtle.sign("HMAC", key, data);
  return `${SIGNATURE_PREFIX}${bytesToHex(new Uint8Array(mac))}`;
}

export interface VerifyOptions {
  secret: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  message: string;
  nowMs?: number;
  maxAgeMs?: number;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: string };

export async function verifyHmacSignature(
  opts: VerifyOptions,
): Promise<VerifyResult> {
  const {
    secret,
    timestampHeader,
    signatureHeader,
    message,
    nowMs = Date.now(),
    maxAgeMs = MAX_SIGNATURE_AGE_MS,
  } = opts;

  if (!secret || secret.length < 16) {
    return { ok: false, reason: "Server webhook secret is not configured." };
  }
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: "Missing signature or timestamp header." };
  }
  if (!/^\d+$/.test(timestampHeader)) {
    return { ok: false, reason: "Invalid timestamp header format." };
  }

  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > maxAgeMs) {
    return { ok: false, reason: "Signature timestamp is outside replay window." };
  }

  if (!signatureHeader.startsWith(SIGNATURE_PREFIX)) {
    return { ok: false, reason: "Unsupported signature scheme." };
  }

  const expected = await computeHmacSignature(secret, timestampHeader, message);
  if (!timingSafeEqual(expected, signatureHeader.toLowerCase())) {
    return { ok: false, reason: "Invalid webhook signature." };
  }

  return { ok: true };
}

export async function buildSignedHeaders(
  secret: string,
  message: string,
  nowMs: number = Date.now(),
): Promise<Record<string, string>> {
  const timestamp = String(nowMs);
  const signature = await computeHmacSignature(secret, timestamp, message);
  return {
    "Content-Type": "application/json",
    [TIMESTAMP_HEADER]: timestamp,
    [SIGNATURE_HEADER]: signature,
  };
}
