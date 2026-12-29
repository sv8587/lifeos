import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicSemesters,
  academicSubjects,
  assignments,
  attendanceRecords,
  dsaProblems,
  examinations,
  fitnessLogs,
  freelanceClients,
  freelancePayments,
  freelanceProposals,
  habitCompletions,
  habits,
  haircareLogs,
  jobApplications,
  journalEntries,
  kathakSessions,
  languagePractice,
  languageTracks,
  learningResources,
  projectMilestones,
  projects,
  routineItems,
  routines,
  skillMilestones,
  skills,
  skillTracks,
  skincareLogs,
  sleepLogs,
  ventures,
  vocabulary,
  weeklyReviews,
  weightLogs,
  yogaLogs,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { awardXp, evaluateAchievements } from './achievements.ts';
import { isSafeHttpUrl } from './validation.ts';

const router = Router();
router.use(requireAuth);

const genId = (p: string) => `${p}_${crypto.randomUUID().slice(0, 12)}`;

function fail(res: { status: (c: number) => { json: (b: unknown) => void } }, label: string, err: unknown) {
  console.error(`${label}:`, err);
  res.status(500).json({ error: `${label}. Please try again.` });
}

function str(v: unknown, max = 500): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

// ---------------------------------------------------------------------------
// ACADEMICS
// ---------------------------------------------------------------------------

router.get('/academics', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [sems, subs, asgs, exms, atts] = await Promise.all([
      db.select().from(academicSemesters).where(eq(academicSemesters.userId, uid)).orderBy(desc(academicSemesters.createdAt)),
      db.select().from(academicSubjects).where(eq(academicSubjects.userId, uid)).orderBy(asc(academicSubjects.name)),
      db.select().from(assignments).where(eq(assignments.userId, uid)).orderBy(asc(assignments.dueDate)),
      db.select().from(examinations).where(eq(examinations.userId, uid)).orderBy(asc(examinations.examDate)),
      db.select().from(attendanceRecords).where(eq(attendanceRecords.userId, uid)).orderBy(desc(attendanceRecords.date)),
    ]);
    res.json({ semesters: sems, subjects: subs, assignments: asgs, examinations: exms, attendance: atts });
  } catch (err) {
    fail(res, 'Failed to fetch academics', err);
  }
});

router.post('/academics/semesters', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 120);
    if (!name) {
      res.status(400).json({ error: 'Semester name is required.' });
      return;
    }
    const [created] = await db
      .insert(academicSemesters)
      .values({
        id: genId('sem'),
        userId: req.user!.uid,
        name,
        startDate: str(req.body?.startDate, 20) || '2027-01-07',
        endDate: str(req.body?.endDate, 20) || null,
        notes: str(req.body?.notes, 1000),
      })
      .returning();
    res.status(201).json({ semester: created });
  } catch (err) {
    fail(res, 'Failed to create semester', err);
  }
});

router.post('/academics/subjects', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 160);
    const semesterId = str(req.body?.semesterId, 80);
    if (!name || !semesterId) {
      res.status(400).json({ error: 'Subject name and semester are required.' });
      return;
    }
    const [created] = await db
      .insert(academicSubjects)
      .values({
        id: genId('sub'),
        userId: req.user!.uid,
        semesterId,
        name,
        code: str(req.body?.code, 40),
        faculty: str(req.body?.faculty, 120),
        credits: req.body?.credits ? String(Number(req.body.credits)) : null,
        color: /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? String(req.body.color) : '#0f766e',
        classSchedule: str(req.body?.classSchedule, 300),
        notes: str(req.body?.notes, 4000),
      })
      .returning();
    res.status(201).json({ subject: created });
  } catch (err) {
    fail(res, 'Failed to add subject', err);
  }
});

router.patch('/academics/subjects/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.name) update['name'] = str(req.body.name, 160);
    if (req.body?.faculty !== undefined) update['faculty'] = str(req.body.faculty, 120);
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 4000);
    if (Array.isArray(req.body?.syllabusTopics)) update['syllabusTopics'] = req.body.syllabusTopics;
    if (Array.isArray(req.body?.resources)) update['resources'] = req.body.resources;
    if (typeof req.body?.progressPercent === 'number') update['progressPercent'] = Math.max(0, Math.min(100, Math.round(req.body.progressPercent)));
    const [updated] = await db
      .update(academicSubjects)
      .set(update)
      .where(and(eq(academicSubjects.id, String(req.params['id'])), eq(academicSubjects.userId, uid)))
      .returning();
    res.json({ subject: updated });
  } catch (err) {
    fail(res, 'Failed to update subject', err);
  }
});

router.delete('/academics/subjects/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(academicSubjects).where(and(eq(academicSubjects.id, String(req.params['id'])), eq(academicSubjects.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete subject', err);
  }
});

