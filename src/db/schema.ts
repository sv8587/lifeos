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
  dashboardLayoutMode: text('dashboard_layout_mode').notNull().default('compact'),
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
      { id: 'overview', label: 'Daily Overview & Check-in', visible: true, size: 'full', order: 0 },
      { id: 'cycle', label: 'Cycle Overview', visible: true, size: 'sm', order: 1 },
      { id: 'priorities', label: 'Daily Priorities', visible: true, size: 'md', order: 2 },
      { id: 'schedule', label: 'Daily Schedule', visible: true, size: 'lg', order: 3 },
      { id: 'health', label: 'Health & Wellness', visible: true, size: 'md', order: 4 },
      { id: 'habits', label: 'Daily Anchors & Care', visible: true, size: 'md', order: 5 },
      { id: 'progress', label: 'Career & Academic Progress', visible: true, size: 'md', order: 6 },
      { id: 'goals', label: 'Goals & Milestones', visible: true, size: 'md', order: 7 },
      { id: 'journal', label: 'Daily Reflection', visible: true, size: 'md', order: 8 },
      { id: 'focus', label: 'Weekly Focus', visible: true, size: 'md', order: 9 },
    ]),
  showVisionBoardOnLogin: boolean('show_vision_board_on_login').notNull().default(true),
  visionBoardAnimations: boolean('vision_board_animations').notNull().default(true),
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
    language: text('language').notNull(), // French, Tamil, Sanskrit, German, Spanish
    currentLevel: text('current_level').notNull().default('Beginner (A1)'),
    dailyGoalMinutes: integer('daily_goal_minutes').notNull().default(20),
    weeklyTargetMinutes: integer('weekly_target_minutes').notNull().default(140),
    priority: text('priority').notNull().default('normal'), // high | normal | low | paused
    assessmentDate: text('assessment_date'),
    learningStatus: text('learning_status').notNull().default('not_started'), // not_started | learning | consistent | needs_revision
    skillFocus: jsonb('skill_focus').$type<string[]>().notNull().default([]),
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
    difficulty: text('difficulty').notNull().default('medium'), // easy | medium | hard
    lastReviewedDate: text('last_reviewed_date'),
    confidenceRating: integer('confidence_rating'), // 1=Again, 2=Hard, 3=Good, 4=Easy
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

// ---------------------------------------------------------------------------
// External Integrations (GitHub & Duolingo)
// ---------------------------------------------------------------------------

export const externalIntegrations = pgTable(
  'external_integrations',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    provider: text('provider').notNull(), // github, duolingo
    accountUsername: text('account_username').notNull().default(''),
    profileUrl: text('profile_url').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    status: text('status').notNull().default('disconnected'), // connected, disconnected, error, needs_reconnect
    scopes: text('scopes').notNull().default(''),
    encryptedAccessToken: text('encrypted_access_token'),
    tokenIv: text('token_iv'),
    tokenTag: text('token_tag'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    lastSyncedAt: timestamp('last_synced_at'),
    lastSyncStatus: text('last_sync_status').notNull().default('never'), // never, success, partial, failed
    lastSyncError: text('last_sync_error').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('external_integrations_user_provider_idx').on(table.userId, table.provider)],
);

export const integrationSyncLogs = pgTable(
  'integration_sync_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    provider: text('provider').notNull(), // github, duolingo
    status: text('status').notNull().default('success'), // success, partial, failed
    summary: text('summary').notNull().default(''),
    itemsSynced: integer('items_synced').notNull().default(0),
    errorMessage: text('error_message').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('integration_sync_logs_user_idx').on(table.userId, table.provider)],
);

export const oauthStates = pgTable(
  'oauth_states',
  {
    stateHash: text('state_hash').primaryKey(),
    nonceHash: text('nonce_hash').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('github'),
    redirectUri: text('redirect_uri').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('oauth_states_expires_idx').on(table.expiresAt)],
);

// ---------------------------------------------------------------------------
// Module 1: French & Duolingo Activity Logs
// ---------------------------------------------------------------------------

export const languageActivityLogs = pgTable(
  'language_activity_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull().default('French'),
    activityType: text('activity_type').notNull().default('duolingo_lesson'), // duolingo_lesson, vocabulary, grammar, listening, speaking, reading, writing
    source: text('source').notNull().default('other'), // duolingo, other
    topic: text('topic').notNull().default(''),
    durationMinutes: integer('duration_minutes').notNull().default(15),
    date: text('date').notNull(),
    masteryStatus: text('mastery_status').notNull().default('understood'), // understood, needs_revision, difficult
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('language_activity_logs_user_track_idx').on(table.userId, table.trackId, table.date)],
);

// ---------------------------------------------------------------------------
// Module 2: Career & Skills Direct Learning Resource Hub & Practice Logger
// ---------------------------------------------------------------------------

export const platformResources = pgTable(
  'platform_resources',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => skillTracks.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    platform: text('platform').notNull().default(''),
    url: text('url').notNull(),
    category: text('category').notNull().default(''),
    topic: text('topic').notNull().default(''),
    difficulty: text('difficulty').notNull().default('beginner'), // beginner, intermediate, advanced, mixed
    resourceType: text('resource_type').notNull().default('practice_platform'), // practice_platform, documentation, course, tutorial, project, certification, reference_guide
    estimatedMinutes: integer('estimated_minutes'),
    status: text('status').notNull().default('not_started'), // not_started, in_progress, completed, bookmarked
    notes: text('notes').notNull().default(''),
    lastAccessedAt: timestamp('last_accessed_at'),
    isBookmarked: boolean('is_bookmarked').notNull().default(false),
    isPreloaded: boolean('is_preloaded').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('platform_resources_user_track_idx').on(table.userId, table.trackId),
    index('platform_resources_user_cat_idx').on(table.userId, table.category),
  ],
);

export const practiceSessions = pgTable(
  'practice_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => skillTracks.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull().default('LeetCode'),
    problemTitle: text('problem_title').notNull(),
    problemUrl: text('problem_url').notNull().default(''),
    topic: text('topic').notNull().default('General'),
    difficulty: text('difficulty').notNull().default('medium'), // easy, medium, hard, beginner, intermediate, advanced
    status: text('status').notNull().default('solved'), // solved, attempted, reviewed, needs_revision, completed
    durationMinutes: integer('duration_minutes').notNull().default(30),
    attempts: integer('attempts').notNull().default(1),
    rating: text('rating').notNull().default(''),
    revisitDate: text('revisit_date'),
    notes: text('notes').notNull().default(''),
    date: text('date').notNull(),
    source: text('source').notNull().default('manual'), // manual, csv_import, ai_planner
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('practice_sessions_user_track_idx').on(table.userId, table.trackId, table.date)],
);

// ---------------------------------------------------------------------------
// Module 3: GitHub Repositories, Activity, Issues, PRs & Task Links
// ---------------------------------------------------------------------------

export const githubRepositories = pgTable(
  'github_repositories',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    githubRepoId: text('github_repo_id').notNull(),
    name: text('name').notNull(),
    fullName: text('full_name').notNull(),
    ownerLogin: text('owner_login').notNull(),
    description: text('description').notNull().default(''),
    language: text('language').notNull().default(''),
    isPrivate: boolean('is_private').notNull().default(false),
    isArchived: boolean('is_archived').notNull().default(false),
    isTracked: boolean('is_tracked').notNull().default(false),
    defaultBranch: text('default_branch').notNull().default('main'),
    starsCount: integer('stars_count').notNull().default(0),
    forksCount: integer('forks_count').notNull().default(0),
    openIssuesCount: integer('open_issues_count').notNull().default(0),
    openPrsCount: integer('open_prs_count').notNull().default(0),
    url: text('url').notNull(),
    readmeContent: text('readme_content'),
    readmeUrl: text('readme_url'),
    readmeUpdatedAt: timestamp('readme_updated_at'),
    pushedAt: timestamp('pushed_at'),
    githubUpdatedAt: timestamp('github_updated_at'),
    lastSyncedAt: timestamp('last_synced_at'),
    syncCursor: text('sync_cursor').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('github_repos_user_ghid_idx').on(table.userId, table.githubRepoId),
    index('github_repos_user_tracked_idx').on(table.userId, table.isTracked),
  ],
);

