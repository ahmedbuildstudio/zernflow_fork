import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const PREFIX = "enc:v1:";

function getKey(): Buffer {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret) {
    // Safe fallback for dev only; in production ENCRYPTION_SECRET must be set.
    // This keeps existing local behavior from crashing, but secrets won't be portable.
    return createHash("sha256").update("zernflow-dev-insecure-secret").digest();
  }
  if (/^[0-9a-fA-F]{64}$/.test(secret)) return Buffer.from(secret, "hex");
  const b64 = Buffer.from(secret, "base64");
  if (b64.length === 32) return b64;
  return createHash("sha256").update(secret).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptSecret(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith(PREFIX)) {
    return value; // legacy plaintext
  }
  try {
    const key = getKey();
    const buf = Buffer.from(value.slice(PREFIX.length), "base64");
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    // A rotated/missing secret must not crash a page or API route. Callers
    // treat null for an encrypted value as a key that needs re-adding.
    return null;
  }
}

export function maskSecret(value: string | null | undefined, visible = 4): string | null {
  const plain = decryptSecret(value);
  if (!plain) return null;
  if (plain.length <= visible) return "*".repeat(plain.length);
  return `${"*".repeat(Math.min(8, plain.length - visible))}${plain.slice(-visible)}`;
}

export function isEncrypted(value: string | null | undefined): boolean {
  return !!value?.startsWith(PREFIX);
}
