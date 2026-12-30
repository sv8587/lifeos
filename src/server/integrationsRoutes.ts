import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, count, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  externalIntegrations,
  githubLinkedIssues,
  githubLinkedPullRequests,
  githubRepoMilestones,
  githubRepoTasks,
  githubRepositories,
  githubRepositoryActivity,
  githubTaskLinks,
  integrationSyncLogs,
  tasks,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  consumeOAuthState,
  createOAuthState,
  decryptSecret,
  encryptSecret,
  getExplicitRequestOrigin,
  getPrimaryOAuthOrigin,
  resolveOAuthCallbackOrigin,
  sanitizeHttpUrl,
  verifyGitHubSignature,
} from './cryptoHelpers.ts';
import { formatTime } from '../lib/dateTimeFormat.ts';

const router = Router();
const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function isGitHubConfigured() {
  const id = process.env['GITHUB_CLIENT_ID']?.trim();
  const secret = process.env['GITHUB_CLIENT_SECRET']?.trim();
  return Boolean(id && secret);
}

async function githubFetch(url: string, token: string): Promise<{ ok: boolean; status: number; data: unknown; remaining?: number; resetAt?: number; error?: string }> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'LifeOS-Personal-Tracker',
    },
  });
  const remainingRaw = res.headers.get('x-ratelimit-remaining');
  const resetRaw = res.headers.get('x-ratelimit-reset');
  const remaining = remainingRaw ? Number(remainingRaw) : undefined;
  const resetAt = resetRaw ? Number(resetRaw) * 1000 : undefined;

  if (res.status === 403 && remaining === 0) {
    return {
      ok: false,
      status: 429,
      data: null,
      remaining: 0,
      resetAt,
      error: `GitHub rate limit reached. Try again after ${resetAt ? formatTime(resetAt) : 'a short wait'}.`,
    };
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return {
      ok: false,
      status: res.status,
      data: null,
      remaining,
      resetAt,
      error: res.status === 401 ? 'GitHub access token expired or revoked. Please reconnect.' : `GitHub API error (${res.status}): ${errText.slice(0, 160)}`,
    };
  }
  const data = await res.json();
  return { ok: true, status: res.status, data, remaining, resetAt };
}

