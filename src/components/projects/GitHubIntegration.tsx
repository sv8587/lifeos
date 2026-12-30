import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, GitBranch, GitFork, RefreshCw, Star, Unlink } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { useAppStore } from '../../store/useAppStore';
import { RepoDetailDrawer } from './RepoDetailDrawer';

interface GitHubRepo {
  id: string;
  name: string;
  fullName: string;
  ownerLogin: string;
  description: string;
  language: string;
  isPrivate: boolean;
  isArchived: boolean;
  isTracked: boolean;
  defaultBranch: string;
  starsCount: number;
  forksCount: number;
  openIssuesCount: number;
  openPrsCount: number;
  url: string;
  pushedAt: string | null;
  lastSyncedAt: string | null;
}

interface GitHubStatus {
  configured: boolean;
  callbackUrl: string;
  integration: {
    accountUsername: string;
    profileUrl: string;
    avatarUrl: string;
    status: string;
    scopes: string;
    lastSyncedAt: string | null;
    lastSyncStatus: string;
    lastSyncError: string;
  } | null;
  repositories: GitHubRepo[];
  pendingSuggestions: number;
}

interface TimelineItem {
  id: string;
  repoId: string;
  eventType: string;
  title: string;
  author: string;
  url: string;
  occurredAt: string;
}