router.post('/academics/assignments', async (req: AuthRequest, res) => {
  try {
    const title = str(req.body?.title, 200);
    const subjectId = str(req.body?.subjectId, 80);
    if (!title || !subjectId) {
      res.status(400).json({ error: 'Assignment title and subject are required.' });
      return;
    }
    const [created] = await db
      .insert(assignments)
      .values({
        id: genId('asg'),
        userId: req.user!.uid,
        subjectId,
        title,
        type: str(req.body?.type, 40) || 'assignment',
        dueDate: str(req.body?.dueDate, 20) || null,
        status: str(req.body?.status, 40) || 'not_started',
        score: str(req.body?.score, 40),
        notes: str(req.body?.notes, 2000),
      })
      .returning();
    res.status(201).json({ assignment: created });
  } catch (err) {
    fail(res, 'Failed to add assignment', err);
  }
});

router.patch('/academics/assignments/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.status) update['status'] = str(req.body.status, 40);
    if (req.body?.score !== undefined) update['score'] = str(req.body.score, 40);
    const [updated] = await db
      .update(assignments)
      .set(update)
      .where(and(eq(assignments.id, String(req.params['id'])), eq(assignments.userId, req.user!.uid)))
      .returning();
    res.json({ assignment: updated });
  } catch (err) {
    fail(res, 'Failed to update assignment', err);
  }
});

router.post('/academics/examinations', async (req: AuthRequest, res) => {
  try {
    const title = str(req.body?.title, 200);
    const subjectId = str(req.body?.subjectId, 80);
    const examDate = str(req.body?.examDate, 20);
    if (!title || !subjectId || !examDate) {
      res.status(400).json({ error: 'Exam title, subject, and date are required.' });
      return;
    }
    const [created] = await db
      .insert(examinations)
      .values({
        id: genId('exm'),
        userId: req.user!.uid,
        subjectId,
        title,
        examDate,
        startTime: str(req.body?.startTime, 20),
        venue: str(req.body?.venue, 120),
        syllabus: str(req.body?.syllabus, 4000),
        marksObtained: str(req.body?.marksObtained, 20),
        maxMarks: str(req.body?.maxMarks, 20),
      })
      .returning();
    res.status(201).json({ examination: created });
  } catch (err) {
    fail(res, 'Failed to add examination', err);
  }
});

router.post('/academics/attendance', async (req: AuthRequest, res) => {
  try {
    const subjectId = str(req.body?.subjectId, 80);
    const status = str(req.body?.status, 20);
    if (!subjectId || !['present', 'absent', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Subject and valid attendance status required.' });
      return;
    }
    const [created] = await db
      .insert(attendanceRecords)
      .values({
        id: genId('att'),
        userId: req.user!.uid,
        subjectId,
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        status,
        notes: str(req.body?.notes, 500),
      })
      .returning();
    res.status(201).json({ record: created });
  } catch (err) {
    fail(res, 'Failed to log attendance', err);
  }
});

// ---------------------------------------------------------------------------
// CAREER & SKILLS
// ---------------------------------------------------------------------------

router.get('/career', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [tracks, sks, ms, resRows, dsa] = await Promise.all([
      db.select().from(skillTracks).where(eq(skillTracks.userId, uid)).orderBy(asc(skillTracks.sortOrder)),
      db.select().from(skills).where(eq(skills.userId, uid)).orderBy(asc(skills.createdAt)),
      db.select().from(skillMilestones).where(eq(skillMilestones.userId, uid)).orderBy(asc(skillMilestones.createdAt)),
      db.select().from(learningResources).where(eq(learningResources.userId, uid)).orderBy(asc(learningResources.createdAt)),
      db.select().from(dsaProblems).where(eq(dsaProblems.userId, uid)).orderBy(desc(dsaProblems.attemptedDate)),
    ]);
    res.json({ tracks, skills: sks, milestones: ms, resources: resRows, dsaProblems: dsa });
  } catch (err) {
    fail(res, 'Failed to load career module', err);
  }
});

router.post('/career/milestones', async (req: AuthRequest, res) => {
  try {
    const trackId = str(req.body?.trackId, 80);
    const title = str(req.body?.title, 200);
    const url = str(req.body?.url, 500);
    if (!trackId || !title || !isSafeHttpUrl(url)) {
      res.status(400).json({ error: 'Track, milestone title, and valid URL required.' });
      return;
    }
    const [created] = await db
      .insert(skillMilestones)
      .values({
        id: genId('sm'),
        userId: req.user!.uid,
        trackId,
        title,
        level: str(req.body?.level, 30) || 'beginner',
        type: str(req.body?.type, 40) || 'project',
        url,
        completed: false,
      })
      .returning();
    res.status(201).json({ milestone: created });
  } catch (err) {
    fail(res, 'Failed to create milestone', err);
  }
});

