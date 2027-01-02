import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicSubjects,
  annualVisions,
  books,
  calendarEvents,
  challenges,
  financeTravelExpenses,
  goals,
  householdItems,
  languageTracks,
  libraryResources,
  peopleContacts,
  peopleInteractions,
  projects,
  tasks,
  travelTrips,
} from '../db/schema.ts';
import { getTodayIsoIst, isValidIsoDateString } from '../lib/dateTimeFormat.ts';
import { addDaysIso, daysUntilBirthday, isSafeWebUrl } from '../lib/lifeExpansionHelpers.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

const router = Router();
router.use(requireAuth);

const genId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDateString, 'Invalid date');
const nullableId = z.string().trim().min(1).max(120).nullable().optional();

async function ensureOwned<T extends { id: string }>(
  table: any,
  userIdCol: any,
  idCol: any,
  uid: string,
  id: string | null | undefined,
): Promise<string | null> {
  if (!id) return null;
  const rows = (await db
    .select({ id: idCol })
    .from(table)
    .where(and(eq(idCol, id), eq(userIdCol, uid)))
    .limit(1)) as T[];
  return rows[0] ? rows[0].id : null;
}

// ---------------------------------------------------------------------------
// 1. LIBRARY RESOURCES (non-book vault; complements existing Books & Reading)
// ---------------------------------------------------------------------------

const libraryCreateSchema = z.object({
  title: z.string().trim().min(1).max(240),
  resourceType: z
    .enum(['article', 'video', 'course', 'paper', 'podcast', 'pdf', 'tool', 'template', 'bookmark'])
    .optional()
    .default('article'),
  authorOrCreator: z.string().max(180).optional().default(''),
  url: z
    .string()
    .max(1000)
    .refine(isSafeWebUrl, 'URL must start with http:// or https://')
    .optional()
    .default(''),
  topic: z.string().trim().min(1).max(100).optional().default('General'),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  status: z.enum(['to_consume', 'in_progress', 'completed', 'reference']).optional().default('to_consume'),
  rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(5000).optional().default(''),
  linkedSubjectId: nullableId,
  linkedLanguageId: nullableId,
  linkedProjectId: nullableId,
  linkedGoalId: nullableId,
});

const libraryUpdateSchema = libraryCreateSchema.partial();

router.get('/library', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(libraryResources)
      .where(eq(libraryResources.userId, req.user!.uid))
      .orderBy(desc(libraryResources.updatedAt));
    res.json({ resources: rows });
  } catch (err) {
    console.error('GET /api/life/library failed:', err);
    res.status(500).json({ error: 'Failed to load library resources.' });
  }
});

router.post('/library', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = libraryCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid library resource.', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const [linkedSubjectId, linkedLanguageId, linkedProjectId, linkedGoalId] = await Promise.all([
      ensureOwned(academicSubjects, academicSubjects.userId, academicSubjects.id, uid, d.linkedSubjectId),
      ensureOwned(languageTracks, languageTracks.userId, languageTracks.id, uid, d.linkedLanguageId),
      ensureOwned(projects, projects.userId, projects.id, uid, d.linkedProjectId),
      ensureOwned(goals, goals.userId, goals.id, uid, d.linkedGoalId),
    ]);
    const now = new Date();
    const [created] = await db
      .insert(libraryResources)
      .values({
        id: genId('lib'),
        userId: uid,
        title: d.title,
        resourceType: d.resourceType,
        authorOrCreator: d.authorOrCreator,
        url: d.url,
        topic: d.topic,
        tags: d.tags,
        status: d.status,
        rating: d.rating ?? null,
        notes: d.notes,
        linkedSubjectId,
        linkedLanguageId,
        linkedProjectId,
        linkedGoalId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ resource: created });
  } catch (err) {
    console.error('POST /api/life/library failed:', err);
    res.status(500).json({ error: 'Failed to save library resource.' });
  }
});

