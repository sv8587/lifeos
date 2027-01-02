export const BOOK_STATUS_META: Record<
  string,
  { label: string; shortLabel: string; toneClass: string }
> = {
  want_to_read: {
    label: 'Want to Read',
    shortLabel: 'Queued',
    toneClass: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
  },
  currently_reading: {
    label: 'Currently Reading',
    shortLabel: 'Reading',
    toneClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Done',
    toneClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  on_hold: {
    label: 'On Hold',
    shortLabel: 'Paused',
    toneClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  abandoned: {
    label: 'Abandoned',
    shortLabel: 'Dropped',
    toneClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

export const BOOK_GENRES = [
  'Fiction',
  'Non-Fiction',
  'Technology & CS',
  'Science',
  'Psychology',
  'Philosophy',
  'Finance & Business',
  'Biography & Memoir',
  'History',
  'Self-Growth',
  'Poetry & Literature',
  'Design & Creativity',
  'General',
] as const;

export interface BookLite {
  id: string;
  title: string;
  author: string;
  genre: string;
  totalPages: number;
  currentPage: number;
  status: string;
  startDate: string | null;
  completionDate: string | null;
  rating: string | number | null;
}

export interface ReadingSessionLite {
  id: string;
  bookId: string;
  date: string; // YYYY-MM-DD
  pagesRead: number;
  durationMinutes: number;
}

function addDaysIso(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function daysBetweenIso(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  const t1 = Date.UTC(ya, ma - 1, da);
  const t2 = Date.UTC(yb, mb - 1, db);
  return Math.round((t2 - t1) / 86_400_000);
}

export function computeReadingStreak(dates: string[], todayIso: string): number {
  const unique = new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (unique.size === 0) return 0;

  let cursor = todayIso;
  if (!unique.has(cursor)) {
    const yesterday = addDaysIso(todayIso, -1);
    if (!unique.has(yesterday)) return 0;
    cursor = yesterday;
  }

  let streak = 0;
  while (unique.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }
  return streak;
}

export function computeReadingInsights(
  books: BookLite[],
  sessions: ReadingSessionLite[],
  todayIso: string,
  year = Number(todayIso.slice(0, 4)),
) {
  const completedThisYear = books.filter(
    (b) => b.status === 'completed' && b.completionDate?.startsWith(`${year}-`),
  );
  const currentlyReading = books.filter((b) => b.status === 'currently_reading');

  const totalPagesRead = sessions.reduce((s, x) => s + (Number(x.pagesRead) || 0), 0);
  const totalMinutes = sessions.reduce((s, x) => s + (Number(x.durationMinutes) || 0), 0);
  const totalHours = +(totalMinutes / 60).toFixed(1);

  const sessionDates = sessions.map((s) => s.date);
  const streakDays = computeReadingStreak(sessionDates, todayIso);

  const genreCounts = new Map<string, number>();
  const authorCounts = new Map<string, number>();
  const completionDays: number[] = [];

  for (const b of books) {
    if (b.status === 'completed' || b.status === 'currently_reading') {
      const g = b.genre || 'General';
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      if (b.author.trim()) {
        authorCounts.set(b.author.trim(), (authorCounts.get(b.author.trim()) || 0) + 1);
      }
    }
    if (b.status === 'completed' && b.startDate && b.completionDate) {
      const diff = daysBetweenIso(b.startDate, b.completionDate);
      if (diff >= 0 && diff <= 730) completionDays.push(diff + 1);
    }
  }

  const avgCompletionDays = completionDays.length
    ? Math.round(completionDays.reduce((a, b) => a + b, 0) / completionDays.length)
    : null;

  const avgSessionMinutes = sessions.length
    ? Math.round(totalMinutes / sessions.length)
    : 0;

  // Monthly activity for target year
  const months = Array.from({ length: 12 }, (_, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    const prefix = `${year}-${mm}-`;
    const monthSessions = sessions.filter((s) => s.date.startsWith(prefix));
    const completed = books.filter(
      (b) => b.status === 'completed' && b.completionDate?.startsWith(prefix),
    ).length;
    const label = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(year, idx, 15)),
    );
    return {
      month: `${year}-${mm}`,
      label,
      pages: monthSessions.reduce((sum, s) => sum + (Number(s.pagesRead) || 0), 0),
      minutes: monthSessions.reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0),
      booksCompleted: completed,
    };
  });

  // Reading consistency over last 30 days
  const thirtyAgo = addDaysIso(todayIso, -29);
  const activeDaysLast30 = new Set(
    sessions.filter((s) => s.date >= thirtyAgo && s.date <= todayIso).map((s) => s.date),
  ).size;

  const todayPages = sessions
    .filter((s) => s.date === todayIso)
    .reduce((sum, s) => sum + (Number(s.pagesRead) || 0), 0);
  const todayMinutes = sessions
    .filter((s) => s.date === todayIso)
    .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);

  return {
    completedThisYearCount: completedThisYear.length,
    completedTotalCount: books.filter((b) => b.status === 'completed').length,
    currentlyReadingCount: currentlyReading.length,
    totalBooksCount: books.length,
    totalPagesRead,
    totalHours,
    totalMinutes,
    streakDays,
    avgSessionMinutes,
    avgCompletionDays,
    activeDaysLast30,
    consistencyPct30d: Math.round((activeDaysLast30 / 30) * 100),
    todayPages,
    todayMinutes,
    genres: Array.from(genreCounts.entries())
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count),
    authors: Array.from(authorCounts.entries())
      .map(([author, count]) => ({ author, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    monthlyActivity: months,
    recentlyCompleted: [...books]
      .filter((b) => b.status === 'completed')
      .sort((a, b) => (b.completionDate || '').localeCompare(a.completionDate || ''))
      .slice(0, 5),
  };
}