router.patch('/career/milestones/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const completed = Boolean(req.body?.completed);
    const [updated] = await db
      .update(skillMilestones)
      .set({ completed, completedAt: completed ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(skillMilestones.id, String(req.params['id'])), eq(skillMilestones.userId, uid)))
      .returning();
    if (updated) {
      const trackMs = await db
        .select()
        .from(skillMilestones)
        .where(and(eq(skillMilestones.trackId, updated.trackId), eq(skillMilestones.userId, uid)));
      const pct = trackMs.length ? Math.round((trackMs.filter((m) => m.completed).length / trackMs.length) * 100) : 0;
      await db.update(skillTracks).set({ progressPercent: pct, updatedAt: new Date() }).where(eq(skillTracks.id, updated.trackId));
      if (completed) await awardXp(uid, 25);
    }
    res.json({ milestone: updated });
  } catch (err) {
    fail(res, 'Failed to update milestone', err);
  }
});

router.delete('/career/milestones/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(skillMilestones).where(and(eq(skillMilestones.id, String(req.params['id'])), eq(skillMilestones.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete milestone', err);
  }
});

router.post('/career/resources', async (req: AuthRequest, res) => {
  try {
    const trackId = str(req.body?.trackId, 80);
    const title = str(req.body?.title, 200);
    const url = str(req.body?.url, 500);
    if (!trackId || !title || !isSafeHttpUrl(url)) {
      res.status(400).json({ error: 'Track, resource title, and valid URL required.' });
      return;
    }
    const [created] = await db
      .insert(learningResources)
      .values({
        id: genId('lres'),
        userId: req.user!.uid,
        trackId,
        title,
        resourceType: str(req.body?.resourceType, 40) || 'doc',
        url,
        notes: str(req.body?.notes, 1000),
      })
      .returning();
    res.status(201).json({ resource: created });
  } catch (err) {
    fail(res, 'Failed to add learning resource', err);
  }
});

router.delete('/career/resources/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(learningResources).where(and(eq(learningResources.id, String(req.params['id'])), eq(learningResources.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete resource', err);
  }
});

router.post('/career/dsa', async (req: AuthRequest, res) => {
  try {
    const title = str(req.body?.title, 200);
    const solutionUrl = str(req.body?.solutionUrl, 500);
    if (!title || !isSafeHttpUrl(solutionUrl)) {
      res.status(400).json({ error: 'Problem title and valid URL required.' });
      return;
    }
    const [created] = await db
      .insert(dsaProblems)
      .values({
        id: genId('dsa'),
        userId: req.user!.uid,
        title,
        platform: str(req.body?.platform, 60) || 'LeetCode',
        topic: str(req.body?.topic, 80) || 'Arrays',
        difficulty: str(req.body?.difficulty, 20) || 'medium',
        attemptedDate: str(req.body?.attemptedDate, 20) || new Date().toISOString().slice(0, 10),
        status: str(req.body?.status, 30) || 'solved',
        solutionUrl,
        notes: str(req.body?.notes, 2000),
        revisitDate: str(req.body?.revisitDate, 20) || null,
      })
      .returning();
    res.status(201).json({ problem: created });
  } catch (err) {
    fail(res, 'Failed to log DSA problem', err);
  }
});

router.patch('/career/dsa/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.status) update['status'] = str(req.body.status, 30);
    if (req.body?.revisitDate !== undefined) update['revisitDate'] = str(req.body.revisitDate, 20) || null;
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 2000);
    const [updated] = await db
      .update(dsaProblems)
      .set(update)
      .where(and(eq(dsaProblems.id, String(req.params['id'])), eq(dsaProblems.userId, req.user!.uid)))
      .returning();
    res.json({ problem: updated });
  } catch (err) {
    fail(res, 'Failed to update DSA problem', err);
  }
});

router.delete('/career/dsa/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(dsaProblems).where(and(eq(dsaProblems.id, String(req.params['id'])), eq(dsaProblems.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete DSA problem', err);
  }
});

// ---------------------------------------------------------------------------
// PROJECTS, INTERNSHIPS, FREELANCING & VENTURES
// ---------------------------------------------------------------------------

router.get('/workspace', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [proj, pm, jobs, clients, proposals, payments, vens] = await Promise.all([
      db.select().from(projects).where(eq(projects.userId, uid)).orderBy(desc(projects.createdAt)),
      db.select().from(projectMilestones).where(eq(projectMilestones.userId, uid)),
      db.select().from(jobApplications).where(eq(jobApplications.userId, uid)).orderBy(desc(jobApplications.createdAt)),
      db.select().from(freelanceClients).where(eq(freelanceClients.userId, uid)).orderBy(desc(freelanceClients.createdAt)),
      db.select().from(freelanceProposals).where(eq(freelanceProposals.userId, uid)),
      db.select().from(freelancePayments).where(eq(freelancePayments.userId, uid)),
      db.select().from(ventures).where(eq(ventures.userId, uid)).orderBy(desc(ventures.createdAt)),
    ]);
    res.json({ projects: proj, projectMilestones: pm, jobApplications: jobs, clients, proposals, payments, ventures: vens });
  } catch (err) {
    fail(res, 'Failed to load workspace data', err);
  }
});

