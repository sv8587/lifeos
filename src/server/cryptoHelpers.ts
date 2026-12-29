import crypto from 'crypto';

// ---------------------------------------------------------------------------
// AES-256-GCM Token Encryption at Rest (no hardcoded secrets)
// ---------------------------------------------------------------------------

const EPHEMERAL_KEY_SLOT = '__lifeosTokenEncKey__';

function getEncryptionKey(): Buffer {
  const raw = process.env['TOKEN_ENCRYPTION_KEY']?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    const fromB64 = Buffer.from(raw, 'base64');
    if (fromB64.length === 32) return fromB64;
    return crypto.createHash('sha256').update(raw).digest();
  }
  const g = globalThis as Record<string, unknown>;
  if (!g[EPHEMERAL_KEY_SLOT]) {
    console.warn(
      '[security] TOKEN_ENCRYPTION_KEY is not set; using an ephemeral in-memory key for OAuth tokens. Set TOKEN_ENCRYPTION_KEY in Secrets so tokens survive server restarts.',
    );
    g[EPHEMERAL_KEY_SLOT] = crypto.randomBytes(32);
  }
  return g[EPHEMERAL_KEY_SLOT] as Buffer;
}

export function encryptSecret(plain: string): { ciphertext: string; iv: string; tag: string } {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decryptSecret(ciphertext: string, iv: string, tag: string): string {
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]);
  return decrypted.toString('utf8');
}

// ---------------------------------------------------------------------------
// OAuth Pending State Registry (bound to browser-side HttpOnly nonce cookie)
// ---------------------------------------------------------------------------

export interface PendingOAuthState {
  nonceHash: string;
  userId: string;
  provider: 'github';
  expiresAt: number;
}

const OAUTH_STATES_SLOT = '__lifeosOAuthPendingStates__';

function getPendingStates(): Map<string, PendingOAuthState> {
  const g = globalThis as Record<string, unknown>;
  if (!g[OAUTH_STATES_SLOT]) {
    g[OAUTH_STATES_SLOT] = new Map<string, PendingOAuthState>();
  }
  return g[OAUTH_STATES_SLOT] as Map<string, PendingOAuthState>;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createOAuthState(userId: string, provider: 'github' = 'github'): {
  state: string;
  nonce: string;
} {
  const store = getPendingStates();
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (v.expiresAt <= now) store.delete(k);
  }
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  store.set(state, {
    nonceHash: sha256Hex(nonce),
    userId,
    provider,
    expiresAt: now + 10 * 60 * 1000,
  });
  return { state, nonce };
}

export function consumeOAuthState(state: string, nonceCookie: string): PendingOAuthState | null {
  const store = getPendingStates();
  const entry = store.get(state);
  if (!entry) return null;
  store.delete(state);
  if (entry.expiresAt <= Date.now()) return null;
  if (!nonceCookie) return null;
  if (!safeEqualStrings(sha256Hex(nonceCookie), entry.nonceHash)) return null;
  return entry;
}

// ---------------------------------------------------------------------------
// GitHub Webhook HMAC-SHA256 Verification
// ---------------------------------------------------------------------------

export function verifyGitHubSignature(rawBody: Buffer | undefined, signatureHeader: string | undefined): boolean {
  const secret = process.env['GITHUB_WEBHOOK_SECRET']?.trim();
  if (!secret || !rawBody || !signatureHeader) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  return safeEqualStrings(expected, signatureHeader);
}

export function getAppBaseUrl(): string {
  const raw = process.env['APP_URL']?.trim();
  if (!raw || raw === 'MY_APP_URL') {
    return `http://localhost:${process.env['PORT'] || 3000}`;
  }
  return raw.replace(/\/+$/, '');
}

export function sanitizeHttpUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
    return '';
  } catch {
    return '';
  }
}
