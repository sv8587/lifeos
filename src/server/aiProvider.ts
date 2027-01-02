import { GoogleGenAI } from '@google/genai';

export interface AiErrorShape {
  code: 'AI_UNAVAILABLE' | 'AI_KEY_INVALID' | 'AI_RATE_LIMIT' | 'AI_BAD_RESPONSE';
  message: string;
  status: number;
}

export class AiServiceError extends Error {
  code: AiErrorShape['code'];
  status: number;

  constructor(code: AiErrorShape['code'], message: string, status: number, cause?: unknown) {
    super(message, { cause });
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_MODEL = process.env['AI_MODEL'] || 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiServiceError(
      'AI_UNAVAILABLE',
      'AI assistant is not configured right now. You can keep using all planner, task, and tracking features manually.',
      503,
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function mapSdkError(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new AiServiceError(
      'AI_RATE_LIMIT',
      'AI service quota was reached. Please wait a moment and try again.',
      429,
      err,
    );
  }
  if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return new AiServiceError(
      'AI_KEY_INVALID',
      'AI credentials could not be verified. Please check your Gemini API key in Settings > Secrets.',
      503,
      err,
    );
  }
  return new AiServiceError(
    'AI_UNAVAILABLE',
    'The AI planning service is temporarily unavailable. All manual features remain available.',
    502,
    err,
  );
}

function parseJsonSafe<T>(raw: string | undefined): T {
  if (!raw || !raw.trim()) {
    throw new AiServiceError('AI_BAD_RESPONSE', 'AI returned an empty response. Please retry.', 502);
  }
  try {
    return JSON.parse(raw.trim()) as T;
  } catch (err) {
    const cleaned = raw
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '');
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      throw new AiServiceError(
        'AI_BAD_RESPONSE',
        'AI response could not be parsed cleanly. Please try again with a shorter request.',
        502,
        err,
      );
    }
  }
}

export interface PlannerContext {
  userName: string;
  currentDate: string;
  currentTime: string;
  timezone: string;
  wakeUpTime: string;
  bedTime: string;
  productiveHoursPerDay: number;
  preferredWorkStyle: string;
  personalCareHoursPerDay: number;
  personalityMode: string;
  existingEvents: Array<{ title: string; startTime: string; endTime: string; eventType: string }>;
  pendingTasks: Array<{ title: string; category: string; priority: string; deadline?: string | null; estimatedMinutes?: number | null }>;
  activeGoals: string[];
  dailyHabits: Array<{ title: string; normalVersion: string; minimumVersion: string; doneToday: boolean }>;
  nutrition?: {
    hasTargets: boolean;
    caloriesTarget?: number | null;
    proteinTargetG?: number | null;
    fibreTargetG?: number | null;
    waterTargetMl?: number | null;
    dietaryPreference?: string;
    allergies?: string[];
    consumedCalories: number;
    consumedProteinG: number;
    consumedFibreG: number;
    waterMl: number;
    loggedMealsToday: Array<{ mealType: string; source: string; calories: number; items: string[] }>;
    skippedMealsToday: Array<{ mealType: string; reason: string }>;
    activeMessMenuToday: Array<{ mealType: string; dishName: string; servingInfo: string }>;
  };
  crossModule?: {
    french?: {
      level: string;
      weeklyMinutes: number;
      duolingoConnected: boolean;
      weakTopics: string[];
      lastActivityDate: string | null;
    };
    priorityLanguages?: string[];
    practice?: {
      weeklyMinutes: number;
      recentSessions: Array<{ platform: string; title: string; topic: string; status: string; date: string }>;
      needsRevision: string[];
    };
    github?: {
      connected: boolean;
      lastSyncedAt: string | null;
      trackedRepos: Array<{
        name: string;
        fullName: string;
        openIssuesCount: number;
        openPrsCount: number;
        language: string;
        lastSyncedAt: string | null;
      }>;
      recentActivity: Array<{ repoName: string; eventType: string; title: string; occurredAt: string }>;
      openIssuesSample: Array<{ repoName: string; number: number; title: string }>;
    };
    care?: {
      todayLogs: Array<{ domain: string; slot: string; status: string }>;
      pendingSuggestions: string[];
    };
    dailyCheckIn?: {
      intention: string;
      mood: string;
      energyLevel: number | null;
    } | null;
    cycle?: {
      enabled: boolean;
      currentCycleDay: number | null;
      periodStatus: string;
      regularity: string;
      todayFlow: string | null;
      todaySymptoms: string[];
      todayEnergy: number | null;
      todayMood: string | null;
    } | null;
    finance?: {
      currency: string;
      monthlyReviewDay: number;
      monthExpenses: number;
      monthIncome: number;
      overallLimit: number;
    };
    reading?: {
      currentBook: string | null;
      currentPage: number;
      totalPages: number;
      dailyMinutesTarget: number;
    };
    growth?: {
      monthName: string;
      academicTrack: string | null;
      academicProgressPct: number;
      nonAcademicTrack: string | null;
      nonAcademicProgressPct: number;
    };
  };
}

