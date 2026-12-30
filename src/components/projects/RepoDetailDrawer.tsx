import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  GitCommit,
  GitPullRequest,
  Link2,
  ListTodo,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import { SafeMarkdown } from './SafeMarkdown';

type TabId = 'overview' | 'commits' | 'pending' | 'completed' | 'roadmap';
type RoadmapStatus = 'planned' | 'in_progress' | 'blocked' | 'completed';

interface CommitItem {
  id: string;
  externalId: string;
  title: string;
  author: string;
  url: string;
  occurredAt: string;
  metadata?: { shortSha?: string; authorLogin?: string };
}

interface IssueItem {
  id: string;
  issueNumber: number;
  title: string;
  state: string;
  labels: string[];
  assignee: string;
  url: string;
  githubUpdatedAt: string | null;
}

interface PrItem {
  id: string;
  prNumber: number;
  title: string;
  state: string;
  draft: boolean;
  author: string;
  headRef: string;
  baseRef: string;
  url: string;
  mergedAt: string | null;
  githubUpdatedAt: string | null;
}

interface ReleaseItem {
  id: string;
  title: string;
  url: string;
  state: string;
  occurredAt: string;
}

interface MilestoneItem {
  id: string;
  title: string;
  description: string;
  dueDate: string | null;
  status: RoadmapStatus;
  totalTasks: number;
  completedTasks: number;
  blockedTasks: number;
  inProgressTasks: number;
  progressPercent: number | null;
}

interface RoadmapTask {
  id: string;
  milestoneId: string | null;
  title: string;
  description: string;
  status: RoadmapStatus;
  priority: 'low' | 'medium' | 'high';
  dueDate: string | null;
  linkedIssueNumber: number | null;
  linkedPrNumber: number | null;
  linkedExternalUrl: string;
  provenance: string;
  completedAt: string | null;
}

interface TaskLinkItem {
  id: string;
  taskId: string;
  linkType: string;
  externalRef: string;
  externalTitle: string;
  externalUrl: string;
  externalState: string;
  suggestedStatus: string;
  suggestionConfirmed: boolean;
  provenance: string;
}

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
  readme: {
    content: string | null;
    url: string;
    updatedAt: string | null;
  };
  counts: {
    commits: number;
    releases: number;
    openIssues: number;
    closedIssues: number;
    openPrs: number;
    mergedPrs: number;
    closedUnmergedPrs: number;
    roadmapTotal: number;
    roadmapPlanned: number;
    roadmapInProgress: number;
    roadmapBlocked: number;
    roadmapCompleted: number;
    milestones: number;
  };
  issueOptions: Array<{ issueNumber: number; title: string; state: string; url: string }>;
  prOptions: Array<{ prNumber: number; title: string; state: string; url: string }>;
  milestones: MilestoneItem[];
  roadmapTasks: RoadmapTask[];
  taskLinks: TaskLinkItem[];
}

interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface Props {
  repoId: string;
  onClose: () => void;
  onSynced: () => void;
}

const STATUS_LABELS: Record<RoadmapStatus, string> = {
  planned: 'Planned',
  in_progress: 'In progress',
  blocked: 'Blocked',
  completed: 'Completed',
};

const STATUS_STYLES: Record<RoadmapStatus, string> = {
  planned: 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 bg-stone-100/70 dark:bg-stone-800/60',
  in_progress: 'border-blue-500/30 text-blue-600 dark:text-blue-400 bg-blue-500/10',
  blocked: 'border-red-500/30 text-red-600 dark:text-red-400 bg-red-500/10',
  completed: 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
};

const PaginationBar: React.FC<{
  page: number;
  totalPages: number;
  total: number;
  onPage: (next: number) => void;
}> = ({ page, totalPages, total, onPage }) => {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between pt-2 border-t border-stone-100 dark:border-stone-800 text-[11px] text-stone-500">
      <span className="font-mono-num">
        {total} record{total === 1 ? '' : 's'} · Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="inline-flex items-center gap-0.5 rounded border border-stone-200 dark:border-stone-700 px-2 py-1 disabled:opacity-40 hover:bg-stone-100 dark:hover:bg-stone-800"
        >
          <ChevronLeft className="h-3 w-3" /> Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          className="inline-flex items-center gap-0.5 rounded border border-stone-200 dark:border-stone-700 px-2 py-1 disabled:opacity-40 hover:bg-stone-100 dark:hover:bg-stone-800"
        >
          Next <ChevronRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};

