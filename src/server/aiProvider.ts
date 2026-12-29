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

  async generateLanguagePractice(language: string, level: string, focusSkill: string, topic: string) {
    const client = getClient();
    try {
      const interaction = await client.interactions.create({
        model: DEFAULT_MODEL,
        system_instruction: `Generate a concise, practical ${language} learning exercise for a ${level} learner focused on ${focusSkill}. Always remind the user that AI-generated pronunciation guides and translations may have nuances worth double-checking with a native speaker or dictionary.`,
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
};
