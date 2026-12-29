import crypto from 'crypto';
import { and, count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  achievements,
  habitCompletions,
  journalEntries,
  profiles,
  tasks,
} from '../db/schema.ts';

const BADGES = [
  {
    key: 'first_task',
    title: 'First Step',
    description: 'Completed your first task with intention.',
    xp: 50,
  },
  {
    key: 'consistent_5_habits',
    title: 'Steady Anchor',
    description: 'Logged 5 daily habit completions (full or minimum both count).',
    xp: 100,
  },
  {
    key: 'reflection_starter',
    title: 'Clear Mind',
    description: 'Wrote your first private journal reflection.',
    xp: 50,
  },
  {
    key: 'momentum_10_tasks',
    title: 'Quiet Momentum',
    description: 'Completed 10 tasks sustainably.',
    xp: 150,
  },
];

export async function awardXp(userId: string, amount: number) {
  try {
    const [profile] = await db.select().from(profiles).where(eq(profiles.uid, userId)).limit(1);
    if (!profile) return;
    const newXp = Math.max(0, profile.xp + amount);
    const newLevel = Math.floor(newXp / 250) + 1;
    await db
      .update(profiles)
      .set({ xp: newXp, level: newLevel, updatedAt: new Date() })
      .where(eq(profiles.uid, userId));
  } catch (err) {
    console.error('XP update failed:', err);
  }
}

export async function evaluateAchievements(userId: string) {
  try {
    const [taskCountRow] = await db
      .select({ value: count() })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.status, 'completed')));
    const [habitCountRow] = await db
      .select({ value: count() })
      .from(habitCompletions)
      .where(eq(habitCompletions.userId, userId));
    const [journalCountRow] = await db
      .select({ value: count() })
      .from(journalEntries)
      .where(eq(journalEntries.userId, userId));

    const checks: Record<string, boolean> = {
      first_task: Number(taskCountRow?.value ?? 0) >= 1,
      momentum_10_tasks: Number(taskCountRow?.value ?? 0) >= 10,
      consistent_5_habits: Number(habitCountRow?.value ?? 0) >= 5,
      reflection_starter: Number(journalCountRow?.value ?? 0) >= 1,
    };

    const existing = await db
      .select({ badgeKey: achievements.badgeKey })
      .from(achievements)
      .where(eq(achievements.userId, userId));
    const existingSet = new Set(existing.map((r) => r.badgeKey));

    for (const badge of BADGES) {
      if (checks[badge.key] && !existingSet.has(badge.key)) {
        await db
          .insert(achievements)
          .values({
            id: `ach_${crypto.randomUUID().slice(0, 10)}`,
            userId,
            badgeKey: badge.key,
            title: badge.title,
            description: badge.description,
            xpAwarded: badge.xp,
          })
          .onConflictDoNothing();
        await awardXp(userId, badge.xp);
      }
    }
  } catch (err) {
    console.error('Achievement check failed:', err);
  }
}
