import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  calendarEvents,
  externalIntegrations,
  languageActivityLogs,
  languageDuolingoLogs,
  languageLessonProgress,
  languageMilestones,
  languagePractice,
  languagePreferences,
  languageQuizAttempts,
  languageResources,
  languageTracks,
  languageTutorMessages,
  languageVocabularyReviews,
  vocabulary,
} from '../db/schema.ts';
import {
  LANGUAGE_CURRICULA,
  SUPPORTED_LANGUAGES,
  flattenRoadmapLessons,
  isSupportedLanguage,
  type SupportedLanguage,
} from '../lib/languageCurriculum.ts';
import {
  addDaysIsoDate,
  computeLanguageStreak,
  computeLearningStatus,
  computeNextSrs,
  daysBetweenIso,
  isVocabMastered,
  type SrsRating,
} from '../lib/languageSrs.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { aiProvider, AiServiceError } from './aiProvider.ts';
import { formatDate } from '../lib/dateTimeFormat.ts';

const router = Router();
router.use(requireAuth);

const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hhmmSchema = z.string().regex(/^\d{2}:\d{2}$/);

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function sendErr(res: { status: (c: number) => { json: (b: unknown) => void } }, err: unknown, fallback = 'Operation failed') {
  if (err instanceof AiServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  console.error('LanguageHub error:', err);
  res.status(500).json({ error: fallback });
}

function normalizeLanguageColor(lang: SupportedLanguage): string {
  switch (lang) {
    case 'French':
      return '#2563eb';
    case 'Tamil':
      return '#d97706';
    case 'Sanskrit':
      return '#ea580c';
    case 'German':
      return '#059669';
    case 'Spanish':
      return '#e11d48';
  }
}

function addMinutesToHhmm(hhmm: string, addMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = Math.min(23 * 60 + 55, (Number(hStr) || 0) * 60 + (Number(mStr) || 0) + addMinutes);
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function defaultLevelForLanguage(lang: SupportedLanguage): string {
  if (lang === 'Tamil') return 'Level 1: Foundations';
  if (lang === 'Sanskrit') return 'Level 1: Foundations';
  return 'A1';
}

function normalizeTrackLanguage(raw: string): SupportedLanguage | null {
  const lower = raw.trim().toLowerCase();
  return SUPPORTED_LANGUAGES.find((l) => l.toLowerCase() === lower) ?? null;
}

async function ensureUserLanguagesAndResources(uid: string) {
  const existingTracks = await db
    .select()
    .from(languageTracks)
    .where(eq(languageTracks.userId, uid))
    .orderBy(asc(languageTracks.createdAt));

  const trackByLang = new Map<SupportedLanguage, typeof existingTracks[number]>();
  for (const t of existingTracks) {
    const lang = normalizeTrackLanguage(t.language);
    if (lang && !trackByLang.has(lang)) {
      trackByLang.set(lang, t);
    }
  }

  for (const lang of SUPPORTED_LANGUAGES) {
    if (!trackByLang.has(lang)) {
      const [inserted] = await db
        .insert(languageTracks)
        .values({
          id: genId('ltrack'),
          userId: uid,
          language: lang,
          currentLevel: defaultLevelForLanguage(lang),
          dailyGoalMinutes: 20,
          weeklyTargetMinutes: 140,
          priority: 'normal',
          learningStatus: 'not_started',
          skillFocus: LANGUAGE_CURRICULA[lang].skillTracks ?? [],
          streakDays: 0,
          milestones: [],
          notes: '',
        })
        .returning();
      trackByLang.set(lang, inserted);
    }
  }

  // Seed built-in resources idempotently (never overwrites user's edits or custom rows)
  const resourceInserts: Array<typeof languageResources.$inferInsert> = [];
  for (const lang of SUPPORTED_LANGUAGES) {
    const track = trackByLang.get(lang)!;
    for (const r of LANGUAGE_CURRICULA[lang].resources) {
      resourceInserts.push({
        id: genId('lres'),
        userId: uid,
        trackId: track.id,
        language: lang,
        title: r.title,
        url: r.url,
        description: r.description,
        category: r.category,
        isCurrentlyUsing: false,
        isBuiltIn: true,
        notes: '',
      });
    }
  }

  if (resourceInserts.length > 0) {
    await db
      .insert(languageResources)
      .values(resourceInserts)
      .onConflictDoNothing({
        target: [languageResources.userId, languageResources.language, languageResources.url],
      });
  }

  return SUPPORTED_LANGUAGES.map((lang) => trackByLang.get(lang)!);
}

interface ComputeInput {
  language: SupportedLanguage;
  track: typeof languageTracks.$inferSelect;
  today: string;
  practices: Array<typeof languagePractice.$inferSelect>;
  activities: Array<typeof languageActivityLogs.$inferSelect>;
  duolingoLogs: Array<typeof languageDuolingoLogs.$inferSelect>;
  vocabCards: Array<typeof vocabulary.$inferSelect>;
  vocabReviews: Array<typeof languageVocabularyReviews.$inferSelect>;
  lessons: Array<typeof languageLessonProgress.$inferSelect>;
  quizzes: Array<typeof languageQuizAttempts.$inferSelect>;
  milestones: Array<typeof languageMilestones.$inferSelect>;
  duolingoIntegration: typeof externalIntegrations.$inferSelect | null;
}

function computeTrackMetrics(input: ComputeInput) {
  const { language, track, today, practices, activities, duolingoLogs, vocabCards, vocabReviews, lessons, quizzes, milestones, duolingoIntegration } = input;
  const roadmapLessons = flattenRoadmapLessons(language);
  const totalLessonsCount = roadmapLessons.length;
  const completedLessonsCount = lessons.filter((l) => l.status === 'completed').length;
  const inProgressLessonsCount = lessons.filter((l) => l.status === 'in_progress').length;
  const revisionLessonsCount = lessons.filter((l) => l.status === 'needs_revision').length;

  const totalMinutes =
    practices.reduce((s, p) => s + (p.durationMinutes || 0), 0) +
    activities.reduce((s, a) => s + (a.durationMinutes || 0), 0) +
    duolingoLogs.reduce((s, d) => s + (d.durationMinutes || 0), 0);

  const weekStart = addDaysIsoDate(today, -6);
  const weeklyMinutes =
    practices.filter((p) => p.date >= weekStart).reduce((s, p) => s + (p.durationMinutes || 0), 0) +
    activities.filter((a) => a.date >= weekStart).reduce((s, a) => s + (a.durationMinutes || 0), 0) +
    duolingoLogs.filter((d) => d.practiceDate >= weekStart).reduce((s, d) => s + (d.durationMinutes || 0), 0);

  const todayMinutes =
    practices.filter((p) => p.date === today).reduce((s, p) => s + (p.durationMinutes || 0), 0) +
    activities.filter((a) => a.date === today).reduce((s, a) => s + (a.durationMinutes || 0), 0) +
    duolingoLogs.filter((d) => d.practiceDate === today).reduce((s, d) => s + (d.durationMinutes || 0), 0);

  const activityDates = [
    ...practices.map((p) => p.date),
    ...activities.map((a) => a.date),
    ...duolingoLogs.map((d) => d.practiceDate),
    ...vocabReviews.map((r) => r.reviewedDate),
    ...quizzes.map((q) => q.attemptedDate),
  ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));

  activityDates.sort();
  const lastPracticedDate = activityDates.length > 0 ? activityDates[activityDates.length - 1] : null;
  const daysSinceLastPractice = lastPracticedDate ? Math.max(0, daysBetweenIso(lastPracticedDate, today)) : null;
  const streakDays = computeLanguageStreak(activityDates, today);

  const vocabTotal = vocabCards.length;
  const vocabMastered = vocabCards.filter((c) => isVocabMastered(c)).length;
  const dueCardsCount = vocabCards.filter((c) => c.nextReviewDate <= today).length;

  const lessonPct = totalLessonsCount > 0 ? completedLessonsCount / totalLessonsCount : 0;
  const vocabPct = vocabTotal > 0 ? vocabMastered / Math.max(10, vocabTotal) : 0;
  const milestoneDone = milestones.filter((m) => m.completed).length;
  const legacyMilestoneDone = Array.isArray(track.milestones) ? track.milestones.filter((m) => m.completed).length : 0;
  const milestoneTotal = milestones.length || (Array.isArray(track.milestones) ? track.milestones.length : 0);
  const effectiveMilestoneDone = milestones.length > 0 ? milestoneDone : legacyMilestoneDone;
  const milestonePct = milestoneTotal > 0 ? effectiveMilestoneDone / milestoneTotal : 0;

  // Honest weighted overall progress (0 if nothing completed/mastered/logged)
  let overallProgressPct = 0;
  if (completedLessonsCount > 0 || vocabMastered > 0 || effectiveMilestoneDone > 0) {
    const weights = milestoneTotal > 0 ? { l: 0.55, v: 0.25, m: 0.2 } : { l: 0.7, v: 0.3, m: 0 };
    overallProgressPct = Math.min(100, Math.round((lessonPct * weights.l + vocabPct * weights.v + milestonePct * weights.m) * 100));
  }

  const nextNewMilestone = milestones
    .filter((m) => !m.completed)
    .sort((a, b) => (a.targetDate || '9999-12-31').localeCompare(b.targetDate || '9999-12-31'))[0];
  const nextLegacyMilestone =
    !nextNewMilestone && Array.isArray(track.milestones) ? track.milestones.find((m) => !m.completed) : null;
  const nextLesson = roadmapLessons.find((rl) => !lessons.some((l) => l.lessonKey === rl.key && l.status === 'completed'));

  const status = computeLearningStatus({
    totalMinutes,
    lessonsCompleted: completedLessonsCount,
    vocabCount: vocabTotal,
    streakDays,
    dueCardsCount,
    revisionLessonsCount,
    daysSinceLastPractice,
  });

  const avgQuizPct =
    quizzes.length > 0
      ? Math.round(
          quizzes.reduce((sum, q) => sum + (q.maxScore > 0 ? (q.score / q.maxScore) * 100 : 0), 0) / quizzes.length,
        )
      : null;

  const meta = LANGUAGE_CURRICULA[language];
  const tamilTrackBreakdown =
    language === 'Tamil' && meta.skillTracks
      ? meta.skillTracks.map((trackName) => {
          const trackLessons = roadmapLessons.filter((l) => l.trackLabel === trackName);
          const done = trackLessons.filter((l) => lessons.some((p) => p.lessonKey === l.key && p.status === 'completed')).length;
          return {
            name: trackName,
            completed: done,
            total: trackLessons.length,
            percent: trackLessons.length > 0 ? Math.round((done / trackLessons.length) * 100) : 0,
          };
        })
      : [];

  return {
    language,
    nativeName: meta.nativeName,
    flag: meta.flag,
    accentClass: meta.accentClass,
    framework: meta.framework,
    frameworkLabel: meta.frameworkLabel,
    levelOptions: meta.levelOptions,
    hasDuolingo: Boolean(meta.duolingoCourseUrl),
    duolingoCourseUrl: meta.duolingoCourseUrl ?? null,
    duolingoLinked: Boolean(duolingoIntegration && duolingoIntegration.status !== 'disconnected'),
    duolingoStatus: duolingoIntegration?.status ?? 'not_linked',
    track: {
      id: track.id,
      language,
      currentLevel: track.currentLevel,
      dailyGoalMinutes: track.dailyGoalMinutes,
      weeklyTargetMinutes: track.weeklyTargetMinutes,
      priority: track.priority,
      assessmentDate: track.assessmentDate,
      learningStatus: status,
      skillFocus: Array.isArray(track.skillFocus) ? track.skillFocus : [],
      notes: track.notes,
    },
    metrics: {
      overallProgressPct,
      streakDays,
      totalMinutes,
      totalHours: +(totalMinutes / 60).toFixed(1),
      todayMinutes,
      weeklyMinutes,
      lessonsCompleted: completedLessonsCount,
      lessonsInProgress: inProgressLessonsCount,
      lessonsNeedsRevision: revisionLessonsCount,
      lessonsTotal: totalLessonsCount,
      vocabTotal,
      vocabMastered,
      dueCardsCount,
      avgQuizPct,
      quizzesCount: quizzes.length,
      milestonesCompleted: effectiveMilestoneDone,
      milestonesTotal: milestoneTotal,
      lastPracticedDate,
      daysSinceLastPractice,
      nextMilestone: nextNewMilestone
        ? { title: nextNewMilestone.title, targetDate: nextNewMilestone.targetDate }
        : nextLegacyMilestone
          ? { title: nextLegacyMilestone.title, targetDate: null }
          : nextLesson
            ? { title: `Lesson: ${nextLesson.title}`, targetDate: null }
            : null,
      tamilTrackBreakdown,
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Overview (5 languages)
// ---------------------------------------------------------------------------

router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = todayIso();
    const tracks = await ensureUserLanguagesAndResources(uid);
    const trackIds = tracks.map((t) => t.id);

    const [practices, activities, duoLogs, vocabCards, vocabReviews, lessons, quizzes, milestones, integrations, prefsRows] =
      await Promise.all([
        db.select().from(languagePractice).where(and(eq(languagePractice.userId, uid), inArray(languagePractice.trackId, trackIds))),
        db.select().from(languageActivityLogs).where(eq(languageActivityLogs.userId, uid)),
        db.select().from(languageDuolingoLogs).where(eq(languageDuolingoLogs.userId, uid)),
        db.select().from(vocabulary).where(eq(vocabulary.userId, uid)),
        db.select().from(languageVocabularyReviews).where(eq(languageVocabularyReviews.userId, uid)),
        db.select().from(languageLessonProgress).where(eq(languageLessonProgress.userId, uid)),
        db.select().from(languageQuizAttempts).where(eq(languageQuizAttempts.userId, uid)),
        db.select().from(languageMilestones).where(eq(languageMilestones.userId, uid)),
        db.select().from(externalIntegrations).where(eq(externalIntegrations.userId, uid)),
        db.select().from(languagePreferences).where(eq(languagePreferences.userId, uid)).limit(1),
      ]);

    const cards = SUPPORTED_LANGUAGES.map((lang) => {
      const track = tracks.find((t) => normalizeTrackLanguage(t.language) === lang)!;
      const providerKey = LANGUAGE_CURRICULA[lang].duolingoProviderKey;
      const duolingoIntegration = providerKey
        ? integrations.find((i) => i.provider === providerKey) ?? null
        : null;

      return computeTrackMetrics({
        language: lang,
        track,
        today,
        practices: practices.filter((p) => p.trackId === track.id),
        activities: activities.filter((a) => a.trackId === track.id || normalizeTrackLanguage(a.language) === lang),
        duolingoLogs: duoLogs.filter((d) => d.trackId === track.id || d.language === lang),
        vocabCards: vocabCards.filter((v) => v.trackId === track.id),
        vocabReviews: vocabReviews.filter((r) => r.trackId === track.id || r.language === lang),
        lessons: lessons.filter((l) => l.trackId === track.id || l.language === lang),
        quizzes: quizzes.filter((q) => q.trackId === track.id || q.language === lang),
        milestones: milestones.filter((m) => m.trackId === track.id || m.language === lang),
        duolingoIntegration,
      });
    });

    const summary = {
      totalHours: +cards.reduce((s, c) => s + c.metrics.totalHours, 0).toFixed(1),
      totalLessonsCompleted: cards.reduce((s, c) => s + c.metrics.lessonsCompleted, 0),
      totalVocabMastered: cards.reduce((s, c) => s + c.metrics.vocabMastered, 0),
      totalDueCards: cards.reduce((s, c) => s + c.metrics.dueCardsCount, 0),
      activeLanguages: cards.filter((c) => c.track.learningStatus !== 'not_started').length,
      needsRevisionCount: cards.filter((c) => c.track.learningStatus === 'needs_revision').length,
    };

    res.json({
      today,
      languages: cards,
      summary,
      preferences: prefsRows[0] ?? null,
    });
  } catch (err) {
    sendErr(res, err, 'Failed to load language overview');
  }
});

// ---------------------------------------------------------------------------
// 2. Track Settings (level, daily/weekly goals, priority, assessmentDate, notes)
// ---------------------------------------------------------------------------

const trackSettingsSchema = z.object({
  currentLevel: z.string().min(1).max(80).optional(),
  dailyGoalMinutes: z.number().int().min(5).max(300).optional(),
  weeklyTargetMinutes: z.number().int().min(15).max(2100).optional(),
  priority: z.enum(['high', 'normal', 'low', 'paused']).optional(),
  assessmentDate: isoDateSchema.nullable().optional(),
  skillFocus: z.array(z.string().min(1).max(60)).max(10).optional(),
  notes: z.string().max(1500).optional(),
});

router.patch('/tracks/:id/settings', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = trackSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid track settings payload.' });
      return;
    }
    const trackId = String(req.params['id']);
    const [existing] = await db
      .select()
      .from(languageTracks)
      .where(and(eq(languageTracks.id, trackId), eq(languageTracks.userId, uid)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Language track not found.' });
      return;
    }
    const updates: Partial<typeof languageTracks.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.currentLevel !== undefined) updates.currentLevel = parsed.data.currentLevel;
    if (parsed.data.dailyGoalMinutes !== undefined) {
      updates.dailyGoalMinutes = parsed.data.dailyGoalMinutes;
      if (parsed.data.weeklyTargetMinutes === undefined) {
        updates.weeklyTargetMinutes = parsed.data.dailyGoalMinutes * 7;
      }
    }
    if (parsed.data.weeklyTargetMinutes !== undefined) updates.weeklyTargetMinutes = parsed.data.weeklyTargetMinutes;
    if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;
    if (parsed.data.assessmentDate !== undefined) updates.assessmentDate = parsed.data.assessmentDate;
    if (parsed.data.skillFocus !== undefined) updates.skillFocus = parsed.data.skillFocus;
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;

    const [updated] = await db
      .update(languageTracks)
      .set(updates)
      .where(and(eq(languageTracks.id, trackId), eq(languageTracks.userId, uid)))
      .returning();
    res.json({ track: updated });
  } catch (err) {
    sendErr(res, err, 'Failed to update language settings');
  }
});

