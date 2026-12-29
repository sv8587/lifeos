import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// Core User Profile & Preferences
// ---------------------------------------------------------------------------

export const profiles = pgTable('profiles', {
  uid: text('uid').primaryKey(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  productName: text('product_name').notNull().default('LifeOS'),
  logoGlyph: text('logo_glyph').notNull().default('L'),
  bio: text('bio').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  xp: integer('xp').notNull().default(0),
  level: integer('level').notNull().default(1),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  wakeUpTime: text('wake_up_time').notNull().default('06:00'),
  bedTime: text('bed_time').notNull().default('23:00'),
  productiveHoursPerDay: numeric('productive_hours_per_day', { precision: 4, scale: 1 })
    .notNull()
    .default('5.5'),
  preferredWorkStyle: text('preferred_work_style').notNull().default('night_owl'),
  personalCareHoursPerDay: numeric('personal_care_hours_per_day', { precision: 4, scale: 1 })
    .notNull()
    .default('2.5'),
  collegeStartDate: text('college_start_date').notNull().default('2027-01-07'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  dateFormat: text('date_format').notNull().default('dd MMM yyyy'),
  timeFormat: text('time_format').notNull().default('12h'),
  weekStart: text('week_start').notNull().default('monday'),
  themeMode: text('theme_mode').notNull().default('light'),
  primaryColor: text('primary_color').notNull().default('#0f766e'),
  secondaryColor: text('secondary_color').notNull().default('#334155'),
  accentColor: text('accent_color').notNull().default('#d97706'),
  backgroundColor: text('background_color').notNull().default('#fafaf9'),
  fontFamily: text('font_family').notNull().default('Plus Jakarta Sans'),
  cardStyle: text('card_style').notNull().default('bordered'),
  sidebarCollapsed: boolean('sidebar_collapsed').notNull().default(false),
  aiPersonalityMode: text('ai_personality_mode').notNull().default('adaptive'),
  activeCategories: jsonb('active_categories').$type<string[]>().notNull().default([
    'College & Semester 4',
    'SIH & Hackathons',
    'Club Responsibilities',
    'Kathak Classes & Practice',
    'Internship & Job Applications',
    'Personal Projects',
    'DSA & Coding Practice',
    'Freelancing & Earning',
    'Interview Preparation',
  ]),
  dashboardWidgets: jsonb('dashboard_widgets')
    .$type<
      Array<{
        id: string;
        label: string;
        visible: boolean;
        size: 'sm' | 'md' | 'lg' | 'full';
        order: number;
      }>
    >()
    .notNull()
    .default([
      { id: 'overview', label: 'Daily Overview', visible: true, size: 'full', order: 0 },
      { id: 'priorities', label: 'Top Three Priorities', visible: true, size: 'md', order: 1 },
      { id: 'schedule', label: 'Daily Schedule', visible: true, size: 'lg', order: 2 },
      { id: 'habits', label: 'Daily Anchors & Habits', visible: true, size: 'md', order: 3 },
      { id: 'progress', label: 'Weekly Progress & Focus', visible: true, size: 'md', order: 4 },
      { id: 'goals', label: 'Active Goals', visible: true, size: 'md', order: 5 },
      { id: 'health', label: 'Sleep & Fitness Trend', visible: true, size: 'md', order: 6 },
    ]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Goals & Milestones
// ---------------------------------------------------------------------------

export const goals = pgTable(
  'goals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('Personal Growth'),
    priority: text('priority').notNull().default('high'),
    status: text('status').notNull().default('active'),
    targetDate: text('target_date'),
    targetValue: numeric('target_value', { precision: 10, scale: 2 }),
    currentValue: numeric('current_value', { precision: 10, scale: 2 }).default('0'),
    unit: text('unit').notNull().default('%'),
    progressPercent: integer('progress_percent').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('goals_user_idx').on(table.userId)],
);

export const goalMilestones = pgTable(
  'goal_milestones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    goalId: text('goal_id')
      .notNull()
      .references(() => goals.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    dueDate: text('due_date'),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('goal_milestones_goal_idx').on(table.goalId)],
);

// ---------------------------------------------------------------------------
// Recurrence, Tasks, Dependencies, Reminders & Calendar
// ---------------------------------------------------------------------------

export const recurringRules = pgTable(
  'recurring_rules',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    frequency: text('frequency').notNull(), // daily, weekly, monthly, custom
    interval: integer('interval').notNull().default(1),
    daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull().default([]), // 0=Sun..6=Sat
    endDate: text('end_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('recurring_rules_user_idx').on(table.userId)],
);

export const projects = pgTable(
  'projects',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    techStack: jsonb('tech_stack').$type<string[]>().notNull().default([]),
    status: text('status').notNull().default('idea'), // idea, planning, in_progress, on_hold, completed, launched
    deadline: text('deadline'),
    repoUrl: text('repo_url').notNull().default(''),
    deploymentUrl: text('deployment_url').notNull().default(''),
    documentation: text('documentation').notNull().default(''),
    notes: text('notes').notNull().default(''),
    progressPercent: integer('progress_percent').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('projects_user_idx').on(table.userId)],
);

export const projectMilestones = pgTable(
  'project_milestones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    dueDate: text('due_date'),
    completed: boolean('completed').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('project_milestones_project_idx').on(table.projectId)],
);

export const tasks = pgTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('Personal Projects'),
    subcategory: text('subcategory').notNull().default(''),
    priority: text('priority').notNull().default('medium'), // critical, high, medium, low
    status: text('status').notNull().default('not_started'), // inbox, not_started, in_progress, completed, deferred, cancelled
    deadline: text('deadline'),
    startDate: text('start_date'),
    scheduledStart: text('scheduled_start'), // ISO or HH:mm
    scheduledEnd: text('scheduled_end'),
    estimatedMinutes: integer('estimated_minutes').default(30),
    isEstimate: boolean('is_estimate').notNull().default(false),
    actualMinutes: integer('actual_minutes').default(0),
    isTopPriority: boolean('is_top_priority').notNull().default(false),
    recurrenceRuleId: text('recurrence_rule_id').references(() => recurringRules.id, {
      onDelete: 'set null',
    }),
    recurrenceLabel: text('recurrence_label').notNull().default('none'),
    notes: text('notes').notNull().default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    goalId: text('goal_id').references(() => goals.id, { onDelete: 'set null' }),
    completedAt: timestamp('completed_at'),
    carryForwardCount: integer('carry_forward_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('tasks_user_idx').on(table.userId),
    index('tasks_user_status_idx').on(table.userId, table.status),
    index('tasks_user_deadline_idx').on(table.userId, table.deadline),
  ],
);

export const taskDependencies = pgTable(
  'task_dependencies',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    dependsOnTaskId: text('depends_on_task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('task_deps_task_idx').on(table.taskId)],
);

export const taskReminders = pgTable(
  'task_reminders',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    remindAt: timestamp('remind_at').notNull(),
    channel: text('channel').notNull().default('in_app'),
    sent: boolean('sent').notNull().default(false),
    snoozedUntil: timestamp('snoozed_until'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('task_reminders_user_idx').on(table.userId)],
);

export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('Study'),
    eventType: text('event_type').notNull().default('flexible'), // fixed, flexible, class, habit, break, sleep
    date: text('date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    location: text('location').notNull().default(''),
    color: text('color').notNull().default('#0f766e'),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurrenceRuleId: text('recurrence_rule_id').references(() => recurringRules.id, {
      onDelete: 'set null',
    }),
    recurrenceDays: jsonb('recurrence_days').$type<number[]>().notNull().default([]),
    isHoliday: boolean('is_holiday').notNull().default(false),
    isCancelled: boolean('is_cancelled').notNull().default(false),
    completed: boolean('completed').notNull().default(false),
    taskId: text('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    source: text('source').notNull().default('manual'), // manual, ai_planner, timetable_import
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('calendar_events_user_date_idx').on(table.userId, table.date),
  ],
);

// ---------------------------------------------------------------------------
// Academics Module
// ---------------------------------------------------------------------------

export const academicSemesters = pgTable(
  'academic_semesters',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    isActive: boolean('is_active').notNull().default(true),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('semesters_user_idx').on(table.userId)],
);

export const academicSubjects = pgTable(
  'academic_subjects',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    semesterId: text('semester_id')
      .notNull()
      .references(() => academicSemesters.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull().default(''),
    faculty: text('faculty').notNull().default(''),
    credits: numeric('credits', { precision: 4, scale: 1 }),
    color: text('color').notNull().default('#0f766e'),
    classSchedule: text('class_schedule').notNull().default(''),
    notes: text('notes').notNull().default(''),
    resources: jsonb('resources').$type<Array<{ title: string; url: string }>>().notNull().default([]),
    syllabusTopics: jsonb('syllabus_topics')
      .$type<Array<{ id: string; title: string; completed: boolean; scheduledDate?: string }>>()
      .notNull()
      .default([]),
    progressPercent: integer('progress_percent').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('subjects_user_idx').on(table.userId)],
);

export const assignments = pgTable(
  'assignments',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => academicSubjects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    type: text('type').notNull().default('assignment'), // assignment, lab, practical, project
    dueDate: text('due_date'),
    status: text('status').notNull().default('not_started'),
    score: text('score').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('assignments_user_idx').on(table.userId)],
);

export const examinations = pgTable(
  'examinations',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => academicSubjects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    examDate: text('exam_date').notNull(),
    startTime: text('start_time').notNull().default(''),
    venue: text('venue').notNull().default(''),
    syllabus: text('syllabus').notNull().default(''),
    marksObtained: text('marks_obtained').notNull().default(''),
    maxMarks: text('max_marks').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('examinations_user_idx').on(table.userId)],
);

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => academicSubjects.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    status: text('status').notNull(), // present, absent, cancelled
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('attendance_subject_idx').on(table.subjectId)],
);