router.patch('/library/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = libraryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid library resource update.' });
      return;
    }
    const d = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) patch.title = d.title;
    if (d.resourceType !== undefined) patch.resourceType = d.resourceType;
    if (d.authorOrCreator !== undefined) patch.authorOrCreator = d.authorOrCreator;
    if (d.url !== undefined) patch.url = d.url;
    if (d.topic !== undefined) patch.topic = d.topic;
    if (d.tags !== undefined) patch.tags = d.tags;
    if (d.status !== undefined) patch.status = d.status;
    if (d.rating !== undefined) patch.rating = d.rating;
    if (d.notes !== undefined) patch.notes = d.notes;
    if (d.linkedSubjectId !== undefined) {
      patch.linkedSubjectId = await ensureOwned(academicSubjects, academicSubjects.userId, academicSubjects.id, uid, d.linkedSubjectId);
    }
    if (d.linkedLanguageId !== undefined) {
      patch.linkedLanguageId = await ensureOwned(languageTracks, languageTracks.userId, languageTracks.id, uid, d.linkedLanguageId);
    }
    if (d.linkedProjectId !== undefined) {
      patch.linkedProjectId = await ensureOwned(projects, projects.userId, projects.id, uid, d.linkedProjectId);
    }
    if (d.linkedGoalId !== undefined) {
      patch.linkedGoalId = await ensureOwned(goals, goals.userId, goals.id, uid, d.linkedGoalId);
    }
    const [updated] = await db
      .update(libraryResources)
      .set(patch)
      .where(and(eq(libraryResources.id, req.params.id), eq(libraryResources.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ resource: updated });
  } catch (err) {
    console.error('PATCH /api/life/library/:id failed:', err);
    res.status(500).json({ error: 'Failed to update resource.' });
  }
});

router.delete('/library/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(libraryResources)
      .where(and(eq(libraryResources.id, req.params.id), eq(libraryResources.userId, req.user!.uid)))
      .returning({ id: libraryResources.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/library/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete resource.' });
  }
});

// ---------------------------------------------------------------------------
// 2. HOUSEHOLD (Chores, Supplies, Maintenance, Bills, Appliances)
// ---------------------------------------------------------------------------

const householdCreateSchema = z.object({
  itemType: z.enum(['chore', 'supply', 'maintenance', 'bill', 'appliance']).default('chore'),
  title: z.string().trim().min(1).max(200),
  roomOrArea: z.string().trim().min(1).max(80).optional().default('Room'),
  status: z.enum(['pending', 'in_stock', 'low_stock', 'out_of_stock', 'done']).optional().default('pending'),
  quantity: z.string().max(60).optional().default(''),
  dueDate: isoDateSchema.nullable().optional(),
  recurrence: z.enum(['none', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly']).optional().default('none'),
  estimatedCost: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  vendorOrWarranty: z.string().max(200).optional().default(''),
  notes: z.string().max(2000).optional().default(''),
});

const householdUpdateSchema = householdCreateSchema.partial();

router.get('/household', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(householdItems)
      .where(eq(householdItems.userId, req.user!.uid))
      .orderBy(desc(householdItems.updatedAt));
    res.json({ items: rows });
  } catch (err) {
    console.error('GET /api/life/household failed:', err);
    res.status(500).json({ error: 'Failed to load household items.' });
  }
});

router.post('/household', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = householdCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid household item.' });
      return;
    }
    const d = parsed.data;
    const now = new Date();
    const [created] = await db
      .insert(householdItems)
      .values({
        id: genId('hh'),
        userId: uid,
        itemType: d.itemType,
        title: d.title,
        roomOrArea: d.roomOrArea,
        status: d.status,
        quantity: d.quantity,
        dueDate: d.dueDate ?? null,
        recurrence: d.recurrence,
        estimatedCost: d.estimatedCost !== undefined && d.estimatedCost !== null ? String(d.estimatedCost) : null,
        vendorOrWarranty: d.vendorOrWarranty,
        notes: d.notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ item: created });
  } catch (err) {
    console.error('POST /api/life/household failed:', err);
    res.status(500).json({ error: 'Failed to create household item.' });
  }
});