// ---------------------------------------------------------------------------
// 3. Dedicated Workspace
// ---------------------------------------------------------------------------

router.get('/workspace/:language', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rawLang = String(req.params['language']);
    if (!isSupportedLanguage(rawLang)) {
      res.status(400).json({ error: 'Unsupported language.' });
      return;
    }
    const language = rawLang;
    const today = todayIso();
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === language)!;
    const providerKey = LANGUAGE_CURRICULA[language].duolingoProviderKey;

    const [practices, activities, duoLogs, vocabCards, vocabReviews, lessons, quizzes, milestones, resources, tutorMessages, integrations] =
      await Promise.all([
        db
          .select()
          .from(languagePractice)
          .where(and(eq(languagePractice.userId, uid), eq(languagePractice.trackId, track.id)))
          .orderBy(desc(languagePractice.date), desc(languagePractice.createdAt))
          .limit(100),
        db
          .select()
          .from(languageActivityLogs)
          .where(and(eq(languageActivityLogs.userId, uid), eq(languageActivityLogs.trackId, track.id)))
          .orderBy(desc(languageActivityLogs.date), desc(languageActivityLogs.createdAt))
          .limit(100),
        db
          .select()
          .from(languageDuolingoLogs)
          .where(and(eq(languageDuolingoLogs.userId, uid), eq(languageDuolingoLogs.language, language)))
          .orderBy(desc(languageDuolingoLogs.practiceDate), desc(languageDuolingoLogs.createdAt))
          .limit(100),
        db
          .select()
          .from(vocabulary)
          .where(and(eq(vocabulary.userId, uid), eq(vocabulary.trackId, track.id)))
          .orderBy(asc(vocabulary.nextReviewDate)),
        db
          .select()
          .from(languageVocabularyReviews)
          .where(and(eq(languageVocabularyReviews.userId, uid), eq(languageVocabularyReviews.language, language)))
          .orderBy(desc(languageVocabularyReviews.createdAt))
          .limit(150),
        db
          .select()
          .from(languageLessonProgress)
          .where(and(eq(languageLessonProgress.userId, uid), eq(languageLessonProgress.language, language))),
        db
          .select()
          .from(languageQuizAttempts)
          .where(and(eq(languageQuizAttempts.userId, uid), eq(languageQuizAttempts.language, language)))
          .orderBy(desc(languageQuizAttempts.attemptedDate), desc(languageQuizAttempts.createdAt))
          .limit(100),
        db
          .select()
          .from(languageMilestones)
          .where(and(eq(languageMilestones.userId, uid), eq(languageMilestones.language, language)))
          .orderBy(asc(languageMilestones.createdAt)),
        db
          .select()
          .from(languageResources)
          .where(and(eq(languageResources.userId, uid), eq(languageResources.language, language)))
          .orderBy(desc(languageResources.isCurrentlyUsing), desc(languageResources.isBuiltIn), asc(languageResources.title)),
        db
          .select()
          .from(languageTutorMessages)
          .where(and(eq(languageTutorMessages.userId, uid), eq(languageTutorMessages.language, language)))
          .orderBy(asc(languageTutorMessages.createdAt))
          .limit(80),
        providerKey
          ? db
              .select({
                id: externalIntegrations.id,
                provider: externalIntegrations.provider,
                accountUsername: externalIntegrations.accountUsername,
                profileUrl: externalIntegrations.profileUrl,
                status: externalIntegrations.status,
                metadata: externalIntegrations.metadata,
                lastSyncedAt: externalIntegrations.lastSyncedAt,
                lastSyncStatus: externalIntegrations.lastSyncStatus,
              })
              .from(externalIntegrations)
              .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, providerKey)))
              .limit(1)
          : Promise.resolve([]),
      ]);

    const summary = computeTrackMetrics({
      language,
      track,
      today,
      practices,
      activities,
      duolingoLogs: duoLogs,
      vocabCards,
      vocabReviews,
      lessons,
      quizzes,
      milestones,
      duolingoIntegration: (integrations[0] as typeof externalIntegrations.$inferSelect | undefined) ?? null,
    });

    const duolingoStats = {
      totalSessions: duoLogs.length,
      totalMinutes: duoLogs.reduce((s, d) => s + d.durationMinutes, 0),
      totalXp: duoLogs.reduce((s, d) => s + d.xpEarned, 0),
      totalLessons: duoLogs.reduce((s, d) => s + d.lessonsCompleted, 0),
      manualLogsCount: duoLogs.filter((d) => d.dataSource === 'manual_log').length,
      importedLogsCount: duoLogs.filter((d) => d.dataSource === 'user_import').length,
      latestDuolingoScore: duoLogs.find((d) => d.duolingoScore !== null)?.duolingoScore ?? null,
      lastLogDate: duoLogs[0]?.practiceDate ?? null,
    };

    res.json({
      today,
      ...summary,
      curriculum: LANGUAGE_CURRICULA[language],
      lessonProgress: lessons,
      vocabulary: vocabCards.map((c) => ({ ...c, isMastered: isVocabMastered(c), isDue: c.nextReviewDate <= today })),
      vocabReviews,
      practices,
      activities,
      quizzes,
      milestones,
      resources,
      duolingoIntegration: integrations[0] ?? null,
      duolingoLogs: duoLogs,
      duolingoStats,
      tutorMessages,
    });
  } catch (err) {
    sendErr(res, err, 'Failed to load language workspace');
  }
});