export interface PlannedScheduleResult {
  reply: string;
  detectedMood: 'balanced' | 'overwhelmed' | 'avoiding';
  reasoning: string;
  proposedTasks: Array<{
    title: string;
    category: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
    estimatedMinutes: number;
    isEstimate: boolean;
    deadline: string;
    notes: string;
  }>;
  proposedSchedule: Array<{
    title: string;
    category: string;
    eventType: 'fixed' | 'flexible' | 'habit' | 'break' | 'sleep';
    date: string;
    startTime: string;
    endTime: string;
    reason: string;
  }>;
  proposedMeals?: Array<{
    date: string;
    mealType: 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';
    source: 'mess' | 'outside' | 'home';
    items: Array<{
      itemName: string;
      quantity: number;
      unit: string;
      caloriesKcal: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      fibreG: number;
      confidence: 'high' | 'medium' | 'low';
    }>;
  }>;
  proposedSkippedMeals?: Array<{
    date: string;
    mealType: 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';
    reason: 'busy' | 'not_hungry' | 'food_unavailable' | 'ate_earlier' | 'unwell' | 'other';
  }>;
  proposedPracticeSessions?: Array<{
    platform: string;
    problemTitle: string;
    topic: string;
    difficulty: string;
    status: 'solved' | 'attempted' | 'needs_revision' | 'completed';
    durationMinutes: number;
    date: string;
  }>;
  suggestedMinimumMode: boolean;
}

