import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { bookNotes, books, calendarEvents, goals, readingGoals, readingSessions } from '../db/schema.ts';
import { getTodayIsoIst, isValidIsoDateString } from '../lib/dateTimeFormat.ts';
import { computeReadingInsights } from '../lib/readingHelpers.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { isSafeHttpUrl } from './validation.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDateString, 'Invalid date');

const readingGoalsPatchSchema = z.object({
  annualBookTarget: z.coerce.number().int().min(1).max(365).optional(),
  monthlyBookTarget: z.coerce.number().int().min(1).max(50).optional(),
  dailyPagesTarget: z.coerce.number().int().min(1).max(500).optional(),
  dailyMinutesTarget: z.coerce.number().int().min(5).max(600).optional(),
  syncToGoals: z.boolean().optional(),
});

const bookCreateSchema = z.object({
  title: z.string().trim().min(1).max(240),
  author: z.string().trim().max(180).optional().default(''),
  coverUrl: z.string().max(500).refine(isSafeHttpUrl, 'Invalid cover URL').optional().default(''),
  genre: z.string().trim().min(1).max(80).optional().default('General'),
  isbn: z.string().trim().max(40).optional().default(''),
  publisher: z.string().trim().max(120).optional().default(''),
  publishedYear: z.string().trim().max(16).optional().default(''),
  totalPages: z.coerce.number().int().min(0).max(20000).optional().default(0),
  currentPage: z.coerce.number().int().min(0).max(20000).optional().default(0),
  status: z.enum(['want_to_read', 'currently_reading', 'completed', 'on_hold', 'abandoned']).optional().default('want_to_read'),
  startDate: isoDateSchema.nullable().optional(),
  completionDate: isoDateSchema.nullable().optional(),
  rating: z.coerce.number().min(0).max(5).nullable().optional(),
  review: z.string().max(4000).optional().default(''),
  externalSource: z.enum(['manual', 'open_library', 'google_books']).optional().default('manual'),
  notes: z.string().max(4000).optional().default(''),
});

const bookUpdateSchema = bookCreateSchema.partial();

const sessionCreateSchema = z.object({
  date: isoDateSchema,
  startPage: z.coerce.number().int().min(0).max(20000),
  endPage: z.coerce.number().int().min(0).max(20000),
  durationMinutes: z.coerce.number().int().min(1).max(1440),
  notes: z.string().max(1000).optional().default(''),
});

const noteCreateSchema = z.object({
  noteType: z.enum(['note', 'quote']).optional().default('note'),
  content: z.string().trim().min(1).max(4000),
  pageNumber: z.coerce.number().int().min(0).max(20000).nullable().optional(),
  chapter: z.string().trim().max(160).optional().default(''),
});

async function ensureReadingGoals(uid: string) {
  const existing = await db.select().from(readingGoals).where(eq(readingGoals.userId, uid)).limit(1);
  if (existing[0]) return existing[0];
  await db.insert(readingGoals).values({ userId: uid }).onConflictDoNothing();
  const created = await db.select().from(readingGoals).where(eq(readingGoals.userId, uid)).limit(1);
  return created[0];
}

async function syncLinkedReadingGoal(uid: string) {
  const rg = await ensureReadingGoals(uid);
  if (!rg.linkedGoalId) return;
  const year = Number(getTodayIsoIst().slice(0, 4));
  const userBooks = await db.select().from(books).where(eq(books.userId, uid));
  const completedCount = userBooks.filter(
    (b) => b.status === 'completed' && b.completionDate?.startsWith(`${year}-`),
  ).length;
  const pct = rg.annualBookTarget > 0 ? Math.min(100, Math.round((completedCount / rg.annualBookTarget) * 100)) : 0;
  await db
    .update(goals)
    .set({
      currentValue: String(completedCount),
      targetValue: String(rg.annualBookTarget),
      progressPercent: pct,
      status: completedCount >= rg.annualBookTarget ? 'completed' : 'active',
      updatedAt: new Date(),
    })
    .where(and(eq(goals.id, rg.linkedGoalId), eq(goals.userId, uid)));
}

