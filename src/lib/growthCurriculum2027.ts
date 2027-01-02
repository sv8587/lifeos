import type { MonthlyTrackResource, MonthlyWeekPlan } from '../db/schema.ts';

export const GROWTH_CATEGORIES = [
  'Software Development',
  'AI, ML & Generative AI',
  'Cybersecurity',
  'DevOps & Cloud',
  'Data Structures & Algorithms',
  'System Design & Backend Engineering',
  'UI/UX & Design',
  'Business & Freelancing',
  'Communication & Professional Skills',
  'Languages',
  'Creative Skills',
  'Other',
] as const;

export const GROWTH_STAGES = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Practical Application',
] as const;

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export interface SuggestedSkillSeed {
  name: string;
  category: string;
  trackKind: 'academic' | 'non_academic';
  languageLink?: string;
  plannedHours: number;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
}

/**
 * Editable starting skill library covering every requested domain.
 * Language entries link directly to existing `language_tracks` instead of duplicating data.
 */
export const SUGGESTED_SKILLS_LIBRARY: SuggestedSkillSeed[] = [
  // Software Development
  { name: 'Advanced TypeScript', category: 'Software Development', trackKind: 'academic', plannedHours: 20, difficulty: 'intermediate' },
  { name: 'React & Advanced React Patterns', category: 'Software Development', trackKind: 'academic', plannedHours: 24, difficulty: 'intermediate' },
  { name: 'Backend Engineering', category: 'System Design & Backend Engineering', trackKind: 'academic', plannedHours: 24, difficulty: 'intermediate' },
  { name: 'REST API Design', category: 'System Design & Backend Engineering', trackKind: 'academic', plannedHours: 14, difficulty: 'foundational' },
  { name: 'Database Design & Optimization', category: 'System Design & Backend Engineering', trackKind: 'academic', plannedHours: 20, difficulty: 'intermediate' },
  { name: 'System Design', category: 'System Design & Backend Engineering', trackKind: 'academic', plannedHours: 30, difficulty: 'advanced' },

  // AI & GenAI
  { name: 'Python for AI', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 20, difficulty: 'foundational' },
  { name: 'Machine Learning Fundamentals', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 28, difficulty: 'intermediate' },
  { name: 'Deep Learning Fundamentals', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 28, difficulty: 'advanced' },
  { name: 'LLM Application Development', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 20, difficulty: 'intermediate' },
  { name: 'RAG Systems', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 18, difficulty: 'intermediate' },
  { name: 'AI Agents', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 20, difficulty: 'advanced' },
  { name: 'Prompt Engineering', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 10, difficulty: 'foundational' },
  { name: 'AI Evaluation', category: 'AI, ML & Generative AI', trackKind: 'academic', plannedHours: 14, difficulty: 'intermediate' },

  // DevOps & Cloud
  { name: 'Docker', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 16, difficulty: 'foundational' },
  { name: 'Kubernetes', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 24, difficulty: 'advanced' },
  { name: 'CI/CD', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 14, difficulty: 'intermediate' },
  { name: 'AWS', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 24, difficulty: 'intermediate' },
  { name: 'Google Cloud', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 24, difficulty: 'intermediate' },
  { name: 'Cloud Deployment', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 16, difficulty: 'intermediate' },
  { name: 'Monitoring & Observability', category: 'DevOps & Cloud', trackKind: 'academic', plannedHours: 14, difficulty: 'intermediate' },

  // Cybersecurity
  { name: 'Web Application Security', category: 'Cybersecurity', trackKind: 'academic', plannedHours: 20, difficulty: 'intermediate' },
  { name: 'OWASP Top 10', category: 'Cybersecurity', trackKind: 'academic', plannedHours: 16, difficulty: 'foundational' },
  { name: 'Secure Coding', category: 'Cybersecurity', trackKind: 'academic', plannedHours: 16, difficulty: 'intermediate' },
  { name: 'Network Security', category: 'Cybersecurity', trackKind: 'academic', plannedHours: 18, difficulty: 'intermediate' },
  { name: 'DevSecOps', category: 'Cybersecurity', trackKind: 'academic', plannedHours: 18, difficulty: 'advanced' },
  { name: 'AI Security & Prompt Injection Defence', category: 'Cybersecurity', trackKind: 'academic', plannedHours: 14, difficulty: 'advanced' },

  // Career & Business
  { name: 'DSA & Problem-Solving', category: 'Data Structures & Algorithms', trackKind: 'academic', plannedHours: 40, difficulty: 'intermediate' },
  { name: 'Technical Interview Preparation', category: 'Communication & Professional Skills', trackKind: 'academic', plannedHours: 24, difficulty: 'intermediate' },
  { name: 'Git & Open-Source Contribution', category: 'Software Development', trackKind: 'academic', plannedHours: 14, difficulty: 'foundational' },
  { name: 'Technical Writing', category: 'Communication & Professional Skills', trackKind: 'academic', plannedHours: 14, difficulty: 'foundational' },
  { name: 'Freelancing', category: 'Business & Freelancing', trackKind: 'academic', plannedHours: 16, difficulty: 'intermediate' },
  { name: 'Client Communication', category: 'Business & Freelancing', trackKind: 'academic', plannedHours: 12, difficulty: 'foundational' },
  { name: 'Product Management', category: 'Business & Freelancing', trackKind: 'academic', plannedHours: 18, difficulty: 'intermediate' },

  // Design
  { name: 'Figma', category: 'UI/UX & Design', trackKind: 'academic', plannedHours: 18, difficulty: 'foundational' },
  { name: 'UI/UX Design', category: 'UI/UX & Design', trackKind: 'academic', plannedHours: 24, difficulty: 'intermediate' },
  { name: 'Design Systems', category: 'UI/UX & Design', trackKind: 'academic', plannedHours: 18, difficulty: 'intermediate' },
  { name: 'Motion Design', category: 'UI/UX & Design', trackKind: 'academic', plannedHours: 16, difficulty: 'intermediate' },
  { name: 'GSAP Animations', category: 'UI/UX & Design', trackKind: 'academic', plannedHours: 16, difficulty: 'intermediate' },
  { name: 'Visual Storytelling', category: 'Creative Skills', trackKind: 'non_academic', plannedHours: 14, difficulty: 'foundational' },

  // Creative
  { name: 'Video Editing', category: 'Creative Skills', trackKind: 'non_academic', plannedHours: 18, difficulty: 'foundational' },
  { name: 'Photography', category: 'Creative Skills', trackKind: 'non_academic', plannedHours: 16, difficulty: 'foundational' },
  { name: 'Canva & Graphic Design', category: 'Creative Skills', trackKind: 'non_academic', plannedHours: 12, difficulty: 'foundational' },
  { name: 'Kathak Practice & Choreography', category: 'Creative Skills', trackKind: 'non_academic', plannedHours: 30, difficulty: 'intermediate' },

  // Languages (linked to existing language_tracks — no duplicate vocabulary/progress!)
  { name: 'French', category: 'Languages', trackKind: 'non_academic', languageLink: 'French', plannedHours: 30, difficulty: 'foundational' },
  { name: 'German', category: 'Languages', trackKind: 'non_academic', languageLink: 'German', plannedHours: 30, difficulty: 'foundational' },
  { name: 'Spanish', category: 'Languages', trackKind: 'non_academic', languageLink: 'Spanish', plannedHours: 30, difficulty: 'foundational' },
  { name: 'Tamil', category: 'Languages', trackKind: 'non_academic', languageLink: 'Tamil', plannedHours: 30, difficulty: 'foundational' },
  { name: 'Sanskrit', category: 'Languages', trackKind: 'non_academic', languageLink: 'Sanskrit', plannedHours: 30, difficulty: 'foundational' },
];

export interface MonthlyCurriculumSeed {
  month: number; // 1..12
  trackKind: 'academic' | 'non_academic';
  title: string;
  category: string;
  learningObjective: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  weeklyTargetHours: number;
  finalProjectTitle: string;
  finalProjectDescription: string;
  finalAssessmentPrompt: string;
  reflectionQuestions: string[];
  completionCriteria: string;
  resources: Omit<MonthlyTrackResource, 'completed' | 'notes'>[];
  weeks: Array<{
    weekNumber: 1 | 2 | 3 | 4;
    title: string;
    objective: string;
    topics: string[];
    activities: Array<{ id: string; title: string; kind: 'lesson' | 'exercise' | 'project' | 'reading' | 'reflection' | 'assessment'; estimatedMinutes: number }>;
    resources: Array<{ title: string; url: string; type: string }>;
    practicalExercise: string;
    milestone: string;
  }>;
}

function makeWeek(
  weekNumber: 1 | 2 | 3 | 4,
  prefix: string,
  title: string,
  objective: string,
  topics: string[],
  activities: Array<{ title: string; kind: 'lesson' | 'exercise' | 'project' | 'reading' | 'reflection' | 'assessment'; mins: number }>,
  resources: Array<{ title: string; url: string; type: string }>,
  practicalExercise: string,
  milestone: string,
) {
  return {
    weekNumber,
    title,
    objective,
    topics,
    activities: activities.map((a, idx) => ({
      id: `${prefix}_w${weekNumber}_a${idx + 1}`,
      title: a.title,
      kind: a.kind,
      estimatedMinutes: a.mins,
    })),
    resources,
    practicalExercise,
    milestone,
  };
}

/**
 * Complete 2027 Two-Track Curriculum:
 * Every month (1..12) has EXACTLY 1 Academic / Career track + 1 Non-Academic / Personal Enrichment track,
 * each with a full 4-week student-realistic roadmap (~2.5-3.5 hrs/week academic, ~1.5-2.5 hrs/week non-academic).
 */
