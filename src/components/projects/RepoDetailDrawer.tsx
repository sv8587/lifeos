import React, { useEffect, useState } from 'react';
import { Check, ExternalLink, GitCommit, GitPullRequest, Link2, RefreshCw, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';

interface RepoDetailsData {
  repository: {
    id: string;
    name: string;
    fullName: string;
    description: string;
    url: string;
    language: string;
    isPrivate: boolean;
    defaultBranch: string;
    openIssuesCount: number;
    openPrsCount: number;
    lastSyncedAt: string | null;
  };
  completedWork: {
    mergedPrs: Array<{ id: string; prNumber: number; title: string; author: string; url: string; mergedAt: string | null }>;
    closedIssues: Array<{ id: string; issueNumber: number; title: string; url: string }>;
    commits: Array<{ id: string; title: string; author: string; url: string; occurredAt: string }>;
    releases: Array<{ id: string; title: string; url: string; occurredAt: string }>;
  };
  pendingWork: {
    openIssues: Array<{ id: string; issueNumber: number; title: string; labels: string[]; url: string }>;
    openPrs: Array<{ id: string; prNumber: number; title: string; draft: boolean; author: string; url: string }>;
    linkedTasks: Array<{
      id: string;
      taskId: string;
      linkType: string;
      externalRef: string;
      externalTitle: string;
      externalState: string;
      suggestedStatus: string;
      suggestionConfirmed: boolean;
      provenance: string;
    }>;
  };
}

interface Props {
  repoId: string;
  onClose: () => void;
  onSynced: () => void;
}

export const RepoDetailDrawer: React.FC<Props> = ({ repoId, onClose, onSynced }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const tasks = useAppStore((s) => s.tasks);
  const hydrate = useAppStore((s) => s.hydrate);
  const [data, setData] = useState<RepoDetailsData | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [linkTaskId, setLinkTaskId] = useState('');
  const [linkType, setLinkType] = useState<'repo' | 'issue' | 'pr'>('issue');
  const [linkRef, setLinkRef] = useState('');

  const load = async () => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/details`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, [repoId]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await authFetch(`/api/integrations/github/repos/${repoId}/sync`, { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Sync failed');
      pushToast(`Synced ${body.itemsSynced} item(s).`, 'success');
      await load();
      onSynced();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleLinkTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTaskId) return;
    const t = tasks.find((tk) => tk.id === linkTaskId);
    const res = await authFetch('/api/integrations/github/task-links', {
      method: 'POST',
      body: JSON.stringify({
        taskId: linkTaskId,
        repoId,
        linkType,
        externalRef: linkRef.trim(),
        externalTitle: t?.title || '',
      }),
    });
    if (res.ok) {
      setLinkRef('');
      pushToast('Task linked to repository.', 'success');
      load();
    }
  };

  const handleConfirmSuggestion = async (linkId: string, accept: boolean) => {
    const res = await authFetch(`/api/integrations/github/task-links/${linkId}/confirm-suggestion`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
    if (res.ok) {
      pushToast(accept ? 'Task status updated.' : 'Suggestion dismissed.', 'success');
      load();
      hydrate();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
      <div className="w-full max-w-2xl bg-white dark:bg-stone-950 h-full overflow-y-auto border-l border-stone-200 dark:border-stone-800 p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">
              {data?.repository.fullName || 'Repository details'}
            </h2>
            {data?.repository.description && (
              <p className="text-xs text-stone-500 mt-1">{data.repository.description}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync now'}
            </button>
            {data?.repository.url && (
              <a
                href={data.repository.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-stone-200 dark:border-stone-700 p-1.5 text-stone-500 hover:text-brand"
                title="Open on GitHub"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!data ? (
          <p className="text-xs text-stone-500">Loading repository data...</p>
        ) : (
          <>
            {/* Provenance legend */}
            <div className="flex flex-wrap gap-2 text-[10px]">
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 px-2 py-0.5">GitHub-confirmed</span>
              <span className="rounded border border-stone-300 dark:border-stone-700 text-stone-500 px-2 py-0.5">LifeOS manual</span>
              <span className="rounded border border-amber-500/30 bg-amber-500/10 text-amber-500 px-2 py-0.5">Suggested update (requires confirmation)</span>
            </div>

            {/* Linked tasks & pending suggestions */}
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-brand" /> Linked LifeOS tasks
              </h3>
              <form onSubmit={handleLinkTask} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={linkTaskId}
                  onChange={(e) => setLinkTaskId(e.target.value)}
                  className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Select task to link...</option>
                  {tasks.filter((t) => t.status !== 'completed').map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
                <select value={linkType} onChange={(e) => setLinkType(e.target.value as 'repo' | 'issue' | 'pr')} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs">
                  <option value="repo">Repo</option>
                  <option value="issue">Issue (#)</option>
                  <option value="pr">PR (#)</option>
                </select>
                <div className="flex gap-1.5">
                  <input value={linkRef} onChange={(e) => setLinkRef(e.target.value)} placeholder="#12" className="w-16 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs" />
                  <button type="submit" disabled={!linkTaskId} className="flex-1 rounded-lg bg-brand px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-50">Link</button>
                </div>
              </form>
              {data.pendingWork.linkedTasks.length > 0 && (
                <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                  {data.pendingWork.linkedTasks.map((l) => (
                    <li key={l.id} className="py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{l.externalTitle || l.taskId} <span className="text-stone-400">({l.linkType} {l.externalRef})</span></span>
                        <span className="text-[10px] text-stone-400">{l.provenance === 'github_confirmed' ? 'GitHub-confirmed' : 'LifeOS manual'}</span>
                      </div>
                      {l.suggestedStatus && !l.suggestionConfirmed && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px]">
                          <span className="text-amber-500">Linked {l.linkType} {l.externalRef} is {l.externalState}. Mark task as {l.suggestedStatus}?</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button type="button" onClick={() => handleConfirmSuggestion(l.id, true)} className="inline-flex items-center gap-0.5 rounded bg-brand px-2 py-0.5 text-white">
                              <Check className="h-3 w-3" /> Confirm
                            </button>
                            <button type="button" onClick={() => handleConfirmSuggestion(l.id, false)} className="rounded border border-stone-400/40 px-2 py-0.5">Dismiss</button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Pending Work */}
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold">Pending work (GitHub-confirmed)</h3>
              <p className="text-xs text-stone-500">
                {data.pendingWork.openIssues.length} open issues · {data.pendingWork.openPrs.length} open pull requests
              </p>
              <div className="space-y-1.5 text-xs">
                {data.pendingWork.openIssues.map((i) => (
                  <a key={i.id} href={i.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 dark:border-stone-800 px-3 py-2 hover:bg-stone-50 dark:hover:bg-stone-800">
                    <span><span className="font-mono-num text-stone-400">#{i.issueNumber}</span> {i.title}</span>
                    <ExternalLink className="h-3 w-3 text-stone-400 shrink-0" />
                  </a>
                ))}
                {data.pendingWork.openPrs.map((p) => (
                  <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 dark:border-stone-800 px-3 py-2 hover:bg-stone-50 dark:hover:bg-stone-800">
                    <span className="flex items-center gap-1.5"><GitPullRequest className="h-3.5 w-3.5 text-emerald-500" /> #{p.prNumber} {p.title} {p.draft && <span className="text-[10px] text-stone-400">(draft)</span>}</span>
                    <ExternalLink className="h-3 w-3 text-stone-400 shrink-0" />
                  </a>
                ))}
                {data.pendingWork.openIssues.length === 0 && data.pendingWork.openPrs.length === 0 && (
                  <p className="text-xs text-stone-400">No open issues or PRs synced yet. Click &ldquo;Sync now&rdquo; to refresh.</p>
                )}
              </div>
            </div>

            {/* Completed Work */}
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold">Completed work (GitHub-confirmed)</h3>
              <div className="space-y-2 text-xs">
                {data.completedWork.mergedPrs.slice(0, 8).map((p) => (
                  <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 py-1 hover:text-brand">
                    <span className="flex items-center gap-1.5"><GitPullRequest className="h-3.5 w-3.5 text-purple-400" /> Merged PR #{p.prNumber}: {p.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ))}
                {data.completedWork.commits.slice(0, 12).map((c) => (
                  <a key={c.id} href={c.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 py-1 hover:text-brand">
                    <span className="flex items-center gap-1.5 truncate"><GitCommit className="h-3.5 w-3.5 text-stone-400 shrink-0" /> {c.title}</span>
                    <span className="font-mono-num text-[10px] text-stone-400 shrink-0">{new Date(c.occurredAt).toLocaleDateString()}</span>
                  </a>
                ))}
                {data.completedWork.mergedPrs.length === 0 && data.completedWork.commits.length === 0 && (
                  <p className="text-xs text-stone-400">No commits or merged PRs synced yet.</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