// ---------------------------------------------------------------------------
// Career & Technical Skill Development
// ---------------------------------------------------------------------------

export const skillTracks = pgTable(
  'skill_tracks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    currentLevel: text('current_level').notNull().default('beginner'),
    rotationDay: text('rotation_day').notNull().default(''),
    weeklyTargetHours: numeric('weekly_target_hours', { precision: 4, scale: 1 }).default('3'),
    progressPercent: integer('progress_percent').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('skill_tracks_user_idx').on(table.userId)],
);

export const skills = pgTable(
  'skills',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => skillTracks.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    level: text('level').notNull().default('beginner'), // beginner, intermediate, advanced
    status: text('status').notNull().default('not_started'),
    estimatedHours: numeric('estimated_hours', { precision: 5, scale: 1 }).default('5'),
    completionCriteria: text('completion_criteria').notNull().default(''),
    practicalExercise: text('practical_exercise').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('skills_track_idx').on(table.trackId)],
);

export const skillMilestones = pgTable(
  'skill_milestones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => skillTracks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    level: text('level').notNull().default('beginner'),
    type: text('type').notNull().default('project'), // concept, exercise, project, repo, deployment, oss, portfolio
    url: text('url').notNull().default(''),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('skill_milestones_track_idx').on(table.trackId)],
);

