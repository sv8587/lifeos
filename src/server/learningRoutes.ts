import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  dsaProblems,
  externalIntegrations,
  integrationSyncLogs,
  languageActivityLogs,
  languagePractice,
  languageTracks,
  platformResources,
  practiceSessions,
  skillMilestones,
  skillTracks,
  vocabulary,
} from '../db/schema.ts';
import { PRELOADED_RESOURCES, matchTrackForResource } from '../db/seedResources.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { awardXp, evaluateAchievements } from './achievements.ts';
import { sanitizeHttpUrl } from './cryptoHelpers.ts';

const router = Router();
router.use(requireAuth);

const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoStr(days: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function parseDuolingoUsername(input: string): { username: string; profileUrl: string } {
  const raw = input.trim();
  if (!raw) return { username: '', profileUrl: '' };
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      const parsed = new URL(raw);
      if (parsed.hostname.toLowerCase().includes('duolingo.com')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const idx = parts[0] === 'profile' ? 1 : 0;
        const uname = (parts[idx] || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60);
        return {
          username: uname,
          profileUrl: uname ? `https://www.duolingo.com/profile/${encodeURIComponent(uname)}` : '',
        };
      }
    } catch {
      // fall through
    }
  }
  const uname = raw.replace(/^@/, '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60);
  return {
    username: uname,
    profileUrl: uname ? `https://www.duolingo.com/profile/${encodeURIComponent(uname)}` : '',
  };
}

// ---------------------------------------------------------------------------
// MODULE 1: DUOLINGO & FRENCH LEARNING
// ---------------------------------------------------------------------------