router.post('/projects', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 160);
    const repoUrl = str(req.body?.repoUrl, 500);
    const deploymentUrl = str(req.body?.deploymentUrl, 500);
    if (!name || !isSafeHttpUrl(repoUrl) || !isSafeHttpUrl(deploymentUrl)) {
      res.status(400).json({ error: 'Project name and valid URLs required.' });
      return;
    }
    const [created] = await db
      .insert(projects)
      .values({
        id: genId('prj'),
        userId: req.user!.uid,
        name,
        description: str(req.body?.description, 2000),
        techStack: Array.isArray(req.body?.techStack) ? req.body.techStack.map((s: unknown) => str(s, 40)).filter(Boolean) : [],
        status: str(req.body?.status, 30) || 'idea',
        deadline: str(req.body?.deadline, 20) || null,
        repoUrl,
        deploymentUrl,
        notes: str(req.body?.notes, 4000),
      })
      .returning();
    res.status(201).json({ project: created });
  } catch (err) {
    fail(res, 'Failed to create project', err);
  }
});

router.patch('/projects/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.status) update['status'] = str(req.body.status, 30);
    if (typeof req.body?.progressPercent === 'number') update['progressPercent'] = Math.max(0, Math.min(100, Math.round(req.body.progressPercent)));
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 4000);
    const [updated] = await db
      .update(projects)
      .set(update)
      .where(and(eq(projects.id, String(req.params['id'])), eq(projects.userId, req.user!.uid)))
      .returning();
    res.json({ project: updated });
  } catch (err) {
    fail(res, 'Failed to update project', err);
  }
});

router.delete('/projects/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(projects).where(and(eq(projects.id, String(req.params['id'])), eq(projects.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete project', err);
  }
});

router.post('/jobs', async (req: AuthRequest, res) => {
  try {
    const company = str(req.body?.company, 160);
    const role = str(req.body?.role, 160);
    if (!company || !role) {
      res.status(400).json({ error: 'Company and role are required.' });
      return;
    }
    const [created] = await db
      .insert(jobApplications)
      .values({
        id: genId('job'),
        userId: req.user!.uid,
        company,
        role,
        applicationDate: str(req.body?.applicationDate, 20) || new Date().toISOString().slice(0, 10),
        deadline: str(req.body?.deadline, 20) || null,
        status: str(req.body?.status, 30) || 'applied',
        resumeVersion: str(req.body?.resumeVersion, 80),
        interviewDate: str(req.body?.interviewDate, 20) || null,
        followUpDate: str(req.body?.followUpDate, 20) || null,
        notes: str(req.body?.notes, 2000),
      })
      .returning();
    res.status(201).json({ application: created });
  } catch (err) {
    fail(res, 'Failed to add job application', err);
  }
});

router.patch('/jobs/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (req.body?.status) update['status'] = str(req.body.status, 30);
    if (req.body?.interviewDate !== undefined) update['interviewDate'] = str(req.body.interviewDate, 20) || null;
    if (req.body?.notes !== undefined) update['notes'] = str(req.body.notes, 2000);
    const [updated] = await db
      .update(jobApplications)
      .set(update)
      .where(and(eq(jobApplications.id, String(req.params['id'])), eq(jobApplications.userId, req.user!.uid)))
      .returning();
    res.json({ application: updated });
  } catch (err) {
    fail(res, 'Failed to update job application', err);
  }
});

router.delete('/jobs/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(jobApplications).where(and(eq(jobApplications.id, String(req.params['id'])), eq(jobApplications.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete job application', err);
  }
});

router.post('/freelance/clients', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Client name required.' });
      return;
    }
    const [created] = await db
      .insert(freelanceClients)
      .values({
        id: genId('cli'),
        userId: req.user!.uid,
        name,
        contact: str(req.body?.contact, 200),
        stage: str(req.body?.stage, 30) || 'lead',
        servicesOffered: str(req.body?.servicesOffered, 300),
        projectScope: str(req.body?.projectScope, 1000),
        deliveryDeadline: str(req.body?.deliveryDeadline, 20) || null,
        notes: str(req.body?.notes, 2000),
      })
      .returning();
    res.status(201).json({ client: created });
  } catch (err) {
    fail(res, 'Failed to add client', err);
  }
});

router.post('/freelance/payments', async (req: AuthRequest, res) => {
  try {
    const clientId = str(req.body?.clientId, 80);
    const amount = Number(req.body?.amount);
    if (!clientId || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Client and positive amount required.' });
      return;
    }
    const [created] = await db
      .insert(freelancePayments)
      .values({
        id: genId('pay'),
        userId: req.user!.uid,
        clientId,
        amount: String(amount.toFixed(2)),
        currency: str(req.body?.currency, 10) || 'INR',
        status: str(req.body?.status, 20) || 'paid',
        paidDate: str(req.body?.paidDate, 20) || new Date().toISOString().slice(0, 10),
        description: str(req.body?.description, 300),
      })
      .returning();
    res.status(201).json({ payment: created });
  } catch (err) {
    fail(res, 'Failed to log payment', err);
  }
});