export const learningResources = pgTable(
  'learning_resources',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => skillTracks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    resourceType: text('resource_type').notNull().default('article'), // doc, course, repo, video, book
    url: text('url').notNull().default(''),
    completed: boolean('completed').notNull().default(false),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('learning_resources_track_idx').on(table.trackId)],
);

export const dsaProblems = pgTable(
  'dsa_problems',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    platform: text('platform').notNull().default('LeetCode'),
    topic: text('topic').notNull().default('Arrays'),
    difficulty: text('difficulty').notNull().default('medium'), // easy, medium, hard
    attemptedDate: text('attempted_date').notNull(),
    status: text('status').notNull().default('attempted'), // solved, attempted, revisit, unsolved
    solutionUrl: text('solution_url').notNull().default(''),
    notes: text('notes').notNull().default(''),
    revisitDate: text('revisit_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('dsa_user_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Internships, Freelancing & Ventures
// ---------------------------------------------------------------------------

export const jobApplications = pgTable(
  'job_applications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    company: text('company').notNull(),
    role: text('role').notNull(),
    applicationDate: text('application_date'),
    deadline: text('deadline'),
    status: text('status').notNull().default('wishlist'), // wishlist, applied, assessment, interview, offer, rejected
    jobDescription: text('job_description').notNull().default(''),
    resumeVersion: text('resume_version').notNull().default(''),
    interviewDate: text('interview_date'),
    followUpDate: text('follow_up_date'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('job_apps_user_idx').on(table.userId)],
);

export const freelanceClients = pgTable(
  'freelance_clients',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    contact: text('contact').notNull().default(''),
    stage: text('stage').notNull().default('lead'), // lead, contacted, active, completed, archived
    servicesOffered: text('services_offered').notNull().default(''),
    projectScope: text('project_scope').notNull().default(''),
    deliveryDeadline: text('delivery_deadline'),
    communications: text('communications').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('freelance_clients_user_idx').on(table.userId)],
);

export const freelanceProposals = pgTable(
  'freelance_proposals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => freelanceClients.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('draft'), // draft, sent, accepted, declined
    sentDate: text('sent_date'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('freelance_proposals_client_idx').on(table.clientId)],
);

export const freelancePayments = pgTable(
  'freelance_payments',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => freelanceClients.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('pending'), // pending, paid, overdue
    paidDate: text('paid_date'),
    description: text('description').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('freelance_payments_client_idx').on(table.clientId)],
);