export const githubRepositoryActivity = pgTable(
  'github_repository_activity',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    repoId: text('repo_id')
      .notNull()
      .references(() => githubRepositories.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(), // commit, pr_opened, pr_merged, pr_closed, issue_opened, issue_closed, release, milestone
    externalId: text('external_id').notNull(),
    title: text('title').notNull(),
    author: text('author').notNull().default(''),
    url: text('url').notNull().default(''),
    state: text('state').notNull().default(''),
    provenance: text('provenance').notNull().default('github_confirmed'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp('occurred_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('github_activity_unique_idx').on(table.repoId, table.eventType, table.externalId),
    index('github_activity_user_time_idx').on(table.userId, table.occurredAt),
  ],
);

export const githubLinkedIssues = pgTable(
  'github_linked_issues',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    repoId: text('repo_id')
      .notNull()
      .references(() => githubRepositories.id, { onDelete: 'cascade' }),
    issueNumber: integer('issue_number').notNull(),
    title: text('title').notNull(),
    state: text('state').notNull().default('open'), // open, closed
    labels: jsonb('labels').$type<string[]>().notNull().default([]),
    assignee: text('assignee').notNull().default(''),
    url: text('url').notNull(),
    milestoneTitle: text('milestone_title').notNull().default(''),
    githubUpdatedAt: timestamp('github_updated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('github_issues_repo_num_idx').on(table.repoId, table.issueNumber)],
);

export const githubLinkedPullRequests = pgTable(
  'github_linked_pull_requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    repoId: text('repo_id')
      .notNull()
      .references(() => githubRepositories.id, { onDelete: 'cascade' }),
    prNumber: integer('pr_number').notNull(),
    title: text('title').notNull(),
    state: text('state').notNull().default('open'), // open, closed, merged
    draft: boolean('draft').notNull().default(false),
    author: text('author').notNull().default(''),
    headRef: text('head_ref').notNull().default(''),
    baseRef: text('base_ref').notNull().default('main'),
    url: text('url').notNull(),
    mergedAt: timestamp('merged_at'),
    githubUpdatedAt: timestamp('github_updated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('github_prs_repo_num_idx').on(table.repoId, table.prNumber)],
);

export const githubTaskLinks = pgTable(
  'github_task_links',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    repoId: text('repo_id')
      .notNull()
      .references(() => githubRepositories.id, { onDelete: 'cascade' }),
    linkType: text('link_type').notNull().default('repo'), // repo, issue, pr, commit, milestone
    externalRef: text('external_ref').notNull().default(''),
    externalTitle: text('external_title').notNull().default(''),
    externalUrl: text('external_url').notNull().default(''),
    externalState: text('external_state').notNull().default('open'),
    suggestedStatus: text('suggested_status').notNull().default(''),
    suggestionConfirmed: boolean('suggestion_confirmed').notNull().default(false),
    provenance: text('provenance').notNull().default('lifeos_manual'), // lifeos_manual, github_confirmed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('github_task_links_user_repo_idx').on(table.userId, table.repoId)],
);

export const githubRepoMilestones = pgTable(
  'github_repo_milestones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    repoId: text('repo_id')
      .notNull()
      .references(() => githubRepositories.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    dueDate: text('due_date'),
    status: text('status').notNull().default('planned'), // planned, in_progress, blocked, completed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('github_repo_milestones_repo_idx').on(table.userId, table.repoId)],
);

export const githubRepoTasks = pgTable(
  'github_repo_tasks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    repoId: text('repo_id')
      .notNull()
      .references(() => githubRepositories.id, { onDelete: 'cascade' }),
    milestoneId: text('milestone_id').references(() => githubRepoMilestones.id, { onDelete: 'set null' }),
    linkedTaskId: text('linked_task_id').references(() => tasks.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    status: text('status').notNull().default('planned'), // planned, in_progress, blocked, completed
    priority: text('priority').notNull().default('medium'), // low, medium, high
    dueDate: text('due_date'),
    linkedIssueNumber: integer('linked_issue_number'),
    linkedPrNumber: integer('linked_pr_number'),
    linkedExternalUrl: text('linked_external_url').notNull().default(''),
    provenance: text('provenance').notNull().default('lifeos_manual'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('github_repo_tasks_repo_idx').on(table.userId, table.repoId)],
);

// ---------------------------------------------------------------------------
// Module 4: Habits & Care — Skincare, Haircare & Yoga Routines
// ---------------------------------------------------------------------------

export const skincareProfiles = pgTable('skincare_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  skinType: text('skin_type').notNull().default('unsure'),
  concerns: jsonb('concerns').$type<string[]>().notNull().default([]),
  sensitivity: text('sensitivity').notNull().default('normal'),
  preferredBudget: text('preferred_budget').notNull().default('student'),
  climate: text('climate').notNull().default('humid'),
  timeMorningMinutes: integer('time_morning_minutes').notNull().default(5),
  timeEveningMinutes: integer('time_evening_minutes').notNull().default(7),
  currentProducts: text('current_products').notNull().default(''),
  goals: text('goals').notNull().default(''),
  avoidedIngredients: jsonb('avoided_ingredients').$type<string[]>().notNull().default([]),
  onboardingSkipped: boolean('onboarding_skipped').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const skincareProducts = pgTable(
  'skincare_products',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    brand: text('brand').notNull().default(''),
    name: text('name').notNull(),
    category: text('category').notNull().default('cleanser'), // cleanser, moisturizer, sunscreen, treatment, lip_care, other
    keyIngredients: text('key_ingredients').notNull().default(''),
    slot: text('slot').notNull().default('both'), // morning, evening, both
    frequency: text('frequency').notNull().default('daily'),
    purchaseDate: text('purchase_date'),
    expiryDate: text('expiry_date'),
    startedDate: text('started_date'),
    status: text('status').notNull().default('active'), // active, paused, finished, irritating
    feedback: text('feedback').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('skincare_products_user_idx').on(table.userId)],
);

export const skincareRoutines = pgTable(
  'skincare_routines',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    slot: text('slot').notNull().default('morning'), // morning, evening
    stepOrder: integer('step_order').notNull().default(1),
    stepName: text('step_name').notNull(),
    productId: text('product_id').references(() => skincareProducts.id, { onDelete: 'set null' }),
    frequencyDays: jsonb('frequency_days').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    isMinimumStep: boolean('is_minimum_step').notNull().default(false),
    notes: text('notes').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('skincare_routines_user_slot_idx').on(table.userId, table.slot)],
);

export const haircareProfiles = pgTable('haircare_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  hairType: text('hair_type').notNull().default('unsure'),
  scalpType: text('scalp_type').notNull().default('normal'),
  porosity: text('porosity').notNull().default('unknown'),
  concerns: jsonb('concerns').$type<string[]>().notNull().default([]),
  washFrequencyPerWeek: integer('wash_frequency_per_week').notNull().default(2),
  stylingHabits: text('styling_habits').notNull().default(''),
  preferredBudget: text('preferred_budget').notNull().default('student'),
  avoidedIngredients: jsonb('avoided_ingredients').$type<string[]>().notNull().default([]),
  onboardingSkipped: boolean('onboarding_skipped').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const haircareProducts = pgTable(
  'haircare_products',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    brand: text('brand').notNull().default(''),
    name: text('name').notNull(),
    category: text('category').notNull().default('shampoo'), // shampoo, conditioner, mask, oil, serum, leave_in, scalp_care, other
    keyIngredients: text('key_ingredients').notNull().default(''),
    frequency: text('frequency').notNull().default('weekly'),
    purchaseDate: text('purchase_date'),
    expiryDate: text('expiry_date'),
    startedDate: text('started_date'),
    status: text('status').notNull().default('active'), // active, paused, finished, irritating
    feedback: text('feedback').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('haircare_products_user_idx').on(table.userId)],
);

export const haircareRoutines = pgTable(
  'haircare_routines',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    weekday: integer('weekday').notNull().default(0), // 0=Sun..6=Sat
    stepOrder: integer('step_order').notNull().default(1),
    stepName: text('step_name').notNull(),
    activityType: text('activity_type').notNull().default('wash'), // wash, oil, mask, condition, scalp_care, rest, trim_check
    productId: text('product_id').references(() => haircareProducts.id, { onDelete: 'set null' }),
    isMinimumStep: boolean('is_minimum_step').notNull().default(false),
    notes: text('notes').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('haircare_routines_user_day_idx').on(table.userId, table.weekday)],
);

export const yogaProgrammes = pgTable(
  'yoga_programmes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull().default('7-Day Balanced Yoga'),
    experienceLevel: text('experience_level').notNull().default('beginner'), // beginner, intermediate, gentle
    goals: jsonb('goals').$type<string[]>().notNull().default([]),
    availableMinutesPerDay: integer('available_minutes_per_day').notNull().default(20),
    physicalLimitations: text('physical_limitations').notNull().default(''),
    preferredTime: text('preferred_time').notNull().default('morning'),
    isActive: boolean('is_active').notNull().default(true),
    onboardingSkipped: boolean('onboarding_skipped').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('yoga_programmes_user_idx').on(table.userId)],
);

export const yogaSessions = pgTable(
  'yoga_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    programmeId: text('programme_id')
      .notNull()
      .references(() => yogaProgrammes.id, { onDelete: 'cascade' }),
    weekday: integer('weekday').notNull(), // 0=Sun..6=Sat
    title: text('title').notNull(),
    focus: text('focus').notNull().default(''),
    durationMinutes: integer('duration_minutes').notNull().default(20),
    minimumDurationMinutes: integer('minimum_duration_minutes').notNull().default(7),
    intensity: text('intensity').notNull().default('gentle'), // gentle, moderate, active
    poses: jsonb('poses')
      .$type<
        Array<{
          id: string;
          name: string;
          durationSeconds: number;
          instructions: string;
          beginnerMod: string;
          safetyNote: string;
          skipped?: boolean;
        }>
      >()
      .notNull()
      .default([]),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('yoga_sessions_prog_day_idx').on(table.programmeId, table.weekday)],
);

export const routineLogs = pgTable(
  'routine_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    domain: text('domain').notNull(), // skincare, haircare, yoga
    slot: text('slot').notNull().default('daily'), // morning, evening, weekly, daily
    date: text('date').notNull(),
    status: text('status').notNull().default('completed'), // completed, minimum, skipped, product_unavailable, irritated, adjusted
    durationMinutes: integer('duration_minutes'),
    skippedPoses: jsonb('skipped_poses').$type<string[]>().notNull().default([]),
    productIdsUsed: jsonb('product_ids_used').$type<string[]>().notNull().default([]),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('routine_logs_user_domain_date_idx').on(table.userId, table.domain, table.date)],
);

export const routineFeedback = pgTable(
  'routine_feedback',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    domain: text('domain').notNull(), // skincare, haircare, yoga
    relatedProductId: text('related_product_id'),
    feedbackType: text('feedback_type').notNull(), // irritation, helpful, too_long, missed_pattern, repetitive, wash_frequency_change, busy_day_mode
    message: text('message').notNull(),
    suggestionText: text('suggestion_text').notNull().default(''),
    proposedChange: jsonb('proposed_change').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('pending'), // pending, approved, dismissed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (table) => [index('routine_feedback_user_status_idx').on(table.userId, table.status)],
);

export const routineTemplates = pgTable(
  'routine_templates',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    domain: text('domain').notNull(), // skincare, haircare, yoga
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('routine_templates_user_idx').on(table.userId)],
);

