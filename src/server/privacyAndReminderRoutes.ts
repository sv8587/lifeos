import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, isNull, lte, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  calendarEvents,
  cycleDailyLogs,
  cyclePeriods,
  cycleSettings,
  dailyCheckIns,
  DEFAULT_CYCLE_REMINDER_PREFS,
  habitCompletions,
  habits,
  notificationPreferences,
  notifications,
  privacyLockSettings,
  tasks,
  userPreferences,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { calculateCycleInsights, diffDaysIso } from '../lib/cycleMath.ts';
import {
  buildDiscreetCycleNotification,
  formatLocalDate,
  formatLocalHHMM,
  isReminderCategoryEnabled,
  isWithinQuietHours,
  parseHHMMToMinutes,
} from '../lib/reminderMath.ts';
import {
  notificationSnoozeSchema,
  privacyLockUpdateSchema,
  privacyPinSetSchema,
  privacyPinVerifySchema,
} from './validation.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(pin, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Lightweight per-user backoff against brute-force PIN attempts (in-memory)
const pinAttempts = new Map<string, { fails: number; blockedUntil: number }>();

function checkPinRateLimit(uid: string): number {
  const entry = pinAttempts.get(uid);
  if (!entry) return 0;
  if (Date.now() < entry.blockedUntil) {
    return Math.ceil((entry.blockedUntil - Date.now()) / 1000);
  }
  if (entry.fails >= 5 && Date.now() >= entry.blockedUntil) {
    pinAttempts.delete(uid);
  }
  return 0;
}

function recordPinFailure(uid: string) {
  const cur = pinAttempts.get(uid) || { fails: 0, blockedUntil: 0 };
  cur.fails += 1;
  if (cur.fails >= 5) {
    cur.blockedUntil = Date.now() + 5 * 60_000; // 5-minute cooldown
  }
  pinAttempts.set(uid, cur);
}

function handleErr(res: import('express').Response, label: string, err: unknown) {
  console.error(label, err instanceof Error ? err.message : 'error');
  res.status(500).json({ error: label });
}

// ---------------------------------------------------------------------------
// PRIVACY LOCK (Cycle & Journal discreet lock, PIN hashed with scrypt)
// ---------------------------------------------------------------------------

router.get('/privacy-lock/status', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [row] = await db
      .select()
      .from(privacyLockSettings)
      .where(eq(privacyLockSettings.userId, uid))
      .limit(1);
    res.json({
      lockEnabled: Boolean(row?.lockEnabled && row?.pinHash),
      hasPin: Boolean(row?.pinHash),
      autoLockMinutes: row?.autoLockMinutes ?? 15,
      maskNotificationsWhenLocked: row?.maskNotificationsWhenLocked ?? true,
    });
  } catch (err) {
    handleErr(res, 'Failed to load privacy lock settings', err);
  }
});

router.post('/privacy-lock/set', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = privacyPinSetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'PIN must be 4 to 6 digits.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(privacyLockSettings)
      .where(eq(privacyLockSettings.userId, uid))
      .limit(1);

    if (existing?.pinHash) {
      const waitSec = checkPinRateLimit(uid);
      if (waitSec > 0) {
        res.status(429).json({ error: `Too many attempts. Try again in ${waitSec}s.` });
        return;
      }
      if (!parsed.data.currentPin || !verifyPin(parsed.data.currentPin, existing.pinHash)) {
        recordPinFailure(uid);
        res.status(403).json({ error: 'Current PIN is incorrect.' });
        return;
      }
      pinAttempts.delete(uid);
    }

    const pinHash = hashPin(parsed.data.pin);
    const autoLockMinutes = parsed.data.autoLockMinutes ?? existing?.autoLockMinutes ?? 15;
    const maskNotificationsWhenLocked =
      parsed.data.maskNotificationsWhenLocked ?? existing?.maskNotificationsWhenLocked ?? true;

    await db
      .insert(privacyLockSettings)
      .values({
        userId: uid,
        lockEnabled: true,
        pinHash,
        autoLockMinutes,
        maskNotificationsWhenLocked,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: privacyLockSettings.userId,
        set: {
          lockEnabled: true,
          pinHash,
          autoLockMinutes,
          maskNotificationsWhenLocked,
          updatedAt: new Date(),
        },
      });

    res.json({
      lockEnabled: true,
      hasPin: true,
      autoLockMinutes,
      maskNotificationsWhenLocked,
    });
  } catch (err) {
    handleErr(res, 'Failed to save privacy PIN', err);
  }
});