export const ventures = pgTable(
  'ventures',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    problem: text('problem').notNull().default(''),
    targetAudience: text('target_audience').notNull().default(''),
    stage: text('stage').notNull().default('idea'), // idea, validating, prototyping, launched
    validationNotes: text('validation_notes').notNull().default(''),
    nextStep: text('next_step').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('ventures_user_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Habits, Routines & Self-Care
// ---------------------------------------------------------------------------

export const habits = pgTable(
  'habits',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('self_care'), // yoga, skincare, haircare, journaling, sleep, fitness, language, general
    isDailyAnchor: boolean('is_daily_anchor').notNull().default(false),
    normalVersion: text('normal_version').notNull(),
    minimumVersion: text('minimum_version').notNull(),
    scheduleType: text('schedule_type').notNull().default('daily'), // daily, weekly, custom
    daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    reminderTime: text('reminder_time').notNull().default(''),
    streakCount: integer('streak_count').notNull().default(0),
    bestStreak: integer('best_streak').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('habits_user_idx').on(table.userId)],
);

export const habitCompletions = pgTable(
  'habit_completions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    habitId: text('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    mode: text('mode').notNull().default('full'), // full, minimum, skipped
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('habit_completions_unique_idx').on(table.habitId, table.date),
    index('habit_completions_user_date_idx').on(table.userId, table.date),
  ],
);

export const routines = pgTable(
  'routines',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('self_care'), // yoga, skincare, haircare, sleep, morning, evening
    cadence: text('cadence').notNull().default('daily'),
    reminderTime: text('reminder_time').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('routines_user_idx').on(table.userId)],
);

export const routineItems = pgTable(
  'routine_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    routineId: text('routine_id')
      .notNull()
      .references(() => routines.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    isMinimumStep: boolean('is_minimum_step').notNull().default(false),
    durationMinutes: integer('duration_minutes').default(2),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('routine_items_routine_idx').on(table.routineId)],
);

// ---------------------------------------------------------------------------
// Health, Fitness, Sleep & Care Logs
// ---------------------------------------------------------------------------

export const weightLogs = pgTable(
  'weight_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    weightKg: numeric('weight_kg', { precision: 5, scale: 2 }).notNull(),
    initialWeightKg: numeric('initial_weight_kg', { precision: 5, scale: 2 }),
    targetWeightKg: numeric('target_weight_kg', { precision: 5, scale: 2 }),
    waistCm: numeric('waist_cm', { precision: 5, scale: 1 }),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('weight_logs_user_date_idx').on(table.userId, table.date)],
);

export const fitnessLogs = pgTable(
  'fitness_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    exerciseType: text('exercise_type').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    steps: integer('steps'),
    intensity: text('intensity').notNull().default('moderate'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('fitness_logs_user_date_idx').on(table.userId, table.date)],
);

export const sleepLogs = pgTable(
  'sleep_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    bedTime: text('bed_time').notNull(), // HH:mm
    wakeTime: text('wake_time').notNull(), // HH:mm
    durationHours: numeric('duration_hours', { precision: 4, scale: 2 }).notNull(),
    quality: integer('quality').default(3), // 1..5
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('sleep_logs_user_date_idx').on(table.userId, table.date)],
);

export const skincareLogs = pgTable(
  'skincare_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    slot: text('slot').notNull().default('morning'), // morning, evening
    mode: text('mode').notNull().default('full'), // full, minimum
    stepsCompleted: jsonb('steps_completed').$type<string[]>().notNull().default([]),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('skincare_logs_user_date_idx').on(table.userId, table.date)],
);

export const haircareLogs = pgTable(
  'haircare_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    activity: text('activity').notNull().default('Basic care'),
    mode: text('mode').notNull().default('full'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('haircare_logs_user_date_idx').on(table.userId, table.date)],
);

export const yogaLogs = pgTable(
  'yoga_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(20),
    mode: text('mode').notNull().default('full'),
    focus: text('focus').notNull().default('Morning mobility'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('yoga_logs_user_date_idx').on(table.userId, table.date)],
);

// ---------------------------------------------------------------------------
// Language Learning (Tamil & French)
// ---------------------------------------------------------------------------

export const languageTracks = pgTable(
  'language_tracks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    language: text('language').notNull(), // Tamil, French
    currentLevel: text('current_level').notNull().default('Beginner (A1)'),
    dailyGoalMinutes: integer('daily_goal_minutes').notNull().default(20),
    streakDays: integer('streak_days').notNull().default(0),
    milestones: jsonb('milestones')
      .$type<Array<{ id: string; title: string; level: string; completed: boolean }>>()
      .notNull()
      .default([]),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('language_tracks_user_idx').on(table.userId)],
);

