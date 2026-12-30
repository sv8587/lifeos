import React, { useState } from 'react';
import { ExternalLink, Info, RefreshCw, Unlink, Upload } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import { formatDate } from '../../lib/dateTimeFormat';
import { useAppStore } from '../../store/useAppStore';

export interface DuolingoIntegration {
  id: string;
  accountUsername: string;
  profileUrl: string;
  status: string;
  metadata?: {
    learningLanguage?: string;
    streakDays?: number | null;
    totalXp?: number | null;
    dataSource?: string;
    notice?: string;
  };
  lastSyncedAt: string | null;
  lastSyncStatus: string;
}

interface Props {
  trackId: string;
  duolingo: DuolingoIntegration | null;
  lastActivityDate: string | null;
  onUpdated: () => void;
}

export const DuolingoCard: React.FC<Props> = ({ trackId, duolingo, lastActivityDate, onUpdated }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [editing, setEditing] = useState(!duolingo);
  const [usernameOrUrl, setUsernameOrUrl] = useState(duolingo?.profileUrl || duolingo?.accountUsername || '');
  const [manualStreak, setManualStreak] = useState(
    duolingo?.metadata?.streakDays !== undefined && duolingo?.metadata?.streakDays !== null
      ? String(duolingo.metadata.streakDays)
      : '',
  );
  const [manualXp, setManualXp] = useState(
    duolingo?.metadata?.totalXp !== undefined && duolingo?.metadata?.totalXp !== null
      ? String(duolingo.metadata.totalXp)
      : '',
  );
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/languages/french/duolingo/connect', {
        method: 'POST',
        body: JSON.stringify({
          usernameOrUrl: usernameOrUrl.trim(),
          streakDays: manualStreak === '' ? undefined : Number(manualStreak),
          totalXp: manualXp === '' ? undefined : Number(manualXp),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not link profile');
      pushToast('Duolingo profile linked (manual & export tracking active).', 'success');
      setEditing(false);
      onUpdated();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to connect Duolingo', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const format = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
      const res = await authFetch('/api/languages/french/duolingo/import', {
        method: 'POST',
        body: JSON.stringify({ trackId, format, content: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      pushToast(`Imported ${data.importedCount} Duolingo record(s).`, 'success');
      onUpdated();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not import export file', 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleDisconnect = async () => {
    const res = await authFetch('/api/languages/french/duolingo', { method: 'DELETE' });
    if (res.ok) {
      setUsernameOrUrl('');
      setManualStreak('');
      setManualXp('');
      setEditing(true);
      pushToast('Duolingo profile removed.', 'info');
      onUpdated();
    }
  };

  return (
    <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Duolingo — French</h3>
          <p className="text-xs text-stone-500 mt-0.5">
            {duolingo
              ? `Linked profile: @${duolingo.accountUsername} · Learning French`
              : 'Link your public Duolingo profile and track lessons honestly alongside LifeOS practice.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {duolingo?.profileUrl && (
            <a
              href={duolingo.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs font-medium hover:bg-stone-50 dark:hover:bg-stone-800"
            >
              Open Duolingo <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {duolingo && !editing && (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <RefreshCw className="h-3 w-3" /> Update
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs text-stone-500 hover:text-red-500"
                title="Disconnect Duolingo"
              >
                <Unlink className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-3 text-[11px] text-stone-600 dark:text-stone-400">
        <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-brand" />
        <p>
          Duolingo does not provide an official public third-party API or OAuth. LifeOS never asks for your password or scrapes private pages — enter your public profile URL, log lessons directly, or import a JSON/CSV account export.
        </p>
      </div>

      {duolingo && !editing && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Duolingo streak</p>
            <p className="font-mono-num text-base font-semibold mt-0.5">
              {duolingo.metadata?.streakDays !== undefined && duolingo.metadata?.streakDays !== null
                ? `${duolingo.metadata.streakDays}d`
                : 'Not set'}
            </p>
            <p className="text-[10px] text-stone-400">Source: {duolingo.metadata?.dataSource || 'manual'}</p>
          </div>
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Total XP</p>
            <p className="font-mono-num text-base font-semibold mt-0.5">
              {duolingo.metadata?.totalXp !== undefined && duolingo.metadata?.totalXp !== null
                ? duolingo.metadata.totalXp.toLocaleString()
                : 'Not set'}
            </p>
            <p className="text-[10px] text-stone-400">Source: {duolingo.metadata?.dataSource || 'manual'}</p>
          </div>
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Last activity</p>
            <p className="font-mono-num text-sm font-semibold mt-0.5">{lastActivityDate ? formatDate(lastActivityDate) : '—'}</p>
          </div>
          <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3">
            <p className="text-[11px] text-stone-500">Last updated</p>
            <p className="font-mono-num text-xs font-medium mt-0.5">
              {duolingo.lastSyncedAt ? formatDate(duolingo.lastSyncedAt) : '—'}
            </p>
          </div>
        </div>
      )}

      {editing && (
        <form onSubmit={handleConnect} className="space-y-2.5">
          <input
            required
            value={usernameOrUrl}
            onChange={(e) => setUsernameOrUrl(e.target.value)}
            placeholder="Duolingo username or https://www.duolingo.com/profile/username"
            className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              value={manualStreak}
              onChange={(e) => setManualStreak(e.target.value)}
              placeholder="Current streak (optional)"
              className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
            />
            <input
              type="number"
              min="0"
              value={manualXp}
              onChange={(e) => setManualXp(e.target.value)}
              placeholder="Total XP (optional)"
              className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs font-mono-num"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : duolingo ? 'Save profile' : 'Connect Duolingo'}
            </button>
            {duolingo && (
              <button type="button" onClick={() => setEditing(false)} className="text-xs text-stone-500 hover:underline">
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
        <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs hover:bg-stone-50 dark:hover:bg-stone-800">
          <Upload className="h-3.5 w-3.5" />
          <span>{importing ? 'Importing...' : 'Import JSON / CSV export'}</span>
          <input type="file" accept=".json,.csv,application/json,text/csv" onChange={handleFileImport} className="hidden" disabled={importing} />
        </label>
        <a
          href="https://www.duolingo.com/learn"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-brand hover:underline inline-flex items-center gap-1"
        >
          Launch Duolingo web <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
};