router.get('/languages/french/dashboard', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [trackRows, duolingoRows, syncRows, activityRows, vocabRows, legacyPractice] = await Promise.all([
      db.select().from(languageTracks).where(eq(languageTracks.userId, uid)),
      db
        .select({
          id: externalIntegrations.id,
          provider: externalIntegrations.provider,
          accountUsername: externalIntegrations.accountUsername,
          profileUrl: externalIntegrations.profileUrl,
          avatarUrl: externalIntegrations.avatarUrl,
          status: externalIntegrations.status,
          metadata: externalIntegrations.metadata,
          lastSyncedAt: externalIntegrations.lastSyncedAt,
          lastSyncStatus: externalIntegrations.lastSyncStatus,
          lastSyncError: externalIntegrations.lastSyncError,
        })
        .from(externalIntegrations)
        .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, 'duolingo')))
        .limit(1),
      db
        .select()
        .from(integrationSyncLogs)
        .where(and(eq(integrationSyncLogs.userId, uid), eq(integrationSyncLogs.provider, 'duolingo')))
        .orderBy(desc(integrationSyncLogs.createdAt))
        .limit(5),
      db
        .select()
        .from(languageActivityLogs)
        .where(and(eq(languageActivityLogs.userId, uid), eq(languageActivityLogs.language, 'French')))
        .orderBy(desc(languageActivityLogs.date), desc(languageActivityLogs.createdAt)),
      db.select().from(vocabulary).where(eq(vocabulary.userId, uid)),
      db.select().from(languagePractice).where(eq(languagePractice.userId, uid)),
    ]);

    let frenchTrack = trackRows.find((t) => t.language.toLowerCase() === 'french');
    if (!frenchTrack) {
      const [created] = await db
        .insert(languageTracks)
        .values({
          id: genId('lt'),
          userId: uid,
          language: 'French',
          currentLevel: 'Beginner (A1)',
          dailyGoalMinutes: 15,
          streakDays: 0,
          milestones: [
            { id: 'fr_m1', title: 'Basic greetings & introductions', level: 'A1', completed: false },
            { id: 'fr_m2', title: 'Present tense common verbs', level: 'A1', completed: false },
            { id: 'fr_m3', title: 'Order food & ask directions', level: 'A2', completed: false },
            { id: 'fr_m4', title: 'Past tense (passé composé) basics', level: 'A2', completed: false },
            { id: 'fr_m5', title: 'Hold a 5-minute everyday conversation', level: 'B1', completed: false },
          ],
        })
        .returning();
      frenchTrack = created;
    }

    const weekAgo = daysAgoStr(6);
    const frenchVocab = vocabRows.filter((v) => v.trackId === frenchTrack!.id);
    const frenchLegacy = legacyPractice.filter((p) => p.trackId === frenchTrack!.id);

    const duolingoLogs = activityRows.filter((l) => l.source === 'duolingo');
    const otherLogs = activityRows.filter((l) => l.source !== 'duolingo');

    const weeklyDuolingoMinutes = duolingoLogs
      .filter((l) => l.date >= weekAgo)
      .reduce((a, l) => a + l.durationMinutes, 0);
    const weeklyOtherMinutes =
      otherLogs.filter((l) => l.date >= weekAgo).reduce((a, l) => a + l.durationMinutes, 0) +
      frenchLegacy.filter((p) => p.date >= weekAgo).reduce((a, p) => a + p.durationMinutes, 0);

    const byType = new Map<string, number>();
    for (const l of activityRows) {
      byType.set(l.activityType, (byType.get(l.activityType) || 0) + l.durationMinutes);
    }

    // Calculate honest LifeOS French streak from logged practice dates
    const activeDates = new Set([
      ...activityRows.map((l) => l.date),
      ...frenchLegacy.map((p) => p.date),
    ]);
    let lifeOsStreak = 0;
    const cursor = new Date(`${todayStr()}T12:00:00Z`);
    for (let i = 0; i < 365; i++) {
      const k = cursor.toISOString().slice(0, 10);
      if (activeDates.has(k)) {
        lifeOsStreak++;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      } else if (i === 0) {
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      } else {
        break;
      }
    }

    const weakTopics = activityRows
      .filter((l) => l.masteryStatus === 'needs_revision' || l.masteryStatus === 'difficult')
      .slice(0, 12)
      .map((l) => ({
        id: l.id,
        topic: l.topic || l.activityType,
        activityType: l.activityType,
        masteryStatus: l.masteryStatus,
        date: l.date,
      }));

    res.json({
      track: frenchTrack,
      duolingo: duolingoRows[0] ?? null,
      syncHistory: syncRows,
      activityLogs: activityRows,
      summary: {
        weeklyPracticeMinutes: weeklyDuolingoMinutes + weeklyOtherMinutes,
        weeklyDuolingoMinutes,
        weeklyOtherMinutes,
        duolingoLessonsCompleted: duolingoLogs.filter((l) => l.activityType === 'duolingo_lesson').length,
        vocabularyCount: frenchVocab.length,
        grammarMinutes: byType.get('grammar') || 0,
        speakingMinutes: byType.get('speaking') || 0,
        listeningMinutes: byType.get('listening') || 0,
        readingMinutes: byType.get('reading') || 0,
        writingMinutes: byType.get('writing') || 0,
        lifeOsStreak,
        lastActivityDate: activityRows[0]?.date || frenchLegacy[0]?.date || null,
        weakTopics,
        milestonesDone: (frenchTrack.milestones || []).filter((m) => m.completed).length,
        milestonesTotal: (frenchTrack.milestones || []).length,
      },
    });
  } catch (err) {
    console.error('French dashboard error:', err);
    res.status(500).json({ error: 'Failed to load French dashboard.' });
  }
});

router.patch('/languages/tracks/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const trackId = String(req.params['id']);
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.currentLevel) update['currentLevel'] = str(req.body.currentLevel, 60);
    if (typeof req.body?.dailyGoalMinutes === 'number') {
      update['dailyGoalMinutes'] = Math.max(5, Math.min(240, Math.round(req.body.dailyGoalMinutes)));
    }
    if (Array.isArray(req.body?.milestones)) {
      update['milestones'] = req.body.milestones.slice(0, 30).map((m: Record<string, unknown>, i: number) => ({
        id: str(m?.id, 60) || `m_${i}`,
        title: str(m?.title, 180),
        level: str(m?.level, 20) || 'A1',
        completed: Boolean(m?.completed),
      }));
    }
    const [updated] = await db
      .update(languageTracks)
      .set(update)
      .where(and(eq(languageTracks.id, trackId), eq(languageTracks.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Language track not found.' });
      return;
    }
    res.json({ track: updated });
  } catch (err) {
    console.error('Update language track error:', err);
    res.status(500).json({ error: 'Failed to update language track.' });
  }
});