// ---------------------------------------------------------------------------
// 4. Roadmap Lesson Progress
// ---------------------------------------------------------------------------

const lessonProgressSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  levelCode: z.string().max(40).optional(),
  skillType: z.string().max(40).optional(),
  status: z.enum(['not_started', 'in_progress', 'completed', 'needs_revision']),
  score: z.number().int().min(0).max(100).nullable().optional(),
  notes: z.string().max(1500).optional(),
});

router.put('/lessons/:lessonKey', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const lessonKey = String(req.params['lessonKey']).slice(0, 80);
    const parsed = lessonProgressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lesson progress payload.' });
      return;
    }
    const { language, status, score, notes } = parsed.data;
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === language)!;
    const roadmapLesson = flattenRoadmapLessons(language).find((l) => l.key === lessonKey);
    if (!roadmapLesson) {
      res.status(404).json({ error: 'Lesson key not found in curriculum.' });
      return;
    }

    const [saved] = await db
      .insert(languageLessonProgress)
      .values({
        id: genId('lprog'),
        userId: uid,
        trackId: track.id,
        language,
        lessonKey,
        levelCode: parsed.data.levelCode || roadmapLesson.levelCode,
        skillType: parsed.data.skillType || roadmapLesson.skillType,
        status,
        score: score ?? null,
        notes: notes ?? '',
        completedAt: status === 'completed' ? new Date() : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [languageLessonProgress.userId, languageLessonProgress.language, languageLessonProgress.lessonKey],
        set: {
          status,
          score: score ?? null,
          notes: notes ?? '',
          completedAt: status === 'completed' ? new Date() : null,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ progress: saved });
  } catch (err) {
    sendErr(res, err, 'Failed to save lesson progress');
  }
});

