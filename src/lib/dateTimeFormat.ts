export const APP_LOCALE = 'en-IN';
export const APP_TIMEZONE = 'Asia/Kolkata';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;
const DD_MM_YYYY_RE = /^(\d{2})-(\d{2})-(\d{4})$/;
const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

function toValidDate(value: string | Date | number): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function extractParts(date: Date, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const fmt = new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    ...options,
  });
  const out: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== 'literal') {
      out[part.type] = part.value;
    }
  }
  return out;
}

export function isValidIsoDateString(iso: string): boolean {
  const m = ISO_DATE_RE.exec(iso);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === mo - 1 &&
    probe.getUTCDate() === d
  );
}

/**
 * Formats any date-only YYYY-MM-DD or timestamp value as DD-MM-YYYY.
 * Pure date-only strings bypass timezone conversion to prevent date shifts.
 */
export function formatDate(value: string | Date | number | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const onlyDate = ISO_DATE_RE.exec(trimmed);
    if (onlyDate) {
      return `${onlyDate[3]}-${onlyDate[2]}-${onlyDate[1]}`;
    }
    // Keep pure YYYY-MM-DD prefix if it looks like a midnight-less date string without time
    if (!trimmed.includes('T') && !trimmed.includes(':')) {
      const pref = ISO_DATE_PREFIX_RE.exec(trimmed);
      if (pref) return `${pref[3]}-${pref[2]}-${pref[1]}`;
    }
    const alreadyIn = DD_MM_YYYY_RE.exec(trimmed);
    if (alreadyIn) return trimmed;
  }

  const d = toValidDate(value);
  if (!d) return fallback;
  const parts = extractParts(d, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  if (!parts.day || !parts.month || !parts.year) return fallback;
  return `${parts.day}-${parts.month}-${parts.year}`;
}

/**
 * Formats a time string (HH:mm / HH:mm:ss) or full timestamp as strict 24-hour HH:mm in Asia/Kolkata.
 */
export function formatTime(value: string | Date | number | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const tMatch = TIME_HHMM_RE.exec(trimmed);
    if (tMatch) {
      return `${tMatch[1]}:${tMatch[2]}`;
    }
  }

  const d = toValidDate(value);
  if (!d) return fallback;
  const parts = extractParts(d, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  if (!parts.hour || !parts.minute) return fallback;
  const hh = parts.hour === '24' ? '00' : parts.hour.padStart(2, '0');
  const mm = parts.minute.padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Formats a timestamp (or ISO date + time) as "DD-MM-YYYY, HH:mm" in Asia/Kolkata.
 */
export function formatDateTime(value: string | Date | number | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' && ISO_DATE_RE.test(value.trim())) {
    return formatDate(value, fallback);
  }
  const d = toValidDate(value);
  if (!d) return fallback;
  return `${formatDate(d, fallback)}, ${formatTime(d, fallback)}`;
}

/**
 * Formats a date-only string or Date as "Wednesday, 30-12-2026".
 */
export function formatWeekdayDate(value: string | Date | number): string {
  let d: Date | null = null;
  if (typeof value === 'string' && ISO_DATE_RE.test(value.trim())) {
    const [y, m, day] = value.trim().split('-').map(Number);
    d = new Date(Date.UTC(y, m - 1, day, 12, 0, 0));
  } else {
    d = toValidDate(value);
  }
  if (!d) return '—';
  const weekday = new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    weekday: 'long',
  }).format(d);
  return `${weekday}, ${formatDate(typeof value === 'string' && ISO_DATE_RE.test(value.trim()) ? value : d)}`;
}

export function formatWeekdayShort(value: string | Date | number): string {
  let d: Date | null = null;
  if (typeof value === 'string' && ISO_DATE_RE.test(value.trim())) {
    const [y, m, day] = value.trim().split('-').map(Number);
    d = new Date(Date.UTC(y, m - 1, day, 12, 0, 0));
  } else {
    d = toValidDate(value);
  }
  if (!d) return '';
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    weekday: 'short',
  }).format(d);
}

/**
 * Formats a month header (e.g. "December 2026") for calendar grids without ambiguity.
 */
export function formatMonthYear(value: string | Date | number): string {
  let d: Date | null = null;
  if (typeof value === 'string' && ISO_DATE_RE.test(value.trim())) {
    const [y, m] = value.trim().split('-').map(Number);
    d = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  } else if (typeof value === 'string' && /^\d{4}-\d{2}$/.test(value.trim())) {
    const [y, m] = value.trim().split('-').map(Number);
    d = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  } else {
    d = toValidDate(value);
  }
  if (!d) return '';
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    month: 'long',
    year: 'numeric',
  }).format(d);
}

/**
 * Current calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIsoIst(now: Date = new Date()): string {
  const parts = extractParts(now, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Current 24-hour time (HH:mm) in Asia/Kolkata.
 */
export function getNowTimeIst(now: Date = new Date()): string {
  return formatTime(now);
}

/**
 * Parses user-typed DD-MM-YYYY into validated YYYY-MM-DD (returns null if invalid).
 */
export function parseIndianDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  const m = DD_MM_YYYY_RE.exec(trimmed);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return isValidIsoDateString(iso) ? iso : null;
}

/**
 * Validates and normalizes user-typed 24-hour HH:mm string.
 */
export function normalizeTime24Input(raw: string): string | null {
  const trimmed = raw.trim();
  const m = TIME_HHMM_RE.exec(trimmed);
  if (!m) return null;
  return `${m[1]}:${m[2]}`;
}

/**
 * Auto-formats digits while typing a date into DD-MM-YYYY mask.
 */
export function maskDateDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
}

/**
 * Auto-formats digits while typing a time into 24h HH:mm mask.
 */
export function maskTimeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}