router.post('/privacy-lock/verify', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const waitSec = checkPinRateLimit(uid);
    if (waitSec > 0) {
      res.status(429).json({ error: `Too many attempts. Try again in ${waitSec}s.` });
      return;
    }

    const parsed = privacyPinVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your 4 to 6 digit PIN.' });
      return;
    }

    const [row] = await db
      .select()
      .from(privacyLockSettings)
      .where(eq(privacyLockSettings.userId, uid))
      .limit(1);

    if (!row?.lockEnabled || !row?.pinHash) {
      res.json({ ok: true, lockEnabled: false });
      return;
    }

    if (!verifyPin(parsed.data.pin, row.pinHash)) {
      recordPinFailure(uid);
      res.status(403).json({ error: 'Incorrect PIN.' });
      return;
    }

    pinAttempts.delete(uid);
    res.json({ ok: true, lockEnabled: true });
  } catch (err) {
    handleErr(res, 'Failed to verify PIN', err);
  }
});

router.patch('/privacy-lock/settings', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = privacyLockUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid privacy lock settings.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(privacyLockSettings)
      .where(eq(privacyLockSettings.userId, uid))
      .limit(1);

    if (parsed.data.lockEnabled === false && existing?.lockEnabled && existing.pinHash) {
      const waitSec = checkPinRateLimit(uid);
      if (waitSec > 0) {
        res.status(429).json({ error: `Too many attempts. Try again in ${waitSec}s.` });
        return;
      }
      if (!parsed.data.currentPin || !verifyPin(parsed.data.currentPin, existing.pinHash)) {
        recordPinFailure(uid);
        res.status(403).json({ error: 'Enter your current PIN to disable privacy lock.' });
        return;
      }
      pinAttempts.delete(uid);
    }

    const lockEnabled =
      parsed.data.lockEnabled !== undefined
        ? parsed.data.lockEnabled && Boolean(existing?.pinHash)
        : Boolean(existing?.lockEnabled && existing?.pinHash);
    const autoLockMinutes = parsed.data.autoLockMinutes ?? existing?.autoLockMinutes ?? 15;
    const maskNotificationsWhenLocked =
      parsed.data.maskNotificationsWhenLocked ?? existing?.maskNotificationsWhenLocked ?? true;

    await db
      .insert(privacyLockSettings)
      .values({
        userId: uid,
        lockEnabled,
        pinHash: existing?.pinHash || '',
        autoLockMinutes,
        maskNotificationsWhenLocked,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: privacyLockSettings.userId,
        set: {
          lockEnabled,
          autoLockMinutes,
          maskNotificationsWhenLocked,
          updatedAt: new Date(),
        },
      });

    res.json({
      lockEnabled,
      hasPin: Boolean(existing?.pinHash),
      autoLockMinutes,
      maskNotificationsWhenLocked,
    });
  } catch (err) {
    handleErr(res, 'Failed to update privacy lock settings', err);
  }
});

router.post('/privacy-lock/reset', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    if (req.body?.confirm !== 'RESET') {
      res.status(400).json({ error: 'Type RESET to confirm clearing your privacy PIN.' });
      return;
    }
    pinAttempts.delete(uid);
    await db
      .insert(privacyLockSettings)
      .values({
        userId: uid,
        lockEnabled: false,
        pinHash: '',
        autoLockMinutes: 15,
        maskNotificationsWhenLocked: true,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: privacyLockSettings.userId,
        set: {
          lockEnabled: false,
          pinHash: '',
          updatedAt: new Date(),
        },
      });
    res.json({
      lockEnabled: false,
      hasPin: false,
      autoLockMinutes: 15,
      maskNotificationsWhenLocked: true,
    });
  } catch (err) {
    handleErr(res, 'Failed to reset privacy lock', err);
  }
});