// ---------------------------------------------------------------------------
// Personalized Routine Engine, Onboarding & Weekly Adaptation
// ---------------------------------------------------------------------------

export interface LifestyleScheduleProfile {
  collegeWakeEarly: string;
  collegeWakeLate: string;
  collegeSleepStart: string;
  collegeSleepEnd: string;
  weekendWakeStart: string;
  weekendWakeEnd: string;
  weekendSleepStart: string;
  weekendSleepEnd: string;
  commuteMinutes: number;
  commuteMode: string;
  productivePattern: string;
  dailyPersonalMinutesMin: number;
  dailyPersonalMinutesMax: number;
  schedulePreference: 'flexible' | 'fixed';
  gymAvailable: boolean;
  timetableStatus: 'pending_upload' | 'uploaded' | 'manual';
  fixedCommitmentsNotes: string;
  weekendNotes: string;
}

export interface LifestyleSkinProfile {
  age: number | null;
  skinType: string;
  sensitivity: string;
  concerns: string[];
  tightnessAfterWash: boolean;
  sunExposure: string;
  sunscreenFrequency: string;
  priorActivesExperience: string;
  existingProducts: string[];
  monthlyBudgetInr: number | null;
  morningMinutes: number;
  nightMinutes: number;
  weeklyExtraMinutes: number;
  preferSimpleHomeCare: boolean;
}

export interface LifestyleHairProfile {
  length: string;
  thickness: string;
  texture: string;
  frizzAfterWash: boolean;
  scalpType: string;
  regularDandruff: boolean;
  significantFlakes: boolean;
  scalpItching: boolean;
  hairFallThroughoutDay: boolean;
  noticeableThinning: boolean;
  heatOrChemicalTreatments: boolean;
  preferredWashTime: 'morning' | 'evening' | 'flexible';
  washesPerWeek: number;
  oilFrequencyPerWeek: number;
  oilsOvernight: boolean;
  existingProducts: string[];
  monthlyBudgetInr: number | null;
  dermAssessmentFlag: boolean;
}

export interface LifestyleFitnessProfile {
  priorities: string[];
  additionalGoals: string[];
  level: 'beginner' | 'intermediate' | 'gentle';
  enjoyedActivities: string[];
  daysPerWeek: number;
  sessionMinutesMin: number;
  sessionMinutesMax: number;
  hostelGymAvailable: boolean;
  injuriesOrRestrictions: string;
  preferBeforeCollege: boolean;
  dailyShortYogaOnGymDays: boolean;
}

export interface LifestyleHobbiesProfile {
  kathakDays: number[]; // 0=Sun..6=Sat
  kathakHoursPerWeek: number;
  kathakFocusRotation: string[];
  kathakChoreoSessionsPerWeek: number;
  videoEditingSessionsPerWeek: number;
  videoEditingMinutes: number;
  photographySessionsPerWeek: number;
  readingDaily: boolean;
  journalingNightly: boolean;
  weekendFocus: string[];
  notes: string;
}

export interface BeginnerExerciseSpec {
  name: string;
  sets: string;
  reps: string;
  restSeconds: number;
  cues: string;
  progression: string;
}

export const lifestyleProfiles = pgTable('lifestyle_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  scheduleProfile: jsonb('schedule_profile').$type<LifestyleScheduleProfile>().notNull(),
  skinProfile: jsonb('skin_profile').$type<LifestyleSkinProfile>().notNull(),
  hairProfile: jsonb('hair_profile').$type<LifestyleHairProfile>().notNull(),
  fitnessProfile: jsonb('fitness_profile').$type<LifestyleFitnessProfile>().notNull(),
  hobbiesProfile: jsonb('hobbies_profile').$type<LifestyleHobbiesProfile>().notNull(),
  adaptationMode: text('adaptation_mode').notNull().default('hybrid'), // hybrid | manual
  hideSensitiveMetrics: boolean('hide_sensitive_metrics').notNull().default(false),
  activeMinimumModeDate: text('active_minimum_mode_date'),
  routineVersion: integer('routine_version').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const personalizedRoutineItems = pgTable(
  'personalized_routine_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    domain: text('domain').notNull(), // skincare, haircare, yoga, fitness, kathak, creative, reading, journaling, grooming
    slot: text('slot').notNull().default('flexible'), // morning, midday, evening, night, flexible, weekly
    title: text('title').notNull(),
    windowLabel: text('window_label').notNull().default('Flexible'),
    durationMinutes: integer('duration_minutes').notNull().default(15),
    minimumDurationMinutes: integer('minimum_duration_minutes').notNull().default(5),
    frequencyLabel: text('frequency_label').notNull().default('Daily'),
    weekdays: jsonb('weekdays').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    instructions: jsonb('instructions').$type<string[]>().notNull().default([]),
    minimumSteps: jsonb('minimum_steps').$type<string[]>().notNull().default([]),
    beginnerExercises: jsonb('beginner_exercises').$type<BeginnerExerciseSpec[]>().notNull().default([]),
    productsUsed: jsonb('products_used').$type<string[]>().notNull().default([]),
    notes: text('notes').notNull().default(''),
    reminderTime: text('reminder_time'),
    reminderEnabled: boolean('reminder_enabled').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    isFavorite: boolean('is_favorite').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('pri_user_domain_idx').on(table.userId, table.domain)],
);

