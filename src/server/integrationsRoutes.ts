import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  externalIntegrations,
  githubLinkedIssues,
  githubLinkedPullRequests,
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
  getAppBaseUrl,
  sanitizeHttpUrl,
  verifyGitHubSignature,
} from './cryptoHelpers.ts';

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
      error: `GitHub rate limit reached. Try again after ${resetAt ? new Date(resetAt).toLocaleTimeString() : 'a short wait'}.`,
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
  let targetOrigin = '';
  try {
    targetOrigin = new URL(getAppBaseUrl()).origin;
  } catch {
    targetOrigin = '';
  }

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
  const redirectUri = pending.redirectUri || `${getAppBaseUrl()}/auth/callback`;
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
      callbackUrl: `${getAppBaseUrl()}/auth/callback`,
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
  if (!isGitHubConfigured()) {
    res.status(503).json({
      error: 'GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets.',
      callbackUrl: `${getAppBaseUrl()}/auth/callback`,
    });
    return;
  }
  try {
    const includePrivate = req.query['includePrivate'] === 'true';
    const scope = includePrivate ? 'read:user repo' : 'read:user public_repo';
    const redirectUri = `${getAppBaseUrl()}/auth/callback`;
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
    const sinceQuery = repo.syncCursor ? `&since=${encodeURIComponent(repo.syncCursor)}` : '';

    const [commitsRes, issuesRes, prsRes, releasesRes] = await Promise.all([
      githubFetch(`${base}/commits?per_page=30${sinceQuery}`, creds.token),
      githubFetch(`${base}/issues?state=all&per_page=50&sort=updated`, creds.token),
      githubFetch(`${base}/pulls?state=all&per_page=50&sort=updated`, creds.token),
      githubFetch(`${base}/releases?per_page=10`, creds.token),
    ]);

    let itemsSynced = 0;

    if (commitsRes.ok && Array.isArray(commitsRes.data)) {
      for (const c of commitsRes.data as Array<Record<string, unknown>>) {
        const sha = str(c['sha'], 64);
        const commitObj = (c['commit'] || {}) as { message?: string; author?: { name?: string; date?: string } };
        if (!sha) continue;
        await db
          .insert(githubRepositoryActivity)
          .values({
            id: genId('gha'),
            userId: uid,
            repoId: repo.id,
            eventType: 'commit',
            externalId: sha,
            title: str((commitObj.message || '').split('\n')[0], 240) || sha.slice(0, 7),
            author: str(commitObj.author?.name, 120),
            url: sanitizeHttpUrl(c['html_url']),
            state: 'committed',
            provenance: 'github_confirmed',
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
    await db
      .update(githubRepositories)
      .set({
        openIssuesCount,
        openPrsCount,
        lastSyncedAt: now,
        syncCursor: now.toISOString(),
        updatedAt: now,
      })
      .where(eq(githubRepositories.id, repo.id));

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

router.get('/github/repos/:id/details', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const repoId = String(req.params['id']);
    const [repoRows, issues, prs, activity, links] = await Promise.all([
      db.select().from(githubRepositories).where(and(eq(githubRepositories.id, repoId), eq(githubRepositories.userId, uid))).limit(1),
      db.select().from(githubLinkedIssues).where(and(eq(githubLinkedIssues.repoId, repoId), eq(githubLinkedIssues.userId, uid))).orderBy(desc(githubLinkedIssues.githubUpdatedAt)),
      db.select().from(githubLinkedPullRequests).where(and(eq(githubLinkedPullRequests.repoId, repoId), eq(githubLinkedPullRequests.userId, uid))).orderBy(desc(githubLinkedPullRequests.githubUpdatedAt)),
      db.select().from(githubRepositoryActivity).where(and(eq(githubRepositoryActivity.repoId, repoId), eq(githubRepositoryActivity.userId, uid))).orderBy(desc(githubRepositoryActivity.occurredAt)).limit(80),
      db.select().from(githubTaskLinks).where(and(eq(githubTaskLinks.repoId, repoId), eq(githubTaskLinks.userId, uid))),
    ]);
    if (!repoRows[0]) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }
    res.json({
      repository: repoRows[0],
      completedWork: {
        mergedPrs: prs.filter((p) => p.state === 'merged'),
        closedIssues: issues.filter((i) => i.state === 'closed'),
        commits: activity.filter((a) => a.eventType === 'commit'),
        releases: activity.filter((a) => a.eventType === 'release'),
      },
      pendingWork: {
        openIssues: issues.filter((i) => i.state === 'open'),
        openPrs: prs.filter((p) => p.state === 'open'),
        linkedTasks: links,
      },
      activity,
      taskLinks: links,
    });
  } catch (err) {
    console.error('GitHub repo details error:', err);
    res.status(500).json({ error: 'Failed to load repository details.' });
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
    const [created] = await db
      .insert(githubTaskLinks)
      .values({
        id: genId('gtl'),
        userId: uid,
        taskId,
        repoId,
        linkType,
        externalRef: str(req.body?.externalRef, 80),
        externalTitle: str(req.body?.externalTitle, 240),
        externalUrl: sanitizeHttpUrl(req.body?.externalUrl),
        externalState: str(req.body?.externalState, 30) || 'open',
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