// ---------------------------------------------------------------------------
// REAL REMINDER EVALUATION & DELIVERY ACTIONS
// ---------------------------------------------------------------------------

router.post('/notifications/evaluate', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const now = new Date();

    const [prefRows, notifPrefRows, existingNotifs] = await Promise.all([
      db.select().from(userPreferences).where(eq(userPreferences.userId, uid)).limit(1),
      db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, uid)).limit(1),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, uid))
        .orderBy(desc(notifications.createdAt))
        .limit(120),
    ]);

    const userPref = prefRows[0];
    const notifPref = notifPrefRows[0];
    const tz = userPref?.timezone || 'UTC';
    const localDate = formatLocalDate(now, tz);
    const localHHMM = formatLocalHHMM(now, tz);
    const localMinutes = parseHHMMToMinutes(localHHMM) ?? 0;

    const quietStart = notifPref?.quietHoursStart || '22:30';
    const quietEnd = notifPref?.quietHoursEnd || '06:00';
    const enabledCats = (notifPref?.enabledCategories as string[]) || ['reminder', 'habit', 'class', 'wellness'];
    const maxDaily = Math.max(1, Math.min(30, notifPref?.maxDailyReminders ?? 12));
    const suppressedByQuietHours = isWithinQuietHours(localHHMM, quietStart, quietEnd);

    const existingDedupeKeys = new Set(existingNotifs.map((n) => n.dedupeKey).filter(Boolean) as string[]);
    const createdTodayCount = existingNotifs.filter((n) => formatLocalDate(new Date(n.createdAt), tz) === localDate).length;
    let remainingBudget = Math.max(0, maxDaily - createdTodayCount);

    const toCreate: Array<{
      title: string;
      body: string;
      category: string;
      dedupeKey: string;
      relatedEntityId?: string | null;
    }> = [];

    if (!suppressedByQuietHours && remainingBudget > 0) {
      const [todayEvents, openTasks, habitRows, todayHabitComps, checkInRows, cSettingsRows, cPeriodRows, cLogRows] =
        await Promise.all([
          db
            .select()
            .from(calendarEvents)
            .where(and(eq(calendarEvents.userId, uid), eq(calendarEvents.date, localDate))),
          db
            .select()
            .from(tasks)
            .where(
              and(
                eq(tasks.userId, uid),
                or(eq(tasks.status, 'not_started'), eq(tasks.status, 'in_progress'), eq(tasks.status, 'inbox')),
              ),
            )
            .limit(80),
          db.select().from(habits).where(and(eq(habits.userId, uid), eq(habits.isActive, true))),
          db
            .select()
            .from(habitCompletions)
            .where(and(eq(habitCompletions.userId, uid), eq(habitCompletions.date, localDate))),
          db
            .select()
            .from(dailyCheckIns)
            .where(and(eq(dailyCheckIns.userId, uid), eq(dailyCheckIns.date, localDate)))
            .limit(1),
          db.select().from(cycleSettings).where(eq(cycleSettings.userId, uid)).limit(1),
          db.select().from(cyclePeriods).where(eq(cyclePeriods.userId, uid)),
          db.select().from(cycleDailyLogs).where(eq(cycleDailyLogs.userId, uid)).limit(120),
        ]);

      const pushCandidate = (item: {
        title: string;
        body: string;
        category: string;
        dedupeKey: string;
        relatedEntityId?: string | null;
      }) => {
        if (remainingBudget <= 0) return;
        if (existingDedupeKeys.has(item.dedupeKey)) return;
        if (!isReminderCategoryEnabled(item.category, enabledCats)) return;
        existingDedupeKeys.add(item.dedupeKey);
        remainingBudget -= 1;
        toCreate.push(item);
      };

      // 1. Upcoming calendar events starting within the next 30 minutes (or just started <= 10 min ago)
      for (const ev of todayEvents) {
        if (ev.isCancelled || ev.completed || ev.isHoliday) continue;
        const startMin = parseHHMMToMinutes(ev.startTime);
        if (startMin === null) continue;
        const delta = startMin - localMinutes;
        if (delta >= -10 && delta <= 30) {
          pushCandidate({
            title: ev.eventType === 'class' ? `Class soon: ${ev.title}` : `Starting soon: ${ev.title}`,
            body:
              delta > 0
                ? `Starts at ${ev.startTime} (in ${delta} min)${ev.location ? ` · ${ev.location}` : ''}.`
                : `Scheduled for ${ev.startTime}${ev.location ? ` · ${ev.location}` : ''}.`,
            category: ev.eventType === 'class' ? 'class' : 'reminder',
            dedupeKey: `event:${ev.id}:${localDate}`,
            relatedEntityId: ev.id,
          });
        }
      }

      // 2. Due today / overdue priority tasks (max 2 alerts per day)
      const dueOrOverdue = openTasks.filter((t) => {
        if (!t.deadline) return false;
        const d = t.deadline.slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= localDate;
      });
      dueOrOverdue
        .sort((a, b) => (a.isTopPriority === b.isTopPriority ? 0 : a.isTopPriority ? -1 : 1))
        .slice(0, 2)
        .forEach((t) => {
          const d = t.deadline!.slice(0, 10);
          const isOverdue = d < localDate;
          pushCandidate({
            title: isOverdue ? `Overdue task: ${t.title}` : `Due today: ${t.title}`,
            body: isOverdue
              ? `Originally due ${d}. Open Tasks to reschedule or complete.`
              : 'Scheduled for today. Open Tasks to review.',
            category: 'reminder',
            dedupeKey: `task:${t.id}:${localDate}`,
            relatedEntityId: t.id,
          });
        });

      // 3. Unlogged daily habits nudge (once per day after 15:00 local time)
      const loggedHabitIds = new Set(todayHabitComps.map((c) => c.habitId));
      const pendingHabits = habitRows.filter((h) => !loggedHabitIds.has(h.id));
      if (localMinutes >= 15 * 60 && pendingHabits.length > 0) {
        pushCandidate({
          title: `${pendingHabits.length} daily anchor${pendingHabits.length === 1 ? '' : 's'} waiting`,
          body: 'Log full or minimum versions in Habits & Care to keep your rhythm steady.',
          category: 'habit',
          dedupeKey: `habits-summary:${localDate}`,
        });
      }

      // 4. Gentle evening daily check-in nudge (after 19:00 local time)
      if (localMinutes >= 19 * 60 && !checkInRows[0]) {
        pushCandidate({
          title: 'Evening check-in',
          body: 'Take a minute to record your mood, energy, and note for tomorrow.',
          category: 'wellness',
          dedupeKey: `daily-checkin:${localDate}`,
        });
      }

      // 5. Private cycle reminders (strictly discreet text when discreetPreviews !== false)
      const cSettings = cSettingsRows[0];
      if (cSettings) {
        const remPrefs = { ...DEFAULT_CYCLE_REMINDER_PREFS, ...(cSettings.reminderPreferences || {}) };
        const insights = calculateCycleInsights({
          today: localDate,
          settings: cSettings,
          periods: cPeriodRows,
          dailyLogs: cLogRows,
        });

        if (
          remPrefs.periodApproaching &&
          insights.predictedNextPeriodStart &&
          insights.predictionConfidence !== 'insufficient_data'
        ) {
          const daysAway = diffDaysIso(localDate, insights.predictedNextPeriodStart);
          if (daysAway >= 0 && daysAway <= (remPrefs.daysBefore ?? 2)) {
            const copy = buildDiscreetCycleNotification('approaching');
            pushCandidate({
              title: copy.title,
              body: copy.body,
              category: 'cycle_discreet',
              dedupeKey: `cycle-approaching:${insights.predictedNextPeriodStart}`,
            });
          }
        }

        if (remPrefs.periodLogging && insights.periodStatus === 'period_logged') {
          const loggedToday = cLogRows.some((l) => l.date === localDate);
          if (!loggedToday && localMinutes >= 18 * 60) {
            const copy = buildDiscreetCycleNotification('logging');
            pushCandidate({
              title: copy.title,
              body: copy.body,
              category: 'cycle_discreet',
              dedupeKey: `cycle-logging:${localDate}`,
            });
          }
        }

        if (remPrefs.dailyCheckIn) {
          const loggedToday = cLogRows.some((l) => l.date === localDate);
          if (!loggedToday && localMinutes >= 20 * 60) {
            const copy = buildDiscreetCycleNotification('daily');
            pushCandidate({
              title: copy.title,
              body: copy.body,
              category: 'cycle_discreet',
              dedupeKey: `cycle-daily:${localDate}`,
            });
          }
        }

        if (remPrefs.personalReminder) {
          const targetMin = parseHHMMToMinutes(remPrefs.personalReminderTime);
          if (targetMin !== null && localMinutes >= targetMin && localMinutes <= targetMin + 90) {
            const copy = buildDiscreetCycleNotification('personal', remPrefs.personalReminderLabel);
            pushCandidate({
              title: copy.title,
              body: copy.body,
              category: 'cycle_discreet',
              dedupeKey: `cycle-personal:${localDate}`,
            });
          }
        }
      }
    }

    const createdRows = [];
    for (const item of toCreate) {
      const [inserted] = await db
        .insert(notifications)
        .values({
          id: genId('ntf'),
          userId: uid,
          title: item.title.slice(0, 160),
          body: item.body.slice(0, 500),
          category: item.category.slice(0, 50),
          dedupeKey: item.dedupeKey,
          relatedEntityId: item.relatedEntityId ?? null,
          scheduledFor: now,
        })
        .returning();
      if (inserted) createdRows.push(inserted);
    }

    // Fetch current visible notifications (exclude actively snoozed ones unless already read)
    const freshNotifs = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, uid),
          or(isNull(notifications.snoozedUntil), lte(notifications.snoozedUntil, now)),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    res.json({
      created: createdRows,
      notifications: freshNotifs,
      unreadCount: freshNotifs.filter((n) => !n.read).length,
      suppressedByQuietHours,
      localTime: localHHMM,
      localDate,
      browserPushEnabled: Boolean(notifPref?.browserPushEnabled),
    });
  } catch (err) {
    handleErr(res, 'Failed to evaluate reminders', err);
  }
});