async function getDecryptedGitHubToken(userId: string): Promise<{ integration: typeof externalIntegrations.$inferSelect; token: string } | null> {
  const [row] = await db
    .select()
    .from(externalIntegrations)
    .where(and(eq(externalIntegrations.userId, userId), eq(externalIntegrations.provider, 'github')))
    .limit(1);
  if (!row || row.status !== 'connected' || !row.encryptedAccessToken || !row.tokenIv || !row.tokenTag) {
    return null;
  }
  try {
    const token = decryptSecret(row.encryptedAccessToken, row.tokenIv, row.tokenTag);
    return { integration: row, token };
  } catch (err) {
    console.error('Failed to decrypt GitHub token:', err);
    await db
      .update(externalIntegrations)
      .set({
        status: 'needs_reconnect',
        lastSyncError: 'Stored session could not be decrypted. Please reconnect GitHub.',
        updatedAt: new Date(),
      })
      .where(eq(externalIntegrations.id, row.id));
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public OAuth Callback Handler (mounted at /auth/callback and /auth/callback/ in server.ts)
// ---------------------------------------------------------------------------

function popupHtml(payload: { ok: boolean; provider: string; error?: string; username?: string }, targetOrigin?: string) {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeOriginJson = JSON.stringify(targetOrigin || '').replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>${payload.ok ? 'GitHub Connected' : 'Connection Failed'} — LifeOS</title>
  <style>body{font-family:system-ui,sans-serif;background:#111;color:#eee;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;padding:24px;text-align:center;} .card{background:#1b1821;border:1px solid #352c45;border-radius:14px;padding:24px;max-width:380px;} button{margin-top:8px;background:#7e22ce;color:#fff;border:0;border-radius:8px;padding:8px 16px;font-size:13px;cursor:pointer;}</style>
  </head>
  <body>
    <div class="card">
      <h2 style="margin:0 0 8px;font-size:18px;">${payload.ok ? 'GitHub Connected' : 'Connection Failed'}</h2>
      <p style="margin:0 0 12px;font-size:13px;color:#b8b2c4;">${payload.ok ? `Connected as @${(payload.username || '').replace(/[<>&"]/g, '')}. This window will close automatically.` : (payload.error || 'Could not complete authorization.').replace(/[<>&"]/g, '')}</p>
      <button type="button" onclick="window.close()">Close window</button>
    </div>
    <script>
      (function () {
        var msg = Object.assign({ type: 'LIFEOS_OAUTH_RESULT' }, ${safeJson});
        var expectedOrigin = ${safeOriginJson} || window.location.origin;
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(msg, expectedOrigin);
          }
        } catch (e) {}
        setTimeout(function () { try { window.close(); } catch (e) {} }, 600);
      })();
    </script>
  </body>
</html>`;
}

export async function handleGitHubOAuthCallback(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  const code = typeof req.query['code'] === 'string' ? req.query['code'] : '';
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : '';
  const oauthErr = typeof req.query['error'] === 'string' ? req.query['error'] : '';
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies || {};
  const nonceCookie = cookies['oauth_state_nonce'] || '';
  const cookieAttrs = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };
  let targetOrigin = resolveOAuthCallbackOrigin(req.headers);

  if (oauthErr) {
    res.clearCookie('oauth_state_nonce', cookieAttrs);
    console.warn('[oauth:github] callback denied by provider', { hasCode: Boolean(code), hasState: Boolean(state) });
    res.status(400).send(popupHtml({ ok: false, provider: 'github', error: 'Authorization was cancelled or denied.' }, targetOrigin));
    return;
  }
  if (!code || !state) {
    console.warn('[oauth:github] callback missing query params', { hasCode: Boolean(code), hasState: Boolean(state), hasNonceCookie: Boolean(nonceCookie) });
    res.status(400).send(popupHtml({ ok: false, provider: 'github', error: 'Missing authorization code or state.' }, targetOrigin));
    return;
  }

  let pending;
  try {
    pending = await consumeOAuthState(state, nonceCookie, 'github');
  } catch (err) {
    console.error('[oauth:github] state lookup error', err);
    res.status(500).send(popupHtml({ ok: false, provider: 'github', error: 'Could not verify OAuth state. Please try again.' }, targetOrigin));
    return;
  }

  if (!pending.ok) {
    console.warn('[oauth:github] state validation failed', {
      reason: pending.reason,
      hasCode: true,
      hasState: true,
      hasNonceCookie: Boolean(nonceCookie),
      callbackHost: req.headers['x-forwarded-host'] || req.headers['host'] || 'unknown',
    });
    if (pending.reason !== 'nonce_cookie_missing') {
      res.clearCookie('oauth_state_nonce', cookieAttrs);
    }
    const friendlyError =
      pending.reason === 'nonce_cookie_missing'
        ? 'Browser security cookie was missing on the callback. Make sure you start GitHub sign-in from the exact same domain as the registered callback URL and allow cookies for this site.'
        : pending.reason === 'state_expired'
          ? 'OAuth session expired. Please try connecting GitHub again.'
          : 'Invalid or expired OAuth state. Please try connecting again.';
    res.status(400).send(popupHtml({ ok: false, provider: 'github', error: friendlyError }, targetOrigin));
    return;
  }

  res.clearCookie('oauth_state_nonce', cookieAttrs);

  const clientId = process.env['GITHUB_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['GITHUB_CLIENT_SECRET']?.trim() || '';
  const redirectUri = pending.redirectUri || `${getPrimaryOAuthOrigin()}/auth/callback`;
  try {
    targetOrigin = new URL(redirectUri).origin;
  } catch {
    // keep previously resolved origin
  }

  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const rawTokenText = await tokenRes.text();
    let tokenJson: { access_token?: string; scope?: string; error_description?: string; error?: string } = {};
    try {
      tokenJson = JSON.parse(rawTokenText);
    } catch {
      res.status(400).send(popupHtml({ ok: false, provider: 'github', error: 'Unexpected response from GitHub during token exchange.' }, targetOrigin));
      return;
    }
    if (!tokenRes.ok || !tokenJson.access_token) {
      res.status(400).send(popupHtml({ ok: false, provider: 'github', error: tokenJson.error_description || tokenJson.error || 'Token exchange failed.' }, targetOrigin));
      return;
    }

    const userResp = await githubFetch('https://api.github.com/user', tokenJson.access_token);
    if (!userResp.ok || !userResp.data) {
      res.status(400).send(popupHtml({ ok: false, provider: 'github', error: 'Could not read GitHub profile.' }, targetOrigin));
      return;
    }
    const ghUser = userResp.data as { login?: string; html_url?: string; avatar_url?: string; public_repos?: number };
    const encrypted = encryptSecret(tokenJson.access_token);

    await db
      .insert(externalIntegrations)
      .values({
        id: genId('ext'),
        userId: pending.userId,
        provider: 'github',
        accountUsername: str(ghUser.login, 120),
        profileUrl: sanitizeHttpUrl(ghUser.html_url),
        avatarUrl: sanitizeHttpUrl(ghUser.avatar_url),
        status: 'connected',
        scopes: str(tokenJson.scope, 200),
        encryptedAccessToken: encrypted.ciphertext,
        tokenIv: encrypted.iv,
        tokenTag: encrypted.tag,
        metadata: { publicRepos: ghUser.public_repos ?? 0 },
        lastSyncStatus: 'never',
        lastSyncError: '',
      })
      .onConflictDoUpdate({
        target: [externalIntegrations.userId, externalIntegrations.provider],
        set: {
          accountUsername: str(ghUser.login, 120),
          profileUrl: sanitizeHttpUrl(ghUser.html_url),
          avatarUrl: sanitizeHttpUrl(ghUser.avatar_url),
          status: 'connected',
          scopes: str(tokenJson.scope, 200),
          encryptedAccessToken: encrypted.ciphertext,
          tokenIv: encrypted.iv,
          tokenTag: encrypted.tag,
          metadata: { publicRepos: ghUser.public_repos ?? 0 },
          lastSyncError: '',
          updatedAt: new Date(),
        },
      });

    res.send(popupHtml({ ok: true, provider: 'github', username: ghUser.login || '' }, targetOrigin));
  } catch (err) {
    console.error('[oauth:github] callback exchange error', err instanceof Error ? err.message : 'unknown');
    res.status(500).send(popupHtml({ ok: false, provider: 'github', error: 'Unexpected error while linking GitHub.' }, targetOrigin));
  }
}

// ---------------------------------------------------------------------------
// Authenticated Webhook Receiver (HMAC-SHA256 verified raw body)
// ---------------------------------------------------------------------------

export async function handleGitHubWebhook(req: Request, res: Response) {
  const signature = req.headers['x-hub-signature-256'];
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!process.env['GITHUB_WEBHOOK_SECRET']?.trim()) {
    res.status(503).json({ error: 'GitHub webhook secret not configured.' });
    return;
  }
  if (!verifyGitHubSignature(rawBody, typeof signature === 'string' ? signature : undefined)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }
  const event = String(req.headers['x-github-event'] || '');
  const payload = req.body as Record<string, unknown>;
  const repoObj = payload?.['repository'] as { id?: number } | undefined;
  if (!repoObj?.id) {
    res.json({ ok: true, ignored: true });
    return;
  }
  const matchedRepos = await db
    .select()
    .from(githubRepositories)
    .where(eq(githubRepositories.githubRepoId, String(repoObj.id)));

  for (const repo of matchedRepos) {
    if (event === 'issues' || event === 'pull_request') {
      const item = (payload[event] || {}) as { number?: number; title?: string; state?: string; merged?: boolean; html_url?: string };
      if (!item.number) continue;
      const newState = event === 'pull_request' && item.merged ? 'merged' : str(item.state, 20);
      const extType = event === 'pull_request' ? 'pr' : 'issue';
      const externalRef = `#${item.number}`;
      if (newState === 'closed' || newState === 'merged') {
        await db
          .update(githubTaskLinks)
          .set({
            externalState: newState,
            suggestedStatus: 'completed',
            suggestionConfirmed: false,
            provenance: 'github_confirmed',
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(githubTaskLinks.repoId, repo.id),
              eq(githubTaskLinks.linkType, extType),
              eq(githubTaskLinks.externalRef, externalRef),
            ),
          );
      }
      await db
        .insert(githubRepositoryActivity)
        .values({
          id: genId('gha'),
          userId: repo.userId,
          repoId: repo.id,
          eventType: event === 'pull_request' ? (item.merged ? 'pr_merged' : `pr_${newState}`) : `issue_${newState}`,
          externalId: `${item.number}_${newState}`,
          title: str(item.title, 240),
          url: sanitizeHttpUrl(item.html_url),
          state: newState,
          provenance: 'github_confirmed',
          occurredAt: new Date(),
        })
        .onConflictDoNothing();
    }
  }
  res.json({ ok: true });
}

// ---------------------------------------------------------------------------
// Authenticated GitHub Integration Endpoints
// ---------------------------------------------------------------------------

router.use(requireAuth);

router.get('/github/status', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [integrationRows, repos, syncLogs, links] = await Promise.all([
      db
        .select({
          id: externalIntegrations.id,
          provider: externalIntegrations.provider,
          accountUsername: externalIntegrations.accountUsername,
          profileUrl: externalIntegrations.profileUrl,
          avatarUrl: externalIntegrations.avatarUrl,
          status: externalIntegrations.status,
          scopes: externalIntegrations.scopes,
          metadata: externalIntegrations.metadata,
          lastSyncedAt: externalIntegrations.lastSyncedAt,
          lastSyncStatus: externalIntegrations.lastSyncStatus,
          lastSyncError: externalIntegrations.lastSyncError,
        })
        .from(externalIntegrations)
        .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, 'github')))
        .limit(1),
      db
        .select()
        .from(githubRepositories)
        .where(eq(githubRepositories.userId, uid))
        .orderBy(desc(githubRepositories.isTracked), desc(githubRepositories.pushedAt)),
      db
        .select()
        .from(integrationSyncLogs)
        .where(and(eq(integrationSyncLogs.userId, uid), eq(integrationSyncLogs.provider, 'github')))
        .orderBy(desc(integrationSyncLogs.createdAt))
        .limit(6),
      db.select().from(githubTaskLinks).where(eq(githubTaskLinks.userId, uid)),
    ]);

    const pendingSuggestions = links.filter((l) => l.suggestedStatus && !l.suggestionConfirmed).length;
    res.json({
      configured: isGitHubConfigured(),
      callbackUrl: `${resolveOAuthCallbackOrigin(req.headers)}/auth/callback`,
      integration: integrationRows[0] ?? null,
      repositories: repos,
      syncLogs,
      pendingSuggestions,
    });
  } catch (err) {
    console.error('GitHub status error:', err);
    res.status(500).json({ error: 'Failed to load GitHub status.' });
  }
});