export const RepoDetailDrawer: React.FC<Props> = ({ repoId, onClose, onSynced }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const globalTasks = useAppStore((s) => s.tasks);
  const hydrate = useAppStore((s) => s.hydrate);

  const [tab, setTab] = useState<TabId>('overview');
  const [data, setData] = useState<RepoDetailsData | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [refreshingReadme, setRefreshingReadme] = useState(false);

  // Paginated GitHub lists
  const [commitsPage, setCommitsPage] = useState<Paginated<CommitItem>>({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [openIssuesPage, setOpenIssuesPage] = useState<Paginated<IssueItem>>({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [closedIssuesPage, setClosedIssuesPage] = useState<Paginated<IssueItem>>({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [openPrsPage, setOpenPrsPage] = useState<Paginated<PrItem>>({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [mergedPrsPage, setMergedPrsPage] = useState<Paginated<PrItem>>({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [releasesPage, setReleasesPage] = useState<Paginated<ReleaseItem>>({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });

  // Roadmap form state
  const [roadmapFilter, setRoadmapFilter] = useState<'all' | RoadmapStatus>('all');
  const [msTitle, setMsTitle] = useState('');
  const [msDue, setMsDue] = useState('');
  const [msDesc, setMsDesc] = useState('');

  const [tTitle, setTTitle] = useState('');
  const [tStatus, setTStatus] = useState<RoadmapStatus>('planned');
  const [tPriority, setTPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [tDue, setTDue] = useState('');
  const [tMilestoneId, setTMilestoneId] = useState('');
  const [tIssueNum, setTIssueNum] = useState('');
  const [tPrNum, setTPrNum] = useState('');

  // Existing global task link state
  const [linkTaskId, setLinkTaskId] = useState('');
  const [linkType, setLinkType] = useState<'repo' | 'issue' | 'pr'>('issue');
  const [linkRef, setLinkRef] = useState('');

  const fetchDetails = async () => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/details`);
    if (res.ok) setData(await res.json());
  };

  const fetchCommits = async (page = 1) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/commits?page=${page}&pageSize=10`);
    if (res.ok) setCommitsPage(await res.json());
  };

  const fetchIssues = async (state: 'open' | 'closed', page = 1) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/issues?state=${state}&page=${page}&pageSize=10`);
    if (!res.ok) return;
    const body = await res.json();
    if (state === 'open') setOpenIssuesPage(body);
    else setClosedIssuesPage(body);
  };

  const fetchPulls = async (state: 'open' | 'merged', page = 1) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/pulls?state=${state}&page=${page}&pageSize=10`);
    if (!res.ok) return;
    const body = await res.json();
    if (state === 'open') setOpenPrsPage(body);
    else setMergedPrsPage(body);
  };

  const fetchReleases = async (page = 1) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/releases?page=${page}&pageSize=10`);
    if (res.ok) setReleasesPage(await res.json());
  };

  const refreshAll = async () => {
    await Promise.all([
      fetchDetails(),
      fetchCommits(1),
      fetchIssues('open', 1),
      fetchIssues('closed', 1),
      fetchPulls('open', 1),
      fetchPulls('merged', 1),
      fetchReleases(1),
    ]);
  };

  useEffect(() => {
    refreshAll();
  }, [repoId]);

  const handleSync = async (full = false) => {
    setSyncing(true);
    try {
      const res = await authFetch(`/api/integrations/github/repos/${repoId}/sync${full ? '?full=true' : ''}`, { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Sync failed');
      pushToast(`Synced ${body.itemsSynced} item(s).`, 'success');
      await refreshAll();
      onSynced();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleRefreshReadme = async () => {
    setRefreshingReadme(true);
    try {
      const res = await authFetch(`/api/integrations/github/repos/${repoId}/readme?refresh=true`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not fetch README');
      setData((prev) => (prev ? { ...prev, readme: { content: body.content, url: body.url, updatedAt: body.updatedAt } } : prev));
      pushToast(body.content ? 'README refreshed from GitHub.' : 'No README found in this repository.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to refresh README', 'error');
    } finally {
      setRefreshingReadme(false);
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/milestones`, {
      method: 'POST',
      body: JSON.stringify({ title: msTitle.trim(), dueDate: msDue || null, description: msDesc.trim() }),
    });
    if (res.ok) {
      setMsTitle('');
      setMsDue('');
      setMsDesc('');
      pushToast('Milestone created.', 'success');
      fetchDetails();
    }
  };

  const handleUpdateMilestoneStatus = async (id: string, status: RoadmapStatus) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/milestones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) fetchDetails();
  };

  const handleDeleteMilestone = async (id: string) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/milestones/${id}`, { method: 'DELETE' });
    if (res.ok) {
      pushToast('Milestone removed.', 'info');
      fetchDetails();
    }
  };

  const handleCreateRoadmapTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/tasks`, {
      method: 'POST',
      body: JSON.stringify({
        title: tTitle.trim(),
        status: tStatus,
        priority: tPriority,
        dueDate: tDue || null,
        milestoneId: tMilestoneId || null,
        linkedIssueNumber: tIssueNum ? Number(tIssueNum) : null,
        linkedPrNumber: tPrNum ? Number(tPrNum) : null,
      }),
    });
    if (res.ok) {
      setTTitle('');
      setTDue('');
      setTIssueNum('');
      setTPrNum('');
      pushToast('Roadmap task added.', 'success');
      fetchDetails();
    }
  };

  const handleUpdateTaskStatus = async (id: string, status: RoadmapStatus) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) fetchDetails();
  };

  const handleDeleteRoadmapTask = async (id: string) => {
    const res = await authFetch(`/api/integrations/github/repos/${repoId}/tasks/${id}`, { method: 'DELETE' });
    if (res.ok) {
      pushToast('Task deleted.', 'info');
      fetchDetails();
    }
  };

  const handleLinkGlobalTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTaskId) return;
    const t = globalTasks.find((tk) => tk.id === linkTaskId);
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
      pushToast('LifeOS task linked to repository.', 'success');
      fetchDetails();
    }
  };

  const handleConfirmSuggestion = async (linkId: string, accept: boolean) => {
    const res = await authFetch(`/api/integrations/github/task-links/${linkId}/confirm-suggestion`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
    if (res.ok) {
      pushToast(accept ? 'Task status updated.' : 'Suggestion dismissed.', 'success');
      fetchDetails();
      hydrate();
    }
  };

  const visibleRoadmapTasks = (data?.roadmapTasks || []).filter(
    (t) => roadmapFilter === 'all' || t.status === roadmapFilter,
  );
  const manualPendingTasks = (data?.roadmapTasks || []).filter((t) => t.status !== 'completed');
  const syncedBefore = Boolean(data?.repository.lastSyncedAt);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
      <div className="w-full max-w-4xl bg-white dark:bg-stone-950 h-full overflow-y-auto border-l border-stone-200 dark:border-stone-800 p-6 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50 truncate">
              {data?.repository.fullName || 'Repository details'}
            </h2>
            {data?.repository.description && (
              <p className="text-xs text-stone-500 mt-1">{data.repository.description}</p>
            )}
            {data?.repository.lastSyncedAt && (
              <p className="text-[11px] text-stone-400 mt-1 font-mono-num">
                Last synced: {new Date(data.repository.lastSyncedAt).toLocaleString()} · branch: {data.repository.defaultBranch}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSync(false)}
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
                rel="noopener noreferrer"
                className="rounded-lg border border-stone-200 dark:border-stone-700 p-1.5 text-stone-500 hover:text-brand"
                title="Open repository on GitHub"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Provenance Legend */}
        <div className="flex flex-wrap gap-2 text-[10px]">
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5">
            GitHub-confirmed activity
          </span>
          <span className="rounded border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400 px-2 py-0.5">
            LifeOS manual tracking
          </span>
          <span className="rounded border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5">
            Suggested update (requires confirmation)
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
          {([
            ['overview', 'Overview'],
            ['commits', `Recent commits${data ? ` (${data.counts.commits})` : ''}`],
            ['pending', `Pending work${data ? ` (${data.counts.openIssues + data.counts.openPrs})` : ''}`],
            ['completed', `Completed work${data ? ` (${data.counts.mergedPrs})` : ''}`],
            ['roadmap', `Tasks & Roadmap${data ? ` (${data.counts.roadmapTotal})` : ''}`],
          ] as Array<[TabId, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                tab === id
                  ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {!data ? (
          <p className="text-xs text-stone-500 py-8">Loading repository data...</p>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {tab === 'overview' && (
              <div className="space-y-4">
                {/* Honest Summary Metrics — Commits kept separate from completed PRs/tasks */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button type="button" onClick={() => setTab('commits')} className="text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 hover:border-brand/50 transition-colors">
                    <p className="text-[11px] text-stone-500">Commits recorded</p>
                    <p className="text-xl font-semibold font-mono-num mt-0.5">{data.counts.commits}</p>
                    <p className="text-[10px] text-stone-400 mt-0.5">History only</p>
                  </button>
                  <button type="button" onClick={() => setTab('pending')} className="text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 hover:border-brand/50 transition-colors">
                    <p className="text-[11px] text-stone-500">Open issues / PRs</p>
                    <p className="text-xl font-semibold font-mono-num mt-0.5">{data.counts.openIssues} / {data.counts.openPrs}</p>
                    <p className="text-[10px] text-emerald-500 mt-0.5">GitHub-confirmed</p>
                  </button>
                  <button type="button" onClick={() => setTab('completed')} className="text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 hover:border-brand/50 transition-colors">
                    <p className="text-[11px] text-stone-500">Merged PRs</p>
                    <p className="text-xl font-semibold font-mono-num mt-0.5">{data.counts.mergedPrs}</p>
                    <p className="text-[10px] text-emerald-500 mt-0.5">GitHub-confirmed</p>
                  </button>
                  <button type="button" onClick={() => setTab('roadmap')} className="text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 hover:border-brand/50 transition-colors">
                    <p className="text-[11px] text-stone-500">Manual tasks done</p>
                    <p className="text-xl font-semibold font-mono-num mt-0.5">
                      {data.counts.roadmapTotal > 0 ? `${data.counts.roadmapCompleted}/${data.counts.roadmapTotal}` : '0'}
                    </p>
                    <p className="text-[10px] text-stone-400 mt-0.5">LifeOS manual</p>
                  </button>
                </div>

                {/* Repository README */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100 dark:border-stone-800">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4 text-brand" /> README
                    </h3>
                    <div className="flex items-center gap-2">
                      {data.readme.updatedAt && (
                        <span className="text-[10px] text-stone-400 font-mono-num">
                          Cached {new Date(data.readme.updatedAt).toLocaleDateString()}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleRefreshReadme}
                        disabled={refreshingReadme}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3 w-3 ${refreshingReadme ? 'animate-spin' : ''}`} />
                        {refreshingReadme ? 'Loading...' : 'Refresh README'}
                      </button>
                      {data.readme.url && data.readme.content && (
                        <a
                          href={data.readme.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline"
                        >
                          View on GitHub <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  {data.readme.content ? (
                    <SafeMarkdown content={data.readme.content} />
                  ) : (
                    <p className="text-xs text-stone-400 py-4 text-center">
                      {data.readme.updatedAt
                        ? 'No README file found in this repository on GitHub.'
                        : 'README has not been fetched yet. Click “Refresh README” or “Sync now”.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* RECENT COMMITS TAB */}
            {tab === 'commits' && (
              <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <GitCommit className="h-4 w-4 text-brand" /> Recent Commits
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Actual GitHub commit history. Individual commits are not counted as completed features or project progress.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSync(true)}
                    disabled={syncing}
                    className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
                  >
                    Refresh history
                  </button>
                </div>

                {commitsPage.items.length === 0 ? (
                  <p className="text-xs text-stone-400 py-6 text-center">
                    {syncedBefore
                      ? 'No commits returned for this repository yet.'
                      : 'Click “Sync now” to fetch commit history from GitHub.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                    {commitsPage.items.map((c) => {
                      const shortSha = c.metadata?.shortSha || c.externalId.slice(0, 7);
                      return (
                        <li key={c.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <a
                              href={c.url || data.repository.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-stone-900 dark:text-stone-100 hover:text-brand break-words"
                            >
                              {c.title}
                            </a>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                              <span>{c.author || c.metadata?.authorLogin || 'Unknown author'}</span>
                              <span>·</span>
                              <span className="font-mono-num">{new Date(c.occurredAt).toLocaleString()}</span>
                            </div>
                          </div>
                          <a
                            href={c.url || data.repository.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-0.5 font-mono text-[11px] text-stone-600 dark:text-stone-300 hover:text-brand hover:border-brand/40 shrink-0"
                            title="View commit on GitHub"
                          >
                            {shortSha}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <PaginationBar
                  page={commitsPage.page}
                  totalPages={commitsPage.totalPages}
                  total={commitsPage.total}
                  onPage={(p) => fetchCommits(p)}
                />
              </div>
            )}

            {/* PENDING WORK TAB */}
            {tab === 'pending' && (
              <div className="space-y-4">
                {/* GitHub Open Issues */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 text-emerald-500" /> Open Issues
                    </h3>
                    <span className="text-[10px] text-emerald-500 border border-emerald-500/30 bg-emerald-500/10 rounded px-2 py-0.5">
                      GitHub-confirmed
                    </span>
                  </div>
                  {openIssuesPage.items.length === 0 ? (
                    <p className="text-xs text-stone-400 py-3">
                      {syncedBefore
                        ? 'No open issues in this repository on GitHub.'
                        : 'Issues have not been synced yet. Click “Sync now”.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {openIssuesPage.items.map((i) => (
                        <a
                          key={i.id}
                          href={i.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start justify-between gap-2 rounded-lg border border-stone-100 dark:border-stone-800 px-3 py-2 hover:bg-stone-50 dark:hover:bg-stone-800/70"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="font-medium text-stone-900 dark:text-stone-100">
                              <span className="font-mono-num text-stone-400 mr-1.5">#{i.issueNumber}</span>
                              {i.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-stone-500">
                              {i.assignee && <span>Assignee: {i.assignee}</span>}
                              {i.labels?.slice(0, 4).map((lb) => (
                                <span key={lb} className="rounded bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5">{lb}</span>
                              ))}
                              {i.githubUpdatedAt && (
                                <span className="font-mono-num">Updated {new Date(i.githubUpdatedAt).toLocaleDateString()}</span>
                              )}
                            </div>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 text-stone-400 shrink-0 mt-0.5" />
                        </a>
                      ))}
                    </div>
                  )}
                  <PaginationBar
                    page={openIssuesPage.page}
                    totalPages={openIssuesPage.totalPages}
                    total={openIssuesPage.total}
                    onPage={(p) => fetchIssues('open', p)}
                  />
                </div>

                {/* GitHub Open Pull Requests */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <GitPullRequest className="h-4 w-4 text-emerald-500" /> Open Pull Requests
                    </h3>
                    <span className="text-[10px] text-emerald-500 border border-emerald-500/30 bg-emerald-500/10 rounded px-2 py-0.5">
                      GitHub-confirmed
                    </span>
                  </div>
                  {openPrsPage.items.length === 0 ? (
                    <p className="text-xs text-stone-400 py-3">
                      {syncedBefore
                        ? 'No open pull requests in this repository on GitHub.'
                        : 'Pull requests have not been synced yet. Click “Sync now”.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {openPrsPage.items.map((p) => (
                        <a
                          key={p.id}
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start justify-between gap-2 rounded-lg border border-stone-100 dark:border-stone-800 px-3 py-2 hover:bg-stone-50 dark:hover:bg-stone-800/70"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-medium text-stone-900 dark:text-stone-100">
                              <span className="font-mono-num text-stone-400 mr-1.5">#{p.prNumber}</span>
                              {p.title}
                              {p.draft && <span className="ml-1.5 text-[10px] text-stone-400">(draft)</span>}
                            </p>
                            <p className="text-[10px] text-stone-500">
                              {p.author} · {p.headRef} → {p.baseRef}
                              {p.githubUpdatedAt ? ` · Updated ${new Date(p.githubUpdatedAt).toLocaleDateString()}` : ''}
                            </p>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 text-stone-400 shrink-0 mt-0.5" />
                        </a>
                      ))}
                    </div>
                  )}
                  <PaginationBar
                    page={openPrsPage.page}
                    totalPages={openPrsPage.totalPages}
                    total={openPrsPage.total}
                    onPage={(p) => fetchPulls('open', p)}
                  />
                </div>

                {/* Manual LifeOS Pending Tasks (strictly separate from GitHub) */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <ListTodo className="h-4 w-4 text-brand" /> Manual LifeOS tasks (not completed)
                    </h3>
                    <span className="text-[10px] text-stone-500 border border-stone-300 dark:border-stone-700 rounded px-2 py-0.5">
                      LifeOS manual
                    </span>
                  </div>
                  {manualPendingTasks.length === 0 ? (
                    <p className="text-xs text-stone-400">
                      No open manual tasks. Manage roadmap items in the <button type="button" onClick={() => setTab('roadmap')} className="text-brand underline">Tasks &amp; Roadmap</button> tab.
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                      {manualPendingTasks.slice(0, 8).map((t) => (
                        <li key={t.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{t.title}</p>
                            {t.dueDate && <p className="text-[10px] text-stone-400 font-mono-num">Due {t.dueDate}</p>}
                          </div>
                          <span className={`text-[10px] rounded border px-2 py-0.5 shrink-0 ${STATUS_STYLES[t.status]}`}>
                            {STATUS_LABELS[t.status]}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* COMPLETED WORK TAB (No commits here!) */}
            {tab === 'completed' && (
              <div className="space-y-4">
                <p className="text-[11px] text-stone-500">
                  Shows GitHub-confirmed merged pull requests, releases, and closed issues. Commits live under <button type="button" onClick={() => setTab('commits')} className="text-brand underline">Recent commits</button> and are never automatically marked as completed features.
                </p>

                {/* Merged Pull Requests */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <GitPullRequest className="h-4 w-4 text-purple-400" /> Merged Pull Requests
                    </h3>
                    <span className="text-[10px] text-emerald-500 border border-emerald-500/30 bg-emerald-500/10 rounded px-2 py-0.5">
                      GitHub-confirmed
                    </span>
                  </div>
                  {mergedPrsPage.items.length === 0 ? (
                    <p className="text-xs text-stone-400 py-3">
                      {syncedBefore
                        ? 'No merged pull requests recorded for this repository on GitHub.'
                        : 'Pull requests have not been synced yet. Click “Sync now”.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                      {mergedPrsPage.items.map((p) => (
                        <li key={p.id} className="py-2 flex items-start justify-between gap-3">
                          <a href={p.url} target="_blank" rel="noopener noreferrer" className="min-w-0 hover:text-brand">
                            <p className="font-medium">
                              <span className="font-mono-num text-purple-400 mr-1.5">PR #{p.prNumber}</span>
                              {p.title}
                            </p>
                            <p className="text-[10px] text-stone-500 mt-0.5">
                              {p.author}
                              {p.mergedAt ? ` · Merged ${new Date(p.mergedAt).toLocaleString()}` : ''}
                            </p>
                          </a>
                          <ExternalLink className="h-3.5 w-3.5 text-stone-400 shrink-0 mt-0.5" />
                        </li>
                      ))}
                    </ul>
                  )}
                  <PaginationBar
                    page={mergedPrsPage.page}
                    totalPages={mergedPrsPage.totalPages}
                    total={mergedPrsPage.total}
                    onPage={(p) => fetchPulls('merged', p)}
                  />
                </div>

                {/* Releases */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <Tag className="h-4 w-4 text-brand" /> Releases
                  </h3>
                  {releasesPage.items.length === 0 ? (
                    <p className="text-xs text-stone-400 py-2">
                      {syncedBefore ? 'No published releases on GitHub.' : 'Releases not synced yet.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                      {releasesPage.items.map((r) => (
                        <li key={r.id} className="py-2 flex items-center justify-between gap-2">
                          <a href={r.url || data.repository.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-brand flex items-center gap-1.5">
                            {r.title}
                            <ExternalLink className="h-3 w-3 text-stone-400" />
                          </a>
                          <span className="font-mono-num text-[10px] text-stone-400">{new Date(r.occurredAt).toLocaleDateString()}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <PaginationBar
                    page={releasesPage.page}
                    totalPages={releasesPage.totalPages}
                    total={releasesPage.total}
                    onPage={(p) => fetchReleases(p)}
                  />
                </div>

                {/* Closed Issues (distinct from merged PRs) */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <h3 className="text-sm font-semibold">Closed Issues</h3>
                  {closedIssuesPage.items.length === 0 ? (
                    <p className="text-xs text-stone-400 py-2">
                      {syncedBefore ? 'No closed issues in this repository on GitHub.' : 'Issues not synced yet.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                      {closedIssuesPage.items.map((i) => (
                        <li key={i.id} className="py-2 flex items-center justify-between gap-2">
                          <a href={i.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand truncate">
                            <span className="font-mono-num text-stone-400 mr-1.5">#{i.issueNumber}</span>
                            {i.title}
                          </a>
                          <ExternalLink className="h-3 w-3 text-stone-400 shrink-0" />
                        </li>
                      ))}
                    </ul>
                  )}
                  <PaginationBar
                    page={closedIssuesPage.page}
                    totalPages={closedIssuesPage.totalPages}
                    total={closedIssuesPage.total}
                    onPage={(p) => fetchIssues('closed', p)}
                  />
                </div>
              </div>
            )}

            {/* TASKS & ROADMAP TAB */}
            {tab === 'roadmap' && (
              <div className="space-y-4">
                {/* Milestones */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <Flag className="h-4 w-4 text-brand" /> Milestones
                    </h3>
                    <span className="text-[10px] text-stone-500 border border-stone-300 dark:border-stone-700 rounded px-2 py-0.5">
                      Progress from linked tasks
                    </span>
                  </div>
                  <form onSubmit={handleCreateMilestone} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                    <input
                      required
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      placeholder="Milestone title (e.g. v1.0 launch)"
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={msDesc}
                      onChange={(e) => setMsDesc(e.target.value)}
                      placeholder="Short goal / notes"
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="date"
                      value={msDue}
                      onChange={(e) => setMsDue(e.target.value)}
                      className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2 py-1.5 text-xs font-mono-num"
                    />
                    <button type="submit" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white">
                      Add
                    </button>
                  </form>

                  {data.milestones.length === 0 ? (
                    <p className="text-xs text-stone-400">No milestones yet. Add one to group roadmap tasks around a deadline.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.milestones.map((m) => (
                        <div key={m.id} className="rounded-lg border border-stone-100 dark:border-stone-800 p-3 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">{m.title}</p>
                              {m.description && <p className="text-[11px] text-stone-500 mt-0.5">{m.description}</p>}
                              <p className="text-[10px] text-stone-400 mt-0.5 font-mono-num">
                                {m.dueDate ? `Due ${m.dueDate}` : 'No deadline'} ·{' '}
                                {m.totalTasks > 0
                                  ? `${m.completedTasks}/${m.totalTasks} tasks completed (${m.progressPercent}%)`
                                  : 'No tasks linked yet'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <select
                                value={m.status}
                                onChange={(e) => handleUpdateMilestoneStatus(m.id, e.target.value as RoadmapStatus)}
                                className={`rounded border px-1.5 py-0.5 text-[10px] ${STATUS_STYLES[m.status]}`}
                              >
                                <option value="planned">Planned</option>
                                <option value="in_progress">In progress</option>
                                <option value="blocked">Blocked</option>
                                <option value="completed">Completed</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleDeleteMilestone(m.id)}
                                className="text-stone-400 hover:text-red-500 p-1"
                                title="Delete milestone"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          {m.totalTasks > 0 && (
                            <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                              <div
                                className="h-full bg-brand transition-all"
                                style={{ width: `${m.progressPercent ?? 0}%` }}
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Manual Tasks & Roadmap */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <ListTodo className="h-4 w-4 text-brand" /> Manual Tasks &amp; Roadmap
                    </h3>
                    <span className="text-[10px] text-stone-500 border border-stone-300 dark:border-stone-700 rounded px-2 py-0.5">
                      LifeOS manual
                    </span>
                  </div>

                  <form onSubmit={handleCreateRoadmapTask} className="space-y-2 rounded-lg border border-stone-100 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/40 p-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        required
                        value={tTitle}
                        onChange={(e) => setTTitle(e.target.value)}
                        placeholder="Add planned or in-progress work..."
                        className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 text-xs"
                      />
                      <select value={tStatus} onChange={(e) => setTStatus(e.target.value as RoadmapStatus)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1.5 text-xs">
                        <option value="planned">Planned</option>
                        <option value="in_progress">In progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="completed">Completed</option>
                      </select>
                      <select value={tPriority} onChange={(e) => setTPriority(e.target.value as 'low' | 'medium' | 'high')} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1.5 text-xs">
                        <option value="low">Low priority</option>
                        <option value="medium">Medium priority</option>
                        <option value="high">High priority</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <select value={tMilestoneId} onChange={(e) => setTMilestoneId(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1.5 text-xs">
                        <option value="">No milestone</option>
                        {data.milestones.map((m) => (
                          <option key={m.id} value={m.id}>{m.title}</option>
                        ))}
                      </select>
                      <select value={tIssueNum} onChange={(e) => setTIssueNum(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1.5 text-xs">
                        <option value="">Link issue (optional)</option>
                        {data.issueOptions.map((i) => (
                          <option key={i.issueNumber} value={i.issueNumber}>#{i.issueNumber} {i.title.slice(0, 40)}</option>
                        ))}
                      </select>
                      <select value={tPrNum} onChange={(e) => setTPrNum(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1.5 text-xs">
                        <option value="">Link PR (optional)</option>
                        {data.prOptions.map((p) => (
                          <option key={p.prNumber} value={p.prNumber}>PR #{p.prNumber} {p.title.slice(0, 40)}</option>
                        ))}
                      </select>
                      <input type="date" value={tDue} onChange={(e) => setTDue(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 py-1.5 text-xs font-mono-num" />
                      <button type="submit" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white">Add task</button>
                    </div>
                  </form>

                  {/* Status filter */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {([
                      ['all', `All (${data.counts.roadmapTotal})`],
                      ['planned', `Planned (${data.counts.roadmapPlanned})`],
                      ['in_progress', `In progress (${data.counts.roadmapInProgress})`],
                      ['blocked', `Blocked (${data.counts.roadmapBlocked})`],
                      ['completed', `Completed (${data.counts.roadmapCompleted})`],
                    ] as Array<['all' | RoadmapStatus, string]>).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setRoadmapFilter(id)}
                        className={`rounded-md border px-2 py-1 ${
                          roadmapFilter === id
                            ? 'border-brand bg-brand text-white'
                            : 'border-stone-200 dark:border-stone-700 text-stone-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {visibleRoadmapTasks.length === 0 ? (
                    <p className="text-xs text-stone-400 py-3">
                      {roadmapFilter === 'all'
                        ? 'No manual tasks created for this repository yet.'
                        : `No tasks in “${STATUS_LABELS[roadmapFilter]}”.`}
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                      {visibleRoadmapTasks.map((t) => {
                        const ms = data.milestones.find((m) => m.id === t.milestoneId);
                        return (
                          <li key={t.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <p className={`font-medium ${t.status === 'completed' ? 'line-through text-stone-400' : 'text-stone-900 dark:text-stone-100'}`}>
                                {t.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
                                <span className="capitalize">{t.priority} priority</span>
                                {ms && <span>· Milestone: {ms.title}</span>}
                                {t.dueDate && <span className="font-mono-num">· Due {t.dueDate}</span>}
                                {t.linkedIssueNumber && (
                                  <a
                                    href={t.linkedExternalUrl || `${data.repository.url}/issues/${t.linkedIssueNumber}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 text-brand hover:underline"
                                  >
                                    Issue #{t.linkedIssueNumber} <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                )}
                                {t.linkedPrNumber && (
                                  <a
                                    href={t.linkedExternalUrl || `${data.repository.url}/pull/${t.linkedPrNumber}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 text-brand hover:underline"
                                  >
                                    PR #{t.linkedPrNumber} <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <select
                                value={t.status}
                                onChange={(e) => handleUpdateTaskStatus(t.id, e.target.value as RoadmapStatus)}
                                className={`rounded border px-2 py-0.5 text-[10px] ${STATUS_STYLES[t.status]}`}
                              >
                                <option value="planned">Planned</option>
                                <option value="in_progress">In progress</option>
                                <option value="blocked">Blocked</option>
                                <option value="completed">Completed</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleDeleteRoadmapTask(t.id)}
                                className="text-stone-400 hover:text-red-500 p-1"
                                title="Delete task"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Existing Global LifeOS Task Links (with confirmation-gated GitHub status suggestions) */}
                <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-brand" /> Linked global LifeOS tasks
                  </h3>
                  <form onSubmit={handleLinkGlobalTask} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={linkTaskId}
                      onChange={(e) => setLinkTaskId(e.target.value)}
                      className="sm:col-span-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Select LifeOS task to link...</option>
                      {globalTasks.filter((t) => t.status !== 'completed').map((t) => (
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
                  {data.taskLinks.length > 0 && (
                    <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                      {data.taskLinks.map((l) => (
                        <li key={l.id} className="py-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium flex items-center gap-1.5 flex-wrap">
                              {l.externalTitle || l.taskId}
                              {l.externalUrl ? (
                                <a href={l.externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-brand hover:underline text-[11px]">
                                  ({l.linkType} {l.externalRef}) <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              ) : (
                                <span className="text-stone-400">({l.linkType} {l.externalRef})</span>
                              )}
                            </span>
                            <span className="text-[10px] text-stone-400">
                              {l.provenance === 'github_confirmed' ? 'GitHub-confirmed' : 'LifeOS manual'}
                            </span>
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
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