router.post('/notifications/mark-all-read', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.userId, uid), eq(notifications.read, false)));
    res.json({ ok: true });
  } catch (err) {
    handleErr(res, 'Failed to mark notifications read', err);
  }
});

router.post('/notifications/:id/snooze', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = notificationSnoozeSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid snooze duration.' });
      return;
    }
    const [pref] = await db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, uid))
      .limit(1);
    const mins = parsed.data.minutes ?? pref?.snoozeMinutes ?? 15;
    const snoozedUntil = new Date(Date.now() + mins * 60_000);
    const [updated] = await db
      .update(notifications)
      .set({ snoozedUntil, read: false })
      .where(and(eq(notifications.id, String(req.params['id'])), eq(notifications.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated, snoozedMinutes: mins });
  } catch (err) {
    handleErr(res, 'Failed to snooze notification', err);
  }
});

router.delete('/notifications/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, String(req.params['id'])), eq(notifications.userId, uid)));
    res.json({ ok: true });
  } catch (err) {
    handleErr(res, 'Failed to dismiss notification', err);
  }
});

router.post('/notifications/test', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [created] = await db
      .insert(notifications)
      .values({
        id: genId('ntf'),
        userId: uid,
        title: 'Test reminder from LifeOS',
        body: 'In-app and browser reminder delivery is working.',
        category: 'reminder',
        scheduledFor: new Date(),
      })
      .returning();
    res.status(201).json({ notification: created });
  } catch (err) {
    handleErr(res, 'Failed to send test notification', err);
  }
});

export default router;