router.post('/ventures', async (req: AuthRequest, res) => {
  try {
    const name = str(req.body?.name, 160);
    if (!name) {
      res.status(400).json({ error: 'Venture name required.' });
      return;
    }
    const [created] = await db
      .insert(ventures)
      .values({
        id: genId('ven'),
        userId: req.user!.uid,
        name,
        problem: str(req.body?.problem, 1000),
        targetAudience: str(req.body?.targetAudience, 500),
        stage: str(req.body?.stage, 30) || 'idea',
        validationNotes: str(req.body?.validationNotes, 2000),
        nextStep: str(req.body?.nextStep, 300),
      })
      .returning();
    res.status(201).json({ venture: created });
  } catch (err) {
    fail(res, 'Failed to create venture', err);
  }
});

router.delete('/ventures/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(ventures).where(and(eq(ventures.id, String(req.params['id'])), eq(ventures.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete venture', err);
  }
});

// ---------------------------------------------------------------------------
// HABITS, ROUTINES & SELF-CARE
// ---------------------------------------------------------------------------

router.get('/habits', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [habitRows, compRows, routineRows, itemRows] = await Promise.all([
      db.select().from(habits).where(eq(habits.userId, uid)).orderBy(asc(habits.createdAt)),
      db.select().from(habitCompletions).where(eq(habitCompletions.userId, uid)).orderBy(desc(habitCompletions.date)),
      db.select().from(routines).where(eq(routines.userId, uid)).orderBy(asc(routines.createdAt)),
      db.select().from(routineItems).where(eq(routineItems.userId, uid)).orderBy(asc(routineItems.sortOrder)),
    ]);
    res.json({ habits: habitRows, completions: compRows, routines: routineRows, routineItems: itemRows });
  } catch (err) {
    fail(res, 'Failed to load habits', err);
  }
});

router.post('/habits', async (req: AuthRequest, res) => {
  try {
    const title = str(req.body?.title, 160);
    if (!title) {
      res.status(400).json({ error: 'Habit title is required.' });
      return;
    }
    const [created] = await db
      .insert(habits)
      .values({
        id: genId('hab'),
        userId: req.user!.uid,
        title,
        category: str(req.body?.category, 40) || 'general',
        isDailyAnchor: Boolean(req.body?.isDailyAnchor),
        normalVersion: str(req.body?.normalVersion, 240) || title,
        minimumVersion: str(req.body?.minimumVersion, 240) || `5-minute ${title}`,
        scheduleType: str(req.body?.scheduleType, 20) || 'daily',
        reminderTime: str(req.body?.reminderTime, 10),
      })
      .returning();
    res.status(201).json({ habit: created });
  } catch (err) {
    fail(res, 'Failed to create habit', err);
  }
});

router.post('/habits/:id/log', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const habitId = String(req.params['id']);
    const date = str(req.body?.date, 20) || new Date().toISOString().slice(0, 10);
    const mode = ['full', 'minimum', 'skipped'].includes(req.body?.mode) ? req.body.mode : 'full';

    const [habit] = await db
      .select()
      .from(habits)
      .where(and(eq(habits.id, habitId), eq(habits.userId, uid)))
      .limit(1);
    if (!habit) {
      res.status(404).json({ error: 'Habit not found' });
      return;
    }

    const [comp] = await db
      .insert(habitCompletions)
      .values({
        id: genId('hc'),
        userId: uid,
        habitId,
        date,
        mode,
        notes: str(req.body?.notes, 500),
      })
      .onConflictDoUpdate({
        target: [habitCompletions.habitId, habitCompletions.date],
        set: { mode, notes: str(req.body?.notes, 500), updatedAt: new Date() },
      })
      .returning();

    // Update streak gently (both full & minimum count as completions!)
    if (mode !== 'skipped') {
      const comps = await db
        .select({ date: habitCompletions.date, mode: habitCompletions.mode })
        .from(habitCompletions)
        .where(and(eq(habitCompletions.habitId, habitId), eq(habitCompletions.userId, uid)))
        .orderBy(desc(habitCompletions.date));
      const doneDates = new Set(comps.filter((c) => c.mode !== 'skipped').map((c) => c.date));
      let streak = 0;
      const cursor = new Date(`${date}T12:00:00Z`);
      for (let i = 0; i < 365; i++) {
        const key = cursor.toISOString().slice(0, 10);
        if (doneDates.has(key)) {
          streak++;
          cursor.setUTCDate(cursor.getUTCDate() - 1);
        } else {
          break;
        }
      }
      await db
        .update(habits)
        .set({ streakCount: streak, bestStreak: Math.max(habit.bestStreak, streak), updatedAt: new Date() })
        .where(eq(habits.id, habitId));
      await awardXp(uid, mode === 'full' ? 15 : 10);
      await evaluateAchievements(uid);
    }

    res.json({ completion: comp });
  } catch (err) {
    fail(res, 'Failed to log habit', err);
  }
});