router.post('/languages/french/duolingo/connect', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const raw = str(req.body?.usernameOrUrl, 300);
    const { username, profileUrl } = parseDuolingoUsername(raw);
    if (!username || !profileUrl) {
      res.status(400).json({ error: 'Enter a valid Duolingo username or public duolingo.com/profile URL.' });
      return;
    }
    const manualStreak = req.body?.streakDays !== undefined && req.body?.streakDays !== '' ? Math.max(0, Math.round(Number(req.body.streakDays))) : null;
    const manualXp = req.body?.totalXp !== undefined && req.body?.totalXp !== '' ? Math.max(0, Math.round(Number(req.body.totalXp))) : null;

    const existing = await db
      .select()
      .from(externalIntegrations)
      .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, 'duolingo')))
      .limit(1);

    const prevMeta = (existing[0]?.metadata ?? {}) as Record<string, unknown>;
    const meta: Record<string, unknown> = {
      ...prevMeta,
      learningLanguage: 'French',
      dataSource: manualStreak !== null || manualXp !== null ? 'user_entered' : (prevMeta['dataSource'] || 'profile_link_only'),
      streakDays: manualStreak !== null ? manualStreak : (prevMeta['streakDays'] ?? null),
      totalXp: manualXp !== null ? manualXp : (prevMeta['totalXp'] ?? null),
      lastUpdatedSource: 'manual_profile_link',
      notice:
        'Duolingo does not offer a public third-party OAuth API. Automatic lesson completion sync is not available; log practice manually or import your Duolingo data export.',
    };

    const [saved] = await db
      .insert(externalIntegrations)
      .values({
        id: existing[0]?.id || genId('ext'),
        userId: uid,
        provider: 'duolingo',
        accountUsername: username,
        profileUrl,
        status: 'connected',
        metadata: meta,
        lastSyncedAt: new Date(),
        lastSyncStatus: 'partial',
        lastSyncError: '',
      })
      .onConflictDoUpdate({
        target: [externalIntegrations.userId, externalIntegrations.provider],
        set: {
          accountUsername: username,
          profileUrl,
          status: 'connected',
          metadata: meta,
          lastSyncedAt: new Date(),
          lastSyncStatus: 'partial',
          lastSyncError: '',
          updatedAt: new Date(),
        },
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
        lastSyncError: externalIntegrations.lastSyncError,
      });

    await db.insert(integrationSyncLogs).values({
      id: genId('sync'),
      userId: uid,
      provider: 'duolingo',
      status: 'partial',
      summary: `Linked public profile @${username} (manual tracking & export mode).`,
      itemsSynced: 1,
    });

    res.json({ duolingo: saved });
  } catch (err) {
    console.error('Connect Duolingo error:', err);
    res.status(500).json({ error: 'Failed to save Duolingo profile link.' });
  }
});

