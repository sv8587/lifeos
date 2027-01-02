import React, { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useModalMotion } from './ui/MotionPrimitives';

export const PrivacyUnlockModal: React.FC = () => {
  const open = useAppStore((s) => s.unlockModalOpen);
  const close = useAppStore((s) => s.closeUnlockModal);
  const unlock = useAppStore((s) => s.unlockSensitiveWithPin);
  const pushToast = useAppStore((s) => s.pushToast);

  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  useModalMotion(open, panelRef, backdropRef);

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
    <div ref={backdropRef} className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <form
        ref={panelRef}
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Unlock private items</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Enter your PIN to view cycle and journal details.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close unlock prompt"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-md transition-colors"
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
            className="life-input w-full px-4 py-3 text-center text-lg tracking-[0.4em] font-mono-num"
          />
        </label>

        {error && <p className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={close}
            className="life-btn-secondary px-3.5 py-2 text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || pin.length < 4}
            className="life-btn-primary px-4 py-2 text-xs disabled:opacity-40"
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
          <Lock className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--text-primary)] truncate">{title}</p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">Hidden while locked</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openUnlockModal}
          className="life-btn-secondary px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0"
        >
          Unlock
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-8 text-center max-w-lg mx-auto space-y-4">
      <div className="mx-auto h-10 w-10 rounded-lg bg-brand/10 text-brand flex items-center justify-center">
        <ShieldCheck className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <h2 className="font-display text-lg font-medium tracking-tight text-[var(--text-primary)]">{title}</h2>
        <p className="text-xs text-[var(--text-muted)]">{description}</p>
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={openUnlockModal}
          className="life-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
        >
          <Lock className="h-3.5 w-3.5" />
          Unlock with PIN
        </button>
        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          className="life-btn-secondary px-3.5 py-2 text-xs"
        >
          Privacy settings
        </button>
      </div>
    </div>
  );
};