router.patch('/household/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = householdUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid household update.' });
      return;
    }
    const d = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (d.itemType !== undefined) patch.itemType = d.itemType;
    if (d.title !== undefined) patch.title = d.title;
    if (d.roomOrArea !== undefined) patch.roomOrArea = d.roomOrArea;
    if (d.status !== undefined) patch.status = d.status;
    if (d.quantity !== undefined) patch.quantity = d.quantity;
    if (d.dueDate !== undefined) patch.dueDate = d.dueDate;
    if (d.recurrence !== undefined) patch.recurrence = d.recurrence;
    if (d.estimatedCost !== undefined) {
      patch.estimatedCost = d.estimatedCost !== null ? String(d.estimatedCost) : null;
    }
    if (d.vendorOrWarranty !== undefined) patch.vendorOrWarranty = d.vendorOrWarranty;
    if (d.notes !== undefined) patch.notes = d.notes;
    const [updated] = await db
      .update(householdItems)
      .set(patch)
      .where(and(eq(householdItems.id, req.params.id), eq(householdItems.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Household item not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    console.error('PATCH /api/life/household/:id failed:', err);
    res.status(500).json({ error: 'Failed to update household item.' });
  }
});

router.delete('/household/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(householdItems)
      .where(and(eq(householdItems.id, req.params.id), eq(householdItems.userId, req.user!.uid)))
      .returning({ id: householdItems.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Household item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/household/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete household item.' });
  }
});

router.post('/household/:id/push-to-calendar', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db
      .select()
      .from(householdItems)
      .where(and(eq(householdItems.id, req.params.id), eq(householdItems.userId, uid)))
      .limit(1);
    const item = found[0];
    if (!item) {
      res.status(404).json({ error: 'Household item not found.' });
      return;
    }
    const eventId = genId('ev');
    const date = item.dueDate || getTodayIsoIst();
    const now = new Date();
    await db.insert(calendarEvents).values({
      id: eventId,
      userId: uid,
      title: `Household: ${item.title}`,
      description: item.notes || `${item.itemType} (${item.roomOrArea})`,
      category: 'Household',
      eventType: 'flexible',
      date,
      startTime: '18:00',
      endTime: '18:30',
      location: item.roomOrArea,
      color: '#5f8a77',
      isRecurring: false,
      recurrenceDays: [],
      isHoliday: false,
      isCancelled: false,
      completed: false,
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    });
    const [updated] = await db
      .update(householdItems)
      .set({ linkedCalendarEventId: eventId, updatedAt: now })
      .where(and(eq(householdItems.id, item.id), eq(householdItems.userId, uid)))
      .returning();
    res.status(201).json({ item: updated, eventId });
  } catch (err) {
    console.error('POST /api/life/household/:id/push-to-calendar failed:', err);
    res.status(500).json({ error: 'Failed to add household item to calendar.' });
  }
});

router.post('/household/:id/push-to-task', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db
      .select()
      .from(householdItems)
      .where(and(eq(householdItems.id, req.params.id), eq(householdItems.userId, uid)))
      .limit(1);
    const item = found[0];
    if (!item) {
      res.status(404).json({ error: 'Household item not found.' });
      return;
    }
    const taskId = genId('task');
    const now = new Date();
    await db.insert(tasks).values({
      id: taskId,
      userId: uid,
      title: item.title,
      description: item.notes || `${item.itemType} · ${item.roomOrArea}`,
      category: 'Household',
      priority: item.status === 'out_of_stock' ? 'high' : 'medium',
      status: 'not_started',
      deadline: item.dueDate || getTodayIsoIst(),
      estimatedMinutes: 20,
      tags: ['household', item.itemType],
      createdAt: now,
      updatedAt: now,
    });
    const [updated] = await db
      .update(householdItems)
      .set({ linkedTaskId: taskId, updatedAt: now })
      .where(and(eq(householdItems.id, item.id), eq(householdItems.userId, uid)))
      .returning();
    res.status(201).json({ item: updated, taskId });
  } catch (err) {
    console.error('POST /api/life/household/:id/push-to-task failed:', err);
    res.status(500).json({ error: 'Failed to create task from household item.' });
  }
});