router.post('/languages/french/duolingo/import', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const format = req.body?.format === 'csv' ? 'csv' : 'json';
    const rawContent = typeof req.body?.content === 'string' ? req.body.content.slice(0, 500_000) : '';
    const trackId = str(req.body?.trackId, 80);
    if (!rawContent || !trackId) {
      res.status(400).json({ error: 'Provide exported file content and a French track ID.' });
      return;
    }

    const entries: Array<{ date: string; topic: string; durationMinutes: number; notes: string }> = [];
    let importedXp: number | null = null;
    let importedStreak: number | null = null;

    if (format === 'json') {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawContent);
      } catch {
        res.status(400).json({ error: 'Invalid JSON file. Upload a valid Duolingo JSON export.' });
        return;
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj['totalXp'] === 'number') importedXp = obj['totalXp'];
        if (typeof obj['streak'] === 'number') importedStreak = obj['streak'];
        const list = Array.isArray(obj['lessons'])
          ? obj['lessons']
          : Array.isArray(obj['sessions'])
            ? obj['sessions']
            : Array.isArray(obj['activity'])
              ? obj['activity']
              : [];
        for (const item of list.slice(0, 200)) {
          if (!item || typeof item !== 'object') continue;
          const r = item as Record<string, unknown>;
          const dateVal = str(r['date'] || r['timestamp'], 20).slice(0, 10);
          entries.push({
            date: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : todayStr(),
            topic: str(r['topic'] || r['skill'] || r['title'] || 'Duolingo lesson', 180),
            durationMinutes: Math.max(1, Math.min(240, Math.round(Number(r['durationMinutes'] || r['minutes'] || 10)))),
            notes: str(r['notes'] || (r['xp'] ? `XP: ${r['xp']}` : 'Imported from Duolingo export'), 400),
          });
        }
      } else if (Array.isArray(parsed)) {
        for (const item of parsed.slice(0, 200)) {
          if (!item || typeof item !== 'object') continue;
          const r = item as Record<string, unknown>;
          const dateVal = str(r['date'] || r['timestamp'], 20).slice(0, 10);
          entries.push({
            date: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : todayStr(),
            topic: str(r['topic'] || r['skill'] || r['title'] || 'Duolingo lesson', 180),
            durationMinutes: Math.max(1, Math.min(240, Math.round(Number(r['durationMinutes'] || r['minutes'] || 10)))),
            notes: str(r['notes'] || 'Imported from Duolingo export', 400),
          });
        }
      }
    } else {
      const lines: string[] = String(rawContent).split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        res.status(400).json({ error: 'CSV must include a header row and at least one activity row.' });
        return;
      }
      const headers: string[] = lines[0].split(',').map((h: string) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
      const dateIdx = headers.findIndex((h: string) => h.includes('date') || h.includes('time'));
      const topicIdx = headers.findIndex((h: string) => h.includes('topic') || h.includes('skill') || h.includes('lesson') || h.includes('title'));
      const minIdx = headers.findIndex((h: string) => h.includes('min') || h.includes('duration'));
      const xpIdx = headers.findIndex((h: string) => h === 'xp' || h.includes('total_xp'));

      for (const line of lines.slice(1, 201)) {
        const cols: string[] = line.split(',').map((c: string) => c.trim().replace(/^"|"$/g, ''));
        const rawDate = dateIdx >= 0 ? (cols[dateIdx] || '').slice(0, 10) : todayStr();
        const xpNote = xpIdx >= 0 && cols[xpIdx] ? `XP: ${cols[xpIdx]}` : 'Imported from CSV export';
        entries.push({
          date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayStr(),
          topic: (topicIdx >= 0 ? cols[topicIdx] : '') || 'Duolingo practice',
          durationMinutes: minIdx >= 0 && Number(cols[minIdx]) > 0 ? Math.min(240, Math.round(Number(cols[minIdx]))) : 10,
          notes: xpNote.slice(0, 400),
        });
      }
    }

    if (entries.length > 0) {
      await db.insert(languageActivityLogs).values(
        entries.map((e) => ({
          id: genId('lal'),
          userId: uid,
          trackId,
          language: 'French',
          activityType: 'duolingo_lesson',
          source: 'duolingo',
          topic: e.topic,
          durationMinutes: e.durationMinutes,
          date: e.date,
          masteryStatus: 'understood',
          notes: e.notes,
        })),
      );
    }

    const existing = await db
      .select()
      .from(externalIntegrations)
      .where(and(eq(externalIntegrations.userId, uid), eq(externalIntegrations.provider, 'duolingo')))
      .limit(1);

    if (existing[0]) {
      const prevMeta = (existing[0].metadata ?? {}) as Record<string, unknown>;
      await db
        .update(externalIntegrations)
        .set({
          metadata: {
            ...prevMeta,
            totalXp: importedXp ?? prevMeta['totalXp'] ?? null,
            streakDays: importedStreak ?? prevMeta['streakDays'] ?? null,
            dataSource: 'data_export',
            lastExportImportedAt: new Date().toISOString(),
          },
          lastSyncedAt: new Date(),
          lastSyncStatus: 'success',
          updatedAt: new Date(),
        })
        .where(eq(externalIntegrations.id, existing[0].id));
    }

    await db.insert(integrationSyncLogs).values({
      id: genId('sync'),
      userId: uid,
      provider: 'duolingo',
      status: entries.length > 0 ? 'success' : 'partial',
      summary: `Imported ${entries.length} Duolingo records from ${format.toUpperCase()} export.`,
      itemsSynced: entries.length,
    });

    res.json({ importedCount: entries.length, importedXp, importedStreak });
  } catch (err) {
    console.error('Import Duolingo export error:', err);
    res.status(500).json({ error: 'Failed to import Duolingo data export.' });
  }
});

