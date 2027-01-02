import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  CalendarPlus,
  Flame,
  Library,
  Pencil,
  Plus,
  Quote,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { formatDate, getTodayIsoIst } from '../lib/dateTimeFormat';
import { BOOK_GENRES, BOOK_STATUS_META } from '../lib/readingHelpers';
import { DateInput, TimeInput } from '../components/ui/DateTimeInputs';
import { ModalShell, ProgressBar } from '../components/ui/LifePrimitives';
import { EditorialTooltip } from '../components/ui/LifeCharts';
import { AnimatedNumber, useSectionMotion } from '../components/ui/MotionPrimitives';
import { resolveBrandPrimary } from '../lib/theme';
import { useAppStore } from '../store/useAppStore';

type ReadingTab = 'overview' | 'bookshelf' | 'sessions' | 'goals';
type BookStatus = 'want_to_read' | 'currently_reading' | 'completed' | 'on_hold' | 'abandoned';

interface ReadingGoalsRow {
  annualBookTarget: number;
  monthlyBookTarget: number;
  dailyPagesTarget: number;
  dailyMinutesTarget: number;
  linkedGoalId: string | null;
}

interface BookRow {
  id: string;
  title: string;
  author: string;
  coverUrl: string;
  genre: string;
  isbn: string;
  publisher: string;
  publishedYear: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  startDate: string | null;
  completionDate: string | null;
  rating: number | null;
  review: string;
  externalSource: 'manual' | 'open_library' | 'google_books';
  notes: string;
  progressPct: number;
  sessionsCount: number;
  totalMinutes: number;
  notesCount: number;
}

interface SessionRow {
  id: string;
  bookId: string;
  date: string;
  startPage: number;
  endPage: number;
  pagesRead: number;
  durationMinutes: number;
  notes: string;
}

interface BookNoteRow {
  id: string;
  bookId: string;
  noteType: 'note' | 'quote';
  content: string;
  pageNumber: number | null;
  chapter: string;
  createdAt: string;
}

interface SearchResult {
  title: string;
  author: string;
  publishedYear: string;
  totalPages: number;
  isbn: string;
  publisher: string;
  coverUrl: string;
  genre: string;
  externalSource: 'open_library';
}

interface ReadingOverviewPayload {
  year: number;
  goals: ReadingGoalsRow;
  insights: {
    completedThisYearCount: number;
    completedTotalCount: number;
    currentlyReadingCount: number;
    totalBooksCount: number;
    totalPagesRead: number;
    totalHours: number;
    totalMinutes: number;
    streakDays: number;
    avgSessionMinutes: number;
    avgCompletionDays: number | null;
    activeDaysLast30: number;
    consistencyPct30d: number;
    todayPages: number;
    todayMinutes: number;
    genres: Array<{ genre: string; count: number }>;
    authors: Array<{ author: string; count: number }>;
    monthlyActivity: Array<{ month: string; label: string; pages: number; minutes: number; booksCompleted: number }>;
    recentlyCompleted: BookRow[];
  };
  books: BookRow[];
  sessions: SessionRow[];
  notes: BookNoteRow[];
}

const isSafeCover = (url: string) => /^https?:\/\//i.test(url.trim());