router.delete('/habits/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(habits).where(and(eq(habits.id, String(req.params['id'])), eq(habits.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete habit', err);
  }
});

// ---------------------------------------------------------------------------
// HEALTH, FITNESS, SLEEP & CARE LOGS
// ---------------------------------------------------------------------------

router.get('/health', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [weight, fitness, sleep, skin, hair, yoga] = await Promise.all([
      db.select().from(weightLogs).where(eq(weightLogs.userId, uid)).orderBy(asc(weightLogs.date)),
      db.select().from(fitnessLogs).where(eq(fitnessLogs.userId, uid)).orderBy(desc(fitnessLogs.date)),
      db.select().from(sleepLogs).where(eq(sleepLogs.userId, uid)).orderBy(asc(sleepLogs.date)),
      db.select().from(skincareLogs).where(eq(skincareLogs.userId, uid)).orderBy(desc(skincareLogs.date)),
      db.select().from(haircareLogs).where(eq(haircareLogs.userId, uid)).orderBy(desc(haircareLogs.date)),
      db.select().from(yogaLogs).where(eq(yogaLogs.userId, uid)).orderBy(desc(yogaLogs.date)),
    ]);
    res.json({ weightLogs: weight, fitnessLogs: fitness, sleepLogs: sleep, skincareLogs: skin, haircareLogs: hair, yogaLogs: yoga });
  } catch (err) {
    fail(res, 'Failed to load health data', err);
  }
});

router.post('/health/weight', async (req: AuthRequest, res) => {
  try {
    const weightKg = Number(req.body?.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
      res.status(400).json({ error: 'Please enter a valid weight in kg.' });
      return;
    }
    const [created] = await db
      .insert(weightLogs)
      .values({
        id: genId('wgt'),
        userId: req.user!.uid,
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        weightKg: weightKg.toFixed(2),
        initialWeightKg: req.body?.initialWeightKg ? Number(req.body.initialWeightKg).toFixed(2) : null,
        targetWeightKg: req.body?.targetWeightKg ? Number(req.body.targetWeightKg).toFixed(2) : null,
        waistCm: req.body?.waistCm ? Number(req.body.waistCm).toFixed(1) : null,
        notes: str(req.body?.notes, 500),
      })
      .returning();
    res.status(201).json({ log: created });
  } catch (err) {
    fail(res, 'Failed to log weight', err);
  }
});

router.delete('/health/weight/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(weightLogs).where(and(eq(weightLogs.id, String(req.params['id'])), eq(weightLogs.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete weight log', err);
  }
});

router.post('/health/fitness', async (req: AuthRequest, res) => {
  try {
    const exerciseType = str(req.body?.exerciseType, 100);
    const durationMinutes = Number(req.body?.durationMinutes);
    if (!exerciseType || !Number.isFinite(durationMinutes) || durationMinutes < 1) {
      res.status(400).json({ error: 'Exercise type and duration required.' });
      return;
    }
    const [created] = await db
      .insert(fitnessLogs)
      .values({
        id: genId('fit'),
        userId: req.user!.uid,
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        exerciseType,
        durationMinutes: Math.round(durationMinutes),
        steps: req.body?.steps ? Math.max(0, Math.round(Number(req.body.steps))) : null,
        intensity: str(req.body?.intensity, 30) || 'moderate',
        notes: str(req.body?.notes, 500),
      })
      .returning();
    await awardXp(req.user!.uid, 15);
    res.status(201).json({ log: created });
  } catch (err) {
    fail(res, 'Failed to log workout', err);
  }
});

router.post('/health/sleep', async (req: AuthRequest, res) => {
  try {
    const bedTime = str(req.body?.bedTime, 10);
    const wakeTime = str(req.body?.wakeTime, 10);
    if (!/^\d{2}:\d{2}$/.test(bedTime) || !/^\d{2}:\d{2}$/.test(wakeTime)) {
      res.status(400).json({ error: 'Enter valid bedtime and wake-up times.' });
      return;
    }
    const [bh, bm] = bedTime.split(':').map(Number);
    const [wh, wm] = wakeTime.split(':').map(Number);
    let mins = (wh * 60 + wm) - (bh * 60 + bm);
    if (mins <= 0) mins += 24 * 60;
    const durationHours = (mins / 60).toFixed(2);
    const [created] = await db
      .insert(sleepLogs)
      .values({
        id: genId('slp'),
        userId: req.user!.uid,
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        bedTime,
        wakeTime,
        durationHours,
        quality: Math.max(1, Math.min(5, Math.round(Number(req.body?.quality || 3)))),
        notes: str(req.body?.notes, 500),
      })
      .returning();
    res.status(201).json({ log: created });
  } catch (err) {
    fail(res, 'Failed to log sleep', err);
  }
});