router.get('/github/auth-url', async (req: AuthRequest, res) => {
  const callbackOrigin = resolveOAuthCallbackOrigin(req.headers);
  const redirectUri = `${callbackOrigin}/auth/callback`;

  if (!isGitHubConfigured()) {
    res.status(503).json({
      error: 'GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets.',
      callbackUrl: redirectUri,
    });
    return;
  }

  // Refuse to mint a cookie on a mismatched domain (e.g. legacy Cloud Run URL) so the nonce
  // cookie and callback URL are always issued on the exact same trusted hostname.
  const requestOrigin = getExplicitRequestOrigin(req.headers);
  if (requestOrigin && requestOrigin !== callbackOrigin) {
    res.status(409).json({
      error: `Please open LifeOS on ${callbackOrigin} before connecting GitHub so the security cookie matches the callback domain.`,
      callbackUrl: redirectUri,
    });
    return;
  }

  try {
    const includePrivate = req.query['includePrivate'] === 'true';
    const scope = includePrivate ? 'read:user repo' : 'read:user public_repo';
    const { state, nonce } = await createOAuthState(req.user!.uid, redirectUri, 'github');

    res.cookie('oauth_state_nonce', nonce, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: process.env['GITHUB_CLIENT_ID']!.trim(),
      redirect_uri: redirectUri,
      scope,
      state,
      allow_signup: 'false',
    });
    res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}`, scope, redirectUri });
  } catch (err) {
    console.error('[oauth:github] failed to initiate oauth state', err);
    res.status(500).json({ error: 'Failed to start GitHub authorization.' });
  }
});

router.delete('/github/disconnect', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(externalIntegrations)
      .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, 'github')));
    res.json({ ok: true });
  } catch (err) {
    console.error('GitHub disconnect error:', err);
    res.status(500).json({ error: 'Failed to disconnect GitHub.' });
  }
});

router.post('/github/sync-repos', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const creds = await getDecryptedGitHubToken(uid);
    if (!creds) {
      res.status(401).json({ error: 'GitHub is not connected or needs reconnection.' });
      return;
    }

    const repos: Array<Record<string, unknown>> = [];
    let rateLimited = false;
    let errorMsg = '';

    for (let page = 1; page <= 5; page++) {
      const resp = await githubFetch(
        `https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator&page=${page}`,
        creds.token,
      );
      if (!resp.ok) {
        if (resp.status === 401) {
          await db
            .update(externalIntegrations)
            .set({ status: 'needs_reconnect', lastSyncError: resp.error || '', lastSyncStatus: 'failed', updatedAt: new Date() })
            .where(eq(externalIntegrations.id, creds.integration.id));
        }
        rateLimited = resp.status === 429;
        errorMsg = resp.error || 'Failed to list repositories.';
        break;
      }
      const batch = Array.isArray(resp.data) ? (resp.data as Array<Record<string, unknown>>) : [];
      repos.push(...batch);
      if (batch.length < 100) break;
    }

    if (errorMsg && repos.length === 0) {
      res.status(rateLimited ? 429 : 502).json({ error: errorMsg });
      return;
    }

    for (const r of repos) {
      const ownerObj = (r['owner'] || {}) as { login?: string };
      const githubRepoId = String(r['id'] || '');
      if (!githubRepoId) continue;
      await db
        .insert(githubRepositories)
        .values({
          id: genId('ghr'),
          userId: uid,
          githubRepoId,
          name: str(r['name'], 160),
          fullName: str(r['full_name'], 240),
          ownerLogin: str(ownerObj.login, 120),
          description: str(r['description'], 1000),
          language: str(r['language'], 60),
          isPrivate: Boolean(r['private']),
          isArchived: Boolean(r['archived']),
          isTracked: false,
          defaultBranch: str(r['default_branch'], 100) || 'main',
          starsCount: Number(r['stargazers_count'] || 0),
          forksCount: Number(r['forks_count'] || 0),
          openIssuesCount: Number(r['open_issues_count'] || 0),
          url: sanitizeHttpUrl(r['html_url']),
          pushedAt: r['pushed_at'] ? new Date(String(r['pushed_at'])) : null,
          githubUpdatedAt: r['updated_at'] ? new Date(String(r['updated_at'])) : null,
        })
        .onConflictDoUpdate({
          target: [githubRepositories.userId, githubRepositories.githubRepoId],
          set: {
            name: str(r['name'], 160),
            fullName: str(r['full_name'], 240),
            description: str(r['description'], 1000),
            language: str(r['language'], 60),
            isPrivate: Boolean(r['private']),
            isArchived: Boolean(r['archived']),
            defaultBranch: str(r['default_branch'], 100) || 'main',
            starsCount: Number(r['stargazers_count'] || 0),
            forksCount: Number(r['forks_count'] || 0),
            openIssuesCount: Number(r['open_issues_count'] || 0),
            url: sanitizeHttpUrl(r['html_url']),
            pushedAt: r['pushed_at'] ? new Date(String(r['pushed_at'])) : null,
            githubUpdatedAt: r['updated_at'] ? new Date(String(r['updated_at'])) : null,
            updatedAt: new Date(),
          },
        });
    }

    await db
      .update(externalIntegrations)
      .set({
        lastSyncedAt: new Date(),
        lastSyncStatus: errorMsg ? 'partial' : 'success',
        lastSyncError: errorMsg,
        updatedAt: new Date(),
      })
      .where(eq(externalIntegrations.id, creds.integration.id));

    await db.insert(integrationSyncLogs).values({
      id: genId('sync'),
      userId: uid,
      provider: 'github',
      status: errorMsg ? 'partial' : 'success',
      summary: `Refreshed ${repos.length} repositories.`,
      itemsSynced: repos.length,
      errorMessage: errorMsg,
    });

    const allRepos = await db
      .select()
      .from(githubRepositories)
      .where(eq(githubRepositories.userId, uid))
      .orderBy(desc(githubRepositories.isTracked), desc(githubRepositories.pushedAt));

    res.json({ repositories: allRepos, syncedCount: repos.length, warning: errorMsg || null });
  } catch (err) {
    console.error('GitHub sync repos error:', err);
    res.status(500).json({ error: 'Failed to sync GitHub repositories.' });
  }
});

router.patch('/github/repos/:id/track', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const isTracked = Boolean(req.body?.isTracked);
    const projectId = typeof req.body?.projectId === 'string' && req.body.projectId ? req.body.projectId : undefined;
    const update: Record<string, unknown> = { isTracked, updatedAt: new Date() };
    if (projectId !== undefined) update['projectId'] = projectId || null;

    const [updated] = await db
      .update(githubRepositories)
      .set(update)
      .where(and(eq(githubRepositories.id, String(req.params['id'])), eq(githubRepositories.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }
    res.json({ repository: updated });
  } catch (err) {
    console.error('Toggle tracked repo error:', err);
    res.status(500).json({ error: 'Failed to update tracked repository.' });
  }
});

router.post('/github/repos/:id/sync', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const [repo] = await db
      .select()
      .from(githubRepositories)
      .where(and(eq(githubRepositories.id, repoId), eq(githubRepositories.userId, uid)))
      .limit(1);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }
    const creds = await getDecryptedGitHubToken(uid);
    if (!creds) {
      res.status(401).json({ error: 'GitHub is not connected or needs reconnection.' });
      return;
    }

    const base = `https://api.github.com/repos/${encodeURIComponent(repo.ownerLogin)}/${encodeURIComponent(repo.name)}`;
    const fullBackfill = req.query['full'] === 'true' || !repo.syncCursor;
    const sinceQuery = !fullBackfill && repo.syncCursor ? `&since=${encodeURIComponent(repo.syncCursor)}` : '';
    const commitPerPage = fullBackfill ? 100 : 50;

    const [commitsRes, issuesRes, prsRes, releasesRes, readmeRes] = await Promise.all([
      githubFetch(`${base}/commits?per_page=${commitPerPage}${sinceQuery}`, creds.token),
      githubFetch(`${base}/issues?state=all&per_page=100&sort=updated`, creds.token),
      githubFetch(`${base}/pulls?state=all&per_page=100&sort=updated`, creds.token),
      githubFetch(`${base}/releases?per_page=30`, creds.token),
      githubFetch(`${base}/readme`, creds.token),
    ]);

    let itemsSynced = 0;

    if (commitsRes.ok && Array.isArray(commitsRes.data)) {
      for (const c of commitsRes.data as Array<Record<string, unknown>>) {
        const sha = str(c['sha'], 64);
        const commitObj = (c['commit'] || {}) as { message?: string; author?: { name?: string; date?: string } };
        if (!sha) continue;
        const rawMessage = str(commitObj.message, 2000);
        const authorObj = (c['author'] || {}) as { login?: string };
        await db
          .insert(githubRepositoryActivity)
          .values({
            id: genId('gha'),
            userId: uid,
            repoId: repo.id,
            eventType: 'commit',
            externalId: sha,
            title: str(rawMessage.split('\n')[0], 240) || sha.slice(0, 7),
            author: str(commitObj.author?.name || authorObj.login, 120),
            url: sanitizeHttpUrl(c['html_url']),
            state: 'committed',
            provenance: 'github_confirmed',
            metadata: { shortSha: sha.slice(0, 7), authorLogin: str(authorObj.login, 120) },
            occurredAt: commitObj.author?.date ? new Date(commitObj.author.date) : new Date(),
          })
          .onConflictDoNothing();
        itemsSynced++;
      }
    }

    let openPrsCount = 0;
    if (prsRes.ok && Array.isArray(prsRes.data)) {
      for (const p of prsRes.data as Array<Record<string, unknown>>) {
        const num = Number(p['number']);
        if (!num) continue;
        const mergedAt = p['merged_at'] ? new Date(String(p['merged_at'])) : null;
        const state = mergedAt ? 'merged' : str(p['state'], 20);
        if (state === 'open') openPrsCount++;
        const userObj = (p['user'] || {}) as { login?: string };
        const headObj = (p['head'] || {}) as { ref?: string };
        const baseObj = (p['base'] || {}) as { ref?: string };

        await db
          .insert(githubLinkedPullRequests)
          .values({
            id: genId('ghpr'),
            userId: uid,
            repoId: repo.id,
            prNumber: num,
            title: str(p['title'], 240),
            state,
            draft: Boolean(p['draft']),
            author: str(userObj.login, 120),
            headRef: str(headObj.ref, 160),
            baseRef: str(baseObj.ref, 160) || 'main',
            url: sanitizeHttpUrl(p['html_url']),
            mergedAt,
            githubUpdatedAt: p['updated_at'] ? new Date(String(p['updated_at'])) : null,
          })
          .onConflictDoUpdate({
            target: [githubLinkedPullRequests.repoId, githubLinkedPullRequests.prNumber],
            set: {
              title: str(p['title'], 240),
              state,
              draft: Boolean(p['draft']),
              mergedAt,
              githubUpdatedAt: p['updated_at'] ? new Date(String(p['updated_at'])) : null,
              updatedAt: new Date(),
            },
          });

        await db
          .insert(githubRepositoryActivity)
          .values({
            id: genId('gha'),
            userId: uid,
            repoId: repo.id,
            eventType: mergedAt ? 'pr_merged' : `pr_${state}`,
            externalId: `pr_${num}_${state}`,
            title: `PR #${num}: ${str(p['title'], 200)}`,
            author: str(userObj.login, 120),
            url: sanitizeHttpUrl(p['html_url']),
            state,
            provenance: 'github_confirmed',
            occurredAt: mergedAt || (p['updated_at'] ? new Date(String(p['updated_at'])) : new Date()),
          })
          .onConflictDoNothing();

        // Suggest task status update if linked PR merged (never auto-complete silently!)
        if (state === 'merged' || state === 'closed') {
          await db
            .update(githubTaskLinks)
            .set({
              externalState: state,
              suggestedStatus: state === 'merged' ? 'completed' : '',
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(githubTaskLinks.repoId, repo.id),
                eq(githubTaskLinks.linkType, 'pr'),
                eq(githubTaskLinks.externalRef, `#${num}`),
                eq(githubTaskLinks.suggestionConfirmed, false),
              ),
            );
        }
        itemsSynced++;
      }
    }

    let openIssuesCount = 0;
    if (issuesRes.ok && Array.isArray(issuesRes.data)) {
      for (const is of issuesRes.data as Array<Record<string, unknown>>) {
        if (is['pull_request']) continue; // GitHub returns PRs inside /issues
        const num = Number(is['number']);
        if (!num) continue;
        const state = str(is['state'], 20);
        if (state === 'open') openIssuesCount++;
        const labels = Array.isArray(is['labels'])
          ? (is['labels'] as Array<{ name?: string }>).map((l) => str(l?.name, 40)).filter(Boolean)
          : [];
        const assigneeObj = (is['assignee'] || {}) as { login?: string };
        const msObj = (is['milestone'] || {}) as { title?: string };

        await db
          .insert(githubLinkedIssues)
          .values({
            id: genId('ghi'),
            userId: uid,
            repoId: repo.id,
            issueNumber: num,
            title: str(is['title'], 240),
            state,
            labels,
            assignee: str(assigneeObj.login, 120),
            url: sanitizeHttpUrl(is['html_url']),
            milestoneTitle: str(msObj.title, 160),
            githubUpdatedAt: is['updated_at'] ? new Date(String(is['updated_at'])) : null,
          })
          .onConflictDoUpdate({
            target: [githubLinkedIssues.repoId, githubLinkedIssues.issueNumber],
            set: {
              title: str(is['title'], 240),
              state,
              labels,
              assignee: str(assigneeObj.login, 120),
              milestoneTitle: str(msObj.title, 160),
              githubUpdatedAt: is['updated_at'] ? new Date(String(is['updated_at'])) : null,
              updatedAt: new Date(),
            },
          });

        await db
          .insert(githubRepositoryActivity)
          .values({
            id: genId('gha'),
            userId: uid,
            repoId: repo.id,
            eventType: `issue_${state}`,
            externalId: `issue_${num}_${state}`,
            title: `Issue #${num}: ${str(is['title'], 200)}`,
            author: str(assigneeObj.login, 120),
            url: sanitizeHttpUrl(is['html_url']),
            state,
            provenance: 'github_confirmed',
            occurredAt: is['updated_at'] ? new Date(String(is['updated_at'])) : new Date(),
          })
          .onConflictDoNothing();

        if (state === 'closed') {
          await db
            .update(githubTaskLinks)
            .set({
              externalState: 'closed',
              suggestedStatus: 'completed',
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(githubTaskLinks.repoId, repo.id),
                eq(githubTaskLinks.linkType, 'issue'),
                eq(githubTaskLinks.externalRef, `#${num}`),
                eq(githubTaskLinks.suggestionConfirmed, false),
              ),
            );
        }
        itemsSynced++;
      }
    }

    if (releasesRes.ok && Array.isArray(releasesRes.data)) {
      for (const rel of releasesRes.data as Array<Record<string, unknown>>) {
        const idStr = String(rel['id'] || '');
        if (!idStr) continue;
        await db
          .insert(githubRepositoryActivity)
          .values({
            id: genId('gha'),
            userId: uid,
            repoId: repo.id,
            eventType: 'release',
            externalId: idStr,
            title: `Release ${str(rel['tag_name'] || rel['name'], 120)}`,
            url: sanitizeHttpUrl(rel['html_url']),
            state: rel['prerelease'] ? 'prerelease' : 'published',
            provenance: 'github_confirmed',
            occurredAt: rel['published_at'] ? new Date(String(rel['published_at'])) : new Date(),
          })
          .onConflictDoNothing();
      }
    }

    const now = new Date();
    const repoUpdate: Record<string, unknown> = {
      openIssuesCount,
      openPrsCount,
      lastSyncedAt: now,
      syncCursor: now.toISOString(),
      updatedAt: now,
    };

    if (readmeRes.ok && readmeRes.data && typeof readmeRes.data === 'object') {
      const rm = readmeRes.data as { content?: string; encoding?: string; html_url?: string };
      if (rm.encoding === 'base64' && typeof rm.content === 'string') {
        const decoded = Buffer.from(rm.content.replace(/\s+/g, ''), 'base64').toString('utf8').slice(0, 200_000);
        repoUpdate['readmeContent'] = decoded;
        repoUpdate['readmeUrl'] = sanitizeHttpUrl(rm.html_url);
        repoUpdate['readmeUpdatedAt'] = now;
      }
    } else if (readmeRes.status === 404) {
      repoUpdate['readmeContent'] = null;
      repoUpdate['readmeUrl'] = null;
      repoUpdate['readmeUpdatedAt'] = now;
    }

    await db.update(githubRepositories).set(repoUpdate).where(eq(githubRepositories.id, repo.id));

    await db.insert(integrationSyncLogs).values({
      id: genId('sync'),
      userId: uid,
      provider: 'github',
      status: commitsRes.ok && issuesRes.ok && prsRes.ok ? 'success' : 'partial',
      summary: `Synced ${repo.fullName} (${itemsSynced} items).`,
      itemsSynced,
      errorMessage: [commitsRes.error, issuesRes.error, prsRes.error].filter(Boolean).join('; ').slice(0, 300),
    });

    res.json({ ok: true, itemsSynced, openIssuesCount, openPrsCount });
  } catch (err) {
    console.error('GitHub single repo sync error:', err);
    res.status(500).json({ error: 'Failed to sync repository details.' });
  }
});