router.delete('/languages/french/duolingo', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(externalIntegrations)
      .where(and(eq(externalIntegrations.userId, req.user!.uid), eq(externalIntegrations.provider, 'duolingo')));
    res.json({ ok: true });
  } catch (err) {
    console.error('Disconnect Duolingo error:', err);
    res.status(500).json({ error: 'Failed to disconnect Duolingo.' });
  }
});

router.post('/languages/french/activity', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const trackId = str(req.body?.trackId, 80);
    const validTypes = new Set([
      'duolingo_lesson',
      'vocabulary',
      'grammar',
      'listening',
      'speaking',
      'reading',
      'writing',
    ]);
    const activityType = validTypes.has(req.body?.activityType) ? req.body.activityType : 'duolingo_lesson';
    const source = activityType === 'duolingo_lesson' || req.body?.source === 'duolingo' ? 'duolingo' : 'other';
    const validMastery = new Set(['understood', 'needs_revision', 'difficult']);
    const masteryStatus = validMastery.has(req.body?.masteryStatus) ? req.body.masteryStatus : 'understood';
    if (!trackId) {
      res.status(400).json({ error: 'French track ID is required.' });
      return;
    }

    const [created] = await db
      .insert(languageActivityLogs)
      .values({
        id: genId('lal'),
        userId: uid,
        trackId,
        language: 'French',
        activityType,
        source,
        topic: str(req.body?.topic, 180) || activityType.replace('_', ' '),
        durationMinutes: Math.max(1, Math.min(360, Math.round(Number(req.body?.durationMinutes || 15)))),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || '')) ? String(req.body.date) : todayStr(),
        masteryStatus,
        notes: str(req.body?.notes, 1000),
      })
      .returning();

    await awardXp(uid, 15);
    await evaluateAchievements(uid);
    res.status(201).json({ log: created });
  } catch (err) {
    console.error('Log French activity error:', err);
    res.status(500).json({ error: 'Failed to log French practice.' });
  }
});

router.patch('/languages/french/activity/:id', async (req: AuthRequest, res) => {
  try {
    const validMastery = new Set(['understood', 'needs_revision', 'difficult']);
    const update: Record<string, unknown> = {};
    if (validMastery.has(req.body?.masteryStatus)) update['masteryStatus'] = req.body.masteryStatus;
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 1000);
    if (req.body?.topic !== undefined) update['topic'] = str(req.body.topic, 180);
    const [updated] = await db
      .update(languageActivityLogs)
      .set(update)
      .where(and(eq(languageActivityLogs.id, String(req.params['id'])), eq(languageActivityLogs.userId, req.user!.uid)))
      .returning();
    res.json({ log: updated });
  } catch (err) {
    console.error('Update French activity error:', err);
    res.status(500).json({ error: 'Failed to update practice log.' });
  }
});