export const vocabulary = pgTable(
  'vocabulary',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    term: text('term').notNull(),
    translation: text('translation').notNull(),
    pronunciation: text('pronunciation').notNull().default(''),
    category: text('category').notNull().default('vocabulary'), // vocabulary, phrase, grammar
    exampleSentence: text('example_sentence').notNull().default(''),
    easeFactor: numeric('ease_factor', { precision: 4, scale: 2 }).notNull().default('2.50'),
    intervalDays: integer('interval_days').notNull().default(1),
    repetitions: integer('repetitions').notNull().default(0),
    nextReviewDate: text('next_review_date').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('vocabulary_track_idx').on(table.trackId)],
);

export const languagePractice = pgTable(
  'language_practice',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    skill: text('skill').notNull().default('vocabulary'), // listening, reading, writing, speaking, grammar, pronunciation, quiz
    durationMinutes: integer('duration_minutes').notNull().default(15),
    score: text('score').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('language_practice_track_idx').on(table.trackId)],
);

// ---------------------------------------------------------------------------
// Kathak & Hobbies
// ---------------------------------------------------------------------------

export const kathakSessions = pgTable(
  'kathak_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    hobbyName: text('hobby_name').notNull().default('Kathak'),
    sessionType: text('session_type').notNull().default('practice'), // practice, class, theory, performance, repertoire, milestone
    date: text('date').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(30),
    topic: text('topic').notNull().default(''),
    notes: text('notes').notNull().default(''),
    completed: boolean('completed').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('kathak_sessions_user_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Journaling, Focus Sessions, Achievements & Reviews
// ---------------------------------------------------------------------------

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    entryType: text('entry_type').notNull().default('daily'), // daily, weekly
    mood: text('mood').notNull().default('neutral'),
    energyLevel: integer('energy_level').default(3),
    content: text('content').notNull().default(''),
    gratitude: text('gratitude').notNull().default(''),
    highlights: text('highlights').notNull().default(''),
    challenges: text('challenges').notNull().default(''),
    tomorrowPriorities: text('tomorrow_priorities').notNull().default(''),
    aiSummary: text('ai_summary').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('journal_user_date_idx').on(table.userId, table.date)],
);

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    taskId: text('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    category: text('category').notNull().default('Deep Work'),
    date: text('date').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    completed: boolean('completed').notNull().default(true),
    notes: text('notes').notNull().default(''),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    endedAt: timestamp('ended_at'),
  },
  (table) => [index('focus_sessions_user_date_idx').on(table.userId, table.date)],
);

export const achievements = pgTable(
  'achievements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    badgeKey: text('badge_key').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    xpAwarded: integer('xp_awarded').notNull().default(50),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('achievements_user_badge_idx').on(table.userId, table.badgeKey)],
);