const ROADMAP_STATUSES = new Set(['planned', 'in_progress', 'blocked', 'completed']);
const TASK_PRIORITIES = new Set(['low', 'medium', 'high']);

function parsePagination(query: Request['query']) {
  const page = Math.max(1, Number.parseInt(String(query['page'] || '1'), 10) || 1);
  const pageSize = Math.min(50, Math.max(5, Number.parseInt(String(query['pageSize'] || '10'), 10) || 10));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function buildMilestoneSummaries(
  milestones: Array<typeof githubRepoMilestones.$inferSelect>,
  roadmapTasks: Array<typeof githubRepoTasks.$inferSelect>,
) {
  return milestones.map((m) => {
    const associated = roadmapTasks.filter((t) => t.milestoneId === m.id);
    const totalTasks = associated.length;
    const completedTasks = associated.filter((t) => t.status === 'completed').length;
    const blockedTasks = associated.filter((t) => t.status === 'blocked').length;
    const inProgressTasks = associated.filter((t) => t.status === 'in_progress').length;
    // Never invent progress when no tasks are attached
    const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : null;
    return {
      ...m,
      totalTasks,
      completedTasks,
      blockedTasks,
      inProgressTasks,
      progressPercent,
    };
  });
}

router.get('/github/repos/:id/details', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const [
      repoRows,
      allIssues,
      allPrs,
      links,
      milestones,
      roadmapTasks,
      commitCountRows,
      releaseCountRows,
    ] = await Promise.all([
      db.select().from(githubRepositories).where(and(eq(githubRepositories.id, repoId), eq(githubRepositories.userId, uid))).limit(1),
      db.select().from(githubLinkedIssues).where(and(eq(githubLinkedIssues.repoId, repoId), eq(githubLinkedIssues.userId, uid))).orderBy(desc(githubLinkedIssues.githubUpdatedAt)),
      db.select().from(githubLinkedPullRequests).where(and(eq(githubLinkedPullRequests.repoId, repoId), eq(githubLinkedPullRequests.userId, uid))).orderBy(desc(githubLinkedPullRequests.githubUpdatedAt)),
      db.select().from(githubTaskLinks).where(and(eq(githubTaskLinks.repoId, repoId), eq(githubTaskLinks.userId, uid))),
      db.select().from(githubRepoMilestones).where(and(eq(githubRepoMilestones.repoId, repoId), eq(githubRepoMilestones.userId, uid))).orderBy(desc(githubRepoMilestones.createdAt)),
      db.select().from(githubRepoTasks).where(and(eq(githubRepoTasks.repoId, repoId), eq(githubRepoTasks.userId, uid))).orderBy(desc(githubRepoTasks.updatedAt)),
      db.select({ total: count() }).from(githubRepositoryActivity).where(and(eq(githubRepositoryActivity.repoId, repoId), eq(githubRepositoryActivity.userId, uid), eq(githubRepositoryActivity.eventType, 'commit'))),
      db.select({ total: count() }).from(githubRepositoryActivity).where(and(eq(githubRepositoryActivity.repoId, repoId), eq(githubRepositoryActivity.userId, uid), eq(githubRepositoryActivity.eventType, 'release'))),
    ]);
    if (!repoRows[0]) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    const repo = repoRows[0];
    const openIssues = allIssues.filter((i) => i.state === 'open');
    const closedIssues = allIssues.filter((i) => i.state === 'closed');
    const openPrs = allPrs.filter((p) => p.state === 'open');
    const mergedPrs = allPrs.filter((p) => p.state === 'merged');
    const closedUnmergedPrs = allPrs.filter((p) => p.state === 'closed');

    const [recentCommits, releases] = await Promise.all([
      db
        .select()
        .from(githubRepositoryActivity)
        .where(and(eq(githubRepositoryActivity.repoId, repoId), eq(githubRepositoryActivity.userId, uid), eq(githubRepositoryActivity.eventType, 'commit')))
        .orderBy(desc(githubRepositoryActivity.occurredAt))
        .limit(10),
      db
        .select()
        .from(githubRepositoryActivity)
        .where(and(eq(githubRepositoryActivity.repoId, repoId), eq(githubRepositoryActivity.userId, uid), eq(githubRepositoryActivity.eventType, 'release')))
        .orderBy(desc(githubRepositoryActivity.occurredAt))
        .limit(10),
    ]);

    const milestoneSummaries = buildMilestoneSummaries(milestones, roadmapTasks);

    res.json({
      repository: {
        ...repo,
        readmeContent: undefined, // sent separately under `readme`
      },
      readme: {
        content: repo.readmeContent,
        url: repo.readmeUrl || (repo.url ? `${repo.url}#readme` : ''),
        updatedAt: repo.readmeUpdatedAt,
      },
      counts: {
        commits: Number(commitCountRows[0]?.total ?? 0),
        releases: Number(releaseCountRows[0]?.total ?? 0),
        openIssues: openIssues.length,
        closedIssues: closedIssues.length,
        openPrs: openPrs.length,
        mergedPrs: mergedPrs.length,
        closedUnmergedPrs: closedUnmergedPrs.length,
        roadmapTotal: roadmapTasks.length,
        roadmapPlanned: roadmapTasks.filter((t) => t.status === 'planned').length,
        roadmapInProgress: roadmapTasks.filter((t) => t.status === 'in_progress').length,
        roadmapBlocked: roadmapTasks.filter((t) => t.status === 'blocked').length,
        roadmapCompleted: roadmapTasks.filter((t) => t.status === 'completed').length,
        milestones: milestones.length,
      },
      // Commits are intentionally kept separate from completedWork (never auto-classified as completed features)
      recentCommits,
      completedWork: {
        mergedPrs: mergedPrs.slice(0, 10),
        closedIssues: closedIssues.slice(0, 10),
        releases,
      },
      pendingWork: {
        openIssues: openIssues.slice(0, 10),
        openPrs: openPrs.slice(0, 10),
        linkedTasks: links,
      },
      issueOptions: allIssues.map((i) => ({ issueNumber: i.issueNumber, title: i.title, state: i.state, url: i.url })),
      prOptions: allPrs.map((p) => ({ prNumber: p.prNumber, title: p.title, state: p.state, url: p.url })),
      milestones: milestoneSummaries,
      roadmapTasks,
      taskLinks: links,
    });
  } catch (err) {
    console.error('GitHub repo details error:', err);
    res.status(500).json({ error: 'Failed to load repository details.' });
  }
});