// ---------------------------------------------------------------------------
// 5. Vocabulary & SM-2 Spaced Repetition
// ---------------------------------------------------------------------------

const createVocabSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  term: z.string().trim().min(1).max(160),
  translation: z.string().trim().min(1).max(240),
  pronunciation: z.string().max(160).optional(),
  category: z.string().max(40).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  exampleSentence: z.string().max(400).optional(),
  notes: z.string().max(600).optional(),
});

router.post('/vocabulary', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = createVocabSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid language, term, and translation are required.' });
      return;
    }
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === parsed.data.language)!;

    const [created] = await db
      .insert(vocabulary)
      .values({
        id: genId('voc'),
        userId: uid,
        trackId: track.id,
        term: parsed.data.term,
        translation: parsed.data.translation,
        pronunciation: parsed.data.pronunciation ?? '',
        category: parsed.data.category || 'vocabulary',
        difficulty: parsed.data.difficulty || 'medium',
        exampleSentence: parsed.data.exampleSentence ?? '',
        notes: parsed.data.notes ?? '',
        nextReviewDate: todayIso(),
      })
      .returning();
    res.status(201).json({ card: { ...created, isMastered: false, isDue: true } });
  } catch (err) {
    sendErr(res, err, 'Failed to create vocabulary card');
  }
});

const reviewVocabSchema = z.object({
  rating: z.enum(['again', 'hard', 'good', 'easy']),
});

router.post('/vocabulary/:id/review', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const cardId = String(req.params['id']);
    const parsed = reviewVocabSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Rating must be again, hard, good, or easy.' });
      return;
    }

    const [card] = await db
      .select()
      .from(vocabulary)
      .where(and(eq(vocabulary.id, cardId), eq(vocabulary.userId, uid)))
      .limit(1);
    if (!card) {
      res.status(404).json({ error: 'Vocabulary card not found.' });
      return;
    }

    const [track] = await db
      .select()
      .from(languageTracks)
      .where(and(eq(languageTracks.id, card.trackId), eq(languageTracks.userId, uid)))
      .limit(1);

    const today = todayIso();
    const result = computeNextSrs(
      { easeFactor: card.easeFactor, intervalDays: card.intervalDays, repetitions: card.repetitions },
      parsed.data.rating as SrsRating,
      today,
    );

    const [updated] = await db
      .update(vocabulary)
      .set({
        easeFactor: result.easeFactor.toFixed(2),
        intervalDays: result.intervalDays,
        repetitions: result.repetitions,
        difficulty: result.difficulty,
        lastReviewedDate: result.lastReviewedDate,
        confidenceRating: result.confidenceRating,
        nextReviewDate: result.nextReviewDate,
        updatedAt: new Date(),
      })
      .where(and(eq(vocabulary.id, cardId), eq(vocabulary.userId, uid)))
      .returning();

    const language = (track && normalizeTrackLanguage(track.language)) || 'French';
    const [review] = await db
      .insert(languageVocabularyReviews)
      .values({
        id: genId('lrev'),
        userId: uid,
        trackId: card.trackId,
        cardId: card.id,
        language,
        rating: result.rating,
        quality: result.quality,
        previousIntervalDays: card.intervalDays,
        newIntervalDays: result.intervalDays,
        reviewedDate: today,
      })
      .returning();

    res.json({
      card: { ...updated, isMastered: isVocabMastered(updated), isDue: updated.nextReviewDate <= today },
      review,
    });
  } catch (err) {
    sendErr(res, err, 'Failed to review vocabulary card');
  }
});

router.delete('/vocabulary/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const cardId = String(req.params['id']);
    await db.delete(vocabulary).where(and(eq(vocabulary.id, cardId), eq(vocabulary.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to delete vocabulary card');
  }
});

// ---------------------------------------------------------------------------
// 6. Practice & Quiz Logs
// ---------------------------------------------------------------------------

const practiceSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  date: isoDateSchema.optional(),
  skill: z.enum(['vocabulary', 'grammar', 'reading', 'writing', 'listening', 'speaking', 'pronunciation', 'quiz', 'revision']),
  durationMinutes: z.number().int().min(1).max(360),
  score: z.string().max(40).optional(),
  notes: z.string().max(1000).optional(),
});

router.post('/practice', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = practiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid practice log payload.' });
      return;
    }
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === parsed.data.language)!;

    const [session] = await db
      .insert(languagePractice)
      .values({
        id: genId('lpr'),
        userId: uid,
        trackId: track.id,
        date: parsed.data.date || todayIso(),
        skill: parsed.data.skill,
        durationMinutes: parsed.data.durationMinutes,
        score: parsed.data.score ?? '',
        notes: parsed.data.notes ?? '',
      })
      .returning();
    res.status(201).json({ session });
  } catch (err) {
    sendErr(res, err, 'Failed to log practice session');
  }
});

router.delete('/practice/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(languagePractice)
      .where(and(eq(languagePractice.id, String(req.params['id'])), eq(languagePractice.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to delete practice session');
  }
});

const quizSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  levelCode: z.string().max(40).optional(),
  topic: z.string().trim().min(1).max(160),
  skill: z.string().max(40).optional(),
  score: z.number().int().min(0).max(1000),
  maxScore: z.number().int().min(1).max(1000),
  attemptedDate: isoDateSchema.optional(),
  notes: z.string().max(600).optional(),
});

