import crypto from 'crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { oauthStates } from '../db/schema.ts';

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
// OAuth Pending State Registry (PostgreSQL-backed, multi-instance-safe,
// bound to browser-side HttpOnly oauth_state_nonce cookie)
// ---------------------------------------------------------------------------

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export type OAuthStateFailureReason =
  | 'missing_state'
  | 'nonce_cookie_missing'
  | 'state_not_found'
  | 'state_expired'
  | 'nonce_mismatch'
  | 'provider_mismatch';

export type ConsumeOAuthStateResult =
  | { ok: true; userId: string; provider: string; redirectUri: string }
  | { ok: false; reason: OAuthStateFailureReason };

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function createOAuthState(
  userId: string,
  redirectUri: string,
  provider: 'github' = 'github',
): Promise<{ state: string; nonce: string }> {
  const now = new Date();
  // Best-effort opportunistic cleanup of expired entries
  await db.delete(oauthStates).where(lt(oauthStates.expiresAt, now)).catch(() => undefined);

  const state = crypto.randomBytes(32).toString('base64url');
  const nonce = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + OAUTH_STATE_TTL_MS);

  await db.insert(oauthStates).values({
    stateHash: sha256Hex(state),
    nonceHash: sha256Hex(nonce),
    userId,
    provider,
    redirectUri,
    expiresAt,
  });

  return { state, nonce };
}

export async function consumeOAuthState(
  state: string,
  nonceCookie: string,
  expectedProvider: 'github' = 'github',
): Promise<ConsumeOAuthStateResult> {
  if (!state) return { ok: false, reason: 'missing_state' };
  // Do NOT delete a valid pending state on a cookie-less request (e.g. link preview/prefetch).
  if (!nonceCookie) return { ok: false, reason: 'nonce_cookie_missing' };

  const stateHash = sha256Hex(state);
  const now = new Date();

  // Atomically consume single-use row only if unexpired
  const [consumed] = await db
    .delete(oauthStates)
    .where(and(eq(oauthStates.stateHash, stateHash), gt(oauthStates.expiresAt, now)))
    .returning();

  if (!consumed) {
    const [expired] = await db
      .select({ stateHash: oauthStates.stateHash })
      .from(oauthStates)
      .where(eq(oauthStates.stateHash, stateHash))
      .limit(1);
    if (expired) {
      await db.delete(oauthStates).where(eq(oauthStates.stateHash, stateHash)).catch(() => undefined);
      return { ok: false, reason: 'state_expired' };
    }
    return { ok: false, reason: 'state_not_found' };
  }

  if (consumed.provider !== expectedProvider) {
    return { ok: false, reason: 'provider_mismatch' };
  }

  if (!safeEqualStrings(sha256Hex(nonceCookie), consumed.nonceHash)) {
    return { ok: false, reason: 'nonce_mismatch' };
  }

  return {
    ok: true,
    userId: consumed.userId,
    provider: consumed.provider,
    redirectUri: consumed.redirectUri,
  };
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

export const PRIMARY_PRODUCTION_ORIGIN = 'https://lifeos-planner.ai.studio';
const LEGACY_CLOUD_RUN_ORIGIN = 'https://lifeos-planner-183802027693.asia-south1.run.app';

function normalizeOrigin(raw: string | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
    return '';
  } catch {
    return '';
  }
}

export function getAppBaseUrl(): string {
  const raw = process.env['APP_URL']?.trim();
  if (!raw || raw === 'MY_APP_URL') {
    return `http://localhost:${process.env['PORT'] || 3000}`;
  }
  return raw.replace(/\/+$/, '');
}

export function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  const addOrigin = (raw: string | undefined) => {
    const origin = normalizeOrigin(raw);
    if (origin) origins.add(origin);
  };
  addOrigin(PRIMARY_PRODUCTION_ORIGIN);
  addOrigin(process.env['PUBLIC_APP_URL']);
  addOrigin(getAppBaseUrl());
  const extra = process.env['ALLOWED_ORIGINS'] || '';
  for (const part of extra.split(',')) {
    addOrigin(part);
  }
  return origins;
}

export function getPrimaryOAuthOrigin(): string {
  const configuredPublic = normalizeOrigin(process.env['PUBLIC_APP_URL']);
  if (configuredPublic) return configuredPublic;

  const appOrigin = normalizeOrigin(getAppBaseUrl());
  // Prevent the legacy Cloud Run origin from being used for new production OAuth flows.
  if (appOrigin === LEGACY_CLOUD_RUN_ORIGIN) {
    return PRIMARY_PRODUCTION_ORIGIN;
  }
  return appOrigin || PRIMARY_PRODUCTION_ORIGIN;
}

export function getExplicitRequestOrigin(headers: Record<string, string | string[] | undefined>): string {
  const originHeader = headers['origin'];
  if (typeof originHeader === 'string' && originHeader.trim()) {
    return normalizeOrigin(originHeader);
  }
  const refererHeader = headers['referer'];
  if (typeof refererHeader === 'string' && refererHeader.trim()) {
    return normalizeOrigin(refererHeader);
  }
  return '';
}

export function resolveOAuthCallbackOrigin(headers?: Record<string, string | string[] | undefined>): string {
  const configuredPublic = normalizeOrigin(process.env['PUBLIC_APP_URL']);
  const appOrigin = normalizeOrigin(getAppBaseUrl());

  // On production (explicit PUBLIC_APP_URL or legacy Cloud Run APP_URL), always pin OAuth
  // to the single primary origin so the old Cloud Run URL is never selected by request headers.
  if (configuredPublic) return configuredPublic;
  if (appOrigin === LEGACY_CLOUD_RUN_ORIGIN) return PRIMARY_PRODUCTION_ORIGIN;

  // Outside production (e.g. AI Studio dev/shared previews), only accept an exact match
  // from the server-controlled allowlist; never trust arbitrary Host/Origin/forwarded headers.
  if (headers) {
    const allowed = getAllowedOrigins();
    const explicitOrigin = getExplicitRequestOrigin(headers);
    if (explicitOrigin && allowed.has(explicitOrigin)) {
      return explicitOrigin;
    }
    const xfHost = headers['x-forwarded-host'];
    if (typeof xfHost === 'string' && xfHost.trim()) {
      const firstHost = xfHost.split(',')[0]?.trim();
      const candidate = firstHost ? normalizeOrigin(`https://${firstHost}`) : '';
      if (candidate && allowed.has(candidate)) {
        return candidate;
      }
    }
  }

  return appOrigin || PRIMARY_PRODUCTION_ORIGIN;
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