export const aiProvider = {
  async planDay(message: string, ctx: PlannerContext, history: Array<{ role: string; content: string }> = []): Promise<PlannedScheduleResult> {
    const client = getClient();
    const systemInstruction = `You are the adaptive personal productivity assistant inside LifeOS.
Core philosophy: Consistency over perfection. Progress over planning. Sustainable productivity over burnout.

USER CONTEXT:
- Name: ${ctx.userName}
- Local date/time: ${ctx.currentDate} ${ctx.currentTime} (${ctx.timezone})
- Target wake-up: ${ctx.wakeUpTime}, Target bedtime: ${ctx.bedTime}
- Daily productive capacity cap: ${ctx.productiveHoursPerDay} hours
- Work style preference: ${ctx.preferredWorkStyle} (if night_owl, favor evening deep work while strictly protecting bedtime ${ctx.bedTime})
- Daily personal care/hobbies/rest target: ${ctx.personalCareHoursPerDay} hours
- User AI tone setting: ${ctx.personalityMode}

ADAPTIVE PERSONALITY:
- If the user sounds overwhelmed, stressed, tired, or behind: set detectedMood="overwhelmed". Be empathetic, cut workload realistically, suggest minimum-version habits (e.g. 7-min yoga, 5-min skincare, 2-min haircare, 5-min journal), pick ONE small next action, avoid guilt.
- If the user sounds stuck procrastinating or repeatedly avoiding a task: set detectedMood="avoiding". Be direct and firm (never insulting), name the avoidance pattern honestly, shrink the first step to start immediately, challenge unrealistic plans.
- Otherwise: set detectedMood="balanced". Clear, grounded, realistic, encouraging without hype.

HARD PLANNING RULES:
1. NEVER schedule over existing fixed events (${JSON.stringify(ctx.existingEvents)}).
2. NEVER exceed ${ctx.productiveHoursPerDay} hours of focused work total.
3. Reserve meals, breaks, buffer time, and wind-down before ${ctx.bedTime}.
4. Do NOT fill every free minute.
5. Clearly mark duration estimates with isEstimate=true.
6. Only propose tasks/blocks for review — never say they are already saved.
7. Rotate long-term goals rather than stuffing every goal into one day.
8. Include a concise explanation in "reasoning" of why tasks were prioritized.

Existing pending tasks: ${JSON.stringify(ctx.pendingTasks.slice(0, 15))}
Active goals: ${JSON.stringify(ctx.activeGoals.slice(0, 10))}
Daily habits status: ${JSON.stringify(ctx.dailyHabits)}
Nutrition & Mess Menu context (use ONLY actual saved items; NEVER invent mess dishes; NEVER encourage skipping meals or crash restriction; always put meal/skip logs in proposedMeals/proposedSkippedMeals for user confirmation): ${JSON.stringify(ctx.nutrition ?? null)}
Cross-module context (French/Duolingo, Career/Practice, GitHub synced repos/activity, Skincare/Haircare/Yoga). STRICT RULES:
- Use ONLY real synced/stored data below. Flag stale/missing data honestly.
- NEVER invent Duolingo streaks, XP, lessons, or GitHub commits/issues/PRs.
- For language practice suggestions, respect crossModule.priorityLanguages when provided instead of scheduling all five languages equally.
- For natural-language coding practice logs (e.g., "Solved 2 LeetCode DP problems for 50 minutes"), extract them into proposedPracticeSessions for user confirmation before saving.
- For GitHub questions, summarize ONLY trackedRepos/recentActivity/openIssuesSample. NEVER claim you pushed commits, closed issues, or merged PRs.
- For skincare/haircare/yoga, never prescribe active medications; advise a dermatologist for persistent irritation.
- For optional user-authorized cycle/check-in context (only provided when user allowed it): if the user actually logged heavy flow, significant cramps/fatigue, or low energy (1-2/5), gently suggest lighter workloads, extra breaks, or minimum-version habits; if energy is good (4-5/5), keep their normal productive schedule; protect rest if desired. NEVER auto-cancel tasks or impose schedule changes (only propose for approval). NEVER diagnose PCOS, endometriosis, infertility, or any medical condition, and never cite cycle phase alone as a reason to prescribe exercises or restrict tasks.
- For Finance, Reading, and Two-Track Skills & Growth: respect college timetable and do not stack both learning tracks every day (suggest alternating days, e.g. Mon/Thu academic, Wed/Sat non-academic). Gently remind the user of their monthly budget review day only when relevant. Use ONLY real stored figures below.
Cross-module data: ${JSON.stringify(ctx.crossModule ?? null)}
Recent conversation: ${JSON.stringify(history.slice(-6))}`;

    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: systemInstruction,
        input: message,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              detectedMood: { type: 'string', enum: ['balanced', 'overwhelmed', 'avoiding'] },
              reasoning: { type: 'string' },
              suggestedMinimumMode: { type: 'boolean' },
              proposedTasks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: { type: 'string' },
                    priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                    estimatedMinutes: { type: 'integer' },
                    isEstimate: { type: 'boolean' },
                    deadline: { type: 'string' },
                    notes: { type: 'string' },
                  },
                  required: ['title', 'category', 'priority', 'estimatedMinutes', 'isEstimate'],
                },
              },
              proposedSchedule: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: { type: 'string' },
                    eventType: { type: 'string', enum: ['fixed', 'flexible', 'habit', 'break', 'sleep'] },
                    date: { type: 'string' },
                    startTime: { type: 'string' },
                    endTime: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['title', 'category', 'eventType', 'date', 'startTime', 'endTime'],
                },
              },
              proposedMeals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    date: { type: 'string' },
                    mealType: { type: 'string', enum: ['breakfast', 'lunch', 'evening_snacks', 'dinner'] },
                    source: { type: 'string', enum: ['mess', 'outside', 'home'] },
                    items: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          itemName: { type: 'string' },
                          quantity: { type: 'number' },
                          unit: { type: 'string' },
                          caloriesKcal: { type: 'number' },
                          proteinG: { type: 'number' },
                          carbsG: { type: 'number' },
                          fatG: { type: 'number' },
                          fibreG: { type: 'number' },
                          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                        },
                        required: ['itemName', 'quantity', 'unit', 'caloriesKcal', 'proteinG', 'carbsG', 'fatG', 'fibreG', 'confidence'],
                      },
                    },
                  },
                  required: ['date', 'mealType', 'source', 'items'],
                },
              },
              proposedSkippedMeals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    date: { type: 'string' },
                    mealType: { type: 'string', enum: ['breakfast', 'lunch', 'evening_snacks', 'dinner'] },
                    reason: { type: 'string', enum: ['busy', 'not_hungry', 'food_unavailable', 'ate_earlier', 'unwell', 'other'] },
                  },
                  required: ['date', 'mealType', 'reason'],
                },
              },
              proposedPracticeSessions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    platform: { type: 'string' },
                    problemTitle: { type: 'string' },
                    topic: { type: 'string' },
                    difficulty: { type: 'string' },
                    status: { type: 'string', enum: ['solved', 'attempted', 'needs_revision', 'completed'] },
                    durationMinutes: { type: 'integer' },
                    date: { type: 'string' },
                  },
                  required: ['platform', 'problemTitle', 'topic', 'status', 'durationMinutes', 'date'],
                },
              },
            },
            required: ['reply', 'detectedMood', 'reasoning', 'suggestedMinimumMode', 'proposedTasks', 'proposedSchedule'],
          },
        },
      });
      return parseJsonSafe<PlannedScheduleResult>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async extractTask(text: string, currentDate: string, categories: string[]) {
    const client = getClient();
    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: `Extract a single structured task from natural language. Today is ${currentDate}. Allowed categories: ${categories.join(', ')}. Mark isEstimate=true when estimating duration.`,
        input: text,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              category: { type: 'string' },
              priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
              deadline: { type: 'string' },
              estimatedMinutes: { type: 'integer' },
              isEstimate: { type: 'boolean' },
              tags: { type: 'array', items: { type: 'string' } },
              recurrenceLabel: { type: 'string', enum: ['none', 'daily', 'weekly', 'monthly'] },
            },
            required: ['title', 'category', 'priority', 'estimatedMinutes', 'isEstimate'],
          },
        },
      });
      return parseJsonSafe<{
        title: string;
        description?: string;
        category: string;
        priority: 'critical' | 'high' | 'medium' | 'low';
        deadline?: string;
        estimatedMinutes: number;
        isEstimate: boolean;
        tags?: string[];
        recurrenceLabel?: string;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async extractTimetable(params: { mimeType: string; base64Data?: string; rawText?: string; fileName: string }) {
    const client = getClient();
    const prompt = `Extract timetable or schedule entries from this uploaded document (${params.fileName}).
Return structured entries with subject/title, dayOfWeek (Monday..Sunday), startTime (HH:mm 24-hour), endTime (HH:mm 24-hour), location (if visible, else ""), recurringPattern ("weekly" or "one-time"), and confidence ("high", "medium", or "low").
Never invent classes that are not present in the source.`;

    const input: Array<Record<string, unknown>> = [];
    if (params.base64Data && (params.mimeType.startsWith('image/') || params.mimeType === 'application/pdf')) {
      input.push({
        type: params.mimeType === 'application/pdf' ? 'document' : 'image',
        mime_type: params.mimeType,
        data: params.base64Data,
      });
      input.push({ type: 'text', text: prompt });
    } else {
      input.push({
        type: 'text',
        text: `${prompt}\n\nDocument content:\n${(params.rawText ?? '').slice(0, 15000)}`,
      });
    }

    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        input: input as never,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    subject: { type: 'string' },
                    dayOfWeek: { type: 'string' },
                    startTime: { type: 'string' },
                    endTime: { type: 'string' },
                    location: { type: 'string' },
                    recurringPattern: { type: 'string' },
                    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                  },
                  required: ['subject', 'dayOfWeek', 'startTime', 'endTime', 'confidence'],
                },
              },
              notes: { type: 'string' },
            },
            required: ['entries', 'notes'],
          },
        },
      });
      return parseJsonSafe<{
        entries: Array<{
          subject: string;
          dayOfWeek: string;
          startTime: string;
          endTime: string;
          location?: string;
          recurringPattern?: string;
          confidence: 'high' | 'medium' | 'low';
        }>;
        notes: string;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async generateLanguagePractice(
    language: string,
    level: string,
    focusSkill: string,
    topic: string,
    weakTopics: string[] = [],
  ) {
    const client = getClient();
    const weakNote =
      weakTopics.length > 0
        ? `User's logged areas needing revision: ${weakTopics.join(', ')}. Prioritize practical revision on these where relevant.`
        : '';
    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: `Generate a concise, practical ${language} learning exercise for a ${level} learner focused on ${focusSkill}. ${weakNote} Adapt difficulty naturally to ${level}. NEVER invent Duolingo streaks, XP, or lessons completed. Always remind the user that AI-generated pronunciation guides and translations may have nuances worth double-checking with a native speaker or dictionary.`,
        input: `Topic: ${topic || 'everyday conversation'}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              explanation: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    term: { type: 'string' },
                    translation: { type: 'string' },
                    pronunciation: { type: 'string' },
                    exampleSentence: { type: 'string' },
                  },
                  required: ['term', 'translation', 'pronunciation'],
                },
              },
              quizQuestion: { type: 'string' },
              quizAnswer: { type: 'string' },
              accuracyNote: { type: 'string' },
            },
            required: ['title', 'explanation', 'items', 'quizQuestion', 'quizAnswer', 'accuracyNote'],
          },
        },
      });
      return parseJsonSafe<{
        title: string;
        explanation: string;
        items: Array<{ term: string; translation: string; pronunciation: string; exampleSentence?: string }>;
        quizQuestion: string;
        quizAnswer: string;
        accuracyNote: string;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async chatLanguageTutor(params: {
    language: string;
    level: string;
    mode: 'explain' | 'exercise' | 'correct' | 'quiz' | 'conversation' | 'pronunciation' | 'translation';
    userMessage: string;
    history: Array<{ role: string; content: string }>;
    weakTopics?: string[];
    tutorDefaultLanguage?: string;
  }) {
    const client = getClient();
    const explanationLang = params.tutorDefaultLanguage?.trim() || 'English';
    const weakNote =
      params.weakTopics && params.weakTopics.length > 0
        ? `Topics the learner has flagged for revision in ${params.language}: ${params.weakTopics.join(', ')}. Weave gentle practice on these when relevant.`
        : '';
    const modeDirectives: Record<typeof params.mode, string> = {
      explain: 'Explain the requested grammar or usage rule clearly with 2–4 concise examples and transliteration where helpful (especially for Tamil or Sanskrit script).',
      exercise: 'Provide a short, focused practice drill (3–5 prompts) matched to the learner level, followed by an answer key.',
      correct: 'Gently correct the learner sentence(s): show the corrected version, highlight each change clearly, and explain why.',
      quiz: 'Give a crisp 4-question mini-quiz covering level-appropriate vocabulary or grammar without revealing answers until asked (or in a clearly separated spoiler line at the end).',
      conversation: `Hold a realistic, friendly roleplay/dialogue turn in ${params.language} matched to ${params.level}, with a brief ${explanationLang} hint so the learner can reply naturally.`,
      pronunciation: 'Break down the sounds, syllable stress, retroflex/nasal/aspiration nuances, and provide phonetic approximations (noting AI pronunciation notes should be verified with audio/native speakers).',
      translation: `Translate accurately between ${explanationLang} and ${params.language}, showing both literal structure and natural phrasing.`,
    };
    const systemInstruction = `You are a calm, encouraging, dedicated ${params.language} tutor inside LifeOS.
STRICT ISOLATION: Teach ONLY ${params.language}. Do NOT mix in vocabulary, grammar, or examples from other languages unless the user explicitly asks to compare.
EXPLANATION LANGUAGE: Write explanations, instructions, and feedback in ${explanationLang} by default, while keeping target-language examples in ${params.language} (with clear script + transliteration for Tamil and Sanskrit).
LEARNER LEVEL: ${params.level}. Note: Tamil uses Levels 1–4 (Custom) and Sanskrit uses Levels 1–5 (Custom) — never label Tamil or Sanskrit as CEFR.
MODE (${params.mode}): ${modeDirectives[params.mode]}
${weakNote}
HONESTY: NEVER claim to access Duolingo accounts, fabricate XP/streaks/completed lessons, or promise native-speaker perfection. Keep responses structured, practical, and easy to scan (no excessive fluff).`;

    const historyText = params.history
      .slice(-8)
      .map((m) => `${m.role === 'assistant' ? 'Tutor' : 'Learner'}: ${m.content.slice(0, 800)}`)
      .join('\n\n');
    const promptInput = historyText
      ? `Previous ${params.language} conversation:\n${historyText}\n\nLearner's new message:\n${params.userMessage}`
      : params.userMessage;

    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: systemInstruction,
        input: promptInput,
        store: false,
      });
      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new AiServiceError('AI_BAD_RESPONSE', 'The tutor returned an empty reply. Please try again.', 502);
      }
      return { reply };
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async generateExamPlan(subjectName: string, examDate: string, syllabusText: string, today: string) {
    const client = getClient();
    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: `You are an academic revision planner. ONLY break down the exact syllabus topics provided by the user. Never invent marks, syllabus items, or attendance. Today is ${today}, exam date is ${examDate}.`,
        input: `Subject: ${subjectName}\nSyllabus provided:\n${syllabusText}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              topics: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    scheduledDate: { type: 'string' },
                    estimatedMinutes: { type: 'integer' },
                    approach: { type: 'string' },
                  },
                  required: ['title', 'scheduledDate', 'estimatedMinutes', 'approach'],
                },
              },
              strategyNote: { type: 'string' },
            },
            required: ['topics', 'strategyNote'],
          },
        },
      });
      return parseJsonSafe<{
        topics: Array<{ title: string; scheduledDate: string; estimatedMinutes: number; approach: string }>;
        strategyNote: string;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async summarizeJournal(entryText: string, mood: string) {
    const client = getClient();
    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: 'Provide a calm, private, 2-sentence reflection summary of this journal entry with one gentle, actionable insight. No hype or judgment.',
        input: `Mood: ${mood}\nEntry:\n${entryText}`,
        store: false,
      });
      return { summary: interaction.output_text?.trim() || '' };
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async dailyGreeting(ctx: { userName: string; timeOfDay: string; topTask?: string; habitsDone: number; habitsTotal: number }) {
    const client = getClient();
    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: 'Write one calm, grounded, realistic 1-sentence greeting (max 24 words) embodying "consistency over perfection". No exclamation hype or emojis.',
        input: `Name: ${ctx.userName}. Time: ${ctx.timeOfDay}. Habits done: ${ctx.habitsDone}/${ctx.habitsTotal}. Top task: ${ctx.topTask || 'none yet'}.`,
        store: false,
      });
      return { message: interaction.output_text?.trim() || '' };
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async extractMessMenu(params: { mimeType: string; base64Data?: string; rawText?: string; fileName: string }) {
    const client = getClient();
    const prompt = `Extract hostel/college mess menu entries from this uploaded document (${params.fileName}).
Return structured items with:
- weekday: integer 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday
- mealType: one of "breakfast", "lunch", "evening_snacks", "dinner"
- dishName: exact dish name shown
- servingInfo: serving/portion info if visible, else ""
- alternatives: array of alternative dishes shown for the same slot, else []
- confidence: "high", "medium", or "low"
NEVER invent dishes not present in the source document. If text is unclear, set confidence="low" and mention it in notes.`;

    const input: Array<Record<string, unknown>> = [];
    if (params.base64Data && (params.mimeType.startsWith('image/') || params.mimeType === 'application/pdf')) {
      input.push({
        type: params.mimeType === 'application/pdf' ? 'document' : 'image',
        mime_type: params.mimeType,
        data: params.base64Data,
      });
      input.push({ type: 'text', text: prompt });
    } else {
      input.push({
        type: 'text',
        text: `${prompt}\n\nUploaded menu text/CSV:\n${(params.rawText ?? '').slice(0, 20000)}`,
      });
    }

    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        input: input as never,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    weekday: { type: 'integer' },
                    mealType: { type: 'string', enum: ['breakfast', 'lunch', 'evening_snacks', 'dinner'] },
                    dishName: { type: 'string' },
                    servingInfo: { type: 'string' },
                    alternatives: { type: 'array', items: { type: 'string' } },
                    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                  },
                  required: ['weekday', 'mealType', 'dishName', 'confidence'],
                },
              },
              notes: { type: 'string' },
            },
            required: ['items', 'notes'],
          },
        },
      });
      return parseJsonSafe<{
        items: Array<{
          weekday: number;
          mealType: 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';
          dishName: string;
          servingInfo?: string;
          alternatives?: string[];
          confidence: 'high' | 'medium' | 'low';
        }>;
        notes: string;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async parseNaturalMeal(text: string, catalogHints: string[]) {
    const client = getClient();
    const systemInstruction = `Parse the user's natural-language meal description into realistic Indian food items with estimated portions and nutrition (always approximate AI estimates — never claim exact lab precision).
Reference serving hints from the app catalog: ${catalogHints.join('; ')}.
Always set sourceLabel="ai_estimate". Use practical units: piece, bowl, cup, plate, glass, tbsp, tsp, g, ml, serving.`;

    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: systemInstruction,
        input: text,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    itemName: { type: 'string' },
                    quantity: { type: 'number' },
                    unit: { type: 'string' },
                    gramsOrMl: { type: 'number' },
                    caloriesKcal: { type: 'number' },
                    proteinG: { type: 'number' },
                    carbsG: { type: 'number' },
                    fatG: { type: 'number' },
                    fibreG: { type: 'number' },
                    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                  },
                  required: ['itemName', 'quantity', 'unit', 'caloriesKcal', 'proteinG', 'carbsG', 'fatG', 'fibreG', 'confidence'],
                },
              },
              disclaimer: { type: 'string' },
            },
            required: ['items', 'disclaimer'],
          },
        },
      });
      return parseJsonSafe<{
        items: Array<{
          itemName: string;
          quantity: number;
          unit: string;
          gramsOrMl?: number;
          caloriesKcal: number;
          proteinG: number;
          carbsG: number;
          fatG: number;
          fibreG: number;
          confidence: 'high' | 'medium' | 'low';
        }>;
        disclaimer: string;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },

  async suggestPortionsFromMenu(params: {
    date: string;
    target: { caloriesKcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; fibreG: number | null };
    profile: { dietaryPreference: string; allergies: string[]; intolerances: string[]; restrictions: string[] } | null;
    todayDishes: Array<{ mealType: string; dishName: string; servingInfo: string; alternatives: string[] }>;
    consumedToday: { caloriesKcal: number; proteinG: number };
  }) {
    const client = getClient();
    const systemInstruction = `Create flexible, sustainable meal-wise portion suggestions for ${params.date}.
STRICT RULES:
- If todayDishes is non-empty, prioritize ONLY dishes actually present in todayDishes (do NOT invent mess dishes). You may note simple optional hostel staples like curd, roasted chana, or seasonal fruit only if marked as optional add-on.
- If todayDishes is empty, explicitly state in "note" that no mess menu is uploaded for today and offer flexible general balanced meal examples.
- Respect dietaryPreference, allergies, intolerances, and restrictions.
- NEVER encourage skipping meals, crash dieting, or compensating for outside food via excessive restriction.
- Mark all nutritional numbers as estimates.`;

    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: systemInstruction,
        input: JSON.stringify(params),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              note: { type: 'string' },
              meals: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    mealType: { type: 'string', enum: ['breakfast', 'lunch', 'evening_snacks', 'dinner'] },
                    items: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          itemName: { type: 'string' },
                          quantity: { type: 'number' },
                          unit: { type: 'string' },
                          caloriesKcal: { type: 'number' },
                          proteinG: { type: 'number' },
                          carbsG: { type: 'number' },
                          fatG: { type: 'number' },
                          fibreG: { type: 'number' },
                          note: { type: 'string' },
                        },
                        required: ['itemName', 'quantity', 'unit', 'caloriesKcal', 'proteinG', 'carbsG', 'fatG', 'fibreG'],
                      },
                    },
                  },
                  required: ['mealType', 'items'],
                },
              },
            },
            required: ['note', 'meals'],
          },
        },
      });
      return parseJsonSafe<{
        note: string;
        meals: Array<{
          mealType: 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner';
          items: Array<{
            itemName: string;
            quantity: number;
            unit: string;
            caloriesKcal: number;
            proteinG: number;
            carbsG: number;
            fatG: number;
            fibreG: number;
            note?: string;
          }>;
        }>;
      }>(interaction.output_text);
    } catch (err) {
      throw mapSdkError(err);
    }
  },
};