// Dedicated README fetch (returns cached copy unless ?refresh=true or missing)
router.get('/github/repos/:id/readme', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const forceRefresh = req.query['refresh'] === 'true';
    const [repo] = await db
      .select()
      .from(githubRepositories)
      .where(and(eq(githubRepositories.id, repoId), eq(githubRepositories.userId, uid)))
      .limit(1);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    if (!forceRefresh && repo.readmeUpdatedAt) {
      res.json({
        content: repo.readmeContent,
        url: repo.readmeUrl || (repo.url ? `${repo.url}#readme` : ''),
        updatedAt: repo.readmeUpdatedAt,
      });
      return;
    }

    const creds = await getDecryptedGitHubToken(uid);
    if (!creds) {
      res.json({
        content: repo.readmeContent,
        url: repo.readmeUrl || (repo.url ? `${repo.url}#readme` : ''),
        updatedAt: repo.readmeUpdatedAt,
        warning: 'GitHub is not connected; showing cached README if available.',
      });
      return;
    }

    const readmeRes = await githubFetch(
      `https://api.github.com/repos/${encodeURIComponent(repo.ownerLogin)}/${encodeURIComponent(repo.name)}/readme`,
      creds.token,
    );
    const now = new Date();
    if (readmeRes.ok && readmeRes.data && typeof readmeRes.data === 'object') {
      const rm = readmeRes.data as { content?: string; encoding?: string; html_url?: string };
      const decoded =
        rm.encoding === 'base64' && typeof rm.content === 'string'
          ? Buffer.from(rm.content.replace(/\s+/g, ''), 'base64').toString('utf8').slice(0, 200_000)
          : null;
      const readmeUrl = sanitizeHttpUrl(rm.html_url);
      await db
        .update(githubRepositories)
        .set({ readmeContent: decoded, readmeUrl, readmeUpdatedAt: now, updatedAt: now })
        .where(eq(githubRepositories.id, repo.id));
      res.json({ content: decoded, url: readmeUrl, updatedAt: now });
      return;
    }
    if (readmeRes.status === 404) {
      await db
        .update(githubRepositories)
        .set({ readmeContent: null, readmeUrl: null, readmeUpdatedAt: now, updatedAt: now })
        .where(eq(githubRepositories.id, repo.id));
      res.json({ content: null, url: '', updatedAt: now });
      return;
    }
    res.status(readmeRes.status === 429 ? 429 : 502).json({ error: readmeRes.error || 'Failed to fetch README.' });
  } catch (err) {
    console.error('GitHub README fetch error:', err);
    res.status(500).json({ error: 'Failed to load repository README.' });
  }
});

