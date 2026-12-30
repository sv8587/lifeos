import React, { useCallback, useEffect, useRef } from 'react';
import { authFetch } from '../lib/firebase';
import { sendLocalNotification } from '../lib/pwa';
import { maskNotificationForDisplay } from '../lib/reminderMath';
import { useAppStore } from '../store/useAppStore';
import type { AppNotification } from '../types';

const PUSHED_KEY = 'lifeos_pushed_notif_ids';
const CHECK_INTERVAL_MS = 5 * 60_000;

function readPushedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(PUSHED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.slice(-200)) : new Set();
  } catch {
    return new Set();
  }
}

function savePushedIds(ids: Set<string>) {
  try {
    localStorage.setItem(PUSHED_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // Ignore storage quota issues
  }
}

export async function runReminderEvaluationNow(options?: { silent?: boolean }): Promise<{
  createdCount: number;
  suppressedByQuietHours: boolean;
}> {
  const store = useAppStore.getState();
  try {
    const res = await authFetch('/api/notifications/evaluate', { method: 'POST' });
    if (!res.ok) return { createdCount: 0, suppressedByQuietHours: false };
    const data = (await res.json()) as {
      created?: AppNotification[];
      notifications?: AppNotification[];
      suppressedByQuietHours?: boolean;
      browserPushEnabled?: boolean;
    };

    if (Array.isArray(data.notifications)) {
      store.setNotifications(data.notifications);
    }

    const created = Array.isArray(data.created) ? data.created : [];
    const maskForOsPopup =
      store.privacyMaskNotifications || store.privacyLockEnabled || !store.sensitiveUnlocked;

    if (
      data.browserPushEnabled &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      created.length > 0
    ) {
      const pushed = readPushedIds();
      for (const n of created) {
        if (pushed.has(n.id)) continue;
        const safe = maskNotificationForDisplay(n, maskForOsPopup);
        sendLocalNotification(safe.title, safe.body, n.id);
        pushed.add(n.id);
      }
      savePushedIds(pushed);
    }

    if (!options?.silent) {
      if (data.suppressedByQuietHours) {
        store.pushToast('Quiet hours are active — reminders are paused.', 'info');
      } else if (created.length > 0) {
        store.pushToast(`${created.length} new reminder${created.length === 1 ? '' : 's'} delivered.`, 'success');
      } else {
        store.pushToast('Reminders checked — you are all caught up.', 'info');
      }
    }

    return { createdCount: created.length, suppressedByQuietHours: Boolean(data.suppressedByQuietHours) };
  } catch {
    return { createdCount: 0, suppressedByQuietHours: false };
  }
}

export const ReminderEngine: React.FC = () => {
  const loadPrivacyLockStatus = useAppStore((s) => s.loadPrivacyLockStatus);
  const privacyLockEnabled = useAppStore((s) => s.privacyLockEnabled);
  const sensitiveUnlocked = useAppStore((s) => s.sensitiveUnlocked);
  const privacyAutoLockMinutes = useAppStore((s) => s.privacyAutoLockMinutes);
  const lockSensitive = useAppStore((s) => s.lockSensitive);
  const openCommandPalette = useAppStore((s) => s.openCommandPalette);

  const lastCheckRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(Date.now());

  const checkIfDue = useCallback((minGapMs: number) => {
    const now = Date.now();
    if (now - lastCheckRef.current < minGapMs) return;
    lastCheckRef.current = now;
    void runReminderEvaluationNow({ silent: true });
  }, []);

  // Load privacy lock settings on mount
  useEffect(() => {
    void loadPrivacyLockStatus();
  }, [loadPrivacyLockStatus]);

  // Periodic reminder evaluation + visibility resume
  useEffect(() => {
    const initTimer = window.setTimeout(() => checkIfDue(0), 2200);
    const interval = window.setInterval(() => checkIfDue(CHECK_INTERVAL_MS - 10_000), CHECK_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkIfDue(2 * 60_000);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [checkIfDue]);

  // Idle auto-lock for sensitive Cycle & Journal data
  useEffect(() => {
    if (!privacyLockEnabled || !sensitiveUnlocked) return;
    lastActivityRef.current = Date.now();
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
    const timeoutMs = Math.max(5, privacyAutoLockMinutes) * 60_000;
    const checker = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        lockSensitive();
      }
    }, 30_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      window.clearInterval(checker);
    };
  }, [privacyLockEnabled, sensitiveUnlocked, privacyAutoLockMinutes, lockSensitive]);

  // Global Cmd+K / Ctrl+K shortcut for Quick Switch & Quick Capture
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette('search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openCommandPalette]);

  return null;
};