router.post('/quizzes', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = quizSchema.safeParse(req.body);
    if (!parsed.success || parsed.data.score > parsed.data.maxScore) {
      res.status(400).json({ error: 'Invalid quiz score payload.' });
      return;
    }
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === parsed.data.language)!;

    const [attempt] = await db
      .insert(languageQuizAttempts)
      .values({
        id: genId('lquiz'),
        userId: uid,
        trackId: track.id,
        language: parsed.data.language,
        levelCode: parsed.data.levelCode || track.currentLevel,
        topic: parsed.data.topic,
        skill: parsed.data.skill || 'quiz',
        score: parsed.data.score,
        maxScore: parsed.data.maxScore,
        attemptedDate: parsed.data.attemptedDate || todayIso(),
        notes: parsed.data.notes ?? '',
      })
      .returning();
    res.status(201).json({ attempt });
  } catch (err) {
    sendErr(res, err, 'Failed to log quiz attempt');
  }
});

router.delete('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(languageQuizAttempts)
      .where(and(eq(languageQuizAttempts.id, String(req.params['id'])), eq(languageQuizAttempts.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to delete quiz attempt');
  }
});

// ---------------------------------------------------------------------------
// 7. Milestones (+ optional Calendar sync)
// ---------------------------------------------------------------------------

const milestoneSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  title: z.string().trim().min(1).max(160),
  levelCode: z.string().max(40).optional(),
  targetDate: isoDateSchema.nullable().optional(),
  notes: z.string().max(600).optional(),
  addToCalendar: z.boolean().optional(),
});

router.post('/milestones', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = milestoneSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid language and milestone title are required.' });
      return;
    }
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === parsed.data.language)!;

    let calendarEventId: string | null = null;
    if (parsed.data.addToCalendar && parsed.data.targetDate) {
      const [ev] = await db
        .insert(calendarEvents)
        .values({
          id: genId('evt'),
          userId: uid,
          title: `${parsed.data.language} Milestone: ${parsed.data.title}`,
          description: parsed.data.notes || 'Language learning milestone target',
          category: 'Language Learning',
          eventType: 'flexible',
          date: parsed.data.targetDate,
          startTime: '19:00',
          endTime: '19:30',
          color: normalizeLanguageColor(parsed.data.language),
          source: 'manual',
        })
        .returning();
      calendarEventId = ev.id;
    }

    const [milestone] = await db
      .insert(languageMilestones)
      .values({
        id: genId('lms'),
        userId: uid,
        trackId: track.id,
        language: parsed.data.language,
        title: parsed.data.title,
        levelCode: parsed.data.levelCode || track.currentLevel,
        targetDate: parsed.data.targetDate ?? null,
        completed: false,
        calendarEventId,
        notes: parsed.data.notes ?? '',
      })
      .returning();
    res.status(201).json({ milestone });
  } catch (err) {
    sendErr(res, err, 'Failed to create milestone');
  }
});

const patchMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  targetDate: isoDateSchema.nullable().optional(),
  completed: z.boolean().optional(),
  notes: z.string().max(600).optional(),
});

router.patch('/milestones/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = String(req.params['id']);
    const parsed = patchMilestoneSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid milestone update.' });
      return;
    }
    const updates: Partial<typeof languageMilestones.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.targetDate !== undefined) updates.targetDate = parsed.data.targetDate;
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.completed !== undefined) {
      updates.completed = parsed.data.completed;
      updates.completedAt = parsed.data.completed ? new Date() : null;
    }
    const [updated] = await db
      .update(languageMilestones)
      .set(updates)
      .where(and(eq(languageMilestones.id, id), eq(languageMilestones.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    res.json({ milestone: updated });
  } catch (err) {
    sendErr(res, err, 'Failed to update milestone');
  }
});

router.delete('/milestones/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(languageMilestones)
      .where(and(eq(languageMilestones.id, String(req.params['id'])), eq(languageMilestones.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to delete milestone');
  }
});

// ---------------------------------------------------------------------------
// 8. Resources
// ---------------------------------------------------------------------------

const createResourceSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  title: z.string().trim().min(1).max(160),
  url: z.string().trim().min(1).max(600),
  description: z.string().max(400).optional(),
  category: z.string().max(40).optional(),
  isCurrentlyUsing: z.boolean().optional(),
  notes: z.string().max(500).optional(),
});

router.post('/resources', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = createResourceSchema.safeParse(req.body);
    if (!parsed.success || !isSafeHttpUrl(parsed.data.url)) {
      res.status(400).json({ error: 'Please provide a valid title and http(s) URL.' });
      return;
    }
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === parsed.data.language)!;

    const [resource] = await db
      .insert(languageResources)
      .values({
        id: genId('lres'),
        userId: uid,
        trackId: track.id,
        language: parsed.data.language,
        title: parsed.data.title,
        url: parsed.data.url,
        description: parsed.data.description ?? '',
        category: parsed.data.category || 'custom',
        isCurrentlyUsing: parsed.data.isCurrentlyUsing ?? true,
        isBuiltIn: false,
        notes: parsed.data.notes ?? '',
      })
      .returning();
    res.status(201).json({ resource });
  } catch (err) {
    sendErr(res, err, 'Failed to save resource (URL may already exist for this language)');
  }
});

const patchResourceSchema = z.object({
  isCurrentlyUsing: z.boolean().optional(),
  notes: z.string().max(500).optional(),
  title: z.string().trim().min(1).max(160).optional(),
});

router.patch('/resources/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = String(req.params['id']);
    const parsed = patchResourceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid resource update.' });
      return;
    }
    const updates: Partial<typeof languageResources.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.isCurrentlyUsing !== undefined) updates.isCurrentlyUsing = parsed.data.isCurrentlyUsing;
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;

    const [updated] = await db
      .update(languageResources)
      .set(updates)
      .where(and(eq(languageResources.id, id), eq(languageResources.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ resource: updated });
  } catch (err) {
    sendErr(res, err, 'Failed to update resource');
  }
});

router.delete('/resources/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = String(req.params['id']);
    await db
      .delete(languageResources)
      .where(and(eq(languageResources.id, id), eq(languageResources.userId, uid), eq(languageResources.isBuiltIn, false)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to delete resource');
  }
});

// ---------------------------------------------------------------------------
// 9. Honest Duolingo Companion Integration (Linked shortcut + Manual logs)
// ---------------------------------------------------------------------------

const duolingoLinkSchema = z.object({
  language: z.enum(['French', 'German', 'Spanish']),
  accountUsername: z.string().max(120).optional(),
  profileUrl: z.string().max(400).optional(),
  currentUnit: z.string().max(120).optional(),
  notes: z.string().max(400).optional(),
});