router.post('/health/care', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const kind = req.body?.kind as 'skincare' | 'haircare' | 'yoga';
    const date = str(req.body?.date, 20) || new Date().toISOString().slice(0, 10);
    const mode = req.body?.mode === 'minimum' ? 'minimum' : 'full';
    if (kind === 'skincare') {
      const [created] = await db
        .insert(skincareLogs)
        .values({ id: genId('skn'), userId: uid, date, slot: str(req.body?.slot, 20) || 'morning', mode, notes: str(req.body?.notes, 300) })
        .returning();
      res.status(201).json({ log: created });
    } else if (kind === 'haircare') {
      const [created] = await db
        .insert(haircareLogs)
        .values({ id: genId('hir'), userId: uid, date, activity: str(req.body?.activity, 120) || 'Basic care', mode, notes: str(req.body?.notes, 300) })
        .returning();
      res.status(201).json({ log: created });
    } else {
      const [created] = await db
        .insert(yogaLogs)
        .values({ id: genId('yog'), userId: uid, date, durationMinutes: Math.max(2, Math.round(Number(req.body?.durationMinutes || (mode === 'minimum' ? 7 : 25)))), mode, focus: str(req.body?.focus, 120) || 'Morning mobility', notes: str(req.body?.notes, 300) })
        .returning();
      res.status(201).json({ log: created });
    }
  } catch (err) {
    fail(res, 'Failed to log care session', err);
  }
});

// ---------------------------------------------------------------------------
// LANGUAGES (Tamil & French)
// ---------------------------------------------------------------------------

router.get('/languages', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [tracks, vocab, practice] = await Promise.all([
      db.select().from(languageTracks).where(eq(languageTracks.userId, uid)).orderBy(asc(languageTracks.createdAt)),
      db.select().from(vocabulary).where(eq(vocabulary.userId, uid)).orderBy(asc(vocabulary.nextReviewDate)),
      db.select().from(languagePractice).where(eq(languagePractice.userId, uid)).orderBy(desc(languagePractice.date)),
    ]);
    res.json({ tracks, vocabulary: vocab, practice });
  } catch (err) {
    fail(res, 'Failed to load language workspace', err);
  }
});

router.post('/languages/vocabulary', async (req: AuthRequest, res) => {
  try {
    const trackId = str(req.body?.trackId, 80);
    const term = str(req.body?.term, 160);
    const translation = str(req.body?.translation, 240);
    if (!trackId || !term || !translation) {
      res.status(400).json({ error: 'Track, term, and translation are required.' });
      return;
    }
    const [created] = await db
      .insert(vocabulary)
      .values({
        id: genId('voc'),
        userId: req.user!.uid,
        trackId,
        term,
        translation,
        pronunciation: str(req.body?.pronunciation, 160),
        category: str(req.body?.category, 30) || 'vocabulary',
        exampleSentence: str(req.body?.exampleSentence, 400),
        nextReviewDate: new Date().toISOString().slice(0, 10),
        notes: str(req.body?.notes, 500),
      })
      .returning();
    res.status(201).json({ card: created });
  } catch (err) {
    fail(res, 'Failed to add vocabulary card', err);
  }
});

// Spaced repetition review (SM-2 inspired)
router.post('/languages/vocabulary/:id/review', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const cardId = String(req.params['id']);
    const quality = Math.max(1, Math.min(5, Math.round(Number(req.body?.quality || 3))));
    const [card] = await db
      .select()
      .from(vocabulary)
      .where(and(eq(vocabulary.id, cardId), eq(vocabulary.userId, uid)))
      .limit(1);
    if (!card) {
      res.status(404).json({ error: 'Card not found' });
      return;
    }
    let reps = card.repetitions;
    let interval = card.intervalDays;
    let ease = Number(card.easeFactor);
    if (quality < 3) {
      reps = 0;
      interval = 1;
    } else {
      reps += 1;
      interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(interval * ease);
    }
    ease = Math.max(1.3, +(ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2));
    const next = new Date();
    next.setUTCDate(next.getUTCDate() + interval);
    const [updated] = await db
      .update(vocabulary)
      .set({ repetitions: reps, intervalDays: interval, easeFactor: ease.toFixed(2), nextReviewDate: next.toISOString().slice(0, 10), updatedAt: new Date() })
      .where(eq(vocabulary.id, cardId))
      .returning();
    res.json({ card: updated });
  } catch (err) {
    fail(res, 'Failed to review card', err);
  }
});

router.post('/languages/practice', async (req: AuthRequest, res) => {
  try {
    const trackId = str(req.body?.trackId, 80);
    if (!trackId) {
      res.status(400).json({ error: 'Language track required.' });
      return;
    }
    const [created] = await db
      .insert(languagePractice)
      .values({
        id: genId('lpr'),
        userId: req.user!.uid,
        trackId,
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        skill: str(req.body?.skill, 40) || 'speaking',
        durationMinutes: Math.max(1, Math.round(Number(req.body?.durationMinutes || 15))),
        score: str(req.body?.score, 30),
        notes: str(req.body?.notes, 1000),
      })
      .returning();
    await awardXp(req.user!.uid, 15);
    res.status(201).json({ session: created });
  } catch (err) {
    fail(res, 'Failed to log practice', err);
  }
});