router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = getTodayIsoIst();
    const year = Number(req.query.year) || Number(today.slice(0, 4));

    const [rg, bookRows, sessionRows, noteRows] = await Promise.all([
      ensureReadingGoals(uid),
      db.select().from(books).where(eq(books.userId, uid)).orderBy(desc(books.updatedAt)),
      db.select().from(readingSessions).where(eq(readingSessions.userId, uid)).orderBy(desc(readingSessions.date), desc(readingSessions.createdAt)),
      db.select().from(bookNotes).where(eq(bookNotes.userId, uid)).orderBy(desc(bookNotes.createdAt)),
    ]);

    const insights = computeReadingInsights(bookRows, sessionRows, today, year);

    const enrichedBooks = bookRows.map((b) => {
      const bSessions = sessionRows.filter((s) => s.bookId === b.id);
      const bNotes = noteRows.filter((n) => n.bookId === b.id);
      const totalMins = bSessions.reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);
      const progressPct =
        b.status === 'completed'
          ? 100
          : b.totalPages > 0
            ? Math.min(100, Math.round((Math.min(b.currentPage, b.totalPages) / b.totalPages) * 100))
            : 0;
      return {
        ...b,
        rating: b.rating !== null ? Number(b.rating) : null,
        progressPct,
        sessionsCount: bSessions.length,
        totalMinutes: totalMins,
        notesCount: bNotes.length,
      };
    });

    res.json({
      year,
      goals: rg,
      insights,
      books: enrichedBooks,
      sessions: sessionRows.slice(0, 100),
      notes: noteRows.slice(0, 200),
    });
  } catch (err) {
    console.error('Reading overview error:', err);
    res.status(500).json({ error: 'Could not load reading tracker.' });
  }
});

router.patch('/goals', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = readingGoalsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reading goal values.' });
      return;
    }
    const existing = await ensureReadingGoals(uid);
    let linkedGoalId = existing.linkedGoalId;
    const nextAnnual = parsed.data.annualBookTarget ?? existing.annualBookTarget;

    if (parsed.data.syncToGoals && !linkedGoalId) {
      const year = Number(getTodayIsoIst().slice(0, 4));
      const gid = genId('goal');
      await db.insert(goals).values({
        id: gid,
        userId: uid,
        title: `Read ${nextAnnual} Books in ${year}`,
        description: 'Connected automatically to Books & Reading Tracker.',
        category: 'Books & Reading',
        priority: 'medium',
        status: 'active',
        targetDate: `${year}-12-31`,
        targetValue: String(nextAnnual),
        currentValue: '0',
        unit: 'books',
        progressPercent: 0,
      });
      linkedGoalId = gid;
    }

    const [updated] = await db
      .update(readingGoals)
      .set({
        ...(parsed.data.annualBookTarget !== undefined ? { annualBookTarget: parsed.data.annualBookTarget } : {}),
        ...(parsed.data.monthlyBookTarget !== undefined ? { monthlyBookTarget: parsed.data.monthlyBookTarget } : {}),
        ...(parsed.data.dailyPagesTarget !== undefined ? { dailyPagesTarget: parsed.data.dailyPagesTarget } : {}),
        ...(parsed.data.dailyMinutesTarget !== undefined ? { dailyMinutesTarget: parsed.data.dailyMinutesTarget } : {}),
        linkedGoalId,
        updatedAt: new Date(),
      })
      .where(eq(readingGoals.userId, uid))
      .returning();

    await syncLinkedReadingGoal(uid);
    res.json({ goals: updated });
  } catch (err) {
    console.error('Reading goals update error:', err);
    res.status(500).json({ error: 'Could not update reading goals.' });
  }
});

// Real external book metadata search via Open Library (no API key required, zero fabricated metadata)
router.get('/search', async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (q.length < 2) {
      res.status(400).json({ error: 'Enter at least 2 characters to search.' });
      return;
    }
    const url = new URL('https://openlibrary.org/search.json');
    url.searchParams.set('q', q);
    url.searchParams.set('limit', '10');
    url.searchParams.set('fields', 'title,author_name,first_publish_year,number_of_pages_median,isbn,cover_i,subject,publisher');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'LifeOS-Personal-Reader/1.0' },
    }).finally(() => clearTimeout(timer));

    if (!resp.ok) {
      res.status(502).json({ error: 'Open Library lookup is temporarily unavailable. You can add the book manually.' });
      return;
    }

    const json = (await resp.json()) as {
      docs?: Array<{
        title?: string;
        author_name?: string[];
        first_publish_year?: number;
        number_of_pages_median?: number;
        isbn?: string[];
        cover_i?: number;
        subject?: string[];
        publisher?: string[];
      }>;
    };

    const results = (json.docs || [])
      .filter((d) => Boolean(d.title))
      .slice(0, 10)
      .map((d) => ({
        title: String(d.title || '').slice(0, 240),
        author: Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(', ').slice(0, 180) : '',
        publishedYear: d.first_publish_year ? String(d.first_publish_year) : '',
        totalPages: typeof d.number_of_pages_median === 'number' && d.number_of_pages_median > 0 ? Math.round(d.number_of_pages_median) : 0,
        isbn: Array.isArray(d.isbn) && d.isbn[0] ? String(d.isbn[0]).slice(0, 40) : '',
        publisher: Array.isArray(d.publisher) && d.publisher[0] ? String(d.publisher[0]).slice(0, 120) : '',
        coverUrl: typeof d.cover_i === 'number' ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
        genre: Array.isArray(d.subject) && d.subject[0] ? String(d.subject[0]).slice(0, 60) : 'General',
        externalSource: 'open_library' as const,
      }));

    res.json({ results, source: 'open_library' });
  } catch (err) {
    console.error('Book search error:', err);
    res.status(502).json({ error: 'Could not reach Open Library right now. Add the book manually instead.' });
  }
});