// ---------------------------------------------------------------------------
// 3. PEOPLE (Personal CRM + Interactions + Birthday/Follow-up Calendar)
// ---------------------------------------------------------------------------

const personCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  relationship: z
    .enum(['family', 'friend', 'mentor', 'peer', 'colleague', 'acquaintance'])
    .optional()
    .default('friend'),
  birthday: isoDateSchema.nullable().optional(),
  importantDateLabel: z.string().max(100).optional().default(''),
  importantDate: isoDateSchema.nullable().optional(),
  phone: z.string().max(40).optional().default(''),
  email: z.string().max(160).optional().default(''),
  location: z.string().max(120).optional().default(''),
  cadenceDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
  lastContactedDate: isoDateSchema.nullable().optional(),
  nextReminderDate: isoDateSchema.nullable().optional(),
  giftIdeas: z.string().max(2000).optional().default(''),
  notes: z.string().max(3000).optional().default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
});

const personUpdateSchema = personCreateSchema.partial();

router.get('/people', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = getTodayIsoIst();
    const [contacts, interactions] = await Promise.all([
      db.select().from(peopleContacts).where(eq(peopleContacts.userId, uid)).orderBy(peopleContacts.name),
      db
        .select()
        .from(peopleInteractions)
        .where(eq(peopleInteractions.userId, uid))
        .orderBy(desc(peopleInteractions.date), desc(peopleInteractions.createdAt)),
    ]);
    const byContact = new Map<string, typeof interactions>();
    for (const row of interactions) {
      const list = byContact.get(row.contactId) ?? [];
      list.push(row);
      byContact.set(row.contactId, list);
    }
    const enriched = contacts.map((c) => {
      const birthdayDays = daysUntilBirthday(c.birthday, today);
      let overdueFollowUp = false;
      if (c.cadenceDays && c.lastContactedDate) {
        const due = addDaysIso(c.lastContactedDate, c.cadenceDays);
        overdueFollowUp = due <= today;
      } else if (c.nextReminderDate && c.nextReminderDate <= today) {
        overdueFollowUp = true;
      }
      return {
        ...c,
        daysUntilBirthday: birthdayDays,
        overdueFollowUp,
        interactions: byContact.get(c.id) ?? [],
      };
    });
    res.json({ contacts: enriched });
  } catch (err) {
    console.error('GET /api/life/people failed:', err);
    res.status(500).json({ error: 'Failed to load contacts.' });
  }
});

router.post('/people', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = personCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid contact payload.' });
      return;
    }
    const d = parsed.data;
    const nextReminderDate =
      d.nextReminderDate !== undefined
        ? d.nextReminderDate
        : d.cadenceDays && d.lastContactedDate
          ? addDaysIso(d.lastContactedDate, d.cadenceDays)
          : null;
    const now = new Date();
    const [created] = await db
      .insert(peopleContacts)
      .values({
        id: genId('ppl'),
        userId: uid,
        name: d.name,
        relationship: d.relationship,
        birthday: d.birthday ?? null,
        importantDateLabel: d.importantDateLabel,
        importantDate: d.importantDate ?? null,
        phone: d.phone,
        email: d.email,
        location: d.location,
        cadenceDays: d.cadenceDays ?? null,
        lastContactedDate: d.lastContactedDate ?? null,
        nextReminderDate,
        giftIdeas: d.giftIdeas,
        notes: d.notes,
        tags: d.tags,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ contact: { ...created, interactions: [] } });
  } catch (err) {
    console.error('POST /api/life/people failed:', err);
    res.status(500).json({ error: 'Failed to create contact.' });
  }
});