export const weeklyReviews = pgTable(
  'weekly_reviews',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    weekStart: text('week_start').notNull(),
    completedSummary: text('completed_summary').notNull().default(''),
    postponedSummary: text('postponed_summary').notNull().default(''),
    habitsImproved: text('habits_improved').notNull().default(''),
    interruptions: text('interruptions').notNull().default(''),
    timeAllocation: text('time_allocation').notNull().default(''),
    nextWeekChanges: text('next_week_changes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('weekly_reviews_user_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Notifications, Imports, Sync & AI Conversations
// ---------------------------------------------------------------------------

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    category: text('category').notNull().default('reminder'),
    scheduledFor: timestamp('scheduled_for'),
    read: boolean('read').notNull().default(false),
    snoozedUntil: timestamp('snoozed_until'),
    dedupeKey: text('dedupe_key'),
    relatedEntityId: text('related_entity_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)],
);

export const notificationPreferences = pgTable('notification_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  browserPushEnabled: boolean('browser_push_enabled').notNull().default(false),
  quietHoursStart: text('quiet_hours_start').notNull().default('22:30'),
  quietHoursEnd: text('quiet_hours_end').notNull().default('06:00'),
  enabledCategories: jsonb('enabled_categories')
    .$type<string[]>()
    .notNull()
    .default([
      'Tasks',
      'Classes',
      'Assignments',
      'Exams',
      'Habits',
      'Yoga',
      'Skincare',
      'Haircare',
      'Exercise',
      'Language Learning',
      'Projects',
      'Meetings',
      'Deadlines',
      'Sleep Preparation',
    ]),
  maxDailyReminders: integer('max_daily_reminders').notNull().default(12),
  snoozeMinutes: integer('snooze_minutes').notNull().default(15),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const importedFiles = pgTable(
  'imported_files',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    importType: text('import_type').notNull().default('timetable'), // timetable, tasks, academic
    extractedData: jsonb('extracted_data').$type<unknown>().notNull().default([]),
    status: text('status').notNull().default('pending_review'), // pending_review, confirmed, discarded
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('imported_files_user_idx').on(table.userId)],
);

export const syncMetadata = pgTable(
  'sync_metadata',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    clientUpdatedAt: text('client_updated_at').notNull(),
    serverUpdatedAt: timestamp('server_updated_at').defaultNow().notNull(),
    deviceId: text('device_id').notNull().default('web'),
  },
  (table) => [
    uniqueIndex('sync_metadata_unique_idx').on(table.userId, table.entityType, table.entityId),
  ],
);

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    role: text('role').notNull(), // user, assistant
    content: text('content').notNull(),
    toneMode: text('tone_mode').notNull().default('balanced'),
    proposedSchedule: jsonb('proposed_schedule').$type<unknown>(),
    proposedTasks: jsonb('proposed_tasks').$type<unknown>(),
    approvalStatus: text('approval_status').notNull().default('none'), // none, pending, approved, dismissed
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ai_conversations_user_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Nutrition & Meal Tracking Module
// (Reuses existing profiles.uid, weight_logs, notification_preferences, imported_files)
// ---------------------------------------------------------------------------

export const nutritionProfiles = pgTable('nutrition_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  age: integer('age'),
  sex: text('sex'), // female, male, other (optional; used for Mifflin-St Jeor when provided)
  heightCm: numeric('height_cm', { precision: 5, scale: 1 }),
  targetWeightKg: numeric('target_weight_kg', { precision: 5, scale: 2 }),
  dietaryPreference: text('dietary_preference').notNull().default('unspecified'), // vegetarian, eggetarian, non_vegetarian, vegan, jain, unspecified
  activityLevel: text('activity_level').notNull().default('unspecified'), // sedentary, lightly_active, moderately_active, very_active, unspecified
  exerciseFrequency: text('exercise_frequency').notNull().default(''),
  allergies: jsonb('allergies').$type<string[]>().notNull().default([]),
  intolerances: jsonb('intolerances').$type<string[]>().notNull().default([]),
  restrictions: jsonb('restrictions').$type<string[]>().notNull().default([]),
  goalPace: text('goal_pace').notNull().default('gentle'), // maintenance, gentle, steady (never crash diets)
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const nutritionalTargets = pgTable(
  'nutritional_targets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    isActive: boolean('is_active').notNull().default(true),
    source: text('source').notNull().default('calculated'), // calculated, user_entered
    caloriesKcal: integer('calories_kcal'),
    proteinG: numeric('protein_g', { precision: 6, scale: 1 }),
    carbsG: numeric('carbs_g', { precision: 6, scale: 1 }),
    fatG: numeric('fat_g', { precision: 6, scale: 1 }),
    fibreG: numeric('fibre_g', { precision: 5, scale: 1 }),
    waterMl: integer('water_ml').notNull().default(2500),
    bmrEstimate: integer('bmr_estimate'),
    tdeeEstimate: integer('tdee_estimate'),
    rationale: text('rationale').notNull().default(''),
    effectiveFrom: text('effective_from').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('nutritional_targets_user_idx').on(table.userId, table.isActive)],
);

export const foodItems = pgTable(
  'food_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => profiles.uid, { onDelete: 'cascade' }), // null = shared catalog item
    name: text('name').notNull(),
    category: text('category').notNull().default('dish'), // grain, dal, sabzi, dairy, fruit, snack, beverage, protein, fast_food, dish
    isVegetarian: boolean('is_vegetarian').notNull().default(true),
    isGlobal: boolean('is_global').notNull().default(false),
    defaultServingSize: numeric('default_serving_size', { precision: 7, scale: 2 }).notNull().default('1'),
    defaultServingUnit: text('default_serving_unit').notNull().default('serving'),
    defaultEquivalentValue: numeric('default_equivalent_value', { precision: 7, scale: 2 }),
    defaultEquivalentUnit: text('default_equivalent_unit').notNull().default('g'), // g or ml
    sourceLabel: text('source_label').notNull().default('recipe_estimate'), // verified, recipe_estimate, ai_estimate, user_entered
    sourceCitation: text('source_citation').notNull().default(''),
    confidence: text('confidence').notNull().default('medium'), // high, medium, low
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('food_items_user_idx').on(table.userId),
    index('food_items_name_idx').on(table.name),
  ],
);