// ---------------------------------------------------------------------------
// KATHAK & HOBBIES
// ---------------------------------------------------------------------------

router.get('/hobbies', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(kathakSessions)
      .where(eq(kathakSessions.userId, req.user!.uid))
      .orderBy(desc(kathakSessions.date));
    res.json({ sessions: rows });
  } catch (err) {
    fail(res, 'Failed to load hobby sessions', err);
  }
});

router.post('/hobbies', async (req: AuthRequest, res) => {
  try {
    const topic = str(req.body?.topic, 200);
    if (!topic) {
      res.status(400).json({ error: 'Session topic or note is required.' });
      return;
    }
    const [created] = await db
      .insert(kathakSessions)
      .values({
        id: genId('hby'),
        userId: req.user!.uid,
        hobbyName: str(req.body?.hobbyName, 80) || 'Kathak',
        sessionType: str(req.body?.sessionType, 40) || 'practice',
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        durationMinutes: Math.max(5, Math.round(Number(req.body?.durationMinutes || 30))),
        topic,
        notes: str(req.body?.notes, 2000),
      })
      .returning();
    res.status(201).json({ session: created });
  } catch (err) {
    fail(res, 'Failed to log hobby session', err);
  }
});

router.delete('/hobbies/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(kathakSessions).where(and(eq(kathakSessions.id, String(req.params['id'])), eq(kathakSessions.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete session', err);
  }
});

// ---------------------------------------------------------------------------
// JOURNAL & WEEKLY REVIEWS (STRICTLY PRIVATE TO AUTHENTICATED USER)
// ---------------------------------------------------------------------------

router.get('/journal', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [entries, reviews] = await Promise.all([
      db.select().from(journalEntries).where(eq(journalEntries.userId, uid)).orderBy(desc(journalEntries.date)),
      db.select().from(weeklyReviews).where(eq(weeklyReviews.userId, uid)).orderBy(desc(weeklyReviews.weekStart)),
    ]);
    res.json({ entries, reviews });
  } catch (err) {
    fail(res, 'Failed to load journal', err);
  }
});

router.post('/journal', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [created] = await db
      .insert(journalEntries)
      .values({
        id: genId('jrn'),
        userId: uid,
        date: str(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
        entryType: req.body?.entryType === 'weekly' ? 'weekly' : 'daily',
        mood: str(req.body?.mood, 30) || 'calm',
        energyLevel: Math.max(1, Math.min(5, Math.round(Number(req.body?.energyLevel || 3)))),
        content: str(req.body?.content, 8000),
        gratitude: str(req.body?.gratitude, 1000),
        highlights: str(req.body?.highlights, 1000),
        challenges: str(req.body?.challenges, 1000),
        tomorrowPriorities: str(req.body?.tomorrowPriorities, 1000),
      })
      .returning();
    await awardXp(uid, 15);
    await evaluateAchievements(uid);
    res.status(201).json({ entry: created });
  } catch (err) {
    fail(res, 'Failed to save journal entry', err);
  }
});

router.patch('/journal/:id', async (req: AuthRequest, res) => {
  try {
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of ['mood', 'content', 'gratitude', 'highlights', 'challenges', 'tomorrowPriorities', 'aiSummary']) {
      if (req.body?.[key] !== undefined) update[key] = str(req.body[key], 8000);
    }
    const [updated] = await db
      .update(journalEntries)
      .set(update)
      .where(and(eq(journalEntries.id, String(req.params['id'])), eq(journalEntries.userId, req.user!.uid)))
      .returning();
    res.json({ entry: updated });
  } catch (err) {
    fail(res, 'Failed to update journal entry', err);
  }
});

router.delete('/journal/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(journalEntries).where(and(eq(journalEntries.id, String(req.params['id'])), eq(journalEntries.userId, req.user!.uid)));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 'Failed to delete journal entry', err);
  }
});

router.post('/weekly-reviews', async (req: AuthRequest, res) => {
  try {
    const [created] = await db
      .insert(weeklyReviews)
      .values({
        id: genId('wrv'),
        userId: req.user!.uid,
        weekStart: str(req.body?.weekStart, 20) || new Date().toISOString().slice(0, 10),
        completedSummary: str(req.body?.completedSummary, 2000),
        postponedSummary: str(req.body?.postponedSummary, 2000),
        habitsImproved: str(req.body?.habitsImproved, 2000),
        interruptions: str(req.body?.interruptions, 2000),
        timeAllocation: str(req.body?.timeAllocation, 2000),
        nextWeekChanges: str(req.body?.nextWeekChanges, 2000),
      })
      .returning();
    res.status(201).json({ review: created });
  } catch (err) {
    fail(res, 'Failed to save weekly review', err);
  }
});

export default router;