// Paginated commits endpoint
router.get('/github/repos/:id/commits', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const { page, pageSize, offset } = parsePagination(req.query);
    const whereClause = and(
      eq(githubRepositoryActivity.repoId, repoId),
      eq(githubRepositoryActivity.userId, uid),
      eq(githubRepositoryActivity.eventType, 'commit'),
    );
    const [items, totalRows] = await Promise.all([
      db.select().from(githubRepositoryActivity).where(whereClause).orderBy(desc(githubRepositoryActivity.occurredAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(githubRepositoryActivity).where(whereClause),
    ]);
    const total = Number(totalRows[0]?.total ?? 0);
    res.json({ items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  } catch (err) {
    console.error('GitHub commits pagination error:', err);
    res.status(500).json({ error: 'Failed to load commits.' });
  }
});

// Paginated issues endpoint
router.get('/github/repos/:id/issues', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const state = str(req.query['state'], 20) || 'open';
    const { page, pageSize, offset } = parsePagination(req.query);
    const whereClause =
      state === 'all'
        ? and(eq(githubLinkedIssues.repoId, repoId), eq(githubLinkedIssues.userId, uid))
        : and(eq(githubLinkedIssues.repoId, repoId), eq(githubLinkedIssues.userId, uid), eq(githubLinkedIssues.state, state === 'closed' ? 'closed' : 'open'));
    const [items, totalRows] = await Promise.all([
      db.select().from(githubLinkedIssues).where(whereClause).orderBy(desc(githubLinkedIssues.githubUpdatedAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(githubLinkedIssues).where(whereClause),
    ]);
    const total = Number(totalRows[0]?.total ?? 0);
    res.json({ items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  } catch (err) {
    console.error('GitHub issues pagination error:', err);
    res.status(500).json({ error: 'Failed to load issues.' });
  }
});

// Paginated pull requests endpoint
router.get('/github/repos/:id/pulls', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const state = str(req.query['state'], 20) || 'open';
    const { page, pageSize, offset } = parsePagination(req.query);
    const validState = ['open', 'merged', 'closed'].includes(state) ? state : 'open';
    const whereClause =
      state === 'all'
        ? and(eq(githubLinkedPullRequests.repoId, repoId), eq(githubLinkedPullRequests.userId, uid))
        : and(eq(githubLinkedPullRequests.repoId, repoId), eq(githubLinkedPullRequests.userId, uid), eq(githubLinkedPullRequests.state, validState));
    const [items, totalRows] = await Promise.all([
      db.select().from(githubLinkedPullRequests).where(whereClause).orderBy(desc(githubLinkedPullRequests.githubUpdatedAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(githubLinkedPullRequests).where(whereClause),
    ]);
    const total = Number(totalRows[0]?.total ?? 0);
    res.json({ items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  } catch (err) {
    console.error('GitHub pulls pagination error:', err);
    res.status(500).json({ error: 'Failed to load pull requests.' });
  }
});

// Paginated releases endpoint
router.get('/github/repos/:id/releases', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const { page, pageSize, offset } = parsePagination(req.query);
    const whereClause = and(
      eq(githubRepositoryActivity.repoId, repoId),
      eq(githubRepositoryActivity.userId, uid),
      eq(githubRepositoryActivity.eventType, 'release'),
    );
    const [items, totalRows] = await Promise.all([
      db.select().from(githubRepositoryActivity).where(whereClause).orderBy(desc(githubRepositoryActivity.occurredAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(githubRepositoryActivity).where(whereClause),
    ]);
    const total = Number(totalRows[0]?.total ?? 0);
    res.json({ items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
  } catch (err) {
    console.error('GitHub releases pagination error:', err);
    res.status(500).json({ error: 'Failed to load releases.' });
  }
});

// Repository Milestones CRUD (progress calculated from linked roadmap tasks)
router.post('/github/repos/:id/milestones', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const [repo] = await db
      .select({ id: githubRepositories.id })
      .from(githubRepositories)
      .where(and(eq(githubRepositories.id, repoId), eq(githubRepositories.userId, uid)))
      .limit(1);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }
    const title = str(req.body?.title, 180);
    if (!title) {
      res.status(400).json({ error: 'Milestone title is required.' });
      return;
    }
    const dueRaw = str(req.body?.dueDate, 20);
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? dueRaw : null;
    const status = ROADMAP_STATUSES.has(req.body?.status) ? req.body.status : 'planned';
    const [created] = await db
      .insert(githubRepoMilestones)
      .values({
        id: genId('grm'),
        userId: uid,
        repoId,
        title,
        description: str(req.body?.description, 1000),
        dueDate,
        status,
      })
      .returning();
    res.status(201).json({ milestone: { ...created, totalTasks: 0, completedTasks: 0, blockedTasks: 0, inProgressTasks: 0, progressPercent: null } });
  } catch (err) {
    console.error('Create repo milestone error:', err);
    res.status(500).json({ error: 'Failed to create milestone.' });
  }
});

router.patch('/github/repos/:id/milestones/:milestoneId', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const milestoneId = String(req.params['milestoneId']);
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof req.body?.title === 'string' && req.body.title.trim()) update['title'] = str(req.body.title, 180);
    if (typeof req.body?.description === 'string') update['description'] = str(req.body.description, 1000);
    if (req.body?.dueDate !== undefined) {
      const d = str(req.body.dueDate, 20);
      update['dueDate'] = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
    }
    if (ROADMAP_STATUSES.has(req.body?.status)) update['status'] = req.body.status;

    const [updated] = await db
      .update(githubRepoMilestones)
      .set(update)
      .where(and(eq(githubRepoMilestones.id, milestoneId), eq(githubRepoMilestones.repoId, repoId), eq(githubRepoMilestones.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    res.json({ milestone: updated });
  } catch (err) {
    console.error('Update repo milestone error:', err);
    res.status(500).json({ error: 'Failed to update milestone.' });
  }
});

router.delete('/github/repos/:id/milestones/:milestoneId', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const milestoneId = String(req.params['milestoneId']);
    await db
      .delete(githubRepoMilestones)
      .where(and(eq(githubRepoMilestones.id, milestoneId), eq(githubRepoMilestones.repoId, repoId), eq(githubRepoMilestones.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete repo milestone error:', err);
    res.status(500).json({ error: 'Failed to delete milestone.' });
  }
});

// Repository Manual Tasks & Roadmap CRUD (kept separate from GitHub-confirmed activity)
router.post('/github/repos/:id/tasks', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const [repo] = await db
      .select({ id: githubRepositories.id, url: githubRepositories.url })
      .from(githubRepositories)
      .where(and(eq(githubRepositories.id, repoId), eq(githubRepositories.userId, uid)))
      .limit(1);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }
    const title = str(req.body?.title, 200);
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const status = ROADMAP_STATUSES.has(req.body?.status) ? req.body.status : 'planned';
    const priority = TASK_PRIORITIES.has(req.body?.priority) ? req.body.priority : 'medium';
    const dueRaw = str(req.body?.dueDate, 20);
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueRaw) ? dueRaw : null;

    let milestoneId: string | null = null;
    if (typeof req.body?.milestoneId === 'string' && req.body.milestoneId) {
      const [ms] = await db
        .select({ id: githubRepoMilestones.id })
        .from(githubRepoMilestones)
        .where(and(eq(githubRepoMilestones.id, req.body.milestoneId), eq(githubRepoMilestones.repoId, repoId), eq(githubRepoMilestones.userId, uid)))
        .limit(1);
      if (ms) milestoneId = ms.id;
    }

    const linkedIssueNumber = Number.isInteger(Number(req.body?.linkedIssueNumber)) && Number(req.body?.linkedIssueNumber) > 0
      ? Number(req.body.linkedIssueNumber)
      : null;
    const linkedPrNumber = Number.isInteger(Number(req.body?.linkedPrNumber)) && Number(req.body?.linkedPrNumber) > 0
      ? Number(req.body.linkedPrNumber)
      : null;

    let linkedExternalUrl = sanitizeHttpUrl(req.body?.linkedExternalUrl);
    if (!linkedExternalUrl && linkedPrNumber) {
      const [pr] = await db
        .select({ url: githubLinkedPullRequests.url })
        .from(githubLinkedPullRequests)
        .where(and(eq(githubLinkedPullRequests.repoId, repoId), eq(githubLinkedPullRequests.prNumber, linkedPrNumber)))
        .limit(1);
      linkedExternalUrl = pr?.url || (repo.url ? `${repo.url}/pull/${linkedPrNumber}` : '');
    } else if (!linkedExternalUrl && linkedIssueNumber) {
      const [iss] = await db
        .select({ url: githubLinkedIssues.url })
        .from(githubLinkedIssues)
        .where(and(eq(githubLinkedIssues.repoId, repoId), eq(githubLinkedIssues.issueNumber, linkedIssueNumber)))
        .limit(1);
      linkedExternalUrl = iss?.url || (repo.url ? `${repo.url}/issues/${linkedIssueNumber}` : '');
    }

    const [created] = await db
      .insert(githubRepoTasks)
      .values({
        id: genId('grt'),
        userId: uid,
        repoId,
        milestoneId,
        title,
        description: str(req.body?.description, 1000),
        status,
        priority,
        dueDate,
        linkedIssueNumber,
        linkedPrNumber,
        linkedExternalUrl,
        provenance: 'lifeos_manual',
        completedAt: status === 'completed' ? new Date() : null,
      })
      .returning();
    res.status(201).json({ task: created });
  } catch (err) {
    console.error('Create repo task error:', err);
    res.status(500).json({ error: 'Failed to create roadmap task.' });
  }
});

router.patch('/github/repos/:id/tasks/:taskId', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const taskId = String(req.params['taskId']);
    const update: Record<string, unknown> = { updatedAt: new Date() };

    if (typeof req.body?.title === 'string' && req.body.title.trim()) update['title'] = str(req.body.title, 200);
    if (typeof req.body?.description === 'string') update['description'] = str(req.body.description, 1000);
    if (ROADMAP_STATUSES.has(req.body?.status)) {
      update['status'] = req.body.status;
      update['completedAt'] = req.body.status === 'completed' ? new Date() : null;
    }
    if (TASK_PRIORITIES.has(req.body?.priority)) update['priority'] = req.body.priority;
    if (req.body?.dueDate !== undefined) {
      const d = str(req.body.dueDate, 20);
      update['dueDate'] = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
    }
    if (req.body?.milestoneId !== undefined) {
      if (!req.body.milestoneId) {
        update['milestoneId'] = null;
      } else {
        const [ms] = await db
          .select({ id: githubRepoMilestones.id })
          .from(githubRepoMilestones)
          .where(and(eq(githubRepoMilestones.id, String(req.body.milestoneId)), eq(githubRepoMilestones.repoId, repoId), eq(githubRepoMilestones.userId, uid)))
          .limit(1);
        update['milestoneId'] = ms ? ms.id : null;
      }
    }
    if (req.body?.linkedIssueNumber !== undefined) {
      const n = Number(req.body.linkedIssueNumber);
      update['linkedIssueNumber'] = Number.isInteger(n) && n > 0 ? n : null;
    }
    if (req.body?.linkedPrNumber !== undefined) {
      const n = Number(req.body.linkedPrNumber);
      update['linkedPrNumber'] = Number.isInteger(n) && n > 0 ? n : null;
    }
    if (req.body?.linkedExternalUrl !== undefined) {
      update['linkedExternalUrl'] = sanitizeHttpUrl(req.body.linkedExternalUrl);
    }

    const [updated] = await db
      .update(githubRepoTasks)
      .set(update)
      .where(and(eq(githubRepoTasks.id, taskId), eq(githubRepoTasks.repoId, repoId), eq(githubRepoTasks.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ task: updated });
  } catch (err) {
    console.error('Update repo task error:', err);
    res.status(500).json({ error: 'Failed to update roadmap task.' });
  }
});

router.delete('/github/repos/:id/tasks/:taskId', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const taskId = String(req.params['taskId']);
    await db
      .delete(githubRepoTasks)
      .where(and(eq(githubRepoTasks.id, taskId), eq(githubRepoTasks.repoId, repoId), eq(githubRepoTasks.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete repo task error:', err);
    res.status(500).json({ error: 'Failed to delete roadmap task.' });
  }
});

router.get('/github/timeline', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoFilter = str(req.query['repoId'], 80);
    const items = repoFilter
      ? await db
          .select()
          .from(githubRepositoryActivity)
          .where(and(eq(githubRepositoryActivity.userId, uid), eq(githubRepositoryActivity.repoId, repoFilter)))
          .orderBy(desc(githubRepositoryActivity.occurredAt))
          .limit(100)
      : await db
          .select()
          .from(githubRepositoryActivity)
          .where(eq(githubRepositoryActivity.userId, uid))
          .orderBy(desc(githubRepositoryActivity.occurredAt))
          .limit(100);
    res.json({ timeline: items });
  } catch (err) {
    console.error('GitHub timeline error:', err);
    res.status(500).json({ error: 'Failed to load activity timeline.' });
  }
});