export const foodNutrients = pgTable('food_nutrients', {
  foodItemId: text('food_item_id')
    .primaryKey()
    .references(() => foodItems.id, { onDelete: 'cascade' }),
  basisAmount: numeric('basis_amount', { precision: 7, scale: 2 }).notNull().default('100'),
  basisUnit: text('basis_unit').notNull().default('g'), // g, ml, or serving
  caloriesKcal: numeric('calories_kcal', { precision: 7, scale: 2 }).notNull().default('0'),
  proteinG: numeric('protein_g', { precision: 6, scale: 2 }).notNull().default('0'),
  carbsG: numeric('carbs_g', { precision: 6, scale: 2 }).notNull().default('0'),
  fatG: numeric('fat_g', { precision: 6, scale: 2 }).notNull().default('0'),
  saturatedFatG: numeric('saturated_fat_g', { precision: 6, scale: 2 }),
  fibreG: numeric('fibre_g', { precision: 6, scale: 2 }).notNull().default('0'),
  sugarG: numeric('sugar_g', { precision: 6, scale: 2 }),
  sodiumMg: numeric('sodium_mg', { precision: 7, scale: 1 }),
  micronutrients: jsonb('micronutrients').$type<Record<string, number>>().notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const servingSizes = pgTable(
  'serving_sizes',
  {
    id: text('id').primaryKey(),
    foodItemId: text('food_item_id')
      .notNull()
      .references(() => foodItems.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => profiles.uid, { onDelete: 'cascade' }), // null = default conversion
    unit: text('unit').notNull(), // g, ml, bowl, cup, plate, piece, slice, glass, tbsp, tsp, serving
    label: text('label').notNull(), // e.g. "1 medium katori (150 g)"
    equivalentValue: numeric('equivalent_value', { precision: 7, scale: 2 }).notNull(),
    equivalentUnit: text('equivalent_unit').notNull().default('g'), // g or ml
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('serving_sizes_food_idx').on(table.foodItemId)],
);

export const messMenus = pgTable(
  'mess_menus',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    isRecurringWeekly: boolean('is_recurring_weekly').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    sourceImportId: text('source_import_id').references(() => importedFiles.id, {
      onDelete: 'set null',
    }),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('mess_menus_user_idx').on(table.userId, table.startDate)],
);

export const messMenuItems = pgTable(
  'mess_menu_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    menuId: text('menu_id')
      .notNull()
      .references(() => messMenus.id, { onDelete: 'cascade' }),
    weekday: integer('weekday').notNull(), // 0=Sun .. 6=Sat
    mealType: text('meal_type').notNull(), // breakfast, lunch, evening_snacks, dinner
    dishName: text('dish_name').notNull(),
    foodItemId: text('food_item_id').references(() => foodItems.id, { onDelete: 'set null' }),
    servingInfo: text('serving_info').notNull().default(''),
    alternatives: jsonb('alternatives').$type<string[]>().notNull().default([]),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('mess_menu_items_menu_idx').on(table.menuId, table.weekday, table.mealType),
    index('mess_menu_items_user_idx').on(table.userId),
  ],
);

export const mealPlans = pgTable(
  'meal_plans',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    menuId: text('menu_id').references(() => messMenus.id, { onDelete: 'set null' }),
    source: text('source').notNull().default('manual'), // manual, ai_suggestion
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('meal_plans_user_date_idx').on(table.userId, table.date)],
);

export const mealPlanItems = pgTable(
  'meal_plan_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    planId: text('plan_id')
      .notNull()
      .references(() => mealPlans.id, { onDelete: 'cascade' }),
    mealType: text('meal_type').notNull(), // breakfast, lunch, evening_snacks, dinner
    foodItemId: text('food_item_id').references(() => foodItems.id, { onDelete: 'set null' }),
    itemName: text('item_name').notNull(),
    quantity: numeric('quantity', { precision: 7, scale: 2 }).notNull().default('1'),
    unit: text('unit').notNull().default('serving'),
    caloriesKcal: numeric('calories_kcal', { precision: 7, scale: 1 }).notNull().default('0'),
    proteinG: numeric('protein_g', { precision: 6, scale: 1 }).notNull().default('0'),
    carbsG: numeric('carbs_g', { precision: 6, scale: 1 }).notNull().default('0'),
    fatG: numeric('fat_g', { precision: 6, scale: 1 }).notNull().default('0'),
    fibreG: numeric('fibre_g', { precision: 6, scale: 1 }).notNull().default('0'),
    sourceLabel: text('source_label').notNull().default('ai_estimate'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('meal_plan_items_plan_idx').on(table.planId)],
);

