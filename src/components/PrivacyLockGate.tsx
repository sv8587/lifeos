import React, { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const PrivacyUnlockModal: React.FC = () => {
  const open = useAppStore((s) => s.unlockModalOpen);
  const close = useAppStore((s) => s.closeUnlockModal);
  const unlock = useAppStore((s) => s.unlockSensitiveWithPin);
  const pushToast = useAppStore((s) => s.pushToast);

  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPin('');
      setError('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Enter your 4 to 6 digit PIN.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await unlock(pin);
    setBusy(false);
    if (!result.ok) {
      setError(result.error || 'Incorrect PIN.');
      setPin('');
      return;
    }
    pushToast('Private modules unlocked.', 'success');
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Unlock private items</h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Enter your PIN to view cycle and journal details.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close unlock prompt"
            className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block">
          <span className="sr-only">Privacy PIN</span>
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="4–6 digit PIN"
            className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-4 py-3 text-center text-lg tracking-[0.4em] font-mono-num text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
        </label>

        {error && <p className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={close}
            className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || pin.length < 4}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-40"
          >
            {busy ? 'Checking...' : 'Unlock'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface PrivacyLockCardProps {
  title?: string;
  description?: string;
  compact?: boolean;
}

export const PrivacyLockCard: React.FC<PrivacyLockCardProps> = ({
  title = 'Protected section',
  description = 'Unlock with your privacy PIN to view or edit these personal records.',
  compact = false,
}) => {
  const openUnlockModal = useAppStore((s) => s.openUnlockModal);
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  if (compact) {
    return (
      <div className="flex items-center justify-between gap-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="h-4 w-4 text-stone-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-stone-700 dark:text-stone-200 truncate">{title}</p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">Hidden while locked</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openUnlockModal}
          className="rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
        >
          Unlock
        </button>
      </div>
    );
  }

  return (
    <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center max-w-lg mx-auto space-y-4">
      <div className="mx-auto h-11 w-11 rounded-2xl bg-brand/10 text-brand flex items-center justify-center">
        <ShieldCheck className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">{title}</h2>
        <p className="text-xs text-stone-500 dark:text-stone-400">{description}</p>
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={openUnlockModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white"
        >
          <Lock className="h-3.5 w-3.5" />
          Unlock with PIN
        </button>
        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
        >
          Privacy settings
        </button>
      </div>
    </div>
  );
};