export const ReadingView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const rootRef = useRef<HTMLDivElement>(null);
  const today = getTodayIsoIst();

  const [year, setYear] = useState<number>(() => Number(today.slice(0, 4)));
  const [tab, setTab] = useState<ReadingTab>('overview');
  const [data, setData] = useState<ReadingOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | BookStatus>('all');
  const [genreFilter, setGenreFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Add/edit book modal
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<'manual' | 'search'>('search');
  const [editingBook, setEditingBook] = useState<BookRow | null>(null);
  const [bookForm, setBookForm] = useState({
    title: '',
    author: '',
    coverUrl: '',
    genre: 'Non-Fiction',
    isbn: '',
    publisher: '',
    publishedYear: '',
    totalPages: '',
    currentPage: '0',
    status: 'want_to_read' as BookStatus,
    startDate: '',
    completionDate: '',
    rating: '',
    review: '',
    externalSource: 'manual' as 'manual' | 'open_library' | 'google_books',
    notes: '',
  });

  // Open Library lookup
  const [olQuery, setOlQuery] = useState('');
  const [olSearching, setOlSearching] = useState(false);
  const [olResults, setOlResults] = useState<SearchResult[]>([]);
  const [olError, setOlError] = useState('');

  // Delete confirm
  const [confirmDeleteBook, setConfirmDeleteBook] = useState<BookRow | null>(null);

  // Log session modal
  const [sessionBook, setSessionBook] = useState<BookRow | null>(null);
  const [sessionForm, setSessionForm] = useState({
    date: today,
    startPage: '0',
    endPage: '',
    durationMinutes: '30',
    notes: '',
  });

  // Notes & Quotes modal
  const [notesBook, setNotesBook] = useState<BookRow | null>(null);
  const [noteForm, setNoteForm] = useState({
    noteType: 'quote' as 'note' | 'quote',
    content: '',
    pageNumber: '',
    chapter: '',
  });

  // Schedule modal
  const [scheduleBook, setScheduleBook] = useState<BookRow | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    date: today,
    startTime: '21:30',
    durationMinutes: '30',
  });

  // Goals form
  const [goalsForm, setGoalsForm] = useState({
    annualBookTarget: '12',
    monthlyBookTarget: '1',
    dailyPagesTarget: '20',
    dailyMinutesTarget: '30',
    syncToGoals: false,
  });

  useSectionMotion(rootRef, [tab, Boolean(data)]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/reading/overview?year=${year}`);
      if (!res.ok) throw new Error();
      const json = (await res.json()) as ReadingOverviewPayload;
      setData(json);
      setGoalsForm({
        annualBookTarget: String(json.goals.annualBookTarget),
        monthlyBookTarget: String(json.goals.monthlyBookTarget),
        dailyPagesTarget: String(json.goals.dailyPagesTarget),
        dailyMinutesTarget: String(json.goals.dailyMinutesTarget),
        syncToGoals: Boolean(json.goals.linkedGoalId),
      });
    } catch {
      pushToast('Could not load reading tracker.', 'error');
    } finally {
      setLoading(false);
    }
  }, [year, pushToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredBooks = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.books.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (genreFilter !== 'all' && b.genre !== genreFilter) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q) && !b.genre.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, statusFilter, genreFilter, searchQuery]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>(BOOK_GENRES);
    data?.books.forEach((b) => { if (b.genre) set.add(b.genre); });
    return Array.from(set);
  }, [data]);

  const bookMap = useMemo(() => new Map((data?.books || []).map((b) => [b.id, b])), [data]);

  const openNewBook = (mode: 'search' | 'manual' = 'search') => {
    setEditingBook(null);
    setAddMode(mode);
    setOlQuery('');
    setOlResults([]);
    setOlError('');
    setBookForm({
      title: '',
      author: '',
      coverUrl: '',
      genre: 'Non-Fiction',
      isbn: '',
      publisher: '',
      publishedYear: '',
      totalPages: '',
      currentPage: '0',
      status: 'want_to_read',
      startDate: '',
      completionDate: '',
      rating: '',
      review: '',
      externalSource: 'manual',
      notes: '',
    });
    setBookModalOpen(true);
  };

  const openEditBook = (b: BookRow) => {
    setEditingBook(b);
    setAddMode('manual');
    setBookForm({
      title: b.title,
      author: b.author,
      coverUrl: b.coverUrl,
      genre: b.genre || 'General',
      isbn: b.isbn,
      publisher: b.publisher,
      publishedYear: b.publishedYear,
      totalPages: b.totalPages ? String(b.totalPages) : '',
      currentPage: String(b.currentPage || 0),
      status: b.status,
      startDate: b.startDate || '',
      completionDate: b.completionDate || '',
      rating: b.rating !== null ? String(b.rating) : '',
      review: b.review,
      externalSource: b.externalSource,
      notes: b.notes,
    });
    setBookModalOpen(true);
  };

  const searchOpenLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (olQuery.trim().length < 2) {
      setOlError('Enter at least 2 characters.');
      return;
    }
    setOlSearching(true);
    setOlError('');
    try {
      const res = await authFetch(`/api/reading/search?q=${encodeURIComponent(olQuery.trim())}`);
      const json = (await res.json()) as { results?: SearchResult[]; error?: string };
      if (!res.ok) {
        setOlError(json.error || 'Could not search right now.');
        setOlResults([]);
        return;
      }
      setOlResults(json.results || []);
      if ((json.results || []).length === 0) {
        setOlError('No matching titles found. Try manual entry.');
      }
    } catch {
      setOlError('Open Library is unreachable right now. Switch to Manual entry.');
    } finally {
      setOlSearching(false);
    }
  };

  const selectSearchResult = (r: SearchResult) => {
    setBookForm((f) => ({
      ...f,
      title: r.title,
      author: r.author,
      coverUrl: r.coverUrl,
      genre: r.genre || 'General',
      isbn: r.isbn,
      publisher: r.publisher,
      publishedYear: r.publishedYear,
      totalPages: r.totalPages > 0 ? String(r.totalPages) : '',
      externalSource: 'open_library',
    }));
    setAddMode('manual');
  };

  const saveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.title.trim()) return;
    const payload = {
      title: bookForm.title.trim(),
      author: bookForm.author.trim(),
      coverUrl: bookForm.coverUrl.trim(),
      genre: bookForm.genre.trim() || 'General',
      isbn: bookForm.isbn.trim(),
      publisher: bookForm.publisher.trim(),
      publishedYear: bookForm.publishedYear.trim(),
      totalPages: Number(bookForm.totalPages) || 0,
      currentPage: Number(bookForm.currentPage) || 0,
      status: bookForm.status,
      startDate: bookForm.startDate || null,
      completionDate: bookForm.completionDate || null,
      rating: bookForm.rating !== '' ? Number(bookForm.rating) : null,
      review: bookForm.review,
      externalSource: bookForm.externalSource,
      notes: bookForm.notes,
    };
    const res = await authFetch(editingBook ? `/api/reading/books/${editingBook.id}` : '/api/reading/books', {
      method: editingBook ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      pushToast(json.error || 'Could not save book.', 'error');
      return;
    }
    pushToast(editingBook ? 'Book updated.' : 'Added to bookshelf.', 'success');
    setBookModalOpen(false);
    await loadOverview();
  };

  const deleteBook = async (b: BookRow) => {
    const res = await authFetch(`/api/reading/books/${b.id}`, { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Could not remove book.', 'error');
      return;
    }
    pushToast('Removed from bookshelf.', 'info');
    setConfirmDeleteBook(null);
    await loadOverview();
  };

  const openLogSession = (b: BookRow) => {
    setSessionBook(b);
    const start = b.currentPage || 0;
    const suggestedEnd = b.totalPages > 0 ? Math.min(b.totalPages, start + 25) : start + 25;
    setSessionForm({
      date: today,
      startPage: String(start),
      endPage: String(suggestedEnd),
      durationMinutes: '30',
      notes: '',
    });
  };

  const saveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionBook) return;
    const startPage = Number(sessionForm.startPage) || 0;
    const endPage = Number(sessionForm.endPage) || 0;
    if (endPage < startPage) {
      pushToast('Ending page cannot be less than starting page.', 'error');
      return;
    }
    const res = await authFetch(`/api/reading/books/${sessionBook.id}/sessions`, {
      method: 'POST',
      body: JSON.stringify({
        date: sessionForm.date,
        startPage,
        endPage,
        durationMinutes: Number(sessionForm.durationMinutes) || 30,
        notes: sessionForm.notes,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; book?: { status?: string } };
    if (!res.ok) {
      pushToast(json.error || 'Could not log session.', 'error');
      return;
    }
    pushToast(
      json.book?.status === 'completed'
        ? `Session logged — congrats on finishing ${sessionBook.title}!`
        : 'Reading session logged.',
      'success',
    );
    setSessionBook(null);
    await loadOverview();
  };

  const deleteSession = async (id: string) => {
    const res = await authFetch(`/api/reading/sessions/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Could not delete session.', 'error');
      return;
    }
    pushToast('Session removed.', 'info');
    await loadOverview();
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesBook || !noteForm.content.trim()) return;
    const res = await authFetch(`/api/reading/books/${notesBook.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({
        noteType: noteForm.noteType,
        content: noteForm.content.trim(),
        pageNumber: noteForm.pageNumber !== '' ? Number(noteForm.pageNumber) : null,
        chapter: noteForm.chapter.trim(),
      }),
    });
    if (!res.ok) {
      pushToast('Could not save note.', 'error');
      return;
    }
    setNoteForm((f) => ({ ...f, content: '', pageNumber: '', chapter: '' }));
    pushToast(noteForm.noteType === 'quote' ? 'Quote saved.' : 'Note saved.', 'success');
    await loadOverview();
  };

  const deleteNote = async (id: string) => {
    const res = await authFetch(`/api/reading/notes/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Could not delete note.', 'error');
      return;
    }
    await loadOverview();
  };

  const scheduleSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleBook) return;
    const res = await authFetch('/api/reading/schedule-session', {
      method: 'POST',
      body: JSON.stringify({
        title: scheduleBook.title,
        date: scheduleForm.date,
        startTime: scheduleForm.startTime,
        durationMinutes: Number(scheduleForm.durationMinutes) || 30,
      }),
    });
    if (!res.ok) {
      pushToast('Could not schedule reading session.', 'error');
      return;
    }
    pushToast('Added reading block to Calendar.', 'success');
    setScheduleBook(null);
  };

  const saveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/reading/goals', {
      method: 'PATCH',
      body: JSON.stringify({
        annualBookTarget: Number(goalsForm.annualBookTarget) || 12,
        monthlyBookTarget: Number(goalsForm.monthlyBookTarget) || 1,
        dailyPagesTarget: Number(goalsForm.dailyPagesTarget) || 20,
        dailyMinutesTarget: Number(goalsForm.dailyMinutesTarget) || 30,
        syncToGoals: goalsForm.syncToGoals,
      }),
    });
    if (!res.ok) {
      pushToast('Could not update reading goals.', 'error');
      return;
    }
    pushToast('Reading goals updated.', 'success');
    await loadOverview();
  };

  const currentlyReading = data?.books.filter((b) => b.status === 'currently_reading') || [];
  const activeBookNotes = notesBook ? (data?.notes.filter((n) => n.bookId === notesBook.id) || []) : [];
  const annualTarget = data?.goals.annualBookTarget || 12;
  const annualPct = data ? Math.min(100, Math.round((data.insights.completedThisYearCount / annualTarget) * 100)) : 0;

  return (
    <div ref={rootRef} className="space-y-6">
      <div data-gsap-header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">Growth · Library</p>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight mt-0.5">
            Books & Reading
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Personal bookshelf with real Open Library lookup, reading sessions, quotes, and annual goals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="life-input !w-auto !py-1.5 text-xs font-mono-num"
            aria-label="Select reading year"
          >
            {[2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button type="button" onClick={() => openNewBook('search')} className="life-btn-primary !text-xs">
            <Plus className="h-3.5 w-3.5" />
            Add book
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'bookshelf', label: 'Bookshelf' },
            { id: 'sessions', label: 'Sessions' },
            { id: 'goals', label: 'Goals & Insights' },
          ] as Array<{ id: ReadingTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === t.id
                ? 'bg-[var(--accent-lavender-soft)] text-brand'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="surface-card rounded-xl p-10 text-center text-xs text-[var(--text-muted)]">
          Loading your library...
        </div>
      ) : null}

      {/* OVERVIEW */}
      {data && tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Completed ({year})</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num">
                <AnimatedNumber value={data.insights.completedThisYearCount} />
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-num">of {annualTarget} target</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Currently reading</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num text-brand">
                <AnimatedNumber value={data.insights.currentlyReadingCount} />
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-num">{data.insights.totalBooksCount} on shelf</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Pages read</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num">
                <AnimatedNumber value={data.insights.totalPagesRead} />
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-num">Today: {data.insights.todayPages}p</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4">
              <p className="text-[11px] text-[var(--text-muted)]">Total hours</p>
              <p className="mt-1 text-2xl font-semibold font-mono-num">
                <AnimatedNumber value={data.insights.totalHours} decimals={1} suffix="h" />
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-num">Avg {data.insights.avgSessionMinutes}m / session</p>
            </div>
            <div data-gsap-stagger className="surface-card rounded-xl p-4 col-span-2 lg:col-span-1">
              <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                Reading streak
              </p>
              <p className="mt-1 text-2xl font-semibold font-mono-num">
                <AnimatedNumber value={data.insights.streakDays} suffix="d" />
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono-num">{data.insights.consistencyPct30d}% (30d)</p>
            </div>
          </div>

          {/* Annual Goal Bar */}
          <div className="surface-card rounded-xl p-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Annual Reading Challenge ({year})</span>
              <span className="font-mono-num text-[var(--text-muted)]">
                {data.insights.completedThisYearCount} / {annualTarget} books ({annualPct}%)
                {data.goals.linkedGoalId ? ' · Synced to Goals' : ''}
              </span>
            </div>
            <ProgressBar percent={annualPct} />
            <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
              Daily pace today: {data.insights.todayPages}/{data.goals.dailyPagesTarget} pages · {data.insights.todayMinutes}/{data.goals.dailyMinutesTarget} min
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Currently Reading */}
            <div className="lg:col-span-5 surface-card rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Currently Reading</h2>
                <button type="button" onClick={() => setTab('bookshelf')} className="text-xs text-brand hover:underline">
                  View shelf
                </button>
              </div>
              {currentlyReading.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <BookOpen className="h-7 w-7 mx-auto text-[var(--text-muted)]" />
                  <p className="text-xs text-[var(--text-muted)]">No active book right now. Pick one from your shelf or search Open Library.</p>
                  <button type="button" onClick={() => openNewBook('search')} className="life-btn-secondary !text-xs">
                    Find a book
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {currentlyReading.map((b) => (
                    <div key={b.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 flex gap-3">
                      {b.coverUrl && isSafeCover(b.coverUrl) ? (
                        <img src={b.coverUrl} alt={b.title} className="w-12 h-18 rounded object-cover shrink-0 border border-[var(--border-subtle)]" />
                      ) : (
                        <div className="w-12 h-18 rounded bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                          <BookOpen className="h-4 w-4 text-[var(--text-muted)]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div>
                          <p className="text-xs font-semibold truncate">{b.title}</p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">{b.author || 'Unknown author'}</p>
                        </div>
                        <ProgressBar percent={b.progressPct} />
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono-num text-[var(--text-muted)]">
                            {b.currentPage}{b.totalPages > 0 ? ` / ${b.totalPages}` : ''} p ({b.progressPct}%)
                          </span>
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => openLogSession(b)} className="text-brand font-medium hover:underline">
                              Log
                            </button>
                            <button type="button" onClick={() => setNotesBook(b)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                              Notes
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Monthly Reading Activity Chart */}
            <div className="lg:col-span-7 surface-card rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold">Monthly Reading Activity ({year})</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.insights.monthlyActivity}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip unit=" pages" />} />
                    <Bar
                      dataKey="pages"
                      name="Pages read"
                      fill={resolveBrandPrimary(useAppStore.getState().preferences?.primaryColor, useAppStore.getState().preferences?.themeMode === 'dark')}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {data.insights.recentlyCompleted.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5">
                  <p className="text-xs font-medium">Recently completed</p>
                  {data.insights.recentlyCompleted.map((b) => (
                    <div key={b.id} className="flex items-center justify-between text-xs">
                      <span className="truncate">{b.title} <span className="text-[var(--text-muted)]">· {b.author}</span></span>
                      <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0 ml-2">
                        {formatDate(b.completionDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOOKSHELF */}
      {data && tab === 'bookshelf' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, author, or genre..."
                className="life-input pl-9 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | BookStatus)}
              className="life-input !w-auto text-xs"
            >
              <option value="all">All statuses</option>
              <option value="currently_reading">Currently Reading</option>
              <option value="want_to_read">Want to Read</option>
              <option value="completed">Completed</option>
              <option value="on_hold">On Hold</option>
              <option value="abandoned">Abandoned</option>
            </select>
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="life-input !w-auto text-xs"
            >
              <option value="all">All genres</option>
              {availableGenres.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>

          {filteredBooks.length === 0 ? (
            <div className="surface-card rounded-xl p-10 text-center space-y-2">
              <Library className="h-8 w-8 mx-auto text-[var(--text-muted)]" />
              <p className="text-sm font-medium">No books match your filter</p>
              <p className="text-xs text-[var(--text-muted)]">Add a book manually or look up real metadata via Open Library.</p>
              <button type="button" onClick={() => openNewBook('search')} className="life-btn-primary !text-xs mt-1">
                <Plus className="h-3.5 w-3.5" /> Add book
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredBooks.map((b) => {
                const meta = BOOK_STATUS_META[b.status] || BOOK_STATUS_META.want_to_read;
                return (
                  <div key={b.id} className="surface-card rounded-xl p-4 flex flex-col justify-between gap-3">
                    <div className="flex gap-3">
                      {b.coverUrl && isSafeCover(b.coverUrl) ? (
                        <img src={b.coverUrl} alt={b.title} className="w-14 h-20 rounded object-cover shrink-0 border border-[var(--border-subtle)]" />
                      ) : (
                        <div className="w-14 h-20 rounded bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                          <BookOpen className="h-5 w-5 text-[var(--text-muted)]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold leading-snug line-clamp-2">{b.title}</h3>
                          <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${meta.toneClass}`}>
                            {meta.shortLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] truncate">{b.author || 'Unknown author'}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {b.genre}{b.publishedYear ? ` · ${b.publishedYear}` : ''}
                        </p>
                        {b.rating !== null && b.rating > 0 && (
                          <p className="inline-flex items-center gap-1 text-[11px] font-mono-num text-amber-600 dark:text-amber-400">
                            <Star className="h-3 w-3 fill-current" /> {b.rating.toFixed(1)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <ProgressBar percent={b.progressPct} />
                      <div className="flex justify-between text-[11px] font-mono-num text-[var(--text-muted)]">
                        <span>{b.currentPage}{b.totalPages > 0 ? ` / ${b.totalPages}` : ''} pages</span>
                        <span>{b.progressPct}% · {b.notesCount} note(s)</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                      <div className="flex items-center gap-2.5">
                        <button type="button" onClick={() => openLogSession(b)} className="text-brand font-medium hover:underline">
                          Log session
                        </button>
                        <button type="button" onClick={() => setNotesBook(b)} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1">
                          <Quote className="h-3 w-3" /> Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleBook(b);
                            setScheduleForm({ date: today, startTime: '21:30', durationMinutes: String(data.goals.dailyMinutesTarget || 30) });
                          }}
                          className="text-[var(--text-muted)] hover:text-brand"
                          title="Schedule on Calendar"
                          aria-label="Schedule reading on Calendar"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => openEditBook(b)} className="p-1 text-[var(--text-muted)] hover:text-brand" aria-label="Edit book">
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => setConfirmDeleteBook(b)} className="p-1 text-[var(--text-muted)] hover:text-rose-500" aria-label="Delete book">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SESSIONS */}
      {data && tab === 'sessions' && (
        <div className="surface-card rounded-xl overflow-hidden">
          {data.sessions.length === 0 ? (
            <div className="p-10 text-center text-xs text-[var(--text-muted)]">
              No reading sessions logged yet. Click &ldquo;Log session&rdquo; on any book in your bookshelf.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">Date</th>
                    <th className="text-left px-4 py-2.5 font-medium">Book</th>
                    <th className="text-left px-4 py-2.5 font-medium">Pages</th>
                    <th className="text-right px-4 py-2.5 font-medium">Duration</th>
                    <th className="text-left px-4 py-2.5 font-medium">Notes</th>
                    <th className="text-right px-4 py-2.5 font-medium"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.sessions.map((s) => {
                    const bk = bookMap.get(s.bookId);
                    return (
                      <tr key={s.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="px-4 py-3 font-mono-num whitespace-nowrap">{formatDate(s.date)}</td>
                        <td className="px-4 py-3 font-medium">{bk?.title || 'Book'}</td>
                        <td className="px-4 py-3 font-mono-num whitespace-nowrap">
                          p.{s.startPage}–{s.endPage} <span className="text-[var(--text-muted)]">(+{s.pagesRead})</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num whitespace-nowrap">{s.durationMinutes} min</td>
                        <td className="px-4 py-3 text-[var(--text-muted)] max-w-xs truncate">{s.notes || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => void deleteSession(s.id)} className="p-1 text-[var(--text-muted)] hover:text-rose-500" aria-label="Delete session">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* GOALS & INSIGHTS */}
      {data && tab === 'goals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={saveGoals} className="surface-card rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold">Reading Targets</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-[var(--text-muted)]">Books / year</span>
                <input type="number" min={1} max={365} value={goalsForm.annualBookTarget} onChange={(e) => setGoalsForm((f) => ({ ...f, annualBookTarget: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Books / month</span>
                <input type="number" min={1} max={50} value={goalsForm.monthlyBookTarget} onChange={(e) => setGoalsForm((f) => ({ ...f, monthlyBookTarget: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Pages / day</span>
                <input type="number" min={1} max={500} value={goalsForm.dailyPagesTarget} onChange={(e) => setGoalsForm((f) => ({ ...f, dailyPagesTarget: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Minutes / day</span>
                <input type="number" min={5} max={600} value={goalsForm.dailyMinutesTarget} onChange={(e) => setGoalsForm((f) => ({ ...f, dailyMinutesTarget: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={goalsForm.syncToGoals}
                onChange={(e) => setGoalsForm((f) => ({ ...f, syncToGoals: e.target.checked }))}
                className="accent-brand"
              />
              Sync annual reading challenge to LifeOS Goals
            </label>
            <button type="submit" className="life-btn-primary !text-xs">Save reading goals</button>
          </form>

          <div className="surface-card rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold">Reading Insights</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
                <p className="text-[var(--text-muted)]">Avg completion time</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">
                  {data.insights.avgCompletionDays !== null ? `${data.insights.avgCompletionDays}d` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
                <p className="text-[var(--text-muted)]">30-day consistency</p>
                <p className="mt-1 text-lg font-semibold font-mono-num">{data.insights.consistencyPct30d}%</p>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium">Top genres</p>
              {data.insights.genres.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Start reading to see genre patterns.</p>
              ) : (
                data.insights.genres.slice(0, 6).map((g) => (
                  <div key={g.genre} className="flex justify-between text-xs border-b border-[var(--border-subtle)] pb-1 last:border-0">
                    <span>{g.genre}</span>
                    <span className="font-mono-num text-[var(--text-muted)]">{g.count} book(s)</span>
                  </div>
                ))
              )}
            </div>
            {data.insights.authors.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium">Authors explored</p>
                <div className="flex flex-wrap gap-1.5">
                  {data.insights.authors.map((a) => (
                    <span key={a.author} className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 text-[11px]">
                      {a.author} ({a.count})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Book Modal */}
      <ModalShell open={bookModalOpen} onClose={() => setBookModalOpen(false)} title={editingBook ? 'Edit book' : 'Add book to shelf'}>
        {!editingBook && (
          <div className="flex gap-1 rounded-lg bg-[var(--surface-sunken)] p-0.5 mb-3 text-xs">
            <button
              type="button"
              onClick={() => setAddMode('search')}
              className={`flex-1 py-1.5 rounded-md font-medium ${addMode === 'search' ? 'bg-[var(--surface)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
            >
              Search Open Library
            </button>
            <button
              type="button"
              onClick={() => setAddMode('manual')}
              className={`flex-1 py-1.5 rounded-md font-medium ${addMode === 'manual' ? 'bg-[var(--surface)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
            >
              Manual entry
            </button>
          </div>
        )}

        {addMode === 'search' && !editingBook ? (
          <div className="space-y-3 text-xs">
            <form onSubmit={searchOpenLibrary} className="flex gap-2">
              <input
                value={olQuery}
                onChange={(e) => setOlQuery(e.target.value)}
                placeholder="Search title, author, or ISBN..."
                className="life-input"
              />
              <button type="submit" disabled={olSearching} className="life-btn-primary !text-xs shrink-0">
                {olSearching ? 'Searching...' : 'Search'}
              </button>
            </form>
            {olError && <p className="text-amber-600 dark:text-amber-400">{olError}</p>}
            <div className="max-h-72 overflow-y-auto space-y-2">
              {olResults.map((r, i) => (
                <button
                  key={`${r.title}-${i}`}
                  type="button"
                  onClick={() => selectSearchResult(r)}
                  className="w-full text-left flex gap-3 rounded-lg border border-[var(--border-subtle)] hover:border-brand p-2.5 transition-colors"
                >
                  {r.coverUrl && isSafeCover(r.coverUrl) ? (
                    <img src={r.coverUrl} alt={r.title} className="w-10 h-14 object-cover rounded shrink-0" />
                  ) : (
                    <div className="w-10 h-14 rounded bg-[var(--surface-sunken)] flex items-center justify-center shrink-0">
                      <BookOpen className="h-4 w-4 text-[var(--text-muted)]" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{r.title}</p>
                    <p className="text-[var(--text-muted)] truncate">{r.author || 'Unknown author'}</p>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                      {r.publishedYear || '—'}{r.totalPages > 0 ? ` · ${r.totalPages} pages` : ''}{r.genre ? ` · ${r.genre}` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={saveBook} className="space-y-3 text-xs">
            <label className="block">
              <span className="text-[var(--text-muted)]">Title</span>
              <input required value={bookForm.title} onChange={(e) => setBookForm((f) => ({ ...f, title: e.target.value }))} className="life-input mt-1" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[var(--text-muted)]">Author</span>
                <input value={bookForm.author} onChange={(e) => setBookForm((f) => ({ ...f, author: e.target.value }))} className="life-input mt-1" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Genre</span>
                <select value={bookForm.genre} onChange={(e) => setBookForm((f) => ({ ...f, genre: e.target.value }))} className="life-input mt-1">
                  {availableGenres.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-[var(--text-muted)]">Status</span>
                <select value={bookForm.status} onChange={(e) => setBookForm((f) => ({ ...f, status: e.target.value as BookStatus }))} className="life-input mt-1">
                  <option value="want_to_read">Want to Read</option>
                  <option value="currently_reading">Reading</option>
                  <option value="completed">Completed</option>
                  <option value="on_hold">On Hold</option>
                  <option value="abandoned">Abandoned</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Total pages</span>
                <input type="number" min={0} value={bookForm.totalPages} onChange={(e) => setBookForm((f) => ({ ...f, totalPages: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Current page</span>
                <input type="number" min={0} value={bookForm.currentPage} onChange={(e) => setBookForm((f) => ({ ...f, currentPage: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-[var(--text-muted)]">Start date</span>
                <DateInput value={bookForm.startDate} onChange={(v) => setBookForm((f) => ({ ...f, startDate: v }))} className="life-input mt-1 font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Finished</span>
                <DateInput value={bookForm.completionDate} onChange={(v) => setBookForm((f) => ({ ...f, completionDate: v }))} className="life-input mt-1 font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">Rating (0–5)</span>
                <input type="number" min={0} max={5} step="0.5" value={bookForm.rating} onChange={(e) => setBookForm((f) => ({ ...f, rating: e.target.value }))} className="life-input mt-1 font-mono-num" />
              </label>
            </div>
            <label className="block">
              <span className="text-[var(--text-muted)]">Cover URL (optional)</span>
              <input value={bookForm.coverUrl} onChange={(e) => setBookForm((f) => ({ ...f, coverUrl: e.target.value }))} placeholder="https://..." className="life-input mt-1" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Review / notes</span>
              <textarea rows={2} value={bookForm.review} onChange={(e) => setBookForm((f) => ({ ...f, review: e.target.value }))} className="life-input mt-1" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookModalOpen(false)} className="life-btn-secondary !text-xs">Cancel</button>
              <button type="submit" className="life-btn-primary !text-xs">{editingBook ? 'Save changes' : 'Add book'}</button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Delete confirmation */}
      <ModalShell open={Boolean(confirmDeleteBook)} onClose={() => setConfirmDeleteBook(null)} title="Remove book?">
        <div className="space-y-4 text-xs">
          <p className="text-[var(--text-secondary)]">
            Permanently remove <strong>{confirmDeleteBook?.title}</strong> along with its reading sessions and notes?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmDeleteBook(null)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="button" onClick={() => confirmDeleteBook && void deleteBook(confirmDeleteBook)} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-700">
              Remove
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Log Reading Session Modal */}
      <ModalShell open={Boolean(sessionBook)} onClose={() => setSessionBook(null)} title={`Log reading — ${sessionBook?.title || ''}`}>
        <form onSubmit={saveSession} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[var(--text-muted)]">Date</span>
              <DateInput value={sessionForm.date} onChange={(v) => setSessionForm((f) => ({ ...f, date: v }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Duration (minutes)</span>
              <input type="number" required min={1} max={1440} value={sessionForm.durationMinutes} onChange={(e) => setSessionForm((f) => ({ ...f, durationMinutes: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[var(--text-muted)]">Start page</span>
              <input type="number" required min={0} value={sessionForm.startPage} onChange={(e) => setSessionForm((f) => ({ ...f, startPage: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">End page</span>
              <input type="number" required min={0} value={sessionForm.endPage} onChange={(e) => setSessionForm((f) => ({ ...f, endPage: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
          </div>
          <label className="block">
            <span className="text-[var(--text-muted)]">Notes (optional)</span>
            <textarea rows={2} value={sessionForm.notes} onChange={(e) => setSessionForm((f) => ({ ...f, notes: e.target.value }))} className="life-input mt-1" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSessionBook(null)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="submit" className="life-btn-primary !text-xs">Save session</button>
          </div>
        </form>
      </ModalShell>

      {/* Book Notes & Quotes Modal */}
      <ModalShell open={Boolean(notesBook)} onClose={() => setNotesBook(null)} title={`Notes & Quotes — ${notesBook?.title || ''}`}>
        <div className="space-y-4 text-xs">
          <form onSubmit={addNote} className="space-y-2.5 border-b border-[var(--border-subtle)] pb-4">
            <div className="grid grid-cols-3 gap-2">
              <select value={noteForm.noteType} onChange={(e) => setNoteForm((f) => ({ ...f, noteType: e.target.value as 'note' | 'quote' }))} className="life-input">
                <option value="quote">Favourite quote</option>
                <option value="note">Note / takeaway</option>
              </select>
              <input type="number" min={0} placeholder="Page" value={noteForm.pageNumber} onChange={(e) => setNoteForm((f) => ({ ...f, pageNumber: e.target.value }))} className="life-input font-mono-num" />
              <input placeholder="Chapter" value={noteForm.chapter} onChange={(e) => setNoteForm((f) => ({ ...f, chapter: e.target.value }))} className="life-input" />
            </div>
            <textarea
              rows={2}
              required
              placeholder={noteForm.noteType === 'quote' ? 'Capture a line worth remembering...' : 'Summarize a key takeaway...'}
              value={noteForm.content}
              onChange={(e) => setNoteForm((f) => ({ ...f, content: e.target.value }))}
              className="life-input"
            />
            <div className="flex justify-end">
              <button type="submit" className="life-btn-primary !text-xs">Save {noteForm.noteType}</button>
            </div>
          </form>

          <div className="max-h-64 overflow-y-auto space-y-2">
            {activeBookNotes.length === 0 ? (
              <p className="text-center text-[var(--text-muted)] py-4">No notes or quotes saved yet.</p>
            ) : (
              activeBookNotes.map((n) => (
                <div key={n.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[10px] font-medium uppercase tracking-wide text-brand">
                      {n.noteType}{n.pageNumber ? ` · p.${n.pageNumber}` : ''}{n.chapter ? ` · ${n.chapter}` : ''}
                    </span>
                    <button type="button" onClick={() => void deleteNote(n.id)} className="text-[var(--text-muted)] hover:text-rose-500" aria-label="Delete note">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <p className={n.noteType === 'quote' ? 'italic text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}>
                    {n.noteType === 'quote' ? `“${n.content}”` : n.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </ModalShell>

      {/* Schedule Reading Modal */}
      <ModalShell open={Boolean(scheduleBook)} onClose={() => setScheduleBook(null)} title={`Schedule — ${scheduleBook?.title || ''}`}>
        <form onSubmit={scheduleSession} className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="text-[var(--text-muted)]">Date</span>
              <DateInput value={scheduleForm.date} onChange={(v) => setScheduleForm((f) => ({ ...f, date: v }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Time (24h)</span>
              <TimeInput value={scheduleForm.startTime} onChange={(v) => setScheduleForm((f) => ({ ...f, startTime: v }))} className="life-input mt-1 font-mono-num" />
            </label>
            <label className="block">
              <span className="text-[var(--text-muted)]">Minutes</span>
              <input type="number" min={15} max={180} value={scheduleForm.durationMinutes} onChange={(e) => setScheduleForm((f) => ({ ...f, durationMinutes: e.target.value }))} className="life-input mt-1 font-mono-num" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setScheduleBook(null)} className="life-btn-secondary !text-xs">Cancel</button>
            <button type="submit" className="life-btn-primary !text-xs">Add to Calendar</button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