router.post('/books', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = bookCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book data.' });
      return;
    }
    const d = parsed.data;
    const today = getTodayIsoIst();
    const currentPage =
      d.status === 'completed' && d.totalPages > 0
        ? d.totalPages
        : d.totalPages > 0
          ? Math.min(d.currentPage, d.totalPages)
          : d.currentPage;

    const [created] = await db
      .insert(books)
      .values({
        id: genId('book'),
        userId: uid,
        title: d.title,
        author: d.author,
        coverUrl: d.coverUrl,
        genre: d.genre,
        isbn: d.isbn,
        publisher: d.publisher,
        publishedYear: d.publishedYear,
        totalPages: d.totalPages,
        currentPage,
        status: d.status,
        startDate: d.startDate ?? (d.status === 'currently_reading' || d.status === 'completed' ? today : null),
        completionDate: d.completionDate ?? (d.status === 'completed' ? today : null),
        rating: d.rating !== null && d.rating !== undefined ? d.rating.toFixed(1) : null,
        review: d.review,
        externalSource: d.externalSource,
        notes: d.notes,
      })
      .returning();

    await syncLinkedReadingGoal(uid);
    res.status(201).json({ book: { ...created, rating: created.rating !== null ? Number(created.rating) : null } });
  } catch (err: unknown) {
    const code = (err as { code?: string; cause?: { code?: string } })?.code || (err as { cause?: { code?: string } })?.cause?.code;
    if (code === '23505') {
      res.status(409).json({ error: 'This book is already on your bookshelf.' });
      return;
    }
    console.error('Create book error:', err);
    res.status(500).json({ error: 'Could not add book.' });
  }
});

router.patch('/books/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = bookUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book update.' });
      return;
    }
    const existing = await db
      .select()
      .from(books)
      .where(and(eq(books.id, req.params.id), eq(books.userId, uid)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const d = parsed.data;
    const today = getTodayIsoIst();
    const totalPages = d.totalPages ?? existing[0].totalPages;
    const status = d.status ?? existing[0].status;
    let currentPage = d.currentPage ?? existing[0].currentPage;
    if (status === 'completed' && totalPages > 0 && d.currentPage === undefined) currentPage = totalPages;
    if (totalPages > 0) currentPage = Math.min(currentPage, totalPages);

    const [updated] = await db
      .update(books)
      .set({
        ...(d.title !== undefined ? { title: d.title } : {}),
        ...(d.author !== undefined ? { author: d.author } : {}),
        ...(d.coverUrl !== undefined ? { coverUrl: d.coverUrl } : {}),
        ...(d.genre !== undefined ? { genre: d.genre } : {}),
        ...(d.isbn !== undefined ? { isbn: d.isbn } : {}),
        ...(d.publisher !== undefined ? { publisher: d.publisher } : {}),
        ...(d.publishedYear !== undefined ? { publishedYear: d.publishedYear } : {}),
        totalPages,
        currentPage,
        status,
        startDate: d.startDate !== undefined ? d.startDate : (existing[0].startDate || (status === 'currently_reading' ? today : null)),
        completionDate: d.completionDate !== undefined ? d.completionDate : (status === 'completed' ? (existing[0].completionDate || today) : null),
        ...(d.rating !== undefined ? { rating: d.rating !== null ? d.rating.toFixed(1) : null } : {}),
        ...(d.review !== undefined ? { review: d.review } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(books.id, existing[0].id))
      .returning();

    await syncLinkedReadingGoal(uid);
    res.json({ book: { ...updated, rating: updated.rating !== null ? Number(updated.rating) : null } });
  } catch (err) {
    console.error('Update book error:', err);
    res.status(500).json({ error: 'Could not update book.' });
  }
});

router.delete('/books/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(books)
      .where(and(eq(books.id, req.params.id), eq(books.userId, uid)))
      .returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    await syncLinkedReadingGoal(uid);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete book error:', err);
    res.status(500).json({ error: 'Could not delete book.' });
  }
});