router.delete('/languages/french/activity/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(languageActivityLogs)
      .where(and(eq(languageActivityLogs.id, String(req.params['id'])), eq(languageActivityLogs.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete French activity error:', err);
    res.status(500).json({ error: 'Failed to delete practice log.' });
  }
});

// ---------------------------------------------------------------------------
// MODULE 2: CAREER & SKILLS DIRECT LEARNING RESOURCE HUB & PRACTICE LOGGER
// ---------------------------------------------------------------------------

router.get('/career/hub', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    let [tracks, resources, sessions, milestones, dsa] = await Promise.all([
      db.select().from(skillTracks).where(eq(skillTracks.userId, uid)).orderBy(asc(skillTracks.sortOrder)),
      db.select().from(platformResources).where(eq(platformResources.userId, uid)).orderBy(asc(platformResources.category), asc(platformResources.name)),
      db.select().from(practiceSessions).where(eq(practiceSessions.userId, uid)).orderBy(desc(practiceSessions.date), desc(practiceSessions.createdAt)),
      db.select().from(skillMilestones).where(eq(skillMilestones.userId, uid)),
      db.select().from(dsaProblems).where(eq(dsaProblems.userId, uid)).orderBy(desc(dsaProblems.attemptedDate)),
    ]);

    // Idempotently preload the starter resource catalog on first load (never marked completed)
    if (resources.length === 0 && tracks.length > 0) {
      const toInsert = PRELOADED_RESOURCES.map((def) => {
        const trackId = matchTrackForResource(tracks, def.trackMatch);
        if (!trackId) return null;
        return {
          id: genId('pres'),
          userId: uid,
          trackId,
          name: def.name,
          platform: def.platform,
          url: def.url,
          category: def.category,
          topic: def.topic,
          difficulty: def.difficulty,
          resourceType: def.resourceType,
          estimatedMinutes: def.estimatedMinutes ?? null,
          status: 'not_started',
          notes: '',
          isBookmarked: false,
          isPreloaded: true,
        };
      }).filter((x): x is NonNullable<typeof x> => x !== null);

      if (toInsert.length > 0) {
        resources = await db.insert(platformResources).values(toInsert).returning();
      }
    }

    const weekAgo = daysAgoStr(6);
    const trackStats = tracks.map((t) => {
      const tRes = resources.filter((r) => r.trackId === t.id);
      const tSess = sessions.filter((s) => s.trackId === t.id);
      const tMs = milestones.filter((m) => m.trackId === t.id);
      const isDsa = t.name.toLowerCase().includes('dsa');
      const practiceMinutesTotal = tSess.reduce((a, s) => a + s.durationMinutes, 0);
      const practiceMinutesWeek = tSess.filter((s) => s.date >= weekAgo).reduce((a, s) => a + s.durationMinutes, 0);
      const exercisesCompleted =
        tSess.filter((s) => s.status === 'solved' || s.status === 'completed').length +
        (isDsa ? dsa.filter((d) => d.status === 'solved').length : 0);
      return {
        trackId: t.id,
        name: t.name,
        weeklyTargetHours: Number(t.weeklyTargetHours || 2),
        resourcesTotal: tRes.length,
        resourcesCompleted: tRes.filter((r) => r.status === 'completed').length,
        resourcesInProgress: tRes.filter((r) => r.status === 'in_progress').length,
        milestonesTotal: tMs.length,
        milestonesCompleted: tMs.filter((m) => m.completed).length,
        practiceHoursTotal: +(practiceMinutesTotal / 60).toFixed(1),
        practiceHoursWeek: +(practiceMinutesWeek / 60).toFixed(1),
        exercisesCompleted,
        needsRevisionCount: tSess.filter((s) => s.status === 'needs_revision').length,
      };
    });

    res.json({ tracks, resources, sessions, trackStats, dsaProblems: dsa });
  } catch (err) {
    console.error('Career hub load error:', err);
    res.status(500).json({ error: 'Failed to load Career Resource Hub.' });
  }
});

router.post('/career/hub/resources', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const trackId = str(req.body?.trackId, 80);
    const name = str(req.body?.name, 180);
    const url = sanitizeHttpUrl(req.body?.url);
    if (!trackId || !name || !url) {
      res.status(400).json({ error: 'Track, resource name, and valid http(s) URL are required.' });
      return;
    }
    const [created] = await db
      .insert(platformResources)
      .values({
        id: genId('pres'),
        userId: uid,
        trackId,
        name,
        platform: str(req.body?.platform, 80),
        url,
        category: str(req.body?.category, 80),
        topic: str(req.body?.topic, 120),
        difficulty: ['beginner', 'intermediate', 'advanced', 'mixed'].includes(req.body?.difficulty)
          ? req.body.difficulty
          : 'beginner',
        resourceType: [
          'practice_platform',
          'documentation',
          'course',
          'tutorial',
          'project',
          'certification',
          'reference_guide',
        ].includes(req.body?.resourceType)
          ? req.body.resourceType
          : 'reference_guide',
        estimatedMinutes: req.body?.estimatedMinutes ? Math.max(5, Math.round(Number(req.body.estimatedMinutes))) : null,
        status: ['not_started', 'in_progress', 'completed', 'bookmarked'].includes(req.body?.status)
          ? req.body.status
          : 'not_started',
        notes: str(req.body?.notes, 2000),
        isBookmarked: Boolean(req.body?.isBookmarked),
        isPreloaded: false,
      })
      .returning();
    res.status(201).json({ resource: created });
  } catch (err) {
    console.error('Create platform resource error:', err);
    res.status(500).json({ error: 'Failed to add learning resource.' });
  }
});