export const CURRICULUM_2027: MonthlyCurriculumSeed[] = [
  // ===================== JANUARY =====================
  {
    month: 1,
    trackKind: 'academic',
    title: 'Advanced TypeScript & React',
    category: 'Software Development',
    learningObjective: 'Write strongly typed, resilient TypeScript code and apply scalable React architecture patterns in real projects.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3.5,
    finalProjectTitle: 'Type-Safe Dashboard Widget Kit',
    finalProjectDescription: 'Build a small reusable React component kit featuring generic tables/lists, discriminated union states, and custom hooks with zero `any` types.',
    finalAssessmentPrompt: 'Explain how generics, conditional types, and render/hook composition reduced runtime bugs in your widget kit.',
    reflectionQuestions: [
      'Which TypeScript pattern saved me the most debugging time this month?',
      'Where did React state or effect logic become simpler after refactoring?',
      'What type-safety habit will I carry into every future project?',
    ],
    completionCriteria: 'Complete all 4 weekly milestones, ship the type-safe widget kit repo, and pass a self-review with zero `any` escapes.',
    resources: [
      { id: 'r_jan_a1', title: 'TypeScript Handbook — Generics & Type Manipulation', url: 'https://www.typescriptlang.org/docs/handbook/2/generics.html', type: 'doc' },
      { id: 'r_jan_a2', title: 'React Official Docs — Reusing Logic with Custom Hooks', url: 'https://react.dev/learn/reusing-logic-with-custom-hooks', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'jan_a', 'Advanced Type System Foundations', 'Master generics, narrowing, and utility types beyond basic annotations.',
        ['Generics & constraints', 'Discriminated unions', 'Type guards & narrowing', 'Utility types (Pick, Omit, Record, Partial)'],
        [
          { title: 'Study generic functions, constraints, and default type params', kind: 'lesson', mins: 45 },
          { title: 'Refactor 3 JS/loose-TS helpers using discriminated unions', kind: 'exercise', mins: 60 },
          { title: 'Write a type-safe API response parser without `as any`', kind: 'exercise', mins: 60 },
        ],
        [{ title: 'TS Narrowing Docs', url: 'https://www.typescriptlang.org/docs/handbook/2/narrowing.html', type: 'doc' }],
        'Model a realistic async request state (idle/loading/success/error) with exhaustive `switch` checks.',
        'All helper functions compile under `strict: true` with zero `any` usage.'),
      makeWeek(2, 'jan_a', 'Type-Level Programming & Zod Validation', 'Connect runtime validation with compile-time TypeScript types.',
        ['Mapped & conditional types', 'Template literal types', 'Schema inference with Zod', 'Strict error boundaries'],
        [
          { title: 'Practice mapped & conditional types on form configs', kind: 'lesson', mins: 45 },
          { title: 'Build a Zod schema + `z.infer` validation layer for a form', kind: 'exercise', mins: 60 },
          { title: 'Audit one existing component for unsafe casts', kind: 'assessment', mins: 45 },
        ],
        [{ title: 'Zod Documentation', url: 'https://zod.dev/', type: 'doc' }],
        'Replace manual form checks with a reusable typed schema validator.',
        'At least one full form flow uses runtime validation inferred directly into TS types.'),
      makeWeek(3, 'jan_a', 'Scalable React Patterns', 'Apply composition, compound components, and resilient custom hooks.',
        ['Compound components', 'Context + reducer state machines', 'Custom hook design', 'Memoization & render profiling'],
        [
          { title: 'Read React docs on scaling up with reducer and context', kind: 'reading', mins: 40 },
          { title: 'Build a compound Tabs or Modal component with clean TS props', kind: 'project', mins: 75 },
          { title: 'Profile renders and remove unnecessary effect dependencies', kind: 'exercise', mins: 50 },
        ],
        [{ title: 'React Scaling Up Guide', url: 'https://react.dev/learn/scaling-up-with-reducer-and-context', type: 'doc' }],
        'Convert a prop-drilled feature into a composable custom hook + context slice.',
        'Reusable compound component works across 2+ views with clean IntelliSense.'),
      makeWeek(4, 'jan_a', 'Final Widget Kit & Portfolio Evidence', 'Ship a polished, accessible, strictly typed component kit.',
        ['Accessible keyboard handling', 'Unit tests for hooks', 'README & usage examples', 'Self-assessment'],
        [
          { title: 'Assemble the Type-Safe Dashboard Widget Kit project', kind: 'project', mins: 90 },
          { title: 'Document API examples and key tradeoffs in README', kind: 'exercise', mins: 45 },
          { title: 'Complete final reflection & proficiency self-assessment', kind: 'reflection', mins: 30 },
        ],
        [],
        'Publish the widget kit code with clear examples and clean type exports.',
        'Final project completed, verified with `tsc --noEmit`, and linked as evidence.'),
    ],
  },
  {
    month: 1,
    trackKind: 'non_academic',
    title: 'Personal Finance & Investing Literacy',
    category: 'Business & Freelancing',
    learningObjective: 'Build calm, lifelong money habits covering budgeting, emergency savings, compounding, taxation basics, and long-term index investing in India.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'Personal 12-Month Student Money Blueprint',
    finalProjectDescription: 'Draft a one-page financial blueprint covering your monthly budget split, emergency fund target, risk awareness, and post-college starter investment roadmap.',
    finalAssessmentPrompt: 'Explain the difference between saving, insurance, and investing — and what makes an emergency fund non-negotiable before investing.',
    reflectionQuestions: [
      'Which spending pattern surprised me most when I tracked every expense?',
      'How do I feel about balancing enjoyment today with saving for future freedom?',
      'What single financial habit can I automate right away?',
    ],
    completionCriteria: 'Track 4 weeks of real expenses, complete all 4 weekly exercises, and save your 12-month personal money blueprint.',
    resources: [
      { id: 'r_jan_n1', title: 'Zerodha Varsity — Personal Finance Modules', url: 'https://zerodha.com/varsity/module/personalfinance/', type: 'course' },
      { id: 'r_jan_n2', title: 'The Psychology of Money (Book Summary/Reading)', url: 'https://www.goodreads.com/book/show/41881472-the-psychology-of-money', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'jan_n', 'Cash Flow & Budgeting Basics', 'Understand needs vs wants, real student spending patterns, and tracking cleanly.',
        ['Needs / wants / savings split', 'Fixed vs variable costs', 'Hidden subscription leaks', 'Zero-guilt budgeting'],
        [
          { title: 'Read Varsity chapter on setting financial goals & cash flow', kind: 'reading', mins: 30 },
          { title: 'Log all spending for 7 days in LifeOS Money & Finance', kind: 'exercise', mins: 30 },
          { title: 'Review active subscriptions and identify unused spends', kind: 'exercise', mins: 20 },
        ],
        [{ title: 'Zerodha Varsity Personal Finance', url: 'https://zerodha.com/varsity/module/personalfinance/', type: 'course' }],
        'Set one realistic monthly spending cap and 3 category budgets in LifeOS.',
        '7 consecutive days of expenses logged and categorized.'),
      makeWeek(2, 'jan_n', 'Emergency Funds, Banking & Credit Hygiene', 'Learn how safety nets protect you from shocks and high-interest debt.',
        ['Emergency fund sizing (3–6 months)', 'Savings vs liquid funds vs FDs', 'UPI & card fraud safety', 'Credit score fundamentals'],
        [
          { title: 'Study emergency fund tiers and inflation erosion', kind: 'lesson', mins: 30 },
          { title: 'Create an Emergency Fund goal inside Money & Finance', kind: 'exercise', mins: 15 },
          { title: 'Compare interest rates and hidden bank fee terms', kind: 'reading', mins: 30 },
        ],
        [],
        'Calculate your bare-minimum monthly living cost and set a starter milestone.',
        'Emergency fund goal created with a clear realistic target date.'),
      makeWeek(3, 'jan_n', 'Compounding & Long-Term Investing', 'Understand equity index funds, debt instruments, SIPs, and diversification.',
        ['Power of compounding', 'Index funds & ETFs vs stock picking', 'SIP rupee-cost averaging', 'Risk vs return horizon'],
        [
          { title: 'Model compounding for 10, 20, and 30 years at realistic rates', kind: 'exercise', mins: 30 },
          { title: 'Learn how mutual fund expense ratios affect returns', kind: 'lesson', mins: 35 },
          { title: 'List 3 common investing myths to avoid', kind: 'reflection', mins: 20 },
        ],
        [],
        'Write down the difference between saving, trading, and long-term investing.',
        'Completed compounding worksheet + clear risk-tolerance note.'),
      makeWeek(4, 'jan_n', 'Taxes, Scams & Your Money Blueprint', 'Stay compliant, avoid financial traps, and lock in your 2027 plan.',
        ['Indian income tax basics (80C/new regime overview)', 'Recognizing guaranteed-return scams', 'Annual review ritual'],
        [
          { title: 'Study common online financial scams & phishing red flags', kind: 'reading', mins: 25 },
          { title: 'Draft your one-page 12-Month Student Money Blueprint', kind: 'project', mins: 45 },
          { title: 'Complete monthly financial reflection & self-assessment', kind: 'reflection', mins: 20 },
        ],
        [],
        'Finalize and save your blueprint notes and schedule a monthly finance review reminder.',
        'Blueprints saved and first monthly finance review completed.'),
    ],
  },

  // ===================== FEBRUARY =====================
  {
    month: 2,
    trackKind: 'academic',
    title: 'Backend Engineering & Database Design',
    category: 'System Design & Backend Engineering',
    learningObjective: 'Design clean REST APIs, normalized relational schemas, indexes, transactions, and safe auth boundaries.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3.5,
    finalProjectTitle: 'Multi-User REST API with PostgreSQL',
    finalProjectDescription: 'Build and document a CRUD API featuring Drizzle/SQL migrations, indexing, pagination, Zod validation, and user isolation tests.',
    finalAssessmentPrompt: 'Explain how you chose your table indexes and how transactions prevent inconsistent state.',
    reflectionQuestions: [
      'Which database modeling mistake did I spot and avoid?',
      'What query performance improvement stood out most?',
      'How confident am I designing a schema from scratch now?',
    ],
    completionCriteria: 'Normalized schema, working API endpoints with auth & validation, query plan review, and documented README.',
    resources: [
      { id: 'r_feb_a1', title: 'PostgreSQL Official Tutorial & Indexing Docs', url: 'https://www.postgresql.org/docs/current/indexes.html', type: 'doc' },
      { id: 'r_feb_a2', title: 'Use The Index, Luke', url: 'https://use-the-index-luke.com/', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'feb_a', 'Relational Modeling & Normalization', 'Translate real-world requirements into clean ER diagrams and normalized tables.',
        ['1NF / 2NF / 3NF', 'One-to-many & many-to-many joins', 'Foreign keys & cascade rules', 'Constraints & defaults'],
        [
          { title: 'Design an ER diagram for an app feature with 5+ tables', kind: 'exercise', mins: 60 },
          { title: 'Implement constraints, unique indexes, and FK delete rules', kind: 'exercise', mins: 60 },
          { title: 'Review when denormalization makes sense', kind: 'reading', mins: 30 },
        ],
        [{ title: 'PostgreSQL Constraints', url: 'https://www.postgresql.org/docs/current/ddl-constraints.html', type: 'doc' }],
        'Convert a flat spreadsheet into a 3NF schema.',
        'Schema diagram + SQL/Drizzle definition completed.'),
      makeWeek(2, 'feb_a', 'Indexing, Queries & Transactions', 'Master query plans, ACID guarantees, and avoiding N+1 queries.',
        ['B-tree & composite indexes', 'EXPLAIN ANALYZE', 'Transactions & isolation levels', 'N+1 query elimination'],
        [
          { title: 'Inspect a slow query with EXPLAIN ANALYZE', kind: 'exercise', mins: 45 },
          { title: 'Write a multi-step atomic transaction with rollback handling', kind: 'exercise', mins: 60 },
          { title: 'Replace an N+1 loop with a JOIN or batched query', kind: 'exercise', mins: 45 },
        ],
        [],
        'Benchmark one query before and after adding a composite index.',
        'Documented before/after query plan comparison saved.'),
      makeWeek(3, 'feb_a', 'REST API Design, Pagination & Security', 'Build predictable, resilient, and properly authorized backend endpoints.',
        ['Resource naming & HTTP status codes', 'Cursor vs offset pagination', 'Rate limiting & error handling', 'Parameterized queries & auth'],
        [
          { title: 'Design consistent error payloads and status code map', kind: 'lesson', mins: 40 },
          { title: 'Implement cursor pagination + input validation', kind: 'project', mins: 70 },
          { title: 'Write cross-user isolation tests (401/403 checks)', kind: 'assessment', mins: 50 },
        ],
        [],
        'Add strict Zod validation and ownership checks to 4 endpoints.',
        'API rejects malformed input and unauthorized access cleanly.'),
      makeWeek(4, 'feb_a', 'API Polish, Docs & Assessment', 'Ship, document, and reflect on your backend architecture.',
        ['OpenAPI/Markdown docs', 'Graceful shutdown & logging', 'Health checks', 'Portfolio summary'],
        [
          { title: 'Complete final multi-user REST API project', kind: 'project', mins: 90 },
          { title: 'Write concise API documentation with sample payloads', kind: 'exercise', mins: 45 },
          { title: 'Complete reflection and proficiency self-assessment', kind: 'reflection', mins: 25 },
        ],
        [],
        'Run an end-to-end CRUD + auth checklist on your API.',
        'Project deployed or tested locally with full docs linked.'),
    ],
  },
  {
    month: 2,
    trackKind: 'non_academic',
    title: 'Photography & Visual Storytelling',
    category: 'Creative Skills',
    learningObjective: 'See light, framing, and narrative deliberately using any camera or smartphone.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'A Day in 10 Frames Photo Essay',
    finalProjectDescription: 'Curate and lightly edit a 10-photo visual story with a beginning, middle, and ending plus short captions.',
    finalAssessmentPrompt: 'Explain how light direction, composition, and sequencing turn isolated photos into a cohesive story.',
    reflectionQuestions: [
      'What subject or mood naturally draws my eye?',
      'Which lighting condition produced my strongest images?',
      'How did sequencing photos change their meaning?',
    ],
    completionCriteria: 'Shoot weekly practice sets, complete light & composition studies, and assemble a 10-frame essay.',
    resources: [
      { id: 'r_feb_n1', title: 'Understanding Exposure — Bryan Peterson', url: 'https://www.goodreads.com/book/show/16958.Understanding_Exposure', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'feb_n', 'Composition & Seeing Intentionally', 'Move beyond snapshots using framing, rule of thirds, and negative space.',
        ['Rule of thirds & symmetry', 'Leading lines', 'Negative space', 'Foreground/midground/background depth'],
        [
          { title: 'Shoot 15 photos applying one composition rule per set of 5', kind: 'exercise', mins: 45 },
          { title: 'Pick your best 3 photos and note why they work', kind: 'reflection', mins: 20 },
        ],
        [],
        'Take 3 photos of the exact same object from completely different angles.',
        '15 intentional frames captured and top 3 annotated.'),
      makeWeek(2, 'feb_n', 'Natural Light & Mood', 'Notice golden hour, harsh midday shadows, and window lighting.',
        ['Hard vs soft light', 'Golden hour & blue hour', 'Backlighting & silhouettes', 'Shadow storytelling'],
        [
          { title: 'Photograph the same corner at morning, noon, and evening', kind: 'exercise', mins: 45 },
          { title: 'Practice exposure compensation on your phone or camera', kind: 'lesson', mins: 30 },
        ],
        [],
        'Capture one portrait or still-life using only side window light.',
        'Light study comparing 3 times of day completed.'),
      makeWeek(3, 'feb_n', 'Colour, Editing & Restraint', 'Develop a cohesive editing touch without over-processing.',
        ['White balance & exposure fixes', 'Contrast curves', 'Subtle colour grading', 'Consistent series look'],
        [
          { title: 'Edit 6 photos cleanly focusing on light and colour harmony', kind: 'exercise', mins: 45 },
          { title: 'Study 2 photojournalists for pacing and restraint', kind: 'reading', mins: 30 },
        ],
        [],
        'Create a subtle consistent edit preset for your essay.',
        '6 cohesive edited images ready for sequencing.'),
      makeWeek(4, 'feb_n', 'Photo Essay Sequencing', 'Tell a clear story across 10 photographs.',
        ['Opening establishing shot', 'Pacing & detail close-ups', 'Closing frame', 'Caption writing'],
        [
          { title: 'Curate and sequence your 10-frame photo essay', kind: 'project', mins: 60 },
          { title: 'Write 1-line captions and monthly reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Assemble all 10 images in order and share with one trusted friend for feedback.',
        '10-frame essay completed and linked in portfolio evidence.'),
    ],
  },

  // ===================== MARCH =====================
  {
    month: 3,
    trackKind: 'academic',
    title: 'System Design',
    category: 'System Design & Backend Engineering',
    learningObjective: 'Reason clearly about scalability, latency, caching, queues, reliability, and tradeoffs in distributed software.',
    difficulty: 'advanced',
    weeklyTargetHours: 3.5,
    finalProjectTitle: 'Complete System Design RFC (URL Shortener / Notification Engine)',
    finalProjectDescription: 'Write a 2-page technical RFC covering requirements, traffic estimation, API contract, schema, caching, bottlenecks, and failure handling.',
    finalAssessmentPrompt: 'Identify the single weakest bottleneck in your design and explain how you would evolve it at 10x traffic.',
    reflectionQuestions: [
      'Which tradeoff (consistency vs latency, simplicity vs scale) clicked clearest?',
      'Where did back-of-the-envelope estimates reshape my design?',
    ],
    completionCriteria: 'Finish 4 weekly architecture studies and write one complete reviewed RFC diagram.',
    resources: [
      { id: 'r_mar_a1', title: 'System Design Primer (GitHub)', url: 'https://github.com/donnemartin/system-design-primer', type: 'repo' },
    ],
    weeks: [
      makeWeek(1, 'mar_a', 'Requirements & Capacity Estimation', 'Frame problems systematically before drawing boxes.',
        ['Functional vs non-functional requirements', 'QPS, bandwidth & storage estimates', 'SLAs & SLOs'],
        [
          { title: 'Study estimation cheat sheet (powers of 10, latency numbers)', kind: 'reading', mins: 45 },
          { title: 'Estimate traffic & storage for a student notes app', kind: 'exercise', mins: 45 },
        ],
        [{ title: 'System Design Primer', url: 'https://github.com/donnemartin/system-design-primer', type: 'repo' }],
        'Write requirements + estimates for a URL shortener in 25 minutes.',
        'Estimation sheet completed with clear assumptions.'),
      makeWeek(2, 'mar_a', 'Load Balancing, Caching & CDNs', 'Speed up reads and protect origin databases.',
        ['Horizontal vs vertical scaling', 'Cache-aside / write-through', 'Eviction & invalidation', 'CDN static delivery'],
        [
          { title: 'Map caching layers for a read-heavy feed', kind: 'lesson', mins: 50 },
          { title: 'Design cache invalidation rules to avoid stale critical data', kind: 'exercise', mins: 50 },
        ],
        [],
        'Diagram a load-balanced 2-tier architecture with Redis cache-aside.',
        'Caching strategy diagram completed.'),
      makeWeek(3, 'mar_a', 'Queues, Sharding & Reliability', 'Decouple slow work and design for partial failures.',
        ['Message queues & async workers', 'Idempotency & retries', 'Rate limiting algorithms', 'Replication & failover'],
        [
          { title: 'Compare token bucket vs sliding window rate limiting', kind: 'lesson', mins: 45 },
          { title: 'Design an idempotent notification retry queue', kind: 'exercise', mins: 60 },
        ],
        [],
        'Trace what happens if a worker crashes mid-job.',
        'Failure-mode table covering 4 failure scenarios.'),
      makeWeek(4, 'mar_a', 'Architecture RFC & Tradeoff Review', 'Write and present one complete system design.',
        ['End-to-end architecture diagram', 'Bottleneck critique', 'Operational monitoring metrics'],
        [
          { title: 'Write your full 2-page System Design RFC', kind: 'project', mins: 90 },
          { title: 'Practice a 10-minute verbal walkthrough & self-review', kind: 'assessment', mins: 30 },
        ],
        [],
        'Record bullet notes on why you rejected 2 alternative approaches.',
        'Completed RFC with diagram and bottleneck mitigation plan.'),
    ],
  },
  {
    month: 3,
    trackKind: 'non_academic',
    title: 'Public Speaking & Communication',
    category: 'Communication & Professional Skills',
    learningObjective: 'Speak with structure, warmth, and clarity in presentations, interviews, and spontaneous conversations.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'Recorded 5-Minute Signature Talk',
    finalProjectDescription: 'Deliver and review a structured 5-minute talk on a topic you care about with a hook, 3 clear points, and memorable close.',
    finalAssessmentPrompt: 'What improved most between Week 1 and Week 4 in pacing, filler words, and clarity?',
    reflectionQuestions: [
      'When do I speak fastest or rush pauses?',
      'Which storytelling structure felt most natural to me?',
    ],
    completionCriteria: 'Complete 4 weekly speaking drills and record/review one 5-minute talk.',
    resources: [
      { id: 'r_mar_n1', title: 'TED’s Secret to Great Public Speaking — Chris Anderson', url: 'https://www.ted.com/talks/chris_anderson_ted_s_secret_to_great_public_speaking', type: 'video' },
    ],
    weeks: [
      makeWeek(1, 'mar_n', 'Structure & Clarity', 'Replace rambling with crisp frameworks (PREP & story arcs).',
        ['Point-Reason-Example-Point', 'Opening hooks', 'Cutting filler words'],
        [
          { title: 'Watch Chris Anderson’s talk on one throughline idea', kind: 'lesson', mins: 20 },
          { title: 'Record a 90-second impromptu explanation and note filler words', kind: 'exercise', mins: 30 },
        ],
        [],
        'Rewrite one rambling answer using the PREP framework.',
        'Baseline 90-second recording reviewed honestly.'),
      makeWeek(2, 'mar_n', 'Voice, Pacing & Pauses', 'Use silence, vocal variety, and breath control effectively.',
        ['Intentional 2-second pauses', 'Diaphragmatic breathing', 'Slowing key takeaways'],
        [
          { title: 'Read 1 page aloud focusing on pauses and articulation', kind: 'exercise', mins: 25 },
          { title: 'Practice your opening hook 5 times with varied tone', kind: 'exercise', mins: 25 },
        ],
        [],
        'Deliver a 2-minute summary without saying “um” or “like” more than twice.',
        'Pacing drill completed and logged.'),
      makeWeek(3, 'mar_n', 'Storytelling & Audience Engagement', 'Make technical or abstract ideas relatable through concrete moments.',
        ['Show-don’t-tell examples', 'Eye contact & posture', 'Simplifying jargon'],
        [
          { title: 'Draft a 2-minute personal anecdote illustrating a lesson', kind: 'exercise', mins: 35 },
          { title: 'Practice explaining a complex topic to a non-technical listener', kind: 'exercise', mins: 30 },
        ],
        [],
        'Test your talk outline on a friend or mirror and tighten weak spots.',
        'Full 5-minute talk script/outline refined.'),
      makeWeek(4, 'mar_n', 'Signature Talk & Self-Critique', 'Deliver under realistic conditions and review calmly.',
        ['Rehearsal timing', 'Q&A composure', 'Self-review rubric'],
        [
          { title: 'Record your 5-minute Signature Talk in one continuous take', kind: 'project', mins: 45 },
          { title: 'Complete self-critique + monthly reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Note 3 strengths to keep and 1 concrete focus for next talk.',
        '5-minute talk recorded and reviewed.'),
    ],
  },

  // ===================== APRIL =====================
  {
    month: 4,
    trackKind: 'academic',
    title: 'Generative AI & AI Agents',
    category: 'AI, ML & Generative AI',
    learningObjective: 'Build reliable, grounded LLM applications with structured outputs, tool calling, RAG, evaluation, and safety guardrails.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3.5,
    finalProjectTitle: 'Tool-Using Study/Research Assistant Prototype',
    finalProjectDescription: 'Create a minimal agentic workflow with validated structured outputs, source retrieval, evaluation test cases, and prompt-injection guards.',
    finalAssessmentPrompt: 'Explain how you evaluated output accuracy and prevented hallucinated or unsafe tool calls.',
    reflectionQuestions: [
      'Where did prompt engineering alone fail compared to evaluation + tooling?',
      'Which failure mode surprised me most in LLM testing?',
    ],
    completionCriteria: 'Working RAG/tool prototype, 10+ automated or rubric eval cases, and documented safety checks.',
    resources: [
      { id: 'r_apr_a1', title: 'Google GenAI SDK & Interactions API Guide', url: 'https://ai.google.dev/gemini-api/docs', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'apr_a', 'Prompting & Structured Outputs', 'Design deterministic, schema-constrained LLM calls.',
        ['System instructions', 'Few-shot examples', 'JSON schema enforcement', 'Token/cost discipline'],
        [
          { title: 'Build a structured extractor returning validated JSON', kind: 'exercise', mins: 60 },
          { title: 'Compare prompt variations on 5 edge-case inputs', kind: 'assessment', mins: 45 },
        ],
        [],
        'Implement schema validation + fallback handling on an LLM call.',
        'Validated structured output pipeline tested on 5 cases.'),
      makeWeek(2, 'apr_a', 'RAG & Grounded Retrieval', 'Reduce hallucinations by retrieving trusted context before generation.',
        ['Chunking strategies', 'Embeddings & semantic search', 'Citation grounding', 'Handling missing context'],
        [
          { title: 'Build a tiny document Q&A pipeline with citations', kind: 'project', mins: 75 },
          { title: 'Test unanswerable questions to confirm clean refusal', kind: 'assessment', mins: 40 },
        ],
        [],
        'Add source attribution and “not found in context” handling.',
        'Grounded Q&A cites exact source snippets.'),
      makeWeek(3, 'apr_a', 'Tool Calling & Agent Loops', 'Design safe, bounded multi-step tool execution.',
        ['Function declarations', 'Retry/step limits', 'Human-in-the-loop approvals', 'Prompt injection basics'],
        [
          { title: 'Wire 2 read-only tools into a bounded agent loop', kind: 'project', mins: 75 },
          { title: 'Test adversarial prompt inputs against tool guards', kind: 'assessment', mins: 45 },
        ],
        [],
        'Enforce max step count and input validation on every tool argument.',
        'Agent safely invokes tools and rejects invalid/injected inputs.'),
      makeWeek(4, 'apr_a', 'Evaluation & Final Prototype', 'Measure reliability systematically instead of guessing.',
        ['Golden test datasets', 'Rubric scoring', 'Latency/cost tracking'],
        [
          { title: 'Create a 10-case eval suite for your assistant', kind: 'assessment', mins: 60 },
          { title: 'Polish prototype README & complete reflection', kind: 'project', mins: 60 },
        ],
        [],
        'Log pass rate and top 2 failure patterns from your eval run.',
        'Eval report and working prototype completed.'),
    ],
  },
  {
    month: 4,
    trackKind: 'non_academic',
    title: 'Cooking & Nutrition Fundamentals',
    category: 'Other',
    learningObjective: 'Cook balanced, affordable, flavourful meals confidently while understanding practical nutrition basics.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'Personal 5-Meal Go-To Recipe Deck',
    finalProjectDescription: 'Cook and document 5 reliable, balanced meals you can prepare in under 30 minutes with macros/ingredient swaps.',
    finalAssessmentPrompt: 'Which cooking technique or nutrition principle made everyday healthy eating easiest for you?',
    reflectionQuestions: [
      'Which flavour pairing do I now understand intuitively?',
      'How can I prep smarter during busy college weeks?',
    ],
    completionCriteria: 'Practice core knife/heat/seasoning skills and log 5 completed go-to recipes.',
    resources: [
      { id: 'r_apr_n1', title: 'Salt, Fat, Acid, Heat — Samin Nosrat', url: 'https://www.goodreads.com/book/show/30753841-salt-fat-acid-heat', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'apr_n', 'Kitchen Setup & Knife Basics', 'Work safely and calmly with basic prep techniques.',
        ['Food safety & hygiene', 'Basic knife grip & chopping', 'Mise en place prep'],
        [
          { title: 'Prep vegetables evenly for a quick stir-fry or dal tadka', kind: 'exercise', mins: 45 },
          { title: 'Organize pantry staples for fast weeknight cooking', kind: 'exercise', mins: 30 },
        ],
        [],
        'Cook one dish using full mise en place before turning on heat.',
        'First balanced meal cooked with safe prep workflow.'),
      makeWeek(2, 'apr_n', 'Flavour Balance: Salt, Fat, Acid, Heat', 'Rescue flat dishes by understanding core taste levers.',
        ['Seasoning in layers', 'Tempering spices (tadka)', 'Acid brightness (lemon/curd/vinegar)', 'Heat control'],
        [
          { title: 'Taste-test a simple dish before and after acid + seasoning', kind: 'exercise', mins: 40 },
          { title: 'Cook a protein-rich meal focusing on texture & heat', kind: 'exercise', mins: 45 },
        ],
        [],
        'Document how one adjustment transformed a dish’s taste.',
        'Flavour-balancing experiment notes logged.'),
      makeWeek(3, 'apr_n', 'Balanced Plates & Protein/Fibre Basics', 'Build satisfying meals without rigid dieting.',
        ['Protein, fibre, complex carbs, healthy fats', 'Budget vegetarian/student protein swaps', 'Smart snack pairings'],
        [
          { title: 'Design 3 balanced meals using accessible Indian ingredients', kind: 'exercise', mins: 35 },
          { title: 'Batch-prep one versatile base (e.g. chutney, soaked legumes)', kind: 'exercise', mins: 45 },
        ],
        [],
        'Estimate protein & fibre roughly for one full day using LifeOS Nutrition.',
        '3 balanced meal templates saved.'),
      makeWeek(4, 'apr_n', '5-Meal Go-To Recipe Deck', 'Consolidate confidence with quick, repeatable dishes.',
        ['30-minute meal flow', 'Grocery list efficiency', 'Zero-waste leftovers'],
        [
          { title: 'Cook your 5th go-to dish and write concise recipe cards', kind: 'project', mins: 60 },
          { title: 'Complete reflection & self-assessment', kind: 'reflection', mins: 20 },
        ],
        [],
        'Write down ingredient swaps for when you are short on time.',
        '5 documented go-to meals completed.'),
    ],
  },

  // ===================== MAY =====================
  {
    month: 5,
    trackKind: 'academic',
    title: 'Docker, CI/CD & DevOps',
    category: 'DevOps & Cloud',
    learningObjective: 'Containerize apps cleanly, automate builds/tests via CI pipelines, and understand reproducible deployments.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'Containerized App with Automated CI Pipeline',
    finalProjectDescription: 'Write a multi-stage Dockerfile, docker-compose local setup, and GitHub Actions pipeline running lint, tests, and container build.',
    finalAssessmentPrompt: 'Explain how multi-stage Docker builds shrink image size and improve security.',
    reflectionQuestions: [
      'Which “works on my machine” issue did containerization eliminate?',
      'What safeguard in CI gave me the most confidence?',
    ],
    completionCriteria: 'Working Dockerfile + compose + green GitHub Actions CI run.',
    resources: [
      { id: 'r_may_a1', title: 'Docker Official Get Started Guide', url: 'https://docs.docker.com/get-started/', type: 'doc' },
      { id: 'r_may_a2', title: 'GitHub Actions Quickstart', url: 'https://docs.github.com/en/actions/quickstart', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'may_a', 'Containers & Dockerfiles', 'Build reproducible, lean container images.',
        ['Images vs containers', 'Layer caching', 'Multi-stage builds', 'Non-root container user'],
        [
          { title: 'Containerize a Node/TS or Python app', kind: 'exercise', mins: 60 },
          { title: 'Convert to a multi-stage Dockerfile and compare image size', kind: 'exercise', mins: 45 },
        ],
        [],
        'Run your app locally via `docker run` using env vars (no baked secrets).',
        'Slim multi-stage image runs cleanly as non-root user.'),
      makeWeek(2, 'may_a', 'Docker Compose & Local Networks', 'Orchestrate app + database services locally.',
        ['Services, volumes, networks', 'Healthchecks & depends_on', '`.env` hygiene'],
        [
          { title: 'Create a compose file running app + Postgres', kind: 'project', mins: 65 },
          { title: 'Verify persistence across container restarts', kind: 'assessment', mins: 35 },
        ],
        [],
        'Spin up the full stack with a single command.',
        'Working `docker compose up` stack verified.'),
      makeWeek(3, 'may_a', 'CI Pipelines with GitHub Actions', 'Automate checks on every push and pull request.',
        ['Workflow YAML', 'Caching dependencies', 'Lint/typecheck/test gates', 'Secrets management'],
        [
          { title: 'Author a GitHub Actions workflow running typecheck & tests', kind: 'project', mins: 65 },
          { title: 'Trigger a failing check deliberately to confirm PR blocking', kind: 'assessment', mins: 30 },
        ],
        [],
        'Add Docker build verification step to CI.',
        'Green CI badge / workflow run completed.'),
      makeWeek(4, 'may_a', 'Release Strategy & Observability Basics', 'Prepare safely for real deployments and rollbacks.',
        ['Health endpoints', 'Structured logs', 'Zero-downtime basics & rollback plans'],
        [
          { title: 'Add `/health` check & document rollback runbook', kind: 'project', mins: 60 },
          { title: 'Complete final reflection & self-assessment', kind: 'reflection', mins: 25 },
        ],
        [],
        'Audit your Dockerfile and CI YAML for leaked env vars.',
        'Full CI/CD template repository documented.'),
    ],
  },
  {
    month: 5,
    trackKind: 'non_academic',
    title: 'Psychology & Human Behaviour',
    category: 'Other',
    learningObjective: 'Understand cognitive biases, habits, attention, motivation, and emotional regulation in everyday life.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'Personal Cognitive Biases & Habit Field Guide',
    finalProjectDescription: 'Observe real daily decisions for 4 weeks and write a practical field guide mapping 5 biases/triggers and healthier responses.',
    finalAssessmentPrompt: 'Which psychological insight changed how you react to stress or procrastination?',
    reflectionQuestions: [
      'When does perfectionism mask fear of starting?',
      'Which environmental cue helps me enter deep focus fastest?',
    ],
    completionCriteria: 'Complete 4 weekly observation exercises and finish your personal field guide.',
    resources: [
      { id: 'r_may_n1', title: 'Thinking, Fast and Slow — Daniel Kahneman', url: 'https://www.goodreads.com/book/show/11468377-thinking-fast-and-slow', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'may_n', 'Cognitive Biases & Decision Making', 'Spot System 1 shortcuts in daily choices.',
        ['Confirmation bias', 'Loss aversion', 'Planning fallacy', 'Sunk cost fallacy'],
        [
          { title: 'Read summary notes on 5 everyday cognitive biases', kind: 'reading', mins: 35 },
          { title: 'Spot and journal 2 real moments a bias influenced you', kind: 'reflection', mins: 25 },
        ],
        [],
        'Add a 20% buffer to one task estimate to counter planning fallacy.',
        '2 bias observations recorded with context.'),
      makeWeek(2, 'may_n', 'Habit Loops & Behaviour Change', 'Design environments that make helpful actions effortless.',
        ['Cue-craving-response-reward', 'Friction design', 'Minimum viable habits'],
        [
          { title: 'Audit one stubborn habit’s real cue and reward', kind: 'exercise', mins: 30 },
          { title: 'Redesign your study desk to lower focus friction', kind: 'exercise', mins: 30 },
        ],
        [],
        'Test one tiny cue change for 5 days.',
        'Habit friction redesign experiment logged.'),
      makeWeek(3, 'may_n', 'Motivation, Emotions & Self-Compassion', 'Move past willpower myths toward sustainable energy.',
        ['Intrinsic vs extrinsic motivation', 'Emotional labeling', 'Stress recovery cycles'],
        [
          { title: 'Practice naming emotions precisely during 3 moments this week', kind: 'reflection', mins: 25 },
          { title: 'Compare self-criticism vs calm troubleshooting after a setback', kind: 'reading', mins: 30 },
        ],
        [],
        'Notice what energizes vs drains you across 3 days.',
        'Emotional trigger log completed.'),
      makeWeek(4, 'may_n', 'Social Dynamics & Field Guide', 'Synthesize understanding of empathy, boundaries, and communication.',
        ['Fundamental attribution error', 'Active listening', 'Boundaries'],
        [
          { title: 'Compile your 5-bias & habit personal field guide', kind: 'project', mins: 50 },
          { title: 'Complete monthly reflection & self-assessment', kind: 'reflection', mins: 20 },
        ],
        [],
        'Apply active listening intentionally in one meaningful conversation.',
        'Personal psychology field guide saved.'),
    ],
  },

  // ===================== JUNE =====================
  {
    month: 6,
    trackKind: 'academic',
    title: 'Cloud Computing',
    category: 'DevOps & Cloud',
    learningObjective: 'Deploy, secure, budget, and monitor a full-stack application on modern cloud infrastructure (GCP/AWS).',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'Cloud Architecture & Live Deployment Blueprint',
    finalProjectDescription: 'Deploy a serverless/containerized service with least-privilege IAM, budget alerts, HTTPS, and basic uptime monitoring.',
    finalAssessmentPrompt: 'Explain how you enforced least-privilege IAM and kept cloud costs predictable.',
    reflectionQuestions: [
      'Which cloud pricing surprise did I learn to watch for?',
      'When would I choose managed serverless vs a VM?',
    ],
    completionCriteria: 'Cloud service deployed or sandboxed with IAM checklist, cost alert, and architecture diagram.',
    resources: [
      { id: 'r_jun_a1', title: 'Google Cloud Run Documentation', url: 'https://cloud.google.com/run/docs', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'jun_a', 'Cloud Building Blocks & Compute', 'Compare serverless containers, VMs, and static hosting.',
        ['IaaS vs PaaS vs Serverless', 'Regions & latency', 'Stateless services'],
        [
          { title: 'Map AWS vs GCP equivalents for compute, DB, storage, IAM', kind: 'exercise', mins: 45 },
          { title: 'Deploy a hello-world service or review Cloud Run walkthrough', kind: 'project', mins: 55 },
        ],
        [],
        'Document why serverless fits low-to-medium variable traffic.',
        'Compute comparison matrix completed.'),
      makeWeek(2, 'jun_a', 'IAM, Networking & Secrets', 'Protect cloud resources with least-privilege access.',
        ['Roles & service accounts', 'VPC/firewall basics', 'Secret Manager', 'Billing alerts'],
        [
          { title: 'Set up a strict billing budget alert rule', kind: 'exercise', mins: 30 },
          { title: 'Audit a sample IAM policy to remove wildcard `*` permissions', kind: 'assessment', mins: 50 },
        ],
        [],
        'Replace one env file secret with a managed secret reference.',
        'IAM least-privilege checklist verified.'),
      makeWeek(3, 'jun_a', 'Storage, Databases & Backups', 'Handle persistence, object storage, and recovery safely.',
        ['Object storage buckets & signed URLs', 'Managed Postgres backups', 'RPO/RTO concepts'],
        [
          { title: 'Design a public-read vs private-bucket access plan', kind: 'exercise', mins: 45 },
          { title: 'Verify backup & restore workflow steps', kind: 'reading', mins: 40 },
        ],
        [],
        'Write a 5-line disaster recovery checklist for a side project.',
        'Storage & backup architecture note completed.'),
      makeWeek(4, 'jun_a', 'Monitoring & Final Blueprint', 'Keep services observable and cost-efficient.',
        ['Uptime checks', 'Error alerting', 'Cost optimization checklist'],
        [
          { title: 'Finalize Cloud Architecture & Cost Blueprint', kind: 'project', mins: 70 },
          { title: 'Complete final assessment & reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Calculate estimated monthly cost at 1k vs 50k users.',
        'Cloud blueprint completed with monitoring plan.'),
    ],
  },
  {
    month: 6,
    trackKind: 'non_academic',
    title: 'First Aid & Emergency Preparedness',
    category: 'Other',
    learningObjective: 'Build calm, practical readiness for everyday injuries, emergencies, and personal safety situations using verified guidelines.',
    difficulty: 'foundational',
    weeklyTargetHours: 1.5,
    finalProjectTitle: 'Home/Hostel Emergency Kit & Quick-Action Card',
    finalProjectDescription: 'Assemble a practical basic first-aid kit and write a concise laminated/digital quick-action card with verified local emergency contacts.',
    finalAssessmentPrompt: 'List the exact first 3 calm steps when encountering an unconscious or bleeding person (knowing when to call emergency services first).',
    reflectionQuestions: [
      'Which emergency myth did I unlearn this month?',
      'Do my friends/roommates know where key emergency info lives?',
    ],
    completionCriteria: 'Study official Red Cross / St John guides, stock a starter kit, and save your emergency action card.',
    resources: [
      { id: 'r_jun_n1', title: 'Red Cross First Aid Reference Guides', url: 'https://www.redcross.org/take-a-class/first-aid/performing-first-aid', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'jun_n', 'Scene Safety & Calling for Help', 'Understand DRSABC triage and calm emergency communication.',
        ['Scene safety first', 'India emergency numbers (112, 108, 101, 100)', 'Giving clear location & details'],
        [
          { title: 'Review official DRSABC response sequence', kind: 'reading', mins: 25 },
          { title: 'Save emergency contacts on phone lock screen / ICE card', kind: 'exercise', mins: 20 },
        ],
        [],
        'Rehearse a 20-second emergency call script clearly.',
        'ICE contact list saved and verified.'),
      makeWeek(2, 'jun_n', 'Everyday Injuries: Cuts, Burns & Sprains', 'Correct response vs dangerous home remedies.',
        ['Minor bleeding & clean dressing', 'Cool running water for burns (no ice/toothpaste)', 'RICE care for sprains'],
        [
          { title: 'Study Red Cross burn and wound care steps', kind: 'reading', mins: 30 },
          { title: 'List 3 common myths to avoid for burns/nosebleeds', kind: 'assessment', mins: 20 },
        ],
        [],
        'Check expiry dates on any bandages or antiseptics you already own.',
        'Everyday injury quick-reference notes completed.'),
      makeWeek(3, 'jun_n', 'Choking, Fainting & Heat/Hydration Emergencies', 'Recognize warning signs early and escalate to professionals.',
        ['Heat exhaustion vs heatstroke', 'Recovery position overview', 'When to seek urgent medical care'],
        [
          { title: 'Watch certified demonstration of choking & recovery position', kind: 'lesson', mins: 35 },
          { title: 'Document warning signs requiring immediate ambulance/ER', kind: 'exercise', mins: 20 },
        ],
        [],
        'Note the nearest 24/7 hospital & pharmacy from college/home.',
        'Nearest emergency facility map & info saved.'),
      makeWeek(4, 'jun_n', 'First-Aid Kit & Preparedness Plan', 'Turn knowledge into practical readiness.',
        ['Hostel/travel kit essentials', 'Power/water outage backup', 'Document copies'],
        [
          { title: 'Assemble or list your compact First-Aid Kit & action card', kind: 'project', mins: 45 },
          { title: 'Complete reflection & self-assessment', kind: 'reflection', mins: 15 },
        ],
        [],
        'Consider signing up for an in-person certified CPR/First Aid workshop.',
        'Quick-action card and kit checklist finished.'),
    ],
  },

  // ===================== JULY =====================
  {
    month: 7,
    trackKind: 'academic',
    title: 'Cybersecurity & Secure Development',
    category: 'Cybersecurity',
    learningObjective: 'Identify, prevent, and test for OWASP Top 10 web vulnerabilities, auth flaws, and AI prompt-injection risks.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'Security Audit & Threat Model of One Personal Project',
    finalProjectDescription: 'Threat-model one of your real projects, run a checklist against OWASP Top 10, fix real findings, and write a concise security summary.',
    finalAssessmentPrompt: 'Explain the highest-impact vulnerability you learned to recognize and how to prevent it by design.',
    reflectionQuestions: [
      'Which subtle security assumption had I taken for granted?',
      'How will I bake threat modeling into project kickoffs?',
    ],
    completionCriteria: 'Complete OWASP & threat-modeling labs and deliver one audited project checklist.',
    resources: [
      { id: 'r_jul_a1', title: 'OWASP Top 10 Official Guide', url: 'https://owasp.org/www-project-top-ten/', type: 'doc' },
      { id: 'r_jul_a2', title: 'PortSwigger Web Security Academy', url: 'https://portswigger.net/web-security', type: 'course' },
    ],
    weeks: [
      makeWeek(1, 'jul_a', 'OWASP Top 10 & Broken Access Control', 'Prevent unauthorized data reads/writes across users.',
        ['IDOR & ownership checks', 'Injection prevention', 'Security misconfigurations'],
        [
          { title: 'Complete 2 introductory PortSwigger access-control labs', kind: 'exercise', mins: 60 },
          { title: 'Read OWASP A01 Broken Access Control summary', kind: 'reading', mins: 35 },
        ],
        [],
        'Audit 5 API routes in a personal project for user-scope enforcement.',
        'Access control audit notes completed.'),
      makeWeek(2, 'jul_a', 'XSS, CSRF, SSRF & Input Validation', 'Handle untrusted data, HTML, and external URLs safely.',
        ['Stored/reflected XSS', 'CSRF defenses & cookie flags', 'URL allowlists & SSRF blocks'],
        [
          { title: 'Practice safe rendering & CSP basics', kind: 'lesson', mins: 45 },
          { title: 'Write a strict HTTP/host validator function for user URLs', kind: 'exercise', mins: 50 },
        ],
        [],
        'Test malicious strings (`<script>`, `javascript:`, `127.0.0.1`) against your validator.',
        'Input & URL validation test cases passing.'),
      makeWeek(3, 'jul_a', 'Secrets, Crypto & AI Security', 'Protect credentials and guard LLM apps against prompt injection.',
        ['Password hashing (scrypt/argon2)', 'Secret scanning', 'Prompt injection & indirect data poisoning'],
        [
          { title: 'Review OWASP Top 10 for LLM Applications', kind: 'reading', mins: 45 },
          { title: 'Write a short prompt-injection defense checklist', kind: 'exercise', mins: 45 },
        ],
        [],
        'Scan your Git repos for accidentally committed secrets.',
        'AI & secrets defense checklist completed.'),
      makeWeek(4, 'jul_a', 'Project Threat Model & Remediation', 'Apply everything practically to real code.',
        ['STRIDE lightweight threat model', 'Dependency audit', 'Fix verification'],
        [
          { title: 'Produce a 1-page Threat Model & fix report for your app', kind: 'project', mins: 75 },
          { title: 'Complete final assessment & reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Re-test every remediated endpoint or validator.',
        'Security audit report saved as evidence.'),
    ],
  },
  {
    month: 7,
    trackKind: 'non_academic',
    title: 'Astronomy & Space Science',
    category: 'Other',
    learningObjective: 'Explore the night sky, scale of the cosmos, stellar lifecycles, and real space missions with scientific wonder.',
    difficulty: 'foundational',
    weeklyTargetHours: 1.5,
    finalProjectTitle: 'Personal Sky Log & Space Mission Brief',
    finalProjectDescription: 'Observe the night sky on 4 occasions (moon phases, planets, constellations) and write a 1-page brief on one real space mission (e.g. Chandrayaan/JWST).',
    finalAssessmentPrompt: 'Explain how spectroscopy or orbital mechanics lets scientists understand objects light-years away.',
    reflectionQuestions: [
      'How did learning cosmic scale shift my everyday perspective?',
      'Which constellation or planet can I now find reliably without an app?',
    ],
    completionCriteria: '4 sky observation logs + 1 space mission study completed.',
    resources: [
      { id: 'r_jul_n1', title: 'Stellarium Web Planetarium', url: 'https://stellarium-web.org/', type: 'doc' },
      { id: 'r_jul_n2', title: 'NASA Eyes on the Solar System', url: 'https://eyes.nasa.gov/', type: 'video' },
    ],
    weeks: [
      makeWeek(1, 'jul_n', 'Orientation & Moon Phases', 'Read the night sky and track the Moon’s orbit.',
        ['Cardinal directions & altitude', 'Lunar phases & eclipses', 'Light pollution'],
        [
          { title: 'Explore tonight’s sky using Stellarium Web', kind: 'exercise', mins: 30 },
          { title: 'Log Moon phase, visibility, and 2 bright stars', kind: 'exercise', mins: 20 },
        ],
        [],
        'Sketch or note the Moon’s position at the same hour twice this week.',
        'First sky observation entry recorded.'),
      makeWeek(2, 'jul_n', 'Solar System & Planetary Motion', 'Understand orbits, gravity, and rocky vs gas worlds.',
        ['Inner vs outer planets', 'Orbital mechanics intuition', 'ISRO/NASA planetary probes'],
        [
          { title: 'Watch a concise explainer on Kepler’s laws & Lagrange points', kind: 'lesson', mins: 35 },
          { title: 'Identify one visible planet in the sky or Stellarium', kind: 'exercise', mins: 20 },
        ],
        [],
        'Compare Earth’s day/year with Mars and Jupiter.',
        'Planetary notebook page completed.'),
      makeWeek(3, 'jul_n', 'Stars, Galaxies & Deep Time', 'Explore how stars form, shine, fuse elements, and die.',
        ['Star lifecycle', 'Black holes & neutron stars', 'Light-year scale', 'Exoplanets'],
        [
          { title: 'Watch a documentary episode on stellar evolution or JWST', kind: 'lesson', mins: 45 },
          { title: 'Reflect on cosmic scale and distance analogies', kind: 'reflection', mins: 20 },
        ],
        [],
        'Read one recent JWST or ISRO mission update.',
        'Deep-space learning note logged.'),
      makeWeek(4, 'jul_n', 'Space Mission Brief & Observation Wrap', 'Connect science to real engineering missions.',
        ['Mission goals', 'Payload instruments', 'Scientific discoveries'],
        [
          { title: 'Write a 1-page brief on Chandrayaan-3, Aditya-L1, or JWST', kind: 'project', mins: 45 },
          { title: 'Complete final sky log & reflection', kind: 'reflection', mins: 20 },
        ],
        [],
        'Share one fascinating space fact with someone curious.',
        'Sky log + mission brief completed.'),
    ],
  },

  // ===================== AUGUST =====================
  {
    month: 8,
    trackKind: 'academic',
    title: 'DSA & Competitive Problem Solving',
    category: 'Data Structures & Algorithms',
    learningObjective: 'Recognize core algorithmic patterns, analyze complexity crisply, and build calm interview problem-solving stamina.',
    difficulty: 'intermediate',
    weeklyTargetHours: 4,
    finalProjectTitle: 'Curated 40-Problem Pattern Playbook',
    finalProjectDescription: 'Solve and summarize 30–40 carefully chosen problems across core patterns with time/space complexity and revisit tags.',
    finalAssessmentPrompt: 'Which 2 patterns can you now recognize within 3 minutes of reading a new problem statement?',
    reflectionQuestions: [
      'When did drawing an example unlock a problem faster than coding?',
      'Which topic still needs gentle spaced revision?',
    ],
    completionCriteria: 'Consistent problem-solving log + personal pattern cheat sheet completed.',
    resources: [
      { id: 'r_aug_a1', title: 'NeetCode 150 Roadmap', url: 'https://neetcode.io/roadmap', type: 'course' },
    ],
    weeks: [
      makeWeek(1, 'aug_a', 'Arrays, Hashing, Two Pointers & Sliding Window', 'Master linear-time scans and frequency maps.',
        ['Prefix sums', 'Hash maps/sets', 'Two pointers', 'Variable sliding windows'],
        [
          { title: 'Solve 8 targeted array/window problems (log in Career → DSA)', kind: 'exercise', mins: 120 },
          { title: 'Summarize trigger phrases for sliding window vs prefix sum', kind: 'exercise', mins: 30 },
        ],
        [],
        'Re-solve 2 previously missed problems without peeking.',
        '8 problems logged + pattern notes written.'),
      makeWeek(2, 'aug_a', 'Stacks, Binary Search & Linked Lists', 'Sharpen pointer invariants and search-on-answer.',
        ['Monotonic stack', 'Binary search boundaries', 'Fast/slow pointers'],
        [
          { title: 'Solve 8 problems across stacks, binary search, linked lists', kind: 'exercise', mins: 120 },
          { title: 'Write a bug-free binary search template with invariants', kind: 'exercise', mins: 30 },
        ],
        [],
        'Dry-run one binary search problem on paper covering odd/even lengths.',
        '16 cumulative problems logged.'),
      makeWeek(3, 'aug_a', 'Trees, Graphs & Traversals', 'Build fluent recursion, BFS, DFS, and shortest-path thinking.',
        ['DFS/BFS on trees', 'Topo sort', 'Cycle detection', 'Dijkstra intuition'],
        [
          { title: 'Solve 8 tree & graph problems', kind: 'exercise', mins: 130 },
          { title: 'Compare iterative vs recursive traversal tradeoffs', kind: 'reading', mins: 30 },
        ],
        [],
        'Explain BFS shortest-path guarantees in 3 crisp sentences.',
        '24 cumulative problems logged.'),
      makeWeek(4, 'aug_a', 'Dynamic Programming & Timed Review', 'Demystify state definitions, memoization, and tabulation.',
        ['1D/2D DP states', 'Recurrence derivation', 'Timed mock problem'],
        [
          { title: 'Solve 6 foundational DP problems (memo → tabulation)', kind: 'exercise', mins: 110 },
          { title: 'Complete one 45-min timed mock + pattern playbook', kind: 'project', mins: 70 },
        ],
        [],
        'Finalize your personal pattern playbook for interviews.',
        '30+ problems logged & playbook saved.'),
    ],
  },
  {
    month: 8,
    trackKind: 'non_academic',
    title: 'Creative Writing & Poetry',
    category: 'Creative Skills',
    learningObjective: 'Sharpen observation, voice, imagery, and emotional honesty through short prose and poetry.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'Mini Chapbook: 4 Poems + 2 Short Vignettes',
    finalProjectDescription: 'Collect, revise, and format a small personal collection of 4 poems and 2 vivid 300-word vignettes.',
    finalAssessmentPrompt: 'What line or image surprised you most when you stopped trying to sound impressive?',
    reflectionQuestions: [
      'What recurring themes show up naturally in my drafts?',
      'Which editing cut made a piece stronger?',
    ],
    completionCriteria: 'Draft weekly pieces, practice deliberate revision, and compile your mini chapbook.',
    resources: [
      { id: 'r_aug_n1', title: 'On Writing — Stephen King', url: 'https://www.goodreads.com/book/show/10569.On_Writing', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'aug_n', 'Sensory Detail & Observation', 'Anchor writing in concrete images rather than clichés.',
        ['Show vs tell', 'Specific nouns & active verbs', 'Freewriting without self-editing'],
        [
          { title: 'Write a 250-word vignette capturing one ordinary morning scene', kind: 'exercise', mins: 35 },
          { title: 'Replace 5 vague adjectives with concrete sensory images', kind: 'exercise', mins: 20 },
        ],
        [],
        'Carry a tiny phone note capturing overheard lines or textures.',
        '1 vignette drafted and revised.'),
      makeWeek(2, 'aug_n', 'Poetry: Rhythm, Sound & Line Breaks', 'Play with cadence, silence, metaphor, and musicality.',
        ['Free verse vs metered forms', 'Enjambment', 'Fresh metaphors', 'Sound devices'],
        [
          { title: 'Read 5 short contemporary poems aloud', kind: 'reading', mins: 25 },
          { title: 'Draft 2 poems playing intentionally with line breaks', kind: 'exercise', mins: 40 },
        ],
        [],
        'Read your draft aloud and circle where your breath naturally pauses.',
        '2 original poem drafts completed.'),
      makeWeek(3, 'aug_n', 'Voice, Tension & Character Moments', 'Create small stories with quiet turning points.',
        ['Subtext in dialogue', 'Emotional shifts', 'Starting late, ending early'],
        [
          { title: 'Write a 300-word story built around one unspoken feeling', kind: 'exercise', mins: 45 },
          { title: 'Draft 2 more short poems (haiku, couplets, or free verse)', kind: 'exercise', mins: 30 },
        ],
        [],
        'Cut the first 2 lines of a draft to test a stronger opening.',
        'Full set of drafts ready for revision.'),
      makeWeek(4, 'aug_n', 'Revision & Mini Chapbook', 'Turn raw drafts into polished keepsakes.',
        ['Pruning excess words', 'Sequencing tone', 'Titles that add meaning'],
        [
          { title: 'Revise & compile 4 poems + 2 vignettes into a chapbook doc', kind: 'project', mins: 60 },
          { title: 'Write monthly creative reflection', kind: 'reflection', mins: 20 },
        ],
        [],
        'Read your finished piece aloud one final time.',
        'Mini chapbook finished and saved.'),
    ],
  },

  // ===================== SEPTEMBER =====================
  {
    month: 9,
    trackKind: 'academic',
    title: 'UI/UX & Design Systems',
    category: 'UI/UX & Design',
    learningObjective: 'Design clear, accessible, cohesive interfaces backed by reusable tokens, spacing scales, and Figma components.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'Mini Design System + 3 Polished App Screens in Figma',
    finalProjectDescription: 'Create a Figma library with colour/type/spacing tokens, buttons/inputs/cards, and 3 responsive high-craft screens.',
    finalAssessmentPrompt: 'Explain how your typography hierarchy and spacing scale improved scannability and contrast.',
    reflectionQuestions: [
      'Which UI clutter habit did I let go of?',
      'How do design tokens bridge Figma and Tailwind/CSS cleanly?',
    ],
    completionCriteria: 'Tokenized Figma component library + 3 screens passing WCAG contrast checks.',
    resources: [
      { id: 'r_sep_a1', title: 'Figma Learn — Design Systems & Auto Layout', url: 'https://help.figma.com/hc/en-us/categories/360002042553-Design-systems', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'sep_a', 'UX Flows, Hierarchy & Accessibility', 'Start from user tasks, not pixels.',
        ['Visual hierarchy', 'F-pattern / scannability', 'WCAG AA contrast', 'Empty/loading/error states'],
        [
          { title: 'Critique 2 real apps for spacing, clarity, and friction', kind: 'assessment', mins: 45 },
          { title: 'Sketch low-fi wireframes for a 3-screen workflow', kind: 'exercise', mins: 50 },
        ],
        [],
        'Test contrast ratios on your palette in light and dark modes.',
        'Wireframes + UX critique notes completed.'),
      makeWeek(2, 'sep_a', 'Typography, Colour & Spacing Tokens', 'Establish calm, repeatable visual rhythm.',
        ['Type scales & tabular nums', 'Semantic surface/border tokens', '4px/8px spacing rhythm'],
        [
          { title: 'Define semantic tokens in Figma Variables', kind: 'project', mins: 60 },
          { title: 'Build a clean type specimen page', kind: 'exercise', mins: 40 },
        ],
        [],
        'Verify your palette uses 1 restrained accent and crisp neutral surfaces.',
        'Token variables page finished.'),
      makeWeek(3, 'sep_a', 'Components, Auto Layout & States', 'Design flexible components that mirror real code.',
        ['Auto Layout', 'Variants (hover/focus/disabled/error)', 'Responsive constraints'],
        [
          { title: 'Create reusable Button, Input, Card, and Modal components', kind: 'project', mins: 75 },
          { title: 'Check mobile (390px) & desktop (1440px) resizing', kind: 'assessment', mins: 30 },
        ],
        [],
        'Add proper focus rings and error labels to form inputs.',
        'Core component library ready.'),
      makeWeek(4, 'sep_a', 'High-Fidelity Screens & Handoff', 'Bring everything together into a portfolio showcase.',
        ['Micro-copy clarity', 'Developer handoff notes', 'Case study framing'],
        [
          { title: 'Design 3 polished responsive screens using your system', kind: 'project', mins: 80 },
          { title: 'Write brief case study + monthly reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Map Figma tokens 1:1 to CSS custom properties.',
        'Figma mini design system link saved as evidence.'),
    ],
  },
  {
    month: 9,
    trackKind: 'non_academic',
    title: 'Interior Design & Space Styling',
    category: 'Creative Skills',
    learningObjective: 'Shape calm, functional, light-filled living and study spaces using layout, texture, colour, and smart budget styling.',
    difficulty: 'foundational',
    weeklyTargetHours: 1.5,
    finalProjectTitle: 'Room / Study Corner Redesign Moodboard & Layout',
    finalProjectDescription: 'Measure your room/desk zone, build a cohesive moodboard (colour, lighting, texture, storage), and execute one low-cost refresh.',
    finalAssessmentPrompt: 'What single layout or lighting change improved how calm and usable your space feels?',
    reflectionQuestions: [
      'What makes a room feel genuinely restful vs merely decorative?',
      'Which clutter hotspots keep returning and why?',
    ],
    completionCriteria: 'Functional zoning sketch, cohesive moodboard, and one real-world room improvement.',
    resources: [
      { id: 'r_sep_n1', title: 'Architectural Digest Design Principles Guides', url: 'https://www.architecturaldigest.com/', type: 'article' },
    ],
    weeks: [
      makeWeek(1, 'sep_n', 'Flow, Function & Zoning', 'Design around how you actually move, rest, and study.',
        ['Traffic pathways', 'Ergonomic desk sizing', 'Light source alignment', 'Visual decluttering'],
        [
          { title: 'Measure your room/study corner and sketch the current layout', kind: 'exercise', mins: 35 },
          { title: 'Identify 2 friction points (glare, cables, cramped storage)', kind: 'assessment', mins: 20 },
        ],
        [],
        'Clear and reorganize one desk or shelf surface intentionally.',
        'Measured sketch + friction audit completed.'),
      makeWeek(2, 'sep_n', 'Colour Palette & 60-30-10 Rule', 'Combine calm neutrals, secondary tones, and natural accents.',
        ['Warm vs cool undertones', '60-30-10 balance', 'Day vs night light shifts'],
        [
          { title: 'Create a 5-swatch palette tailored to your room’s light', kind: 'exercise', mins: 30 },
          { title: 'Collect 8 calm reference photos into a moodboard', kind: 'exercise', mins: 25 },
        ],
        [],
        'Test how fabric/paper colours look at noon vs lamp light.',
        'Cohesive room moodboard finished.'),
      makeWeek(3, 'sep_n', 'Layered Lighting & Textures', 'Replace harsh overhead glare with inviting layers.',
        ['Ambient, task & accent lighting', 'Warm bulb temperature (2700K–3000K)', 'Wood, linen, ceramic, plants'],
        [
          { title: 'Audit your lighting temperatures & task lamp placement', kind: 'exercise', mins: 25 },
          { title: 'Pair 3 contrasting tactile textures in one vignette', kind: 'exercise', mins: 25 },
        ],
        [],
        'Move or add one warm directional lamp near your reading/desk spot.',
        'Layered lighting plan noted.'),
      makeWeek(4, 'sep_n', 'Budget Refresh & Styling', 'Execute one thoughtful, high-impact upgrade without overspending.',
        ['Cable management', 'Art placement eye-level rule', 'Before/after comparison'],
        [
          { title: 'Execute one low-cost styling refresh & photograph before/after', kind: 'project', mins: 50 },
          { title: 'Complete monthly reflection & self-assessment', kind: 'reflection', mins: 15 },
        ],
        [],
        'Document what you reused instead of buying new.',
        'Before/after room refresh completed.'),
    ],
  },

  // ===================== OCTOBER =====================
  {
    month: 10,
    trackKind: 'academic',
    title: 'Open Source & Technical Collaboration',
    category: 'Software Development',
    learningObjective: 'Navigate unfamiliar codebases, write crisp PRs and issues, review thoughtfully, and make meaningful open-source contributions.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'At Least 1–2 Merged or Reviewed OSS Pull Requests',
    finalProjectDescription: 'Pick 1–2 welcoming repositories, read contributing guidelines, submit clean well-scoped PRs (code, tests, or docs), and respond professionally to review feedback.',
    finalAssessmentPrompt: 'What did reading a mature open-source repo teach you about code conventions and collaboration?',
    reflectionQuestions: [
      'How do great PR descriptions make reviewers’ lives easier?',
      'Which repo felt most welcoming and well-structured?',
    ],
    completionCriteria: 'Issue investigation + submitted PR(s) with clear description and linked URL.',
    resources: [
      { id: 'r_oct_a1', title: 'GitHub Open Source Guides', url: 'https://opensource.guide/how-to-contribute/', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'oct_a', 'Git Hygiene & Repository Scouting', 'Master rebasing, clean commits, and spotting healthy projects.',
        ['Fork/upstream workflow', 'Interactive rebase basics', 'Evaluating repo health', 'Good first issues'],
        [
          { title: 'Shortlist 3 active repos matching your stack', kind: 'exercise', mins: 45 },
          { title: 'Read CONTRIBUTING.md and set up one repo locally', kind: 'exercise', mins: 60 },
        ],
        [],
        'Practice clean conventional commit messages on a sandbox branch.',
        'Local dev environment running for target repo.'),
      makeWeek(2, 'oct_a', 'Reading Codebases & Writing Great Issues', 'Trace architecture quickly and communicate bugs clearly.',
        ['Minimal reproduction steps', 'Searching code effectively', 'Tracing call graphs'],
        [
          { title: 'Trace one feature end-to-end inside your target repo', kind: 'exercise', mins: 60 },
          { title: 'Draft or file one crisp, reproducible issue or docs fix', kind: 'exercise', mins: 45 },
        ],
        [],
        'Map 3 key folders and entry files in your notes.',
        'First issue or docs improvement opened.'),
      makeWeek(3, 'oct_a', 'Submitting Scoped Pull Requests', 'Deliver minimal, tested, convention-aligned PRs.',
        ['Minimal diffs', 'Writing regression tests', 'PR description template'],
        [
          { title: 'Implement fix/improvement and run full repo checks', kind: 'project', mins: 90 },
          { title: 'Submit PR with clear Before/After and verification notes', kind: 'project', mins: 30 },
        ],
        [],
        'Review your own diff line-by-line before requesting review.',
        'Pull request submitted cleanly.'),
      makeWeek(4, 'oct_a', 'Code Reviews & Community Etiquette', 'Give and receive feedback gracefully.',
        ['Constructive review tone', 'Handling requested changes', 'Maintaining momentum'],
        [
          { title: 'Respond to review feedback or review another beginner PR', kind: 'exercise', mins: 50 },
          { title: 'Log PR evidence & complete reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Write a short reflection on what you’ll contribute next quarter.',
        'OSS PR URL(s) documented in evidence.'),
    ],
  },
  {
    month: 10,
    trackKind: 'non_academic',
    title: 'Environmental Science & Sustainability',
    category: 'Other',
    learningObjective: 'Understand climate fundamentals, circular living, energy/water systems, and realistic high-leverage sustainability choices.',
    difficulty: 'foundational',
    weeklyTargetHours: 1.5,
    finalProjectTitle: 'Personal Sustainability Audit & Action Plan',
    finalProjectDescription: 'Assess your real energy, waste, water, and digital habits and pick 3 realistic, high-impact habits to sustain long term.',
    finalAssessmentPrompt: 'Distinguish between feel-good symbolic actions and genuinely high-leverage environmental habits.',
    reflectionQuestions: [
      'Which environmental statistic genuinely shifted my priorities?',
      'How can software engineers contribute practically to sustainability?',
    ],
    completionCriteria: '4 weekly topic notes + realistic personal sustainability action plan.',
    resources: [
      { id: 'r_oct_n1', title: 'IPCC Climate Summary for Students & Citizens', url: 'https://www.ipcc.ch/', type: 'doc' },
    ],
    weeks: [
      makeWeek(1, 'oct_n', 'Climate & Energy Systems', 'Build clear scientific literacy around carbon, grids, and warming.',
        ['Greenhouse effect', 'Grid renewables vs fossil fuels', 'India’s solar/EV transition'],
        [
          { title: 'Study a concise primer on carbon budgets & renewables', kind: 'reading', mins: 35 },
          { title: 'Inspect your personal electricity/commute footprint', kind: 'exercise', mins: 20 },
        ],
        [],
        'Summarize the difference between weather and climate in 3 lines.',
        'Energy literacy notes completed.'),
      makeWeek(2, 'oct_n', 'Waste, Plastics & Circular Design', 'Understand reduce-reuse-repair beyond wish-cycling.',
        ['Lifecycle thinking', 'E-waste in tech', 'Composting & segregation'],
        [
          { title: 'Audit your desk/room waste for 3 days', kind: 'exercise', mins: 25 },
          { title: 'Research proper local e-waste drop-off points', kind: 'exercise', mins: 20 },
        ],
        [],
        'Repair, donate, or repurpose one item instead of discarding it.',
        'Waste audit + e-waste location saved.'),
      makeWeek(3, 'oct_n', 'Water, Food Systems & Urban Nature', 'Explore freshwater stress, food waste, and biodiversity.',
        ['Virtual water in food', 'Seasonal local eating', 'Urban heat islands & trees'],
        [
          { title: 'Compare footprint differences across everyday food choices', kind: 'reading', mins: 30 },
          { title: 'Spend 20 mins observing local trees/birds without headphones', kind: 'reflection', mins: 20 },
        ],
        [],
        'Eliminate food waste intentionally for 1 full week.',
        'Food/water note completed.'),
      makeWeek(4, 'oct_n', 'High-Leverage Personal Plan', 'Focus on sustainable habits that stick without burnout.',
        ['Individual + systemic change', 'Green software intuition', 'Long-term tracking'],
        [
          { title: 'Write your 3-habit Personal Sustainability Plan', kind: 'project', mins: 40 },
          { title: 'Complete monthly reflection & self-assessment', kind: 'reflection', mins: 15 },
        ],
        [],
        'Commit to reviewing one habit at year-end.',
        'Sustainability plan saved.'),
    ],
  },

  // ===================== NOVEMBER =====================
  {
    month: 11,
    trackKind: 'academic',
    title: 'Freelancing & Entrepreneurship',
    category: 'Business & Freelancing',
    learningObjective: 'Package your technical skills into clear offers, scope projects cleanly, communicate with clients, and price fairly.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'Freelance Service Offer + Proposal & Contract Kit',
    finalProjectDescription: 'Build a sharp 1-page service portfolio, pricing tiers, discovery-call script, and clean project scope/proposal template.',
    finalAssessmentPrompt: 'Explain how scoping clearly prevents scope creep and protects both client trust and your college schedule.',
    reflectionQuestions: [
      'Which concrete problem can I solve reliably for real clients today?',
      'What boundary matters most when balancing clients with academics?',
    ],
    completionCriteria: 'Portfolio offer page, proposal template, pricing sheet, and 3 real outreach drafts or client leads.',
    resources: [
      { id: 'r_nov_a1', title: 'Y Combinator Startup Library', url: 'https://www.ycombinator.com/library', type: 'course' },
    ],
    weeks: [
      makeWeek(1, 'nov_a', 'Value Proposition & Positioning', 'Shift from “I know React” to “I solve X business problem”.',
        ['Outcome-based offers', 'Picking a focused niche', 'Proof through case studies'],
        [
          { title: 'Define 2 clear student-friendly service offers', kind: 'exercise', mins: 45 },
          { title: 'Write 1-paragraph case studies for 2 past projects', kind: 'exercise', mins: 50 },
        ],
        [],
        'Rewrite your bio/headline around client outcomes.',
        'Offer sheet drafted cleanly.'),
      makeWeek(2, 'nov_a', 'Pricing, Scoping & Proposals', 'Estimate realistically and write transparent agreements.',
        ['Hourly vs fixed project pricing', 'Milestones & deposit splits', 'Change-request clauses'],
        [
          { title: 'Create a reusable Proposal & Scope template (INR + USD)', kind: 'project', mins: 65 },
          { title: 'Practice estimating a mock website build with buffer', kind: 'exercise', mins: 40 },
        ],
        [],
        'Add clear out-of-scope boundaries to your template.',
        'Proposal & pricing kit completed.'),
      makeWeek(3, 'nov_a', 'Client Discovery & Communication', 'Run calm, confident conversations that build trust.',
        ['Discovery questions', 'Async weekly status updates', 'Saying no politely'],
        [
          { title: 'Write a 10-question client discovery script', kind: 'exercise', mins: 40 },
          { title: 'Draft 3 warm, tailored outreach messages (no spam)', kind: 'exercise', mins: 45 },
        ],
        [],
        'Practice giving a 2-minute concise project update.',
        'Discovery script + outreach drafts ready.'),
      makeWeek(4, 'nov_a', 'Invoicing, Taxes & Launch', 'Deliver professionally end-to-end.',
        ['Simple invoicing checklist', 'Basic freelance income tracking', 'Portfolio launch'],
        [
          { title: 'Assemble full Freelance Kit & link to Career → Freelancing', kind: 'project', mins: 60 },
          { title: 'Complete final assessment & reflection', kind: 'reflection', mins: 25 },
        ],
        [],
        'Track any freelance payments directly in LifeOS Money & Finance.',
        'Complete freelance kit saved.'),
    ],
  },
  {
    month: 11,
    trackKind: 'non_academic',
    title: 'Personal Styling & Fashion Fundamentals',
    category: 'Creative Skills',
    learningObjective: 'Build an effortless, authentic, versatile wardrobe rooted in fit, proportion, colour harmony, and fabric care.',
    difficulty: 'foundational',
    weeklyTargetHours: 1.5,
    finalProjectTitle: 'Curated Capsule Wardrobe & Go-To Outfit Matrix',
    finalProjectDescription: 'Audit your existing closet, document 10 effortless outfit combinations across college/events/casual days, and note only genuine gaps.',
    finalAssessmentPrompt: 'How did focusing on fit, silhouette, and neutrals change how easy getting dressed feels?',
    reflectionQuestions: [
      'Which 5 pieces do I wear repeatedly and why do they work?',
      'Which impulse buys taught me the clearest lesson?',
    ],
    completionCriteria: 'Closet audit + 10 outfit matrix + fabric care checklist completed.',
    resources: [
      { id: 'r_nov_n1', title: 'The Curated Closet — Anuschka Rees', url: 'https://www.goodreads.com/book/show/27208982-the-curated-closet', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'nov_n', 'Personal Style Words & Closet Audit', 'Define what feels like *you* before buying anything.',
        ['3 style adjectives', 'Current wear patterns', 'Fit check'],
        [
          { title: 'Pick 3 style words reflecting your real daily life', kind: 'reflection', mins: 20 },
          { title: 'Audit your closet into Love / Maybe / Retire piles', kind: 'exercise', mins: 45 },
        ],
        [],
        'List the 5 items you reach for most often.',
        'Closet audit completed without shopping.'),
      makeWeek(2, 'nov_n', 'Fit, Silhouette & Proportions', 'Master simple balancing rules (tailoring beats logos).',
        ['Rule of thirds in outfits', 'Shoulder/hem fit cues', 'Layering balance'],
        [
          { title: 'Try 3 proportion pairings using clothes you already own', kind: 'exercise', mins: 30 },
          { title: 'Note 1–2 items worth simple tailoring instead of replacing', kind: 'exercise', mins: 20 },
        ],
        [],
        'Save quick mirror notes on what silhouettes feel sharpest.',
        'Silhouette notes recorded.'),
      makeWeek(3, 'nov_n', 'Colour Harmony & Fabrics', 'Understand breathable fabrics and reliable pairings.',
        ['Cotton, linen, silk, wool vs synthetics', 'Neutral base + accent pops', 'Skin undertone observation'],
        [
          { title: 'Check fabric tags on your 5 favourite pieces', kind: 'exercise', mins: 20 },
          { title: 'Test 3 monochrome or tonal colour outfits', kind: 'exercise', mins: 25 },
        ],
        [],
        'Build a simple washing/steaming/care cheat sheet.',
        'Fabric & colour guide completed.'),
      makeWeek(4, 'nov_n', 'Capsule Outfit Matrix', 'Eliminate decision fatigue with effortless combinations.',
        ['College/workday formulas', 'Event/ethnic wear balance', 'Mindful wishlist'],
        [
          { title: 'Document 10 go-to outfits & mindful gap wishlist', kind: 'project', mins: 45 },
          { title: 'Complete monthly reflection & self-assessment', kind: 'reflection', mins: 15 },
        ],
        [],
        'Wait 14 days before buying any non-essential wishlist item.',
        '10-outfit capsule matrix saved.'),
    ],
  },

  // ===================== DECEMBER =====================
  {
    month: 12,
    trackKind: 'academic',
    title: 'Product Management & Product Building',
    category: 'Business & Freelancing',
    learningObjective: 'Turn ambiguous user pain points into focused MVPs with clear PRDs, metrics, prioritization, and launch loops.',
    difficulty: 'intermediate',
    weeklyTargetHours: 3,
    finalProjectTitle: 'Complete PRD & Prioritized MVP Roadmap',
    finalProjectDescription: 'Write a crisp Product Requirements Document (PRD) for a product idea, backed by user interviews, success metrics, and a scoped MVP cut.',
    finalAssessmentPrompt: 'Explain the hardest feature you cut from your MVP and why cutting it improved the launch.',
    reflectionQuestions: [
      'How differently do I look at features now compared to starting with code?',
      'Which metric genuinely proves user value vs vanity?',
    ],
    completionCriteria: 'User discovery notes + complete 2-page PRD + prioritized MVP roadmap.',
    resources: [
      { id: 'r_dec_a1', title: 'Inspired — Marty Cagan', url: 'https://www.goodreads.com/book/show/35249663-inspired', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'dec_a', 'Problem Discovery & User Interviews', 'Validate real problems before proposing solutions.',
        ['The Mom Test questioning', 'Pain point severity', 'Jobs-to-be-done framing'],
        [
          { title: 'Write 6 non-leading discovery interview questions', kind: 'exercise', mins: 35 },
          { title: 'Interview 3 peers about a genuine workflow frustration', kind: 'exercise', mins: 60 },
        ],
        [],
        'Synthesize top 3 recurring quotes and pain patterns.',
        '3 real user conversations summarized.'),
      makeWeek(2, 'dec_a', 'Prioritization & MVP Scoping', 'Ship the smallest valuable slice first.',
        ['RICE / Impact-Effort matrix', 'Scope trimming', 'Edge-case clarity'],
        [
          { title: 'Draft 15 possible features and cut down to 4 MVP essentials', kind: 'exercise', mins: 45 },
          { title: 'Write crisp user stories & acceptance criteria', kind: 'exercise', mins: 50 },
        ],
        [],
        'Explain in 2 lines why each deferred feature can wait for v2.',
        'Prioritized MVP scope list completed.'),
      makeWeek(3, 'dec_a', 'Metrics, Experiments & Launch', 'Define how you will know the product worked.',
        ['North Star vs guardrail metrics', 'Funnels & activation', 'Launch feedback loops'],
        [
          { title: 'Design a 4-metric measurement plan (no vanity metrics)', kind: 'exercise', mins: 45 },
          { title: 'Sketch a lightweight feedback collection flow', kind: 'exercise', mins: 35 },
        ],
        [],
        'Define what result would make you pivot vs double down.',
        'Metrics & launch checklist finished.'),
      makeWeek(4, 'dec_a', 'Final PRD & Year-End Showcase', 'Package product thinking cleanly for interviews and ventures.',
        ['PRD structure', 'Risks & mitigations', '2027 annual learning wrap-up'],
        [
          { title: 'Write your complete 2-page PRD & MVP roadmap', kind: 'project', mins: 75 },
          { title: 'Review all 12 academic tracks & reflect on 2027 growth', kind: 'reflection', mins: 35 },
        ],
        [],
        'Link your PRD inside LifeOS Career → Ventures if pursuing it.',
        'PRD completed and linked as evidence.'),
    ],
  },
  {
    month: 12,
    trackKind: 'non_academic',
    title: 'Philosophy & Critical Thinking',
    category: 'Other',
    learningObjective: 'Sharpen reasoning, spot logical fallacies, explore timeless ethical frameworks, and articulate your personal philosophy.',
    difficulty: 'foundational',
    weeklyTargetHours: 2,
    finalProjectTitle: 'Personal Philosophy & Year-End Essay (800–1000 words)',
    finalProjectDescription: 'Write a thoughtful, steel-manned essay reflecting on your core values, what constitutes a meaningful life, and how your thinking evolved in 2027.',
    finalAssessmentPrompt: 'Summarize an opposing viewpoint to one of your own beliefs so fairly that its proponent would agree with it.',
    reflectionQuestions: [
      'Which question matters more to me now than it did in January?',
      'Where did I change my mind this year because of better evidence?',
    ],
    completionCriteria: '4 weekly inquiry notes + completed steel-man exercise + personal essay.',
    resources: [
      { id: 'r_dec_n1', title: 'Stanford Encyclopedia of Philosophy', url: 'https://plato.stanford.edu/', type: 'doc' },
      { id: 'r_dec_n2', title: 'Meditations — Marcus Aurelius', url: 'https://www.goodreads.com/book/show/30659.Meditations', type: 'book' },
    ],
    weeks: [
      makeWeek(1, 'dec_n', 'Arguments & Logical Fallacies', 'Reason cleanly and spot weak arguments gently.',
        ['Premises vs conclusions', 'Strawman, ad hominem, false dilemma', 'Correlation vs causation'],
        [
          { title: 'Read a concise guide to 10 common logical fallacies', kind: 'reading', mins: 30 },
          { title: 'Analyze 2 real opinion articles for hidden assumptions', kind: 'exercise', mins: 35 },
        ],
        [],
        'Steel-man one opinion you initially disagreed with.',
        'Fallacy & steel-man exercise completed.'),
      makeWeek(2, 'dec_n', 'Ethics: Virtue, Duty & Consequences', 'Explore classic frameworks for difficult choices.',
        ['Virtue ethics', 'Deontology (Kant)', 'Utilitarianism', 'Everyday ethical dilemmas'],
        [
          { title: 'Apply all 3 frameworks to one modern AI/privacy dilemma', kind: 'exercise', mins: 40 },
          { title: 'Read 3 short passages on practical virtue ethics', kind: 'reading', mins: 25 },
        ],
        [],
        'Write which framework feels closest to your instincts and its blind spot.',
        'Ethical dilemma breakdown written.'),
      makeWeek(3, 'dec_n', 'Stoicism, Existentialism & Meaning', 'Compare perspectives on control, freedom, and purpose.',
        ['Dichotomy of control', 'Creating meaning', 'Balance between ambition & stillness'],
        [
          { title: 'Journal on what is genuinely inside vs outside your control today', kind: 'reflection', mins: 25 },
          { title: 'Compare one Stoic idea with an Indian philosophical perspective', kind: 'reading', mins: 35 },
        ],
        [],
        'Note one timeless idea worth revisiting every year.',
        'Comparative philosophy note completed.'),
      makeWeek(4, 'dec_n', 'Personal Philosophy Essay', 'Distill a full year of curiosity and growth into your own words.',
        ['Clear thesis', 'Personal honesty', 'Looking forward to 2028'],
        [
          { title: 'Write your 800–1000 word Personal Philosophy & 2027 Essay', kind: 'project', mins: 65 },
          { title: 'Complete year-end reflection across all 24 skills', kind: 'reflection', mins: 25 },
        ],
        [],
        'Archive your essay inside LifeOS Journal as well.',
        'Personal essay completed and saved.'),
    ],
  },
];

/**
 * Computes monthly track progress strictly from completed activities, weekly milestones, and final project.
 * Never returns arbitrary hardcoded percentages.
 */
export function computeMonthlyTrackProgress(
  weeks: MonthlyWeekPlan[],
  finalProjectCompleted: boolean,
): number {
  let total = 1; // Final project counts as 1 unit
  let done = finalProjectCompleted ? 1 : 0;

  for (const w of weeks) {
    total += 1; // Weekly milestone
    if (w.milestoneCompleted) done += 1;
    for (const a of w.activities) {
      total += 1;
      if (a.completed) done += 1;
    }
  }

  return total > 0 ? Math.round((done / total) * 100) : 0;
}

export function buildSeededWeeks(seed: MonthlyCurriculumSeed): MonthlyWeekPlan[] {
  return seed.weeks.map((w) => ({
    weekNumber: w.weekNumber,
    title: w.title,
    objective: w.objective,
    topics: [...w.topics],
    activities: w.activities.map((a) => ({
      id: a.id,
      title: a.title,
      kind: a.kind,
      estimatedMinutes: a.estimatedMinutes,
      completed: false,
    })),
    resources: w.resources.map((r) => ({ ...r })),
    practicalExercise: w.practicalExercise,
    milestone: w.milestone,
    milestoneCompleted: false,
  }));
}

export function buildSeededResources(seed: MonthlyCurriculumSeed): MonthlyTrackResource[] {
  return seed.resources.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    type: r.type,
    completed: false,
    notes: '',
  }));
}

export function computeLearningStreak(dates: string[], todayIso: string): number {
  const unique = new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (unique.size === 0) return 0;

  const shift = (iso: string, delta: number) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  };

  let cursor = todayIso;
  if (!unique.has(cursor)) {
    const yest = shift(todayIso, -1);
    if (!unique.has(yest)) return 0;
    cursor = yest;
  }
  let streak = 0;
  while (unique.has(cursor)) {
    streak += 1;
    cursor = shift(cursor, -1);
  }
  return streak;
}