router.post('/duolingo/link', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = duolingoLinkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Duolingo link details.' });
      return;
    }
    const { language } = parsed.data;
    const meta = LANGUAGE_CURRICULA[language];
    const providerKey = meta.duolingoProviderKey!;
    const rawUrl = (parsed.data.profileUrl || '').trim();
    const cleanUsername = (parsed.data.accountUsername || '').trim().replace(/^@/, '');
    const safeUrl = rawUrl
      ? isSafeHttpUrl(rawUrl)
        ? rawUrl
        : ''
      : cleanUsername
        ? `https://www.duolingo.com/profile/${encodeURIComponent(cleanUsername)}`
        : meta.duolingoCourseUrl!;

    const [existing] = await db
      .select()
      .from(externalIntegrations)
      .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, providerKey)))
      .limit(1);

    const payloadMeta = {
      ...(existing?.metadata ?? {}),
      learningLanguage: language,
      courseUrl: meta.duolingoCourseUrl,
      currentUnit: parsed.data.currentUnit ?? '',
      notes: parsed.data.notes ?? '',
      dataSource: 'manual_shortcut',
      notice:
        'Duolingo does not offer an official public developer API or OAuth. Status reflects a linked shortcut with user-logged sessions only.',
    };

    if (existing) {
      const [updated] = await db
        .update(externalIntegrations)
        .set({
          accountUsername: cleanUsername || existing.accountUsername,
          profileUrl: safeUrl || existing.profileUrl,
          status: 'linked_shortcut',
          metadata: payloadMeta,
          lastSyncStatus: 'manual_only',
          updatedAt: new Date(),
        })
        .where(and(eq(externalIntegrations.id, existing.id), eq(externalIntegrations.userId, uid)))
        .returning({
          id: externalIntegrations.id,
          provider: externalIntegrations.provider,
          accountUsername: externalIntegrations.accountUsername,
          profileUrl: externalIntegrations.profileUrl,
          status: externalIntegrations.status,
          metadata: externalIntegrations.metadata,
          lastSyncedAt: externalIntegrations.lastSyncedAt,
          lastSyncStatus: externalIntegrations.lastSyncStatus,
        });
      res.json({ integration: updated });
      return;
    }

    const [created] = await db
      .insert(externalIntegrations)
      .values({
        id: genId('ext'),
        userId: uid,
        provider: providerKey,
        accountUsername: cleanUsername,
        profileUrl: safeUrl,
        status: 'linked_shortcut',
        metadata: payloadMeta,
        lastSyncStatus: 'manual_only',
      })
      .returning({
        id: externalIntegrations.id,
        provider: externalIntegrations.provider,
        accountUsername: externalIntegrations.accountUsername,
        profileUrl: externalIntegrations.profileUrl,
        status: externalIntegrations.status,
        metadata: externalIntegrations.metadata,
        lastSyncedAt: externalIntegrations.lastSyncedAt,
        lastSyncStatus: externalIntegrations.lastSyncStatus,
      });
    res.status(201).json({ integration: created });
  } catch (err) {
    sendErr(res, err, 'Failed to save Duolingo shortcut');
  }
});

router.delete('/duolingo/link/:language', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rawLang = String(req.params['language']);
    if (rawLang !== 'French' && rawLang !== 'German' && rawLang !== 'Spanish') {
      res.status(400).json({ error: 'Duolingo shortcut is supported for French, German, and Spanish.' });
      return;
    }
    const providerKey = LANGUAGE_CURRICULA[rawLang].duolingoProviderKey!;
    await db
      .delete(externalIntegrations)
      .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, providerKey)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to unlink Duolingo shortcut');
  }
});

const duolingoLogSchema = z.object({
  language: z.enum(['French', 'German', 'Spanish']),
  practiceDate: isoDateSchema.optional(),
  durationMinutes: z.number().int().min(1).max(360),
  xpEarned: z.number().int().min(0).max(50000).optional(),
  lessonsCompleted: z.number().int().min(0).max(500).optional(),
  unitsCovered: z.string().max(160).optional(),
  duolingoScore: z.number().int().min(0).max(160).nullable().optional(),
  notes: z.string().max(600).optional(),
});

router.post('/duolingo/logs', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = duolingoLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Duolingo session log.' });
      return;
    }
    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === parsed.data.language)!;

    const [log] = await db
      .insert(languageDuolingoLogs)
      .values({
        id: genId('lduo'),
        userId: uid,
        trackId: track.id,
        language: parsed.data.language,
        practiceDate: parsed.data.practiceDate || todayIso(),
        durationMinutes: parsed.data.durationMinutes,
        xpEarned: parsed.data.xpEarned ?? 0,
        lessonsCompleted: parsed.data.lessonsCompleted ?? 0,
        unitsCovered: parsed.data.unitsCovered ?? '',
        duolingoScore: parsed.data.duolingoScore ?? null,
        notes: parsed.data.notes ?? '',
        dataSource: 'manual_log',
      })
      .returning();
    res.status(201).json({ log });
  } catch (err) {
    sendErr(res, err, 'Failed to log Duolingo session');
  }
});

router.delete('/duolingo/logs/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(languageDuolingoLogs)
      .where(and(eq(languageDuolingoLogs.id, String(req.params['id'])), eq(languageDuolingoLogs.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to delete Duolingo log');
  }
});

// ---------------------------------------------------------------------------
// 10. Preferences & Weekly Language Planner (Calendar integration)
// ---------------------------------------------------------------------------

router.get('/preferences', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [row] = await db.select().from(languagePreferences).where(eq(languagePreferences.userId, uid)).limit(1);
    res.json({
      preferences: row ?? {
        userId: uid,
        priorityLanguages: [],
        scheduleDays: {},
        preferredMinutesByLanguage: {},
        reminderTime: '19:30',
        tutorDefaultLanguage: 'English',
      },
    });
  } catch (err) {
    sendErr(res, err, 'Failed to load language preferences');
  }
});

const prefsSchema = z.object({
  priorityLanguages: z.array(z.enum(SUPPORTED_LANGUAGES)).max(5),
  scheduleDays: z.record(z.string(), z.array(z.number().int().min(0).max(6))).optional(),
  preferredMinutesByLanguage: z.record(z.string(), z.number().int().min(5).max(180)).optional(),
  reminderTime: hhmmSchema.optional(),
  tutorDefaultLanguage: z.string().trim().min(2).max(40).optional(),
});

router.put('/preferences', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = prefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid language preferences payload.' });
      return;
    }
    const [saved] = await db
      .insert(languagePreferences)
      .values({
        userId: uid,
        priorityLanguages: parsed.data.priorityLanguages,
        scheduleDays: parsed.data.scheduleDays ?? {},
        preferredMinutesByLanguage: parsed.data.preferredMinutesByLanguage ?? {},
        reminderTime: parsed.data.reminderTime || '19:30',
        tutorDefaultLanguage: parsed.data.tutorDefaultLanguage || 'English',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [languagePreferences.userId],
        set: {
          priorityLanguages: parsed.data.priorityLanguages,
          scheduleDays: parsed.data.scheduleDays ?? {},
          preferredMinutesByLanguage: parsed.data.preferredMinutesByLanguage ?? {},
          reminderTime: parsed.data.reminderTime || '19:30',
          tutorDefaultLanguage: parsed.data.tutorDefaultLanguage || 'English',
          updatedAt: new Date(),
        },
      })
      .returning();
    res.json({ preferences: saved });
  } catch (err) {
    sendErr(res, err, 'Failed to save language preferences');
  }
});

const scheduleWeekSchema = z.object({
  weekStart: isoDateSchema.optional(),
  priorityLanguages: z.array(z.enum(SUPPORTED_LANGUAGES)).min(1).max(5),
  scheduleDays: z.record(z.string(), z.array(z.number().int().min(0).max(6))),
  preferredMinutesByLanguage: z.record(z.string(), z.number().int().min(5).max(180)),
  startTime: hhmmSchema.optional(),
});