router.patch('/career/hub/resources/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.name) update['name'] = str(req.body.name, 180);
    if (req.body?.platform !== undefined) update['platform'] = str(req.body.platform, 80);
    if (req.body?.url !== undefined) {
      const safe = sanitizeHttpUrl(req.body.url);
      if (!safe) {
        res.status(400).json({ error: 'Provide a valid http:// or https:// URL.' });
        return;
      }
      update['url'] = safe;
    }
    if (req.body?.topic !== undefined) update['topic'] = str(req.body.topic, 120);
    if (['not_started', 'in_progress', 'completed', 'bookmarked'].includes(req.body?.status)) {
      update['status'] = req.body.status;
    }
    if (['beginner', 'intermediate', 'advanced', 'mixed'].includes(req.body?.difficulty)) {
      update['difficulty'] = req.body.difficulty;
    }
    if (typeof req.body?.isBookmarked === 'boolean') update['isBookmarked'] = req.body.isBookmarked;
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 2000);
    if (req.body?.markAccessed) update['lastAccessedAt'] = new Date();

    const [updated] = await db
      .update(platformResources)
      .set(update)
      .where(and(eq(platformResources.id, String(req.params['id'])), eq(platformResources.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ resource: updated });
  } catch (err) {
    console.error('Update platform resource error:', err);
    res.status(500).json({ error: 'Failed to update resource.' });
  }
});

router.delete('/career/hub/resources/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(platformResources)
      .where(and(eq(platformResources.id, String(req.params['id'])), eq(platformResources.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete platform resource error:', err);
    res.status(500).json({ error: 'Failed to delete resource.' });
  }
});

router.post('/career/hub/sessions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const trackId = str(req.body?.trackId, 80);
    const problemTitle = str(req.body?.problemTitle, 200);
    const problemUrl = sanitizeHttpUrl(req.body?.problemUrl);
    if (!trackId || !problemTitle) {
      res.status(400).json({ error: 'Track and problem/session title are required.' });
      return;
    }
    const platform = str(req.body?.platform, 80) || 'LeetCode';
    const topic = str(req.body?.topic, 120) || 'General';
    const difficulty = str(req.body?.difficulty, 30) || 'medium';
    const status = ['solved', 'attempted', 'reviewed', 'needs_revision', 'completed'].includes(req.body?.status)
      ? req.body.status
      : 'solved';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || '')) ? String(req.body.date) : todayStr();

    const [created] = await db
      .insert(practiceSessions)
      .values({
        id: genId('ps'),
        userId: uid,
        trackId,
        platform,
        problemTitle,
        problemUrl,
        topic,
        difficulty,
        status,
        durationMinutes: Math.max(1, Math.min(600, Math.round(Number(req.body?.durationMinutes || 30)))),
        attempts: Math.max(1, Math.min(50, Math.round(Number(req.body?.attempts || 1)))),
        rating: str(req.body?.rating, 30),
        revisitDate: /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.revisitDate || '')) ? String(req.body.revisitDate) : null,
        notes: str(req.body?.notes, 2000),
        date,
        source: req.body?.source === 'ai_planner' ? 'ai_planner' : 'manual',
      })
      .returning();

    // Cross-module sync: LeetCode / Codeforces / HackerRank / CSES sessions mirror into existing dsa_problems
    const dsaPlatforms = ['leetcode', 'codeforces', 'hackerrank', 'cses', 'geeksforgeeks', 'neetcode'];
    if (dsaPlatforms.some((p) => platform.toLowerCase().includes(p))) {
      await db.insert(dsaProblems).values({
        id: genId('dsa'),
        userId: uid,
        title: problemTitle,
        platform,
        topic,
        difficulty: ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium',
        attemptedDate: date,
        status: status === 'solved' || status === 'completed' ? 'solved' : status === 'needs_revision' ? 'needs_revision' : 'attempted',
        solutionUrl: problemUrl,
        notes: str(req.body?.notes, 2000),
        revisitDate: /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.revisitDate || '')) ? String(req.body.revisitDate) : null,
      });
    }

    await awardXp(uid, 20);
    await evaluateAchievements(uid);
    res.status(201).json({ session: created });
  } catch (err) {
    console.error('Log practice session error:', err);
    res.status(500).json({ error: 'Failed to log practice session.' });
  }
});

