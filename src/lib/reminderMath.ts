export function formatLocalDate(date: Date, timeZone?: string | null): string {
  const tz = timeZone && timeZone.trim() ? timeZone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC
  }
  return date.toISOString().slice(0, 10);
}

export function formatLocalHHMM(date: Date, timeZone?: string | null): string {
  const tz = timeZone && timeZone.trim() ? timeZone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const h = parts.find((p) => p.type === 'hour')?.value;
    const m = parts.find((p) => p.type === 'minute')?.value;
    if (h && m) {
      const hh = h === '24' ? '00' : h;
      return `${hh}:${m}`;
    }
  } catch {
    // Fallback to UTC
  }
  return date.toISOString().slice(11, 16);
}

export function parseHHMMToMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isWithinQuietHours(
  currentHHMM: string,
  quietStart: string | null | undefined,
  quietEnd: string | null | undefined,
): boolean {
  const cur = parseHHMMToMinutes(currentHHMM);
  const start = parseHHMMToMinutes(quietStart);
  const end = parseHHMMToMinutes(quietEnd);
  if (cur === null || start === null || end === null || start === end) return false;
  if (start > end) {
    // Overnight range e.g. 23:00 -> 06:00
    return cur >= start || cur < end;
  }
  // Daytime range e.g. 13:00 -> 15:00
  return cur >= start && cur < end;
}

const CATEGORY_ALIASES: Record<string, string[]> = {
  reminder: ['reminder', 'Tasks', 'Deadlines'],
  task: ['reminder', 'Tasks', 'Deadlines'],
  habit: ['habit', 'Habits'],
  class: ['class', 'Classes', 'Assignments', 'Exams', 'Meetings'],
  wellness: ['wellness', 'Sleep Preparation', 'Wind-down'],
  review: ['review'],
  cycle_discreet: ['cycle_discreet'],
  journal_private: ['journal_private', 'review'],
};

export function isReminderCategoryEnabled(category: string, enabledCategories: string[]): boolean {
  if (!Array.isArray(enabledCategories) || enabledCategories.length === 0) return false;
  if (enabledCategories.includes(category)) return true;
  const aliases = CATEGORY_ALIASES[category] || [];
  return aliases.some((a) => enabledCategories.includes(a));
}

export function isSensitiveNotificationCategory(category: string | null | undefined): boolean {
  if (!category) return false;
  const c = category.toLowerCase();
  return c === 'cycle_discreet' || c === 'journal_private' || c.startsWith('cycle');
}

export function buildDiscreetCycleNotification(kind: 'approaching' | 'logging' | 'daily' | 'personal', label?: string | null): {
  title: string;
  body: string;
} {
  const cleanLabel = (label || '').trim();
  switch (kind) {
    case 'approaching':
      return {
        title: 'Personal check-in',
        body: 'Upcoming date logged in your private tracker. Open LifeOS when ready.',
      };
    case 'logging':
      return {
        title: 'Daily wellness log',
        body: 'Take a quiet moment to update your personal check-in.',
      };
    case 'personal':
      return {
        title: cleanLabel || 'Personal check-in',
        body: 'Scheduled private reminder in LifeOS.',
      };
    default:
      return {
        title: 'Personal check-in',
        body: 'Check in with how you are feeling today.',
      };
  }
}

export function maskNotificationForDisplay<T extends { title: string; body: string; category: string }>(
  notification: T,
  shouldMask: boolean,
): T & { isMasked: boolean } {
  if (!shouldMask || !isSensitiveNotificationCategory(notification.category)) {
    return { ...notification, isMasked: false };
  }
  const isJournal = notification.category.toLowerCase().includes('journal');
  return {
    ...notification,
    title: isJournal ? 'Private reflection' : 'Personal check-in',
    body: 'Unlock private modules to view details.',
    isMasked: true,
  };
}