router.patch('/people/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = personUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid contact update.' });
      return;
    }
    const d = parsed.data;
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const [key, value] of Object.entries(d)) {
      if (value !== undefined) patch[key] = value;
    }
    const [updated] = await db
      .update(peopleContacts)
      .set(patch)
      .where(and(eq(peopleContacts.id, req.params.id), eq(peopleContacts.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json({ contact: updated });
  } catch (err) {
    console.error('PATCH /api/life/people/:id failed:', err);
    res.status(500).json({ error: 'Failed to update contact.' });
  }
});

router.delete('/people/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(peopleContacts)
      .where(and(eq(peopleContacts.id, req.params.id), eq(peopleContacts.userId, req.user!.uid)))
      .returning({ id: peopleContacts.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/people/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete contact.' });
  }
});

router.post('/people/:id/interactions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const schema = z.object({
      date: isoDateSchema.optional(),
      channel: z.enum(['call', 'message', 'in_person', 'video', 'email', 'note']).default('call'),
      summary: z.string().trim().min(1).max(2000),
      followUp: z.string().max(600).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid interaction payload.' });
      return;
    }
    const found = await db
      .select()
      .from(peopleContacts)
      .where(and(eq(peopleContacts.id, req.params.id), eq(peopleContacts.userId, uid)))
      .limit(1);
    const contact = found[0];
    if (!contact) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    const date = parsed.data.date || getTodayIsoIst();
    const [interaction] = await db
      .insert(peopleInteractions)
      .values({
        id: genId('int'),
        userId: uid,
        contactId: contact.id,
        date,
        channel: parsed.data.channel,
        summary: parsed.data.summary,
        followUp: parsed.data.followUp,
        createdAt: new Date(),
      })
      .returning();

    const nextReminderDate = contact.cadenceDays ? addDaysIso(date, contact.cadenceDays) : contact.nextReminderDate;
    await db
      .update(peopleContacts)
      .set({
        lastContactedDate: !contact.lastContactedDate || date >= contact.lastContactedDate ? date : contact.lastContactedDate,
        nextReminderDate,
        updatedAt: new Date(),
      })
      .where(and(eq(peopleContacts.id, contact.id), eq(peopleContacts.userId, uid)));

    res.status(201).json({ interaction });
  } catch (err) {
    console.error('POST /api/life/people/:id/interactions failed:', err);
    res.status(500).json({ error: 'Failed to log interaction.' });
  }
});

router.delete('/people/:id/interactions/:interactionId', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(peopleInteractions)
      .where(
        and(
          eq(peopleInteractions.id, req.params.interactionId),
          eq(peopleInteractions.contactId, req.params.id),
          eq(peopleInteractions.userId, req.user!.uid),
        ),
      )
      .returning({ id: peopleInteractions.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Interaction not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/people/:id/interactions/:interactionId failed:', err);
    res.status(500).json({ error: 'Failed to delete interaction.' });
  }
});

router.post('/people/:id/add-calendar-reminder', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const schema = z.object({ kind: z.enum(['birthday', 'checkin']).default('checkin') });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reminder kind.' });
      return;
    }
    const found = await db
      .select()
      .from(peopleContacts)
      .where(and(eq(peopleContacts.id, req.params.id), eq(peopleContacts.userId, uid)))
      .limit(1);
    const contact = found[0];
    if (!contact) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    const today = getTodayIsoIst();
    let date = contact.nextReminderDate || addDaysIso(today, 3);
    let title = `Check in with ${contact.name}`;
    if (parsed.data.kind === 'birthday' && contact.birthday) {
      const days = daysUntilBirthday(contact.birthday, today) ?? 0;
      date = addDaysIso(today, days);
      title = `${contact.name}'s Birthday`;
    }
    const eventId = genId('ev');
    const now = new Date();
    await db.insert(calendarEvents).values({
      id: eventId,
      userId: uid,
      title,
      description: contact.giftIdeas ? `Gift ideas: ${contact.giftIdeas}` : contact.notes || '',
      category: 'People',
      eventType: 'flexible',
      date,
      startTime: '10:00',
      endTime: '10:30',
      location: contact.location || '',
      color: '#a78bfa',
      isRecurring: false,
      recurrenceDays: [],
      isHoliday: false,
      isCancelled: false,
      completed: false,
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    });
    const [updated] = await db
      .update(peopleContacts)
      .set({ linkedCalendarEventId: eventId, updatedAt: now })
      .where(and(eq(peopleContacts.id, contact.id), eq(peopleContacts.userId, uid)))
      .returning();
    res.status(201).json({ contact: updated, eventId, date });
  } catch (err) {
    console.error('POST /api/life/people/:id/add-calendar-reminder failed:', err);
    res.status(500).json({ error: 'Failed to create calendar reminder.' });
  }
});