export const dailyRoutineInstances = pgTable(
  'daily_routine_instances',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    itemId: text('item_id')
      .notNull()
      .references(() => personalizedRoutineItems.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('pending'), // pending | completed | minimum | skipped | snoozed | rescheduled
    skipReason: text('skip_reason').notNull().default(''),
    snoozedUntil: text('snoozed_until'),
    rescheduledTo: text('rescheduled_to'),
    rescheduledWindow: text('rescheduled_window'),
    isMinimumMode: boolean('is_minimum_mode').notNull().default(false),
    actualMinutes: integer('actual_minutes'),
    notes: text('notes').notNull().default(''),
    completedAt: timestamp('completed_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('dri_user_item_date_uq').on(table.userId, table.itemId, table.date),
    index('dri_user_date_idx').on(table.userId, table.date),
  ],
);

export const routineDailyFeedback = pgTable(
  'routine_daily_feedback',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    mood: text('mood').notNull().default(''),
    energy: integer('energy'),
    sleepQuality: integer('sleep_quality'),
    stress: integer('stress'),
    soreness: integer('soreness'),
    skinCondition: text('skin_condition').notNull().default(''),
    scalpCondition: text('scalp_condition').notNull().default(''),
    hairFallPerception: text('hair_fall_perception').notNull().default(''),
    routineCompletionSelfRating: text('routine_completion_self_rating').notNull().default(''),
    minimumModeUsed: boolean('minimum_mode_used').notNull().default(false),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('rdf_user_date_uq').on(table.userId, table.date),
    index('rdf_user_date_idx').on(table.userId, table.date),
  ],
);

export const routineWeeklyReviews = pgTable(
  'routine_weekly_reviews',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    weekStart: text('week_start').notNull(), // YYYY-MM-DD (Monday)
    answers: jsonb('answers').$type<Record<string, unknown>>().notNull().default({}),
    report: jsonb('report').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('rwr_user_week_uq').on(table.userId, table.weekStart),
    index('rwr_user_idx').on(table.userId, table.weekStart),
  ],
);

export const routineProgressMetrics = pgTable(
  'routine_progress_metrics',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    domain: text('domain').notNull(),
    metricKey: text('metric_key').notNull(),
    label: text('label').notNull(),
    valueNum: numeric('value_num', { precision: 8, scale: 2 }),
    valueText: text('value_text').notNull().default(''),
    unit: text('unit').notNull().default(''),
    date: text('date').notNull(),
    notes: text('notes').notNull().default(''),
    isSensitive: boolean('is_sensitive').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('rpm_user_domain_date_idx').on(table.userId, table.domain, table.date)],
);

export const routineVersionHistory = pgTable(
  'routine_version_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    changeType: text('change_type').notNull(), // generated | manual_edit | auto_reschedule | approved_adjustment | profile_update
    domain: text('domain').notNull().default('all'),
    summary: text('summary').notNull(),
    diffPayload: jsonb('diff_payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('rvh_user_version_idx').on(table.userId, table.version)],
);

// ---------------------------------------------------------------------------
// Private Menstrual Cycle & Period Tracking + Daily Check-Ins
// ---------------------------------------------------------------------------

export interface CycleTrackingPreferences {
  trackDischarge: boolean;
  trackSleep: boolean;
  trackExercise: boolean;
  trackAppetite: boolean;
  customSymptoms: string[];
}

export interface CycleReminderPreferences {
  periodApproaching: boolean;
  daysBefore: number;
  periodLogging: boolean;
  dailyCheckIn: boolean;
  personalReminder: boolean;
  personalReminderTime: string;
  personalReminderLabel: string;
  discreetPreviews: boolean;
}

export const DEFAULT_CYCLE_TRACKING_PREFS: CycleTrackingPreferences = {
  trackDischarge: false,
  trackSleep: true,
  trackExercise: true,
  trackAppetite: true,
  customSymptoms: [],
};

export const DEFAULT_CYCLE_REMINDER_PREFS: CycleReminderPreferences = {
  periodApproaching: false,
  daysBefore: 2,
  periodLogging: false,
  dailyCheckIn: false,
  personalReminder: false,
  personalReminderTime: '20:00',
  personalReminderLabel: 'Personal check-in',
  discreetPreviews: true,
};

export const cycleSettings = pgTable('cycle_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  lastPeriodStartDate: text('last_period_start_date'), // YYYY-MM-DD (optional)
  lastPeriodEndDate: text('last_period_end_date'), // YYYY-MM-DD (optional)
  averageCycleLengthDays: integer('average_cycle_length_days'), // nullable when unsure/unknown
  averagePeriodDurationDays: integer('average_period_duration_days'), // nullable when unsure/unknown
  regularity: text('regularity').notNull().default('unsure'), // regular | irregular | unsure
  enableOvulationEstimate: boolean('enable_ovulation_estimate').notNull().default(false),
  allowAiContext: boolean('allow_ai_context').notNull().default(true),
  showDashboardWidget: boolean('show_dashboard_widget').notNull().default(true),
  trackingPreferences: jsonb('tracking_preferences')
    .$type<CycleTrackingPreferences>()
    .notNull()
    .default(DEFAULT_CYCLE_TRACKING_PREFS),
  reminderPreferences: jsonb('reminder_preferences')
    .$type<CycleReminderPreferences>()
    .notNull()
    .default(DEFAULT_CYCLE_REMINDER_PREFS),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cyclePeriods = pgTable(
  'cycle_periods',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    startDate: text('start_date').notNull(), // YYYY-MM-DD
    endDate: text('end_date'), // YYYY-MM-DD (nullable while ongoing or unknown)
    notes: text('notes').notNull().default(''),
    isIrregular: boolean('is_irregular').notNull().default(false),
    irregularityReason: text('irregularity_reason').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cycle_periods_user_start_uq').on(table.userId, table.startDate),
    index('cycle_periods_user_idx').on(table.userId, table.startDate),
  ],
);

export const cycleDailyLogs = pgTable(
  'cycle_daily_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    bleedingFlow: text('bleeding_flow').notNull().default('none'), // none | spotting | light | medium | heavy
    physicalSymptoms: jsonb('physical_symptoms').$type<string[]>().notNull().default([]),
    customSymptoms: jsonb('custom_symptoms').$type<string[]>().notNull().default([]),
    mood: text('mood').notNull().default(''),
    irritability: integer('irritability'), // 0..5 nullable
    anxiety: integer('anxiety'), // 0..5 nullable
    stress: integer('stress'), // 0..5 nullable
    energyLevel: integer('energy_level'), // 1..5 nullable
    sleepQuality: integer('sleep_quality'), // 1..5 nullable
    appetite: text('appetite').notNull().default(''), // '' | low | normal | increased | variable
    cravings: text('cravings').notNull().default(''),
    exercise: text('exercise').notNull().default(''),
    discharge: text('discharge').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cycle_daily_logs_user_date_uq').on(table.userId, table.date),
    index('cycle_daily_logs_user_idx').on(table.userId, table.date),
  ],
);

export const dailyCheckIns = pgTable(
  'daily_check_ins',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    intention: text('intention').notNull().default(''),
    mood: text('mood').notNull().default(''),
    energyLevel: integer('energy_level'), // 1..5 nullable
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('daily_check_ins_user_date_uq').on(table.userId, table.date),
    index('daily_check_ins_user_idx').on(table.userId, table.date),
  ],
);