export const GitHubIntegration: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [status, setStatus] = useState<GitHubStatus | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [includePrivate, setIncludePrivate] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'tracked' | 'active' | 'archived' | 'private' | 'public' | 'issues'>('all');
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const callbackOriginMismatch = useMemo(() => {
    if (!status?.callbackUrl) return false;
    try {
      return new URL(status.callbackUrl).origin !== window.location.origin;
    } catch {
      return false;
    }
  }, [status?.callbackUrl]);

  const load = async () => {
    const [stRes, tlRes] = await Promise.all([
      authFetch('/api/integrations/github/status'),
      authFetch('/api/integrations/github/timeline'),
    ]);
    if (stRes.ok) setStatus(await stRes.json());
    if (tlRes.ok) {
      const tlData = await tlRes.json();
      setTimeline(tlData.timeline || []);
    }
  };

  useEffect(() => {
    load();
    const onMsg = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (popupRef.current && ev.source && ev.source !== popupRef.current) return;
      if (ev.data?.type === 'LIFEOS_OAUTH_RESULT' && ev.data?.provider === 'github') {
        if (pollRef.current !== null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        popupRef.current = null;
        setConnecting(false);
        if (ev.data.ok) {
          pushToast(`Connected GitHub as @${ev.data.username}. Syncing repositories...`, 'success');
          load().then(() => handleSyncRepos());
        } else {
          pushToast(ev.data.error || 'GitHub connection failed.', 'error');
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await authFetch(`/api/integrations/github/auth-url?includePrivate=${includePrivate}`, {
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start GitHub sign-in');
      const popup = window.open(data.url, 'github_oauth', 'width=560,height=700');
      if (!popup) {
        setConnecting(false);
        pushToast('Popup was blocked by the browser. Allow popups to connect GitHub.', 'error');
        return;
      }
      popupRef.current = popup;
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (pollRef.current !== null) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          popupRef.current = null;
          setConnecting(false);
          load();
        }
      }, 600);
    } catch (err) {
      setConnecting(false);
      pushToast(err instanceof Error ? err.message : 'Connection failed', 'error');
    }
  };

  const handleSyncRepos = async () => {
    setSyncing(true);
    try {
      const res = await authFetch('/api/integrations/github/sync-repos', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Repo sync failed');
      pushToast(`Synced ${data.syncedCount} repository(ies).`, 'success');
      if (data.warning) pushToast(data.warning, 'info');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Repo sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    const res = await authFetch('/api/integrations/github/disconnect', { method: 'DELETE' });
    if (res.ok) {
      pushToast('GitHub disconnected.', 'info');
      load();
    }
  };

  const filteredRepos = useMemo(() => {
    const list = status?.repositories || [];
    return list.filter((r) => {
      if (filter === 'tracked') return r.isTracked;
      if (filter === 'active') return !r.isArchived;
      if (filter === 'archived') return r.isArchived;
      if (filter === 'private') return r.isPrivate;
      if (filter === 'public') return !r.isPrivate;
      if (filter === 'issues') return r.openIssuesCount > 0;
      return true;
    });
  }, [status, filter]);

  const connected = status?.integration?.status === 'connected';

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">GitHub Repository Sync</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {connected
                ? `Connected as @${status?.integration?.accountUsername} · Read-only token stored encrypted on server`
                : 'Connect GitHub via OAuth to track selected repositories, commits, PRs, and issues.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {connected ? (
              <>
                <button
                  type="button"
                  onClick={handleSyncRepos}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Refreshing...' : 'Refresh repos'}
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs text-stone-500 hover:text-red-500"
                >
                  <Unlink className="h-3.5 w-3.5" /> Disconnect
                </button>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs text-stone-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePrivate}
                    onChange={(e) => setIncludePrivate(e.target.checked)}
                    className="rounded border-stone-400"
                  />
                  Include private repos
                </label>
                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={connecting}
                  className="rounded-lg bg-brand px-4 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                >
                  {connecting ? 'Opening GitHub...' : 'Connect GitHub'}
                </button>
              </div>
            )}
          </div>
        </div>

        {status && !status.configured && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-500 space-y-1">
            <p className="font-medium">GitHub OAuth credentials not set in Secrets yet.</p>
            <p>
              Add <span className="font-mono">GITHUB_CLIENT_ID</span> and <span className="font-mono">GITHUB_CLIENT_SECRET</span> in Settings &gt; Secrets, using callback URL:{' '}
              <span className="font-mono break-all">{status.callbackUrl}</span>
            </p>
          </div>
        )}

        {status && callbackOriginMismatch && (() => {
          let callbackOrigin = '';
          try {
            const parsed = new URL(status.callbackUrl);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
              callbackOrigin = parsed.origin;
            }
          } catch {
            callbackOrigin = '';
          }
          return (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-500 space-y-1.5">
              <p className="font-medium">OAuth hostname mismatch detected.</p>
              <p>
                You are viewing <span className="font-mono break-all">{window.location.origin}</span>, but the backend OAuth callback is set to{' '}
                <span className="font-mono break-all">{status.callbackUrl}</span>. Open LifeOS on that same domain before connecting GitHub so the security cookie is sent to the callback.
              </p>
              {callbackOrigin && (
                <a
                  href={`${callbackOrigin}${window.location.pathname}${window.location.search}`}
                  className="inline-flex items-center gap-1 font-medium underline hover:opacity-80"
                >
                  Open {callbackOrigin} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        })()}

        {status?.integration?.lastSyncError && (
          <p className="text-xs text-red-500">{status.integration.lastSyncError}</p>
        )}

        {status && status.pendingSuggestions > 0 && (
          <p className="text-xs text-amber-500">
            {status.pendingSuggestions} linked LifeOS task(s) have a suggested status update waiting for your confirmation. Open the repo details to review.
          </p>
        )}
      </div>

      {connected && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              ['all', 'All'],
              ['tracked', 'Tracked'],
              ['active', 'Active'],
              ['issues', 'Pending issues'],
              ['public', 'Public'],
              ['private', 'Private'],
              ['archived', 'Archived'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                  filter === val
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-stone-200 dark:border-stone-700 text-stone-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRepos.map((r) => (
              <div key={r.id} className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold truncate">{r.name}</h3>
                      <p className="text-[11px] text-stone-500 truncate">{r.ownerLogin} · {r.isPrivate ? 'Private' : 'Public'}{r.isArchived ? ' · Archived' : ''}</p>
                    </div>
                    <label className="inline-flex items-center gap-1 text-[10px] text-stone-500 shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={r.isTracked}
                        onChange={async (e) => {
                          await authFetch(`/api/integrations/github/repos/${r.id}/track`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isTracked: e.target.checked }),
                          });
                          load();
                        }}
                      />
                      Track
                    </label>
                  </div>
                  {r.description && <p className="text-xs text-stone-500 line-clamp-2">{r.description}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500 font-mono-num">
                    {r.language && <span>{r.language}</span>}
                    <span className="inline-flex items-center gap-0.5"><Star className="h-3 w-3" /> {r.starsCount}</span>
                    <span className="inline-flex items-center gap-0.5"><GitFork className="h-3 w-3" /> {r.forksCount}</span>
                    <span className="inline-flex items-center gap-0.5"><GitBranch className="h-3 w-3" /> {r.defaultBranch}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                  <span className="text-stone-500 font-mono-num">{r.openIssuesCount} issues · {r.openPrsCount} PRs</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRepoId(r.id)}
                      className="text-brand font-medium hover:underline"
                    >
                      Details
                    </button>
                    <a href={r.url} target="_blank" rel="noreferrer" className="text-stone-400 hover:text-brand">
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
            {filteredRepos.length === 0 && (
              <p className="text-xs text-stone-500 col-span-full py-6 text-center">No repositories match this filter. Click &ldquo;Refresh repos&rdquo; to load from GitHub.</p>
            )}
          </div>

          {timeline.length > 0 && (
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-semibold">Activity timeline (GitHub-confirmed)</h3>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {timeline.slice(0, 15).map((item) => (
                  <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-brand mr-2">{item.eventType.replace('_', ' ')}</span>
                      <span className="truncate">{item.title}</span>
                    </div>
                    <span className="font-mono-num text-[11px] text-stone-400 shrink-0">
                      {formatDate(item.occurredAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {selectedRepoId && (
        <RepoDetailDrawer
          repoId={selectedRepoId}
          onClose={() => setSelectedRepoId(null)}
          onSynced={load}
        />
      )}
    </div>
  );
};