router.post('/books/:id/sessions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = sessionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reading session.' });
      return;
    }
    const { date, startPage, endPage, durationMinutes, notes } = parsed.data;
    if (endPage < startPage) {
      res.status(400).json({ error: 'Ending page cannot be earlier than starting page.' });
      return;
    }
    const pagesRead = endPage - startPage;

    const result = await db.transaction(async (tx) => {
      const found = await tx
        .select()
        .from(books)
        .where(and(eq(books.id, req.params.id), eq(books.userId, uid)))
        .limit(1);
      if (!found[0]) return null;
      const b = found[0];

      const [session] = await tx
        .insert(readingSessions)
        .values({
          id: genId('rses'),
          userId: uid,
          bookId: b.id,
          date,
          startPage,
          endPage,
          pagesRead,
          durationMinutes,
          notes,
        })
        .returning();

      const nextPage = b.totalPages > 0 ? Math.min(b.totalPages, Math.max(b.currentPage, endPage)) : Math.max(b.currentPage, endPage);
      const reachedEnd = b.totalPages > 0 && nextPage >= b.totalPages;
      const nextStatus = reachedEnd
        ? 'completed'
        : b.status === 'want_to_read' || b.status === 'on_hold'
          ? 'currently_reading'
          : b.status;

      const [updatedBook] = await tx
        .update(books)
        .set({
          currentPage: nextPage,
          status: nextStatus,
          startDate: b.startDate || date,
          completionDate: reachedEnd ? (b.completionDate || date) : b.completionDate,
          updatedAt: new Date(),
        })
        .where(eq(books.id, b.id))
        .returning();

      return { session, updatedBook };
    });

    if (!result) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    await syncLinkedReadingGoal(uid);
    res.status(201).json({ session: result.session, book: result.updatedBook });
  } catch (err) {
    console.error('Log reading session error:', err);
    res.status(500).json({ error: 'Could not log reading session.' });
  }
});

router.delete('/sessions/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(readingSessions)
      .where(and(eq(readingSessions.id, req.params.id), eq(readingSessions.userId, uid)))
      .returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Reading session not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete session error:', err);
    res.status(500).json({ error: 'Could not delete reading session.' });
  }
});

router.get('/books/:id/notes', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(bookNotes)
      .where(and(eq(bookNotes.bookId, req.params.id), eq(bookNotes.userId, uid)))
      .orderBy(desc(bookNotes.createdAt));
    res.json({ notes: rows });
  } catch (err) {
    console.error('Load book notes error:', err);
    res.status(500).json({ error: 'Could not load notes.' });
  }
});

router.post('/books/:id/notes', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = noteCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid note.' });
      return;
    }
    const found = await db
      .select()
      .from(books)
      .where(and(eq(books.id, req.params.id), eq(books.userId, uid)))
      .limit(1);
    if (!found[0]) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const [note] = await db
      .insert(bookNotes)
      .values({
        id: genId('bnote'),
        userId: uid,
        bookId: found[0].id,
        noteType: parsed.data.noteType,
        content: parsed.data.content,
        pageNumber: parsed.data.pageNumber ?? null,
        chapter: parsed.data.chapter,
      })
      .returning();
    res.status(201).json({ note });
  } catch (err) {
    console.error('Create book note error:', err);
    res.status(500).json({ error: 'Could not save note.' });
  }
});

router.delete('/notes/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(bookNotes)
      .where(and(eq(bookNotes.id, req.params.id), eq(bookNotes.userId, uid)))
      .returning();
    if (!deleted.length) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete note error:', err);
    res.status(500).json({ error: 'Could not delete note.' });
  }
});

router.post('/schedule-session', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const date = isoDateSchema.parse(req.body?.date || getTodayIsoIst());
    const startTime = typeof req.body?.startTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.startTime) ? req.body.startTime : '21:30';
    const minutes = Math.max(15, Math.min(180, Number(req.body?.durationMinutes) || 30));
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? `Reading: ${req.body.title.trim().slice(0, 120)}` : 'Reading Session';
    const [h, m] = startTime.split(':').map(Number);
    const endTotal = Math.min(23 * 60 + 55, h * 60 + m + minutes);
    const endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;

    const [event] = await db
      .insert(calendarEvents)
      .values({
        id: genId('evt'),
        userId: uid,
        title,
        description: 'Scheduled from LifeOS Books & Reading.',
        category: 'Reading',
        eventType: 'flexible',
        date,
        startTime,
        endTime,
        color: '#2563eb',
        source: 'reading_module',
      })
      .returning();

    res.status(201).json({ event });
  } catch (err) {
    console.error('Schedule reading error:', err);
    res.status(500).json({ error: 'Could not schedule reading session.' });
  }
});

export default router;