router.post('/planner/schedule-week', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = scheduleWeekSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select at least one priority language and valid schedule days.' });
      return;
    }

    const baseStart = parsed.data.weekStart || todayIso();
    const baseTime = parsed.data.startTime || '19:30';
    const existingEvents = await db
      .select({ title: calendarEvents.title, date: calendarEvents.date, category: calendarEvents.category })
      .from(calendarEvents)
      .where(and(eq(calendarEvents.userId, uid), eq(calendarEvents.category, 'Language Learning')));
    const existingKeys = new Set(existingEvents.map((e) => `${e.date}::${e.title}`));

    const created = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const dateStr = addDaysIsoDate(baseStart, offset);
      const dayOfWeek = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
      let cursorTime = baseTime;

      for (const lang of parsed.data.priorityLanguages) {
        const days = parsed.data.scheduleDays[lang] ?? [];
        if (!days.includes(dayOfWeek)) continue;
        const mins = Math.max(10, Math.min(180, parsed.data.preferredMinutesByLanguage[lang] ?? 20));
        const title = `${lang} practice (${mins} min)`;
        const key = `${dateStr}::${title}`;
        if (existingKeys.has(key)) continue;

        const endTime = addMinutesToHhmm(cursorTime, mins);
        const [ev] = await db
          .insert(calendarEvents)
          .values({
            id: genId('evt'),
            userId: uid,
            title,
            description: `Scheduled from LifeOS Weekly Language Planner (${lang}).`,
            category: 'Language Learning',
            eventType: 'flexible',
            date: dateStr,
            startTime: cursorTime,
            endTime,
            color: normalizeLanguageColor(lang),
            source: 'manual',
          })
          .returning();
        created.push(ev);
        existingKeys.add(key);
        cursorTime = addMinutesToHhmm(endTime, 10);
      }
    }

    res.status(201).json({ createdCount: created.length, events: created });
  } catch (err) {
    sendErr(res, err, 'Failed to schedule weekly language plan');
  }
});

// ---------------------------------------------------------------------------
// 11. Language Analytics & Deterministic Weekly Learning Report
// ---------------------------------------------------------------------------

router.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rangeParam = String(req.query['range'] || '30d');
    const days = rangeParam === '7d' ? 7 : rangeParam === '90d' ? 90 : rangeParam === '365d' ? 365 : 30;
    const today = todayIso();
    const startDate = addDaysIsoDate(today, -(days - 1));
    const weekStart = addDaysIsoDate(today, -6);

    const tracks = await ensureUserLanguagesAndResources(uid);
    const [practices, activities, duoLogs, vocabCards, vocabReviews, lessons, quizzes, milestones] = await Promise.all([
      db.select().from(languagePractice).where(eq(languagePractice.userId, uid)),
      db.select().from(languageActivityLogs).where(eq(languageActivityLogs.userId, uid)),
      db.select().from(languageDuolingoLogs).where(eq(languageDuolingoLogs.userId, uid)),
      db.select().from(vocabulary).where(eq(vocabulary.userId, uid)),
      db.select().from(languageVocabularyReviews).where(eq(languageVocabularyReviews.userId, uid)),
      db.select().from(languageLessonProgress).where(eq(languageLessonProgress.userId, uid)),
      db.select().from(languageQuizAttempts).where(eq(languageQuizAttempts.userId, uid)),
      db.select().from(languageMilestones).where(eq(languageMilestones.userId, uid)),
    ]);

    const minutesByLang = new Map<SupportedLanguage, number>();
    const minutesBySkill = new Map<string, number>();
    const minutesByDate = new Map<string, number>();
    const trackIdToLang = new Map<string, SupportedLanguage>();
    for (const t of tracks) {
      const l = normalizeTrackLanguage(t.language);
      if (l) trackIdToLang.set(t.id, l);
    }

    for (const lang of SUPPORTED_LANGUAGES) minutesByLang.set(lang, 0);

    for (const p of practices) {
      if (p.date < startDate) continue;
      const l = trackIdToLang.get(p.trackId);
      if (l) minutesByLang.set(l, (minutesByLang.get(l) || 0) + p.durationMinutes);
      minutesBySkill.set(p.skill, (minutesBySkill.get(p.skill) || 0) + p.durationMinutes);
      minutesByDate.set(p.date, (minutesByDate.get(p.date) || 0) + p.durationMinutes);
    }
    for (const a of activities) {
      if (a.date < startDate) continue;
      const l = normalizeTrackLanguage(a.language) || trackIdToLang.get(a.trackId);
      if (l) minutesByLang.set(l, (minutesByLang.get(l) || 0) + a.durationMinutes);
      minutesBySkill.set(a.activityType, (minutesBySkill.get(a.activityType) || 0) + a.durationMinutes);
      minutesByDate.set(a.date, (minutesByDate.get(a.date) || 0) + a.durationMinutes);
    }
    for (const d of duoLogs) {
      if (d.practiceDate < startDate) continue;
      const l = normalizeTrackLanguage(d.language) || trackIdToLang.get(d.trackId);
      if (l) minutesByLang.set(l, (minutesByLang.get(l) || 0) + d.durationMinutes);
      minutesBySkill.set('duolingo', (minutesBySkill.get('duolingo') || 0) + d.durationMinutes);
      minutesByDate.set(d.practiceDate, (minutesByDate.get(d.practiceDate) || 0) + d.durationMinutes);
    }

    // Build daily series (for 7d/30d) or bucketed weekly series (for 90d/365d)
    const trend: Array<{ label: string; minutes: number }> = [];
    if (days <= 30) {
      for (let i = 0; i < days; i += 1) {
        const d = addDaysIsoDate(startDate, i);
        trend.push({ label: formatDate(d), minutes: minutesByDate.get(d) || 0 });
      }
    } else {
      const bucketCount = days === 90 ? 13 : 12;
      const bucketDays = Math.ceil(days / bucketCount);
      for (let b = 0; b < bucketCount; b += 1) {
        const bStart = addDaysIsoDate(startDate, b * bucketDays);
        const bEnd = addDaysIsoDate(bStart, bucketDays - 1);
        let sum = 0;
        for (const [dateStr, mins] of minutesByDate.entries()) {
          if (dateStr >= bStart && dateStr <= bEnd) sum += mins;
        }
        trend.push({ label: formatDate(bStart), minutes: sum });
      }
    }

    const byLanguage = SUPPORTED_LANGUAGES.map((lang) => {
      const track = tracks.find((t) => normalizeTrackLanguage(t.language) === lang)!;
      const langCards = vocabCards.filter((v) => v.trackId === track.id);
      const langQuizzes = quizzes.filter((q) => q.language === lang && q.attemptedDate >= startDate);
      const langLessonsDone = lessons.filter((l) => l.language === lang && l.status === 'completed').length;
      const langDue = langCards.filter((c) => c.nextReviewDate <= today).length;
      const langRevision = lessons.filter((l) => l.language === lang && l.status === 'needs_revision').length;
      return {
        language: lang,
        minutes: minutesByLang.get(lang) || 0,
        hours: +((minutesByLang.get(lang) || 0) / 60).toFixed(1),
        vocabTotal: langCards.length,
        vocabMastered: langCards.filter((c) => isVocabMastered(c)).length,
        dueCards: langDue,
        lessonsCompleted: langLessonsDone,
        lessonsNeedsRevision: langRevision,
        avgQuizPct:
          langQuizzes.length > 0
            ? Math.round(langQuizzes.reduce((s, q) => s + (q.maxScore > 0 ? (q.score / q.maxScore) * 100 : 0), 0) / langQuizzes.length)
            : null,
        color: normalizeLanguageColor(lang),
      };
    });

    const skillBreakdown = Array.from(minutesBySkill.entries())
      .map(([skill, minutes]) => ({ skill: skill.replace(/_/g, ' '), minutes }))
      .sort((a, b) => b.minutes - a.minutes);

    // Weekly learning report (past 7 days)
    const weekCompletedLessons = lessons.filter(
      (l) => l.status === 'completed' && l.completedAt && l.completedAt.toISOString().slice(0, 10) >= weekStart,
    );
    const weekReviews = vocabReviews.filter((r) => r.reviewedDate >= weekStart);
    const weekAgainHard = weekReviews.filter((r) => r.rating === 'again' || r.rating === 'hard').length;
    const weekRevisionLessons = lessons.filter((l) => l.status === 'needs_revision');
    const weekWeakActivities = activities.filter(
      (a) => a.date >= weekStart && (a.masteryStatus === 'needs_revision' || a.masteryStatus === 'difficult'),
    );
    const weekMinutes =
      practices.filter((p) => p.date >= weekStart).reduce((s, p) => s + p.durationMinutes, 0) +
      activities.filter((a) => a.date >= weekStart).reduce((s, a) => s + a.durationMinutes, 0) +
      duoLogs.filter((d) => d.practiceDate >= weekStart).reduce((s, d) => s + d.durationMinutes, 0);

    const upcomingMilestones = milestones
      .filter((m) => !m.completed)
      .sort((a, b) => (a.targetDate || '9999-12-31').localeCompare(b.targetDate || '9999-12-31'))
      .slice(0, 3);

    const whatLearned: string[] = [];
    if (weekCompletedLessons.length > 0) {
      const byLang = new Map<string, number>();
      for (const l of weekCompletedLessons) byLang.set(l.language, (byLang.get(l.language) || 0) + 1);
      for (const [lang, cnt] of byLang.entries()) {
        whatLearned.push(`Completed ${cnt} roadmap lesson${cnt > 1 ? 's' : ''} in ${lang}.`);
      }
    }
    const newCardsThisWeek = vocabCards.filter((c) => c.createdAt.toISOString().slice(0, 10) >= weekStart).length;
    if (newCardsThisWeek > 0) whatLearned.push(`Added ${newCardsThisWeek} new vocabulary card${newCardsThisWeek > 1 ? 's' : ''}.`);
    if (weekMinutes > 0) whatLearned.push(`Logged ${weekMinutes} total practice minutes across languages.`);

    const whatRevised: string[] = [];
    if (weekReviews.length > 0) {
      whatRevised.push(`Reviewed ${weekReviews.length} spaced-repetition flashcard${weekReviews.length > 1 ? 's' : ''}.`);
    }
    const weekQuizzes = quizzes.filter((q) => q.attemptedDate >= weekStart);
    if (weekQuizzes.length > 0) {
      whatRevised.push(`Logged ${weekQuizzes.length} quiz attempt${weekQuizzes.length > 1 ? 's' : ''}.`);
    }

    const whatStruggled: string[] = [];
    if (weekAgainHard > 0) whatStruggled.push(`${weekAgainHard} flashcard review${weekAgainHard > 1 ? 's' : ''} rated Again/Hard.`);
    for (const rl of weekRevisionLessons.slice(0, 3)) {
      const match = isSupportedLanguage(rl.language)
        ? flattenRoadmapLessons(rl.language).find((item) => item.key === rl.lessonKey)
        : null;
      whatStruggled.push(`${rl.language}: ${match ? match.title : rl.lessonKey} flagged for revision.`);
    }
    for (const wa of weekWeakActivities.slice(0, 3)) {
      whatStruggled.push(`${wa.language}: ${wa.topic} (${wa.masteryStatus.replace('_', ' ')}).`);
    }

    const nextWeek: string[] = [];
    for (const langRow of byLanguage) {
      if (langRow.dueCards > 0) {
        nextWeek.push(`Clear ${langRow.dueCards} due ${langRow.language} flashcard${langRow.dueCards > 1 ? 's' : ''}.`);
      }
    }
    for (const m of upcomingMilestones) {
      nextWeek.push(`${m.language} milestone: ${m.title}${m.targetDate ? ` (due ${formatDate(m.targetDate)})` : ''}.`);
    }
    if (nextWeek.length === 0) {
      nextWeek.push('Pick 1–2 priority languages in Weekly Planner and schedule short consistent sessions.');
    }

    const needsAttention = byLanguage.filter(
      (b) => b.dueCards >= 5 || b.lessonsNeedsRevision > 0,
    );

    res.json({
      range: rangeParam,
      startDate,
      today,
      byLanguage,
      trend,
      skillBreakdown,
      needsAttention,
      weeklyReport: {
        weekStart,
        weekMinutes,
        whatLearned,
        whatRevised,
        whatStruggled,
        nextWeek: nextWeek.slice(0, 5),
      },
    });
  } catch (err) {
    sendErr(res, err, 'Failed to load language analytics');
  }
});