// ---------------------------------------------------------------------------
// 4. TRAVEL TRIPS (linked to finance_travel_expenses via tripGroupId)
// ---------------------------------------------------------------------------

const itinerarySchema = z.object({
  id: z.string().min(1).max(60),
  day: z.string().max(40).default('Day 1'),
  title: z.string().trim().min(1).max(200),
  time: z.string().max(20).default(''),
  notes: z.string().max(600).default(''),
});

const packingSchema = z.object({
  id: z.string().min(1).max(60),
  item: z.string().trim().min(1).max(160),
  packed: z.boolean().default(false),
});

const tripCreateSchema = z.object({
  title: z.string().trim().min(1).max(180),
  destination: z.string().trim().min(1).max(160),
  origin: z.string().max(120).optional().default(''),
  startDate: isoDateSchema.nullable().optional(),
  endDate: isoDateSchema.nullable().optional(),
  status: z.enum(['planning', 'booked', 'completed', 'cancelled']).optional().default('planning'),
  academicYear: z.string().max(40).optional().default(''),
  budgetAmount: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  tripGroupId: z.string().max(120).optional().default(''),
  itinerary: z.array(itinerarySchema).max(80).optional().default([]),
  packingList: z.array(packingSchema).max(100).optional().default([]),
  notes: z.string().max(4000).optional().default(''),
});

const tripUpdateSchema = tripCreateSchema.partial();

router.get('/travel-trips', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const [trips, financeFlights] = await Promise.all([
      db.select().from(travelTrips).where(eq(travelTrips.userId, uid)).orderBy(desc(travelTrips.startDate), desc(travelTrips.createdAt)),
      db.select().from(financeTravelExpenses).where(eq(financeTravelExpenses.userId, uid)).orderBy(desc(financeTravelExpenses.travelDate)),
    ]);

    const groupTotals = new Map<string, number>();
    const groupCounts = new Map<string, number>();
    for (const f of financeFlights) {
      const key = (f.tripGroupId || '').trim();
      if (!key) continue;
      groupTotals.set(key, (groupTotals.get(key) ?? 0) + Number(f.amount || 0));
      groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
    }

    const enriched = trips.map((t) => ({
      ...t,
      linkedFinanceTotal: t.tripGroupId ? groupTotals.get(t.tripGroupId) ?? 0 : 0,
      linkedFinanceCount: t.tripGroupId ? groupCounts.get(t.tripGroupId) ?? 0 : 0,
    }));

    const availableTripGroups = Array.from(
      new Set(financeFlights.map((f) => (f.tripGroupId || '').trim()).filter(Boolean)),
    );

    res.json({
      trips: enriched,
      financeTravelSummary: {
        totalRecords: financeFlights.length,
        totalSpent: financeFlights.reduce((acc, f) => acc + Number(f.amount || 0), 0),
        availableTripGroups,
      },
    });
  } catch (err) {
    console.error('GET /api/life/travel-trips failed:', err);
    res.status(500).json({ error: 'Failed to load trips.' });
  }
});