export const privacyLockSettings = pgTable('privacy_lock_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  lockEnabled: boolean('lock_enabled').notNull().default(false),
  pinHash: text('pin_hash').notNull().default(''), // scrypt salt:hash (never plaintext)
  autoLockMinutes: integer('auto_lock_minutes').notNull().default(15),
  maskNotificationsWhenLocked: boolean('mask_notifications_when_locked').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Comprehensive 5-Language Learning Management System
// ---------------------------------------------------------------------------

export const languageLessonProgress = pgTable(
  'language_lesson_progress',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    lessonKey: text('lesson_key').notNull(),
    levelCode: text('level_code').notNull().default(''),
    skillType: text('skill_type').notNull().default('vocabulary'),
    status: text('status').notNull().default('not_started'), // not_started | in_progress | completed | needs_revision
    score: integer('score'), // 0..100 nullable
    notes: text('notes').notNull().default(''),
    completedAt: timestamp('completed_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('lang_lesson_progress_user_key_uq').on(table.userId, table.language, table.lessonKey),
    index('lang_lesson_progress_track_idx').on(table.trackId),
  ],
);

export const languageVocabularyReviews = pgTable(
  'language_vocabulary_reviews',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    cardId: text('card_id')
      .notNull()
      .references(() => vocabulary.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    rating: text('rating').notNull(), // again | hard | good | easy
    quality: integer('quality').notNull(), // 1 | 3 | 4 | 5
    previousIntervalDays: integer('previous_interval_days').notNull().default(1),
    newIntervalDays: integer('new_interval_days').notNull().default(1),
    reviewedDate: text('reviewed_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('lang_vocab_reviews_user_lang_date_idx').on(table.userId, table.language, table.reviewedDate)],
);

export const languageQuizAttempts = pgTable(
  'language_quiz_attempts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    levelCode: text('level_code').notNull().default(''),
    topic: text('topic').notNull(),
    skill: text('skill').notNull().default('quiz'),
    score: integer('score').notNull().default(0),
    maxScore: integer('max_score').notNull().default(100),
    notes: text('notes').notNull().default(''),
    attemptedDate: text('attempted_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('lang_quiz_user_lang_idx').on(table.userId, table.language, table.attemptedDate)],
);

export const languageResources = pgTable(
  'language_resources',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    title: text('title').notNull(),
    url: text('url').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('course'),
    isCurrentlyUsing: boolean('is_currently_using').notNull().default(false),
    isBuiltIn: boolean('is_built_in').notNull().default(false),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('lang_resources_user_lang_url_uq').on(table.userId, table.language, table.url),
    index('lang_resources_track_idx').on(table.trackId),
  ],
);

export const languageDuolingoLogs = pgTable(
  'language_duolingo_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull(), // French | German | Spanish
    practiceDate: text('practice_date').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(15),
    xpEarned: integer('xp_earned').notNull().default(0),
    lessonsCompleted: integer('lessons_completed').notNull().default(0),
    unitsCovered: text('units_covered').notNull().default(''),
    duolingoScore: integer('duolingo_score'),
    notes: text('notes').notNull().default(''),
    dataSource: text('data_source').notNull().default('manual_log'), // manual_log | user_import
    externalSyncId: text('external_sync_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('lang_duolingo_logs_user_lang_idx').on(table.userId, table.language, table.practiceDate)],
);

export const languageMilestones = pgTable(
  'language_milestones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    title: text('title').notNull(),
    levelCode: text('level_code').notNull().default(''),
    targetDate: text('target_date'),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    calendarEventId: text('calendar_event_id'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('lang_milestones_user_lang_idx').on(table.userId, table.language)],
);

export const languagePreferences = pgTable('language_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  priorityLanguages: jsonb('priority_languages').$type<string[]>().notNull().default([]),
  scheduleDays: jsonb('schedule_days').$type<Record<string, number[]>>().notNull().default({}),
  preferredMinutesByLanguage: jsonb('preferred_minutes_by_language')
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  reminderTime: text('reminder_time').notNull().default('19:30'),
  tutorDefaultLanguage: text('tutor_default_language').notNull().default('English'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const languageTutorMessages = pgTable(
  'language_tutor_messages',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    trackId: text('track_id')
      .notNull()
      .references(() => languageTracks.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    role: text('role').notNull(), // user | assistant
    mode: text('mode').notNull().default('explain'), // explain | exercise | correct | quiz | conversation | pronunciation | translation
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('lang_tutor_user_lang_idx').on(table.userId, table.language, table.createdAt)],
);

// ---------------------------------------------------------------------------
// Module 1: Money & Finance
// ---------------------------------------------------------------------------

export const financePreferences = pgTable('finance_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  defaultCurrency: text('default_currency').notNull().default('INR'),
  monthlySpendingLimit: numeric('monthly_spending_limit', { precision: 12, scale: 2 }).notNull().default('5000'),
  monthlyAllowance: numeric('monthly_allowance', { precision: 12, scale: 2 }).notNull().default('5000'),
  monthlySavingsTarget: numeric('monthly_savings_target', { precision: 12, scale: 2 }).notNull().default('750'),
  carryOverSavings: boolean('carry_over_savings').notNull().default(false),
  carryOverCategories: boolean('carry_over_categories').notNull().default(false),
  countInvestmentsAsSavings: boolean('count_investments_as_savings').notNull().default(false),
  historicalSeeded: boolean('historical_seeded').notNull().default(false),
  lowBudgetWarnPct: integer('low_budget_warn_pct').notNull().default(80),
  customCategories: jsonb('custom_categories').$type<string[]>().notNull().default([]),
  monthlyReviewDay: integer('monthly_review_day').notNull().default(28),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const financeTransactions = pgTable(
  'finance_transactions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    type: text('type').notNull(), // income | expense
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    category: text('category').notNull().default('Miscellaneous'),
    subcategory: text('subcategory').notNull().default(''),
    classification: text('classification').notNull().default('discretionary'), // essential | discretionary | transfer
    description: text('description').notNull(),
    originalDescription: text('original_description').notNull().default(''),
    notes: text('notes').notNull().default(''),
    date: text('date').notNull(), // YYYY-MM-DD
    paymentMethod: text('payment_method').notNull().default('UPI'),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurrenceInterval: text('recurrence_interval').notNull().default('none'), // none | weekly | monthly | yearly
    isSplit: boolean('is_split').notNull().default(false),
    accountTransfer: boolean('account_transfer').notNull().default(false),
    needsReview: boolean('needs_review').notNull().default(false),
    receiptUrl: text('receipt_url').notNull().default(''),
    sourceRef: text('source_ref').notNull().default('manual'),
    importHash: text('import_hash'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('finance_tx_user_date_idx').on(table.userId, table.date),
    index('finance_tx_user_cat_idx').on(table.userId, table.category),
    uniqueIndex('finance_tx_user_import_hash_uq').on(table.userId, table.importHash),
  ],
);

export const financeTransactionSplits = pgTable(
  'finance_transaction_splits',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    transactionId: text('transaction_id')
      .notNull()
      .references(() => financeTransactions.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    subcategory: text('subcategory').notNull().default(''),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    classification: text('classification').notNull().default('discretionary'), // essential | discretionary
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('finance_splits_tx_idx').on(table.transactionId),
    index('finance_splits_user_idx').on(table.userId),
  ],
);

export const financeBudgets = pgTable(
  'finance_budgets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    month: text('month').notNull(), // YYYY-MM
    category: text('category').notNull(), // __monthly_overall__ or category label
    limitAmount: numeric('limit_amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('finance_budgets_user_month_cat_uq').on(table.userId, table.month, table.category),
    index('finance_budgets_user_month_idx').on(table.userId, table.month),
  ],
);

export const financeSavingsGoals = pgTable(
  'finance_savings_goals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    goalId: text('goal_id').references(() => goals.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('Custom'),
    targetAmount: numeric('target_amount', { precision: 12, scale: 2 }).notNull(),
    currentAmount: numeric('current_amount', { precision: 12, scale: 2 }).notNull().default('0'),
    currency: text('currency').notNull().default('INR'),
    targetDate: text('target_date'),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('active'), // active | completed | paused
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('finance_savings_goals_user_idx').on(table.userId)],
);

export const financeSavingsContributions = pgTable(
  'finance_savings_contributions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    savingsGoalId: text('savings_goal_id')
      .notNull()
      .references(() => financeSavingsGoals.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('finance_contrib_goal_idx').on(table.savingsGoalId),
    index('finance_contrib_user_date_idx').on(table.userId, table.date),
  ],
);

export const financeMonthlySavingsLogs = pgTable(
  'finance_monthly_savings_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    month: text('month').notNull(), // YYYY-MM
    plannedAmount: numeric('planned_amount', { precision: 12, scale: 2 }).notNull().default('750'),
    actualSetAside: numeric('actual_set_aside', { precision: 12, scale: 2 }).notNull().default('0'),
    investmentContribution: numeric('investment_contribution', { precision: 12, scale: 2 }).notNull().default('0'),
    notes: text('notes').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('finance_monthly_savings_user_month_uq').on(table.userId, table.month),
    index('finance_monthly_savings_user_idx').on(table.userId),
  ],
);

export const financeCollegeExpenses = pgTable(
  'finance_college_expenses',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    academicYear: text('academic_year').notNull(), // Year 1, Year 2, Year 3, Year 4
    semester: text('semester').notNull().default('Annual'),
    category: text('category').notNull(), // Tuition | Exams | Hostel | Laundry | Travel | Personal | Other
    description: text('description').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }), // nullable for not_recorded
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('paid'), // paid | pending | overdue | not_recorded
    paymentDate: text('payment_date'), // YYYY-MM-DD
    dueDate: text('due_date'), // YYYY-MM-DD
    isTravelAggregate: boolean('is_travel_aggregate').notNull().default(false),
    receiptUrl: text('receipt_url').notNull().default(''),
    notes: text('notes').notNull().default(''),
    sourceRef: text('source_ref').notNull().default('manual'),
    importHash: text('import_hash'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('finance_college_user_year_idx').on(table.userId, table.academicYear),
    uniqueIndex('finance_college_user_hash_uq').on(table.userId, table.importHash),
  ],
);

export const financeTravelExpenses = pgTable(
  'finance_travel_expenses',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    academicYear: text('academic_year').notNull(), // Year 1, Year 2, etc.
    route: text('route').notNull(), // AMD-MAA | MAA-AMD | custom
    origin: text('origin').notNull().default('AMD'),
    destination: text('destination').notNull().default('MAA'),
    airline: text('airline').notNull().default(''),
    bookingDate: text('booking_date'), // YYYY-MM-DD
    travelDate: text('travel_date'), // YYYY-MM-DD
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('completed'), // booked | completed | cancelled | summary
    tripGroupId: text('trip_group_id').notNull().default(''),
    receiptUrl: text('receipt_url').notNull().default(''),
    notes: text('notes').notNull().default(''),
    sourceRef: text('source_ref').notNull().default('manual'),
    importHash: text('import_hash'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('finance_travel_user_year_idx').on(table.userId, table.academicYear),
    uniqueIndex('finance_travel_user_hash_uq').on(table.userId, table.importHash),
  ],
);

export const financeInvestments = pgTable(
  'finance_investments',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    symbol: text('symbol').notNull().default(''),
    assetType: text('asset_type').notNull(), // stock | mutual_fund | crypto | fixed_deposit | bank_balance | cash | other
    quantity: numeric('quantity', { precision: 14, scale: 4 }).notNull().default('1'),
    purchaseAmount: numeric('purchase_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    currentValue: numeric('current_value', { precision: 14, scale: 2 }).notNull().default('0'),
    purchaseDate: text('purchase_date'), // YYYY-MM-DD
    saleDate: text('sale_date'), // YYYY-MM-DD
    realizedGainLoss: numeric('realized_gain_loss', { precision: 14, scale: 2 }).notNull().default('0'),
    institution: text('institution').notNull().default(''),
    lastValuatedAt: text('last_valuated_at'), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    sourceRef: text('source_ref').notNull().default('manual'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('finance_investments_user_type_idx').on(table.userId, table.assetType)],
);

export const financeLiabilities = pgTable(
  'finance_liabilities',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    liabilityType: text('liability_type').notNull().default('other'), // loan | credit_card | payable | other
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull().default('0'),
    interestRate: numeric('interest_rate', { precision: 5, scale: 2 }).notNull().default('0'),
    dueDate: text('due_date'), // YYYY-MM-DD
    lastUpdatedAt: text('last_updated_at'), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('finance_liabilities_user_idx').on(table.userId)],
);

export const financeNetWorthSnapshots = pgTable(
  'finance_net_worth_snapshots',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    totalAssets: numeric('total_assets', { precision: 14, scale: 2 }).notNull(),
    totalLiabilities: numeric('total_liabilities', { precision: 14, scale: 2 }).notNull().default('0'),
    netWorth: numeric('net_worth', { precision: 14, scale: 2 }).notNull(),
    investmentsValue: numeric('investments_value', { precision: 14, scale: 2 }).notNull().default('0'),
    cashAndBank: numeric('cash_and_bank', { precision: 14, scale: 2 }).notNull().default('0'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('finance_nw_snap_user_date_uq').on(table.userId, table.date),
    index('finance_nw_snap_user_idx').on(table.userId),
  ],
);

export const financeLargePurchases = pgTable(
  'finance_large_purchases',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    purchaseDate: text('purchase_date').notNull(), // YYYY-MM-DD
    category: text('category').notNull().default('Electronics'),
    reason: text('reason').notNull().default(''),
    paymentSource: text('payment_source').notNull().default('Bank Transfer'),
    includedInAllowance: boolean('included_in_allowance').notNull().default(false),
    receiptUrl: text('receipt_url').notNull().default(''),
    notes: text('notes').notNull().default(''),
    sourceRef: text('source_ref').notNull().default('manual'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('finance_large_purchases_user_date_idx').on(table.userId, table.purchaseDate)],
);

// ---------------------------------------------------------------------------
// Module 2: Books & Reading Tracker
// ---------------------------------------------------------------------------

export const readingGoals = pgTable('reading_goals', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.uid, { onDelete: 'cascade' }),
  annualBookTarget: integer('annual_book_target').notNull().default(12),
  monthlyBookTarget: integer('monthly_book_target').notNull().default(1),
  dailyPagesTarget: integer('daily_pages_target').notNull().default(20),
  dailyMinutesTarget: integer('daily_minutes_target').notNull().default(30),
  linkedGoalId: text('linked_goal_id').references(() => goals.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const books = pgTable(
  'books',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    author: text('author').notNull().default(''),
    coverUrl: text('cover_url').notNull().default(''),
    genre: text('genre').notNull().default('General'),
    isbn: text('isbn').notNull().default(''),
    publisher: text('publisher').notNull().default(''),
    publishedYear: text('published_year').notNull().default(''),
    totalPages: integer('total_pages').notNull().default(0),
    currentPage: integer('current_page').notNull().default(0),
    status: text('status').notNull().default('want_to_read'), // want_to_read | currently_reading | completed | on_hold | abandoned
    startDate: text('start_date'),
    completionDate: text('completion_date'),
    rating: numeric('rating', { precision: 3, scale: 1 }),
    review: text('review').notNull().default(''),
    externalSource: text('external_source').notNull().default('manual'), // manual | open_library | google_books
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('books_user_title_author_uq').on(table.userId, table.title, table.author),
    index('books_user_status_idx').on(table.userId, table.status),
  ],
);

export const readingSessions = pgTable(
  'reading_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    bookId: text('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    startPage: integer('start_page').notNull().default(0),
    endPage: integer('end_page').notNull().default(0),
    pagesRead: integer('pages_read').notNull().default(0),
    durationMinutes: integer('duration_minutes').notNull().default(0),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('reading_sessions_user_date_idx').on(table.userId, table.date),
    index('reading_sessions_book_idx').on(table.bookId),
  ],
);

export const bookNotes = pgTable(
  'book_notes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    bookId: text('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    noteType: text('note_type').notNull().default('note'), // note | quote
    content: text('content').notNull(),
    pageNumber: integer('page_number'),
    chapter: text('chapter').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('book_notes_book_idx').on(table.bookId),
    index('book_notes_user_idx').on(table.userId),
  ],
);

// ---------------------------------------------------------------------------
// Module 3: Skills & Personal Growth (Two-Track Monthly System + Library)
// ---------------------------------------------------------------------------

export interface MonthlyWeekActivity {
  id: string;
  title: string;
  kind: 'lesson' | 'exercise' | 'project' | 'reading' | 'reflection' | 'assessment';
  estimatedMinutes: number;
  completed: boolean;
}

export interface MonthlyWeekPlan {
  weekNumber: 1 | 2 | 3 | 4;
  title: string;
  objective: string;
  topics: string[];
  activities: MonthlyWeekActivity[];
  resources: Array<{ title: string; url: string; type: string }>;
  practicalExercise: string;
  milestone: string;
  milestoneCompleted: boolean;
}

export interface MonthlyTrackResource {
  id: string;
  title: string;
  url: string;
  type: 'doc' | 'course' | 'book' | 'video' | 'documentary' | 'article' | 'repo' | 'exercise' | 'certification';
  completed: boolean;
  notes: string;
}

export const growthSkills = pgTable(
  'growth_skills',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('Software Development'),
    trackKind: text('track_kind').notNull().default('academic'), // academic | non_academic
    linkedLanguageTrackId: text('linked_language_track_id').references(() => languageTracks.id, {
      onDelete: 'set null',
    }),
    linkedGoalId: text('linked_goal_id').references(() => goals.id, { onDelete: 'set null' }),
    currentLevel: text('current_level').notNull().default('Not Started'),
    targetLevel: text('target_level').notNull().default('Intermediate'),
    status: text('status').notNull().default('not_started'), // not_started | in_progress | paused | completed | abandoned
    stage: text('stage').notNull().default('Beginner'), // Beginner | Intermediate | Advanced | Practical Application
    difficulty: text('difficulty').notNull().default('foundational'), // foundational | intermediate | advanced
    startDate: text('start_date'),
    targetDate: text('target_date'),
    plannedHours: numeric('planned_hours', { precision: 6, scale: 1 }).notNull().default('12'),
    actualHours: numeric('actual_hours', { precision: 6, scale: 1 }).notNull().default('0'),
    lessonsCompleted: integer('lessons_completed').notNull().default(0),
    lessonsTotal: integer('lessons_total').notNull().default(0),
    progressPercent: integer('progress_percent').notNull().default(0),
    completionEvidence: text('completion_evidence').notNull().default(''),
    certifications: text('certifications').notNull().default(''),
    assessmentNotes: text('assessment_notes').notNull().default(''),
    selfAssessedProficiency: integer('self_assessed_proficiency'), // 1..5 nullable
    notes: text('notes').notNull().default(''),
    isSuggested: boolean('is_suggested').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('growth_skills_user_name_uq').on(table.userId, table.name),
    index('growth_skills_user_cat_idx').on(table.userId, table.category),
  ],
);

