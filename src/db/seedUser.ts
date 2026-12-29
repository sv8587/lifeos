import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academicSemesters,
  goals,
  habits,
  languageTracks,
  notificationPreferences,
  profiles,
  routines,
  routineItems,
  skillTracks,
  userPreferences,
} from './schema.ts';

function id(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

/**
 * Atomically ensures a user profile exists and seeds realistic initial defaults
 * tailored to the user's configuration (without inventing Semester 4 subjects,
 * academic marks, attendance, or fake personal history).
 */
export async function ensureUserSeeded(uid: string, email: string, displayName?: string) {
  try {
    const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
    if (existing.length > 0) {
      if (email && existing[0].email !== email) {
        await db
          .update(profiles)
          .set({ email, updatedAt: new Date() })
          .where(eq(profiles.uid, uid));
      }
      return existing[0];
    }

    const name = displayName || email.split('@')[0] || 'Student';
    const [created] = await db
      .insert(profiles)
      .values({
        uid,
        email,
        displayName: name,
        productName: 'LifeOS',
        logoGlyph: 'L',
        xp: 0,
        level: 1,
        onboardingCompleted: false,
      })
      .onConflictDoNothing()
      .returning();

    const profile = created ?? (await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1))[0];

    await db
      .insert(userPreferences)
      .values({
        userId: uid,
        wakeUpTime: '06:00',
        bedTime: '23:00',
        productiveHoursPerDay: '5.5',
        preferredWorkStyle: 'night_owl',
        personalCareHoursPerDay: '2.5',
        collegeStartDate: '2027-01-07',
        timezone: 'Asia/Kolkata',
      })
      .onConflictDoNothing();

    await db
      .insert(notificationPreferences)
      .values({ userId: uid })
      .onConflictDoNothing();

    // Seed initial Semester 4 container ONLY (no invented subjects, marks, or syllabus!)
    const existingSem = await db
      .select()
      .from(academicSemesters)
      .where(eq(academicSemesters.userId, uid))
      .limit(1);
    if (existingSem.length === 0) {
      await db.insert(academicSemesters).values({
        id: id('sem'),
        userId: uid,
        name: 'Semester 4',
        startDate: '2027-01-07',
        isActive: true,
        notes: 'Add your confirmed subjects or import your timetable once released.',
      });
    }

    // Seed initial Goals (editable at any time)
    const existingGoals = await db.select().from(goals).where(eq(goals.userId, uid)).limit(1);
    if (existingGoals.length === 0) {
      const initialGoals = [
        {
          title: 'Develop practical CSE and software engineering skills',
          category: 'Career & Skills',
          priority: 'high',
          unit: '%',
        },
        {
          title: 'Build and launch personal projects',
          category: 'Personal Projects',
          priority: 'high',
          unit: 'projects',
          targetValue: '3',
        },
        {
          title: 'Start freelancing and land first client',
          category: 'Freelancing & Earning',
          priority: 'medium',
          unit: '%',
        },
        {
          title: 'Explore starting an independent venture',
          category: 'Ventures',
          priority: 'medium',
          unit: '%',
        },
        {
          title: 'Learn Tamil consistently',
          category: 'Language Learning',
          priority: 'medium',
          unit: '%',
        },
        {
          title: 'Learn French consistently',
          category: 'Language Learning',
          priority: 'medium',
          unit: '%',
        },
        {
          title: 'Work towards a sustainable 10 kg weight-loss goal',
          category: 'Health & Fitness',
          priority: 'high',
          unit: 'kg',
          targetValue: '10',
        },
        {
          title: 'Improve sleep consistency (11 PM to 6 AM)',
          category: 'Health & Fitness',
          priority: 'high',
          unit: '%',
        },
        {
          title: 'Maintain consistent skincare and haircare routines',
          category: 'Self-Care',
          priority: 'medium',
          unit: '%',
        },
      ];
      await db.insert(goals).values(
        initialGoals.map((g) => ({
          id: id('goal'),
          userId: uid,
          title: g.title,
          category: g.category,
          priority: g.priority,
          unit: g.unit,
          targetValue: g.targetValue ?? '100',
          currentValue: '0',
          progressPercent: 0,
        })),
      );
    }

    // Seed the 9 Career & Technical Learning Tracks
    const existingTracks = await db
      .select()
      .from(skillTracks)
      .where(eq(skillTracks.userId, uid))
      .limit(1);
    if (existingTracks.length === 0) {
      const tracks = [
        {
          name: 'Full-stack development',
          description: 'TypeScript, React, REST/GraphQL APIs, PostgreSQL, auth, and testing.',
          rotationDay: 'Monday',
          weeklyTargetHours: '4',
        },
        {
          name: 'AI, machine learning and generative AI',
          description: 'Python, ML fundamentals, embeddings, RAG, and applied LLM engineering.',
          rotationDay: 'Tuesday',
          weeklyTargetHours: '3',
        },
        {
          name: 'Data structures and algorithms',
          description: 'Arrays, trees, graphs, DP, sliding window, and timed problem solving.',
          rotationDay: 'Wednesday',
          weeklyTargetHours: '4',
        },
        {
          name: 'DevOps, cloud and deployment',
          description: 'Docker, Linux, CI/CD pipelines, monitoring, and cloud deployment.',
          rotationDay: 'Thursday',
          weeklyTargetHours: '2',
        },
        {
          name: 'Cybersecurity',
          description: 'OWASP Top 10, secure auth, networking fundamentals, and app hardening.',
          rotationDay: 'Friday',
          weeklyTargetHours: '1.5',
        },
        {
          name: 'System design and backend engineering',
          description: 'Caching, queues, scaling, DB indexing, observability, and API resilience.',
          rotationDay: 'Thursday',
          weeklyTargetHours: '2',
        },
        {
          name: 'Open-source contributions',
          description: 'Reading codebases, filing crisp issues, PR reviews, and documentation.',
          rotationDay: 'Saturday',
          weeklyTargetHours: '2',
        },
        {
          name: 'Freelancing and client work',
          description: 'Scoping, proposals, clear client communication, delivery, and invoicing.',
          rotationDay: 'Saturday',
          weeklyTargetHours: '2',
        },
        {
          name: 'Building and launching products',
          description: 'Problem validation, MVP scoping, shipping, feedback loops, and iteration.',
          rotationDay: 'Sunday',
          weeklyTargetHours: '2.5',
        },
      ];
      await db.insert(skillTracks).values(
        tracks.map((t, i) => ({
          id: id('trk'),
          userId: uid,
          name: t.name,
          description: t.description,
          currentLevel: 'beginner',
          rotationDay: t.rotationDay,
          weeklyTargetHours: t.weeklyTargetHours,
          progressPercent: 0,
          sortOrder: i,
        })),
      );
    }

    // Seed Daily Anchor Habits with Normal & Minimum-day versions
    const existingHabits = await db.select().from(habits).where(eq(habits.userId, uid)).limit(1);
    if (existingHabits.length === 0) {
      const anchorHabits = [
        {
          title: 'Morning yoga',
          category: 'yoga',
          normalVersion: '25-minute full yoga & breathwork flow',
          minimumVersion: '7-minute gentle stretch & sun salutations',
          reminderTime: '06:15',
        },
        {
          title: 'Morning skincare',
          category: 'skincare',
          normalVersion: 'Complete morning skincare routine',
          minimumVersion: '5-minute cleanser, moisturizer & sunscreen',
          reminderTime: '06:45',
        },
        {
          title: 'Evening skincare',
          category: 'skincare',
          normalVersion: 'Complete evening skincare routine',
          minimumVersion: '5-minute cleanse & moisturize',
          reminderTime: '22:00',
        },
        {
          title: 'Basic haircare',
          category: 'haircare',
          normalVersion: 'Scheduled scalp/wash/conditioning care',
          minimumVersion: '2-minute gentle brush & scalp check',
          reminderTime: '21:45',
        },
        {
          title: 'Journaling',
          category: 'journaling',
          normalVersion: 'Full daily reflection, gratitude & priorities',
          minimumVersion: '5-minute check-in & 1 win',
          reminderTime: '22:15',
        },
        {
          title: 'Sleep preparation',
          category: 'sleep',
          normalVersion: 'Screens off by 10:30 PM, wind-down, lights out 11:00 PM',
          minimumVersion: 'Dim lights & phone away 15 min before bed',
          reminderTime: '22:30',
        },
      ];
      await db.insert(habits).values(
        anchorHabits.map((h) => ({
          id: id('hab'),
          userId: uid,
          title: h.title,
          category: h.category,
          isDailyAnchor: true,
          normalVersion: h.normalVersion,
          minimumVersion: h.minimumVersion,
          scheduleType: 'daily',
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          reminderTime: h.reminderTime,
          streakCount: 0,
          bestStreak: 0,
          isActive: true,
        })),
      );
    }

    // Seed starter routine templates
    const existingRoutines = await db
      .select()
      .from(routines)
      .where(eq(routines.userId, uid))
      .limit(1);
    if (existingRoutines.length === 0) {
      const morningSkinId = id('rtn');
      const eveningSkinId = id('rtn');
      const hairId = id('rtn');
      const yogaId = id('rtn');
      await db.insert(routines).values([
        { id: morningSkinId, userId: uid, name: 'Morning Skincare', category: 'skincare', cadence: 'daily', reminderTime: '06:45' },
        { id: eveningSkinId, userId: uid, name: 'Evening Skincare', category: 'skincare', cadence: 'daily', reminderTime: '22:00' },
        { id: hairId, userId: uid, name: 'Basic Haircare', category: 'haircare', cadence: 'daily', reminderTime: '21:45' },
        { id: yogaId, userId: uid, name: 'Morning Yoga Flow', category: 'yoga', cadence: 'daily', reminderTime: '06:15' },
      ]);
      await db.insert(routineItems).values([
        { id: id('ri'), userId: uid, routineId: morningSkinId, title: 'Gentle cleanser', isMinimumStep: true, durationMinutes: 2, sortOrder: 0 },
        { id: id('ri'), userId: uid, routineId: morningSkinId, title: 'Moisturizer', isMinimumStep: true, durationMinutes: 1, sortOrder: 1 },
        { id: id('ri'), userId: uid, routineId: morningSkinId, title: 'Broad-spectrum sunscreen', isMinimumStep: true, durationMinutes: 2, sortOrder: 2 },
        { id: id('ri'), userId: uid, routineId: eveningSkinId, title: 'Cleanse off the day', isMinimumStep: true, durationMinutes: 2, sortOrder: 0 },
        { id: id('ri'), userId: uid, routineId: eveningSkinId, title: 'Hydrating serum / toner (optional)', isMinimumStep: false, durationMinutes: 2, sortOrder: 1 },
        { id: id('ri'), userId: uid, routineId: eveningSkinId, title: 'Night moisturizer', isMinimumStep: true, durationMinutes: 2, sortOrder: 2 },
        { id: id('ri'), userId: uid, routineId: hairId, title: 'Gentle detangle', isMinimumStep: true, durationMinutes: 2, sortOrder: 0 },
        { id: id('ri'), userId: uid, routineId: hairId, title: 'Wash day / conditioning (as scheduled)', isMinimumStep: false, durationMinutes: 15, sortOrder: 1 },
        { id: id('ri'), userId: uid, routineId: yogaId, title: '7-minute mobility & stretching', isMinimumStep: true, durationMinutes: 7, sortOrder: 0 },
        { id: id('ri'), userId: uid, routineId: yogaId, title: 'Breathwork & cooldown', isMinimumStep: false, durationMinutes: 10, sortOrder: 1 },
      ]);
    }

    // Seed Tamil & French language tracks
    const existingLangs = await db
      .select()
      .from(languageTracks)
      .where(eq(languageTracks.userId, uid))
      .limit(1);
    if (existingLangs.length === 0) {
      await db.insert(languageTracks).values([
        {
          id: id('lng'),
          userId: uid,
          language: 'Tamil',
          currentLevel: 'Beginner (A1)',
          dailyGoalMinutes: 15,
          milestones: [
            { id: id('lm'), title: 'Learn common greetings & polite phrases', level: 'Beginner', completed: false },
            { id: id('lm'), title: 'Read vowels (uyir) and consonants (mei)', level: 'Beginner', completed: false },
            { id: id('lm'), title: 'Hold a 2-minute daily self-introduction', level: 'Elementary', completed: false },
          ],
        },
        {
          id: id('lng'),
          userId: uid,
          language: 'French',
          currentLevel: 'Beginner (A1)',
          dailyGoalMinutes: 15,
          milestones: [
            { id: id('lm'), title: 'Master greetings, numbers & basic pronunciation', level: 'Beginner', completed: false },
            { id: id('lm'), title: 'Present-tense verbs: être, avoir, aller, faire', level: 'Beginner', completed: false },
            { id: id('lm'), title: 'Write a 5-sentence daily journal note in French', level: 'Elementary', completed: false },
          ],
        },
      ]);
    }

    return profile;
  } catch (error) {
    console.error('Failed to seed/sync user profile:', error);
    throw new Error('Failed to load user workspace.', { cause: error });
  }
}