router.post('/travel-trips', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = tripCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid trip payload.' });
      return;
    }
    const d = parsed.data;
    if (d.startDate && d.endDate && d.endDate < d.startDate) {
      res.status(400).json({ error: 'End date cannot be before start date.' });
      return;
    }
    const now = new Date();
    const [created] = await db
      .insert(travelTrips)
      .values({
        id: genId('trp'),
        userId: uid,
        title: d.title,
        destination: d.destination,
        origin: d.origin,
        startDate: d.startDate ?? null,
        endDate: d.endDate ?? null,
        status: d.status,
        academicYear: d.academicYear,
        budgetAmount: d.budgetAmount !== undefined && d.budgetAmount !== null ? String(d.budgetAmount) : null,
        tripGroupId: d.tripGroupId,
        itinerary: d.itinerary,
        packingList: d.packingList,
        notes: d.notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    res.status(201).json({ trip: created });
  } catch (err) {
    console.error('POST /api/life/travel-trips failed:', err);
    res.status(500).json({ error: 'Failed to create trip.' });
  }
});

router.patch('/travel-trips/:id', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const parsed = tripUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid trip update.' });
      return;
    }
    const d = parsed.data;
    if (d.startDate && d.endDate && d.endDate < d.startDate) {
      res.status(400).json({ error: 'End date cannot be before start date.' });
      return;
    }
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    for (const [key, value] of Object.entries(d)) {
      if (value === undefined) continue;
      if (key === 'budgetAmount') {
        patch.budgetAmount = value !== null ? String(value) : null;
      } else {
        patch[key] = value;
      }
    }
    const [updated] = await db
      .update(travelTrips)
      .set(patch)
      .where(and(eq(travelTrips.id, req.params.id), eq(travelTrips.userId, uid)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ trip: updated });
  } catch (err) {
    console.error('PATCH /api/life/travel-trips/:id failed:', err);
    res.status(500).json({ error: 'Failed to update trip.' });
  }
});

router.delete('/travel-trips/:id', async (req: AuthRequest, res) => {
  try {
    const deleted = await db
      .delete(travelTrips)
      .where(and(eq(travelTrips.id, req.params.id), eq(travelTrips.userId, req.user!.uid)))
      .returning({ id: travelTrips.id });
    if (!deleted[0]) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/life/travel-trips/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete trip.' });
  }
});

router.post('/travel-trips/:id/add-to-calendar', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const found = await db
      .select()
      .from(travelTrips)
      .where(and(eq(travelTrips.id, req.params.id), eq(travelTrips.userId, uid)))
      .limit(1);
    const trip = found[0];
    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    const eventId = genId('ev');
    const date = trip.startDate || getTodayIsoIst();
    const now = new Date();
    await db.insert(calendarEvents).values({
      id: eventId,
      userId: uid,
      title: `Trip: ${trip.title}`,
      description: `${trip.origin ? `${trip.origin} → ` : ''}${trip.destination}${trip.notes ? ` · ${trip.notes}` : ''}`,
      category: 'Travel',
      eventType: 'fixed',
      date,
      startTime: '08:00',
      endTime: '20:00',
      location: trip.destination,
      color: '#c9a25f',
      isRecurring: false,
      recurrenceDays: [],
      isHoliday: false,
      isCancelled: false,
      completed: false,
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    });
    const [updated] = await db
      .update(travelTrips)
      .set({ linkedCalendarEventId: eventId, updatedAt: now })
      .where(and(eq(travelTrips.id, trip.id), eq(travelTrips.userId, uid)))
      .returning();
    res.status(201).json({ trip: updated, eventId });
  } catch (err) {
    console.error('POST /api/life/travel-trips/:id/add-to-calendar failed:', err);
    res.status(500).json({ error: 'Failed to add trip to calendar.' });
  }
});

// ---------------------------------------------------------------------------
// 5. DASHBOARD EXPANSION SUMMARY
// ---------------------------------------------------------------------------