export const growthSkillMilestones = pgTable(
  'growth_skill_milestones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    skillId: text('skill_id')
      .notNull()
      .references(() => growthSkills.id, { onDelete: 'cascade' }),
    stage: text('stage').notNull().default('Beginner'), // Beginner | Intermediate | Advanced | Practical Application
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    itemType: text('item_type').notNull().default('milestone'), // lesson | milestone | practice | project | assessment | experiment | reflection
    dueDate: text('due_date'),
    weekNumber: integer('week_number'),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    evidenceUrl: text('evidence_url').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('growth_milestones_skill_idx').on(table.skillId)],
);

export const growthSkillResources = pgTable(
  'growth_skill_resources',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    skillId: text('skill_id')
      .notNull()
      .references(() => growthSkills.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    resourceType: text('resource_type').notNull().default('doc'),
    url: text('url').notNull().default(''),
    completed: boolean('completed').notNull().default(false),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('growth_resources_skill_idx').on(table.skillId)],
);

export const growthMonthlyTracks = pgTable(
  'growth_monthly_tracks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    year: integer('year').notNull().default(2027),
    month: integer('month').notNull(), // 1..12
    trackKind: text('track_kind').notNull(), // academic | non_academic
    skillId: text('skill_id').references(() => growthSkills.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    learningObjective: text('learning_objective').notNull().default(''),
    difficulty: text('difficulty').notNull().default('foundational'), // foundational | intermediate | advanced
    weeklyTargetHours: numeric('weekly_target_hours', { precision: 4, scale: 1 }).notNull().default('3'),
    plannedHours: numeric('planned_hours', { precision: 5, scale: 1 }).notNull().default('12'),
    actualHours: numeric('actual_hours', { precision: 5, scale: 1 }).notNull().default('0'),
    status: text('status').notNull().default('upcoming'), // upcoming | active | paused | completed | carried_forward
    carriedFromMonth: text('carried_from_month'),
    finalProjectTitle: text('final_project_title').notNull().default(''),
    finalProjectDescription: text('final_project_description').notNull().default(''),
    finalProjectCompleted: boolean('final_project_completed').notNull().default(false),
    finalProjectEvidence: text('final_project_evidence').notNull().default(''),
    finalAssessmentPrompt: text('final_assessment_prompt').notNull().default(''),
    finalAssessmentResponse: text('final_assessment_response').notNull().default(''),
    selfAssessedProficiency: integer('self_assessed_proficiency'), // 1..5 nullable
    reflectionQuestions: jsonb('reflection_questions').$type<string[]>().notNull().default([]),
    reflectionNotes: text('reflection_notes').notNull().default(''),
    completionCriteria: text('completion_criteria').notNull().default(''),
    weeks: jsonb('weeks').$type<MonthlyWeekPlan[]>().notNull().default([]),
    resources: jsonb('resources').$type<MonthlyTrackResource[]>().notNull().default([]),
    progressPercent: integer('progress_percent').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('growth_monthly_tracks_user_ym_kind_uq').on(table.userId, table.year, table.month, table.trackKind),
    index('growth_monthly_tracks_user_year_idx').on(table.userId, table.year),
  ],
);