export const mealLogs = pgTable(
  'meal_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    mealType: text('meal_type').notNull(), // breakfast, lunch, evening_snacks, dinner
    source: text('source').notNull().default('mess'), // mess, outside, home, saved_meal
    messMenuId: text('mess_menu_id').references(() => messMenus.id, { onDelete: 'set null' }),
    totalCaloriesKcal: numeric('total_calories_kcal', { precision: 7, scale: 1 }).notNull().default('0'),
    totalProteinG: numeric('total_protein_g', { precision: 6, scale: 1 }).notNull().default('0'),
    totalCarbsG: numeric('total_carbs_g', { precision: 6, scale: 1 }).notNull().default('0'),
    totalFatG: numeric('total_fat_g', { precision: 6, scale: 1 }).notNull().default('0'),
    totalFibreG: numeric('total_fibre_g', { precision: 6, scale: 1 }).notNull().default('0'),
    loggedAt: text('logged_at').notNull().default(''), // HH:mm
    notes: text('notes').notNull().default(''),
    clientUpdatedAt: text('client_updated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('meal_logs_user_date_idx').on(table.userId, table.date),
    index('meal_logs_user_date_type_idx').on(table.userId, table.date, table.mealType),
  ],
);

export const mealLogItems = pgTable(
  'meal_log_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    mealLogId: text('meal_log_id')
      .notNull()
      .references(() => mealLogs.id, { onDelete: 'cascade' }),
    foodItemId: text('food_item_id').references(() => foodItems.id, { onDelete: 'set null' }),
    itemName: text('item_name').notNull(),
    quantity: numeric('quantity', { precision: 7, scale: 2 }).notNull().default('1'),
    unit: text('unit').notNull().default('serving'),
    gramsOrMl: numeric('grams_or_ml', { precision: 7, scale: 2 }),
    caloriesKcal: numeric('calories_kcal', { precision: 7, scale: 1 }).notNull().default('0'),
    proteinG: numeric('protein_g', { precision: 6, scale: 1 }).notNull().default('0'),
    carbsG: numeric('carbs_g', { precision: 6, scale: 1 }).notNull().default('0'),
    fatG: numeric('fat_g', { precision: 6, scale: 1 }).notNull().default('0'),
    fibreG: numeric('fibre_g', { precision: 6, scale: 1 }).notNull().default('0'),
    sugarG: numeric('sugar_g', { precision: 6, scale: 1 }),
    sodiumMg: numeric('sodium_mg', { precision: 7, scale: 1 }),
    sourceLabel: text('source_label').notNull().default('recipe_estimate'), // verified, recipe_estimate, ai_estimate, user_entered
    confidence: text('confidence').notNull().default('medium'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('meal_log_items_log_idx').on(table.mealLogId)],
);

export const skippedMeals = pgTable(
  'skipped_meals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    mealType: text('meal_type').notNull(), // breakfast, lunch, evening_snacks, dinner
    reason: text('reason').notNull().default('busy'), // busy, not_hungry, food_unavailable, ate_earlier, unwell, other
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('skipped_meals_user_date_type_idx').on(table.userId, table.date, table.mealType),
  ],
);

export const hydrationLogs = pgTable(
  'hydration_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    amountMl: integer('amount_ml').notNull(),
    containerLabel: text('container_label').notNull().default('Glass'),
    loggedAt: text('logged_at').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('hydration_logs_user_date_idx').on(table.userId, table.date)],
);

export const savedMeals = pgTable(
  'saved_meals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    defaultMealType: text('default_meal_type').notNull().default('lunch'),
    items: jsonb('items')
      .$type<
        Array<{
          foodItemId?: string | null;
          itemName: string;
          quantity: number;
          unit: string;
          gramsOrMl?: number | null;
          caloriesKcal: number;
          proteinG: number;
          carbsG: number;
          fatG: number;
          fibreG: number;
          sourceLabel: string;
          confidence: string;
        }>
      >()
      .notNull()
      .default([]),
    totalCaloriesKcal: numeric('total_calories_kcal', { precision: 7, scale: 1 }).notNull().default('0'),
    totalProteinG: numeric('total_protein_g', { precision: 6, scale: 1 }).notNull().default('0'),
    totalCarbsG: numeric('total_carbs_g', { precision: 6, scale: 1 }).notNull().default('0'),
    totalFatG: numeric('total_fat_g', { precision: 6, scale: 1 }).notNull().default('0'),
    totalFibreG: numeric('total_fibre_g', { precision: 6, scale: 1 }).notNull().default('0'),
    useCount: integer('use_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('saved_meals_user_idx').on(table.userId)],
);