router.post('/career/hub/sessions/import-csv', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const trackId = str(req.body?.trackId, 80);
    const platformDefault = str(req.body?.platform, 80) || 'LeetCode';
    const csv = typeof req.body?.csv === 'string' ? req.body.csv.slice(0, 500_000) : '';
    if (!trackId || !csv) {
      res.status(400).json({ error: 'Track and CSV content are required.' });
      return;
    }
    const lines: string[] = String(csv).split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      res.status(400).json({ error: 'CSV needs a header row and at least one problem row.' });
      return;
    }
    const headers: string[] = lines[0].split(',').map((h: string) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
    const idx = (keys: string[]) => headers.findIndex((h: string) => keys.some((k) => h.includes(k)));
    const titleIdx = idx(['title', 'problem', 'name', 'lab']);
    const urlIdx = idx(['url', 'link']);
    const topicIdx = idx(['topic', 'tag', 'category']);
    const diffIdx = idx(['diff', 'level']);
    const statusIdx = idx(['status', 'result']);
    const minIdx = idx(['min', 'duration', 'time']);
    const dateIdx = idx(['date']);

    const toInsert = [];
    for (const line of lines.slice(1, 251)) {
      const cols: string[] = line.split(',').map((c: string) => c.trim().replace(/^"|"$/g, ''));
      const title = (titleIdx >= 0 ? cols[titleIdx] : cols[0]) || '';
      if (!title) continue;
      const dRaw = dateIdx >= 0 ? (cols[dateIdx] || '').slice(0, 10) : todayStr();
      toInsert.push({
        id: genId('ps'),
        userId: uid,
        trackId,
        platform: platformDefault,
        problemTitle: title.slice(0, 200),
        problemUrl: urlIdx >= 0 ? sanitizeHttpUrl(cols[urlIdx]) : '',
        topic: (topicIdx >= 0 && cols[topicIdx] ? cols[topicIdx] : 'General').slice(0, 120),
        difficulty: (diffIdx >= 0 && cols[diffIdx] ? cols[diffIdx].toLowerCase() : 'medium').slice(0, 30),
        status: statusIdx >= 0 && (cols[statusIdx] || '').toLowerCase().includes('rev') ? 'needs_revision' : 'solved',
        durationMinutes: minIdx >= 0 && Number(cols[minIdx]) > 0 ? Math.min(360, Math.round(Number(cols[minIdx]))) : 25,
        attempts: 1,
        rating: '',
        notes: 'Imported via CSV',
        date: /^\d{4}-\d{2}-\d{2}$/.test(dRaw) ? dRaw : todayStr(),
        source: 'csv_import',
      });
    }

    if (toInsert.length > 0) {
      await db.insert(practiceSessions).values(toInsert);
    }
    res.json({ importedCount: toInsert.length });
  } catch (err) {
    console.error('Import practice CSV error:', err);
    res.status(500).json({ error: 'Failed to import practice CSV.' });
  }
});

router.patch('/career/hub/sessions/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (['solved', 'attempted', 'reviewed', 'needs_revision', 'completed'].includes(req.body?.status)) {
      update['status'] = req.body.status;
    }
    if (req.body?.revisitDate !== undefined) {
      update['revisitDate'] = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.revisitDate || '')) ? String(req.body.revisitDate) : null;
    }
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 2000);
    const [updated] = await db
      .update(practiceSessions)
      .set(update)
      .where(and(eq(practiceSessions.id, String(req.params['id'])), eq(practiceSessions.userId, req.user!.uid)))
      .returning();
    res.json({ session: updated });
  } catch (err) {
    console.error('Update practice session error:', err);
    res.status(500).json({ error: 'Failed to update practice session.' });
  }
});

router.delete('/career/hub/sessions/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(practiceSessions)
      .where(and(eq(practiceSessions.id, String(req.params['id'])), eq(practiceSessions.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete practice session error:', err);
    res.status(500).json({ error: 'Failed to delete practice session.' });
  }
});

export default router;