export const growthLearningLogs = pgTable(
  'growth_learning_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    skillId: text('skill_id').references(() => growthSkills.id, { onDelete: 'set null' }),
    monthlyTrackId: text('monthly_track_id').references(() => growthMonthlyTracks.id, { onDelete: 'set null' }),
    trackKind: text('track_kind').notNull().default('academic'), // academic | non_academic
    date: text('date').notNull(), // YYYY-MM-DD
    durationMinutes: integer('duration_minutes').notNull().default(30),
    topic: text('topic').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('growth_learning_logs_user_date_idx').on(table.userId, table.date),
    index('growth_learning_logs_track_idx').on(table.monthlyTrackId),
  ],
);

// ---------------------------------------------------------------------------
// Personal Life Management Expansion (Additive Modules)
// ---------------------------------------------------------------------------

export interface ResetChecklistItem {
  id: string;
  label: string;
  category: string;
  done: boolean;
}

export interface VisionPillar {
  id: string;
  area: string;
  intention: string;
  target: string;
  progressPercent: number;
  linkedGoalId: string | null;
}

export interface VisionMilestone {
  id: string;
  title: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  done: boolean;
  linkedGoalId: string | null;
}

export interface TravelItineraryItem {
  id: string;
  day: string;
  title: string;
  time: string;
  notes: string;
}

export interface TravelPackingItem {
  id: string;
  item: string;
  packed: boolean;
}

export const notes = pgTable(
  'notes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    content: text('content').notNull().default(''),
    folder: text('folder').notNull().default('General'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    isPinned: boolean('is_pinned').notNull().default(false),
    isArchived: boolean('is_archived').notNull().default(false),
    linkedProjectId: text('linked_project_id').references(() => projects.id, { onDelete: 'set null' }),
    linkedGoalId: text('linked_goal_id').references(() => goals.id, { onDelete: 'set null' }),
    linkedTaskId: text('linked_task_id').references(() => tasks.id, { onDelete: 'set null' }),
    linkedSubjectId: text('linked_subject_id').references(() => academicSubjects.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('notes_user_updated_idx').on(table.userId, table.updatedAt),
    index('notes_user_folder_idx').on(table.userId, table.folder),
  ],
);

export const resetSessions = pgTable(
  'reset_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    resetType: text('reset_type').notNull().default('weekly'),
    title: text('title').notNull(),
    date: text('date').notNull(),
    status: text('status').notNull().default('in_progress'),
    checklist: jsonb('checklist').$type<ResetChecklistItem[]>().notNull().default([]),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull().default({}),
    wins: text('wins').notNull().default(''),
    blockers: text('blockers').notNull().default(''),
    nextFocus: text('next_focus').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('reset_sessions_user_date_idx').on(table.userId, table.date)],
);

export const annualVisions = pgTable(
  'annual_visions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    wordOfYear: text('word_of_year').notNull().default(''),
    theme: text('theme').notNull().default(''),
    visionStatement: text('vision_statement').notNull().default(''),
    pillars: jsonb('pillars').$type<VisionPillar[]>().notNull().default([]),
    quarterlyFocus: jsonb('quarterly_focus')
      .$type<{ q1: string; q2: string; q3: string; q4: string }>()
      .notNull()
      .default({ q1: '', q2: '', q3: '', q4: '' }),
    milestones: jsonb('milestones').$type<VisionMilestone[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('annual_visions_user_year_uq').on(table.userId, table.year)],
);

export const bucketListItems = pgTable(
  'bucket_list_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('Experience'),
    location: text('location').notNull().default(''),
    targetTimeframe: text('target_timeframe').notNull().default(''),
    priority: text('priority').notNull().default('medium'),
    status: text('status').notNull().default('dream'),
    estimatedCost: numeric('estimated_cost', { precision: 12, scale: 2 }),
    completedDate: text('completed_date'),
    memories: text('memories').notNull().default(''),
    linkedGoalId: text('linked_goal_id').references(() => goals.id, { onDelete: 'set null' }),
    linkedProjectId: text('linked_project_id').references(() => projects.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('bucket_list_user_status_idx').on(table.userId, table.status)],
);

export const challenges = pgTable(
  'challenges',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('Personal'),
    durationDays: integer('duration_days').notNull().default(30),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    status: text('status').notNull().default('active'),
    rules: jsonb('rules').$type<string[]>().notNull().default([]),
    dailyTarget: text('daily_target').notNull().default(''),
    linkedHabitId: text('linked_habit_id').references(() => habits.id, { onDelete: 'set null' }),
    currentStreak: integer('current_streak').notNull().default(0),
    bestStreak: integer('best_streak').notNull().default(0),
    completedDaysCount: integer('completed_days_count').notNull().default(0),
    reward: text('reward').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('challenges_user_status_idx').on(table.userId, table.status)],
);