router.post('/github/task-links', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const taskId = str(req.body?.taskId, 80);
    const repoId = str(req.body?.repoId, 80);
    const linkType = ['repo', 'issue', 'pr', 'commit', 'milestone'].includes(req.body?.linkType) ? req.body.linkType : 'repo';
    if (!taskId || !repoId) {
      res.status(400).json({ error: 'Task and repository are required.' });
      return;
    }
    const rawRef = str(req.body?.externalRef, 80);
    let externalUrl = sanitizeHttpUrl(req.body?.externalUrl);
    let externalState = str(req.body?.externalState, 30) || 'open';

    const refNum = Number(rawRef.replace(/^#/, ''));
    if (!externalUrl && Number.isInteger(refNum) && refNum > 0) {
      if (linkType === 'pr') {
        const [pr] = await db
          .select({ url: githubLinkedPullRequests.url, state: githubLinkedPullRequests.state })
          .from(githubLinkedPullRequests)
          .where(and(eq(githubLinkedPullRequests.repoId, repoId), eq(githubLinkedPullRequests.userId, uid), eq(githubLinkedPullRequests.prNumber, refNum)))
          .limit(1);
        if (pr) {
          externalUrl = pr.url;
          externalState = pr.state;
        }
      } else if (linkType === 'issue') {
        const [iss] = await db
          .select({ url: githubLinkedIssues.url, state: githubLinkedIssues.state })
          .from(githubLinkedIssues)
          .where(and(eq(githubLinkedIssues.repoId, repoId), eq(githubLinkedIssues.userId, uid), eq(githubLinkedIssues.issueNumber, refNum)))
          .limit(1);
        if (iss) {
          externalUrl = iss.url;
          externalState = iss.state;
        }
      }
    }

    const [created] = await db
      .insert(githubTaskLinks)
      .values({
        id: genId('gtl'),
        userId: uid,
        taskId,
        repoId,
        linkType,
        externalRef: rawRef,
        externalTitle: str(req.body?.externalTitle, 240),
        externalUrl,
        externalState,
        provenance: 'lifeos_manual',
      })
      .returning();
    res.status(201).json({ link: created });
  } catch (err) {
    console.error('Create task link error:', err);
    res.status(500).json({ error: 'Failed to link task to repository.' });
  }
});

router.post('/github/task-links/:id/confirm-suggestion', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const accept = Boolean(req.body?.accept);
    const [link] = await db
      .select()
      .from(githubTaskLinks)
      .where(and(eq(githubTaskLinks.id, String(req.params['id'])), eq(githubTaskLinks.userId, uid)))
      .limit(1);
    if (!link) {
      res.status(404).json({ error: 'Task link not found.' });
      return;
    }
    if (accept && link.suggestedStatus) {
      await db
        .update(tasks)
        .set({
          status: link.suggestedStatus,
          completedAt: link.suggestedStatus === 'completed' ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, link.taskId), eq(tasks.userId, uid)));
    }
    const [updated] = await db
      .update(githubTaskLinks)
      .set({ suggestionConfirmed: true, updatedAt: new Date() })
      .where(eq(githubTaskLinks.id, link.id))
      .returning();
    res.json({ link: updated, taskUpdated: accept && Boolean(link.suggestedStatus) });
  } catch (err) {
    console.error('Confirm GitHub suggestion error:', err);
    res.status(500).json({ error: 'Failed to confirm suggested update.' });
  }
});

export default router;