// ---------------------------------------------------------------------------
// 12. Isolated Per-Language AI Tutor
// ---------------------------------------------------------------------------

const tutorSchema = z.object({
  mode: z.enum(['explain', 'exercise', 'correct', 'quiz', 'conversation', 'pronunciation', 'translation']).default('explain'),
  message: z.string().trim().min(1).max(2000),
});

router.post('/tutor/:language', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rawLang = String(req.params['language']);
    if (!isSupportedLanguage(rawLang)) {
      res.status(400).json({ error: 'Unsupported language.' });
      return;
    }
    const language = rawLang;
    const parsed = tutorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a message for your tutor.' });
      return;
    }

    const tracks = await ensureUserLanguagesAndResources(uid);
    const track = tracks.find((t) => normalizeTrackLanguage(t.language) === language)!;

    const [historyRows, weakActivities, revLessons, prefsRows] = await Promise.all([
      db
        .select()
        .from(languageTutorMessages)
        .where(and(eq(languageTutorMessages.userId, uid), eq(languageTutorMessages.language, language)))
        .orderBy(desc(languageTutorMessages.createdAt))
        .limit(10),
      db
        .select()
        .from(languageActivityLogs)
        .where(and(eq(languageActivityLogs.userId, uid), eq(languageActivityLogs.language, language)))
        .orderBy(desc(languageActivityLogs.date))
        .limit(20),
      db
        .select()
        .from(languageLessonProgress)
        .where(
          and(
            eq(languageLessonProgress.userId, uid),
            eq(languageLessonProgress.language, language),
            eq(languageLessonProgress.status, 'needs_revision'),
          ),
        )
        .limit(8),
      db.select().from(languagePreferences).where(eq(languagePreferences.userId, uid)).limit(1),
    ]);

    const weakTopics = Array.from(
      new Set([
        ...weakActivities
          .filter((l) => l.masteryStatus === 'needs_revision' || l.masteryStatus === 'difficult')
          .map((l) => l.topic),
        ...revLessons.map((l) => {
          const found = flattenRoadmapLessons(language).find((item) => item.key === l.lessonKey);
          return found ? found.title : l.lessonKey;
        }),
      ]),
    ).slice(0, 6);

    const historyChronological = historyRows
      .slice()
      .reverse()
      .map((m) => ({ role: m.role, content: m.content }));

    const { reply } = await aiProvider.chatLanguageTutor({
      language,
      level: track.currentLevel,
      mode: parsed.data.mode,
      userMessage: parsed.data.message,
      history: historyChronological,
      weakTopics,
      tutorDefaultLanguage: prefsRows[0]?.tutorDefaultLanguage || 'English',
    });

    const [userMsg] = await db
      .insert(languageTutorMessages)
      .values({
        id: genId('ltut'),
        userId: uid,
        trackId: track.id,
        language,
        role: 'user',
        mode: parsed.data.mode,
        content: parsed.data.message,
      })
      .returning();

    const [assistantMsg] = await db
      .insert(languageTutorMessages)
      .values({
        id: genId('ltut'),
        userId: uid,
        trackId: track.id,
        language,
        role: 'assistant',
        mode: parsed.data.mode,
        content: reply,
      })
      .returning();

    res.status(201).json({ userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (err) {
    sendErr(res, err, 'Could not reach the language tutor right now.');
  }
});

router.delete('/tutor/:language', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rawLang = String(req.params['language']);
    if (!isSupportedLanguage(rawLang)) {
      res.status(400).json({ error: 'Unsupported language.' });
      return;
    }
    await db
      .delete(languageTutorMessages)
      .where(and(eq(languageTutorMessages.userId, uid), eq(languageTutorMessages.language, rawLang)));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Failed to clear tutor conversation');
  }
});

export default router;