export const challengeLogs = pgTable(
  'challenge_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    challengeId: text('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    completed: boolean('completed').notNull().default(true),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('challenge_logs_ch_date_uq').on(table.challengeId, table.date),
    index('challenge_logs_user_idx').on(table.userId),
  ],
);

export const libraryResources = pgTable(
  'library_resources',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    resourceType: text('resource_type').notNull().default('article'),
    authorOrCreator: text('author_or_creator').notNull().default(''),
    url: text('url').notNull().default(''),
    topic: text('topic').notNull().default('General'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    status: text('status').notNull().default('to_consume'),
    rating: integer('rating'),
    notes: text('notes').notNull().default(''),
    linkedSubjectId: text('linked_subject_id').references(() => academicSubjects.id, { onDelete: 'set null' }),
    linkedLanguageId: text('linked_language_id').references(() => languageTracks.id, { onDelete: 'set null' }),
    linkedProjectId: text('linked_project_id').references(() => projects.id, { onDelete: 'set null' }),
    linkedGoalId: text('linked_goal_id').references(() => goals.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('library_resources_user_status_idx').on(table.userId, table.status)],
);

export const householdItems = pgTable(
  'household_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    itemType: text('item_type').notNull().default('chore'),
    title: text('title').notNull(),
    roomOrArea: text('room_or_area').notNull().default('Room'),
    status: text('status').notNull().default('pending'),
    quantity: text('quantity').notNull().default(''),
    dueDate: text('due_date'),
    recurrence: text('recurrence').notNull().default('none'),
    estimatedCost: numeric('estimated_cost', { precision: 12, scale: 2 }),
    vendorOrWarranty: text('vendor_or_warranty').notNull().default(''),
    linkedCalendarEventId: text('linked_calendar_event_id').references(() => calendarEvents.id, { onDelete: 'set null' }),
    linkedTaskId: text('linked_task_id').references(() => tasks.id, { onDelete: 'set null' }),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('household_items_user_type_idx').on(table.userId, table.itemType)],
);

export const peopleContacts = pgTable(
  'people_contacts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    relationship: text('relationship').notNull().default('friend'),
    birthday: text('birthday'),
    importantDateLabel: text('important_date_label').notNull().default(''),
    importantDate: text('important_date'),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    location: text('location').notNull().default(''),
    cadenceDays: integer('cadence_days'),
    lastContactedDate: text('last_contacted_date'),
    nextReminderDate: text('next_reminder_date'),
    giftIdeas: text('gift_ideas').notNull().default(''),
    notes: text('notes').notNull().default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    linkedCalendarEventId: text('linked_calendar_event_id').references(() => calendarEvents.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('people_contacts_user_rel_idx').on(table.userId, table.relationship)],
);

export const peopleInteractions = pgTable(
  'people_interactions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    contactId: text('contact_id')
      .notNull()
      .references(() => peopleContacts.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    channel: text('channel').notNull().default('call'),
    summary: text('summary').notNull(),
    followUp: text('follow_up').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('people_interactions_contact_idx').on(table.contactId)],
);

export const travelTrips = pgTable(
  'travel_trips',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    destination: text('destination').notNull(),
    origin: text('origin').notNull().default(''),
    startDate: text('start_date'),
    endDate: text('end_date'),
    status: text('status').notNull().default('planning'),
    academicYear: text('academic_year').notNull().default(''),
    budgetAmount: numeric('budget_amount', { precision: 12, scale: 2 }),
    tripGroupId: text('trip_group_id').notNull().default(''),
    itinerary: jsonb('itinerary').$type<TravelItineraryItem[]>().notNull().default([]),
    packingList: jsonb('packing_list').$type<TravelPackingItem[]>().notNull().default([]),
    linkedCalendarEventId: text('linked_calendar_event_id').references(() => calendarEvents.id, { onDelete: 'set null' }),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('travel_trips_user_start_idx').on(table.userId, table.startDate)],
);

// ---------------------------------------------------------------------------
// 2027 Personal Vision Board & Uploaded Media
// ---------------------------------------------------------------------------

export interface VisionBoardImageRef {
  id: string;
  src: string;
  caption: string;
  position: number;
  focalPoint?: string;
  // Optional physical scrapbook collage placement fields (stored in hero_images jsonb)
  x?: number; // percentage from left (0-100)
  y?: number; // percentage from top (0-100)
  width?: number; // percentage width (6-42)
  rotation?: number; // degrees (-18 to 18)
  zIndex?: number; // stacking depth
  frameStyle?: 'polaroid' | 'torn' | 'editorial' | 'film' | 'taped';
  tapePosition?: 'none' | 'top' | 'left' | 'right' | 'corners';
  aspect?: 'portrait' | 'landscape' | 'square' | 'tall';
  cluster?: 'health' | 'travel' | 'relationships' | 'creativity' | 'lifestyle' | 'growth';
  note?: string;
}

export interface VisionBoardAffirmation {
  id: string;
  text: string;
  isDefault?: boolean;
}

export interface VisionBoardModuleLink {
  label: string;
  nav: string;
  healthTab?: string;
}

export interface VisionBoardCategory {
  id: string;
  slug: 'health' | 'travel' | 'relationships' | 'creativity' | 'lifestyle' | 'growth';
  title: string;
  subtitle: string;
  accentTone: 'sage' | 'slate' | 'blush' | 'terracotta' | 'champagne' | 'lavender';
  intention: string;
  affirmationNote: string;
  notes: string;
  order: number;
  images: VisionBoardImageRef[];
  moduleLinks: VisionBoardModuleLink[];
}

export interface VisionBoardGoalMilestone {
  id: string;
  title: string;
  dueDate: string | null;
  completed: boolean;
}

export type VisionBoardTrackerKind =
  | 'custom'
  | 'income'
  | 'internships'
  | 'projects'
  | 'freelancing'
  | 'oss'
  | 'travel'
  | 'weight'
  | 'fitness';

export interface VisionBoardGoal {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  target: string;
  startDate: string | null;
  deadline: string | null;
  progressPercent: number;
  status: 'active' | 'completed' | 'paused';
  archived: boolean;
  notes: string;
  imageSrc: string | null;
  isCareerMilestone: boolean;
  trackerKind: VisionBoardTrackerKind;
  targetNumeric: number | null;
  linkedProjectId: string | null;
  linkedTaskId: string | null;
  linkedCalendarEventId: string | null;
  milestones: VisionBoardGoalMilestone[];
  sortOrder: number;
}

export interface VisionBoardDestination {
  id: string;
  slotNumber: number;
  name: string;
  region: string;
  status: 'open' | 'planned' | 'visited';
  targetDate: string | null;
  memories: string;
  imageSrc: string | null;
  linkedTripId: string | null;
}

export const visionBoards = pgTable(
  'vision_boards',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    title: text('title').notNull().default('2027 — The year I become her.'),
    mainAffirmation: text('main_affirmation').notNull().default('Dream boldly. Live fully. Become intentionally.'),
    supportingMessage: text('supporting_message')
      .notNull()
      .default('A year of financial independence, strength, adventure, creativity and meaningful connections.'),
    heroIntention: text('hero_intention').notNull().default(''),
    layoutMode: text('layout_mode').notNull().default('editorial'),
    heroImages: jsonb('hero_images').$type<VisionBoardImageRef[]>().notNull().default([]),
    affirmations: jsonb('affirmations').$type<VisionBoardAffirmation[]>().notNull().default([]),
    categories: jsonb('categories').$type<VisionBoardCategory[]>().notNull().default([]),
    goals: jsonb('goals').$type<VisionBoardGoal[]>().notNull().default([]),
    destinations: jsonb('destinations').$type<VisionBoardDestination[]>().notNull().default([]),
    journalPrompts: jsonb('journal_prompts').$type<string[]>().notNull().default([]),
    hidePrivateHealthDetails: boolean('hide_private_health_details').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('vision_boards_user_year_uq').on(table.userId, table.year)],
);

export const visionBoardMedia = pgTable(
  'vision_board_media',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.uid, { onDelete: 'cascade' }),
    mimeType: text('mime_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    filename: text('filename').notNull().default('image'),
    sizeBytes: integer('size_bytes').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('vision_board_media_user_idx').on(table.userId)],
);