router.get('/dashboard-summary', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const today = getTodayIsoIst();
    const year = Number(today.slice(0, 4));
    const soon = addDaysIso(today, 30);

    const [
      activeChallenges,
      visionRows,
      contacts,
      hhRows,
      tripRows,
      langRows,
      bookRows,
      libRows,
    ] = await Promise.all([
      db
        .select({
          id: challenges.id,
          title: challenges.title,
          durationDays: challenges.durationDays,
          currentStreak: challenges.currentStreak,
          completedDaysCount: challenges.completedDaysCount,
          status: challenges.status,
          endDate: challenges.endDate,
        })
        .from(challenges)
        .where(and(eq(challenges.userId, uid), eq(challenges.status, 'active'))),
      db
        .select()
        .from(annualVisions)
        .where(and(eq(annualVisions.userId, uid), eq(annualVisions.year, year)))
        .limit(1),
      db.select().from(peopleContacts).where(eq(peopleContacts.userId, uid)),
      db.select().from(householdItems).where(eq(householdItems.userId, uid)),
      db.select().from(travelTrips).where(eq(travelTrips.userId, uid)),
      db
        .select({ id: languageTracks.id, language: languageTracks.language, currentLevel: languageTracks.currentLevel, streakDays: languageTracks.streakDays })
        .from(languageTracks)
        .where(eq(languageTracks.userId, uid)),
      db.select({ status: books.status }).from(books).where(eq(books.userId, uid)),
      db.select({ status: libraryResources.status }).from(libraryResources).where(eq(libraryResources.userId, uid)),
    ]);

    const vision = visionRows[0];
    const pillars = vision?.pillars ?? [];
    const avgPillarProgress =
      pillars.length > 0 ? Math.round(pillars.reduce((acc, p) => acc + (p.progressPercent || 0), 0) / pillars.length) : 0;
    const milestones = vision?.milestones ?? [];
    const completedMilestones = milestones.filter((m) => m.done).length;

    const upcomingBirthdays = contacts
      .map((c) => ({ id: c.id, name: c.name, birthday: c.birthday, daysUntil: daysUntilBirthday(c.birthday, today) }))
      .filter((b): b is { id: string; name: string; birthday: string; daysUntil: number } => b.daysUntil !== null && b.daysUntil <= 30)
      .sort((a, b) => a.daysUntil - b.daysUntil)
      .slice(0, 4);

    const overdueContacts = contacts
      .filter((c) => {
        if (c.cadenceDays && c.lastContactedDate) return addDaysIso(c.lastContactedDate, c.cadenceDays) <= today;
        return Boolean(c.nextReminderDate && c.nextReminderDate <= today);
      })
      .map((c) => ({ id: c.id, name: c.name, relationship: c.relationship }))
      .slice(0, 4);

    const householdDue = hhRows
      .filter((h) => h.status === 'low_stock' || h.status === 'out_of_stock' || (h.status !== 'done' && h.dueDate && h.dueDate <= soon))
      .map((h) => ({ id: h.id, title: h.title, itemType: h.itemType, status: h.status, dueDate: h.dueDate }))
      .slice(0, 5);

    const upcomingTrips = tripRows
      .filter((t) => t.status !== 'cancelled' && t.status !== 'completed' && (!t.endDate || t.endDate >= today))
      .sort((a, b) => (a.startDate || '9999-12-31').localeCompare(b.startDate || '9999-12-31'))
      .slice(0, 4);

    res.json({
      challenges: activeChallenges.slice(0, 4),
      vision: {
        year,
        wordOfYear: vision?.wordOfYear || '',
        theme: vision?.theme || '',
        avgPillarProgress,
        milestonesDone: completedMilestones,
        milestonesTotal: milestones.length,
        hasVision: Boolean(vision),
      },
      reminders: {
        upcomingBirthdays,
        overdueContacts,
        householdDue,
      },
      travel: upcomingTrips,
      learning: {
        languages: langRows.slice(0, 4),
        booksReading: bookRows.filter((b) => b.status === 'currently_reading').length,
        booksCompleted: bookRows.filter((b) => b.status === 'completed').length,
        libraryTotal: libRows.length,
        libraryInProgress: libRows.filter((l) => l.status === 'in_progress').length,
      },
    });
  } catch (err) {
    console.error('GET /api/life/dashboard-summary failed:', err);
    res.status(500).json({ error: 'Failed to load dashboard summary.' });
  }
});

export default router;
