import React, { useEffect, useRef, useState } from 'react';
import { Check, Send, X } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { formatDate, getNowTimeIst, getTodayIsoIst } from '../lib/dateTimeFormat';
import { useSectionMotion } from '../components/ui/MotionPrimitives';

interface ProposedTask {
  title: string;
  category: string;
  priority: string;
  estimatedMinutes: number;
  isEstimate: boolean;
  deadline?: string;
  notes?: string;
}

interface ProposedEvent {
  title: string;
  category: string;
  eventType: string;
  date: string;
  startTime: string;
  endTime: string;
  reason?: string;
}

interface ProposedMealItem {
  itemName: string;
  quantity: number;
  unit: string;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  confidence: string;
}

interface ProposedMeal {
  date: string;
  mealType: string;
  source: string;
  items: ProposedMealItem[];
}

interface ProposedSkippedMeal {
  date: string;
  mealType: string;
  reason: string;
}

interface ProposedPracticeSession {
  platform: string;
  problemTitle: string;
  topic: string;
  difficulty?: string;
  status: string;
  durationMinutes: number;
  date: string;
}

interface ConversationMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toneMode: string;
  proposedTasks?: ProposedTask[] | null;
  proposedSchedule?: {
    items?: ProposedEvent[];
    reasoning?: string;
    suggestedMinimumMode?: boolean;
    proposedMeals?: ProposedMeal[];
    proposedSkippedMeals?: ProposedSkippedMeal[];
    proposedPracticeSessions?: ProposedPracticeSession[];
  } | null;
  approvalStatus: 'none' | 'pending' | 'approved' | 'dismissed';
  createdAt: string;
}

const STARTER_PROMPTS = [
  'I have two assignments, need to practise DSA, wash my hair and work on my project. Plan the rest of my day.',
  'I missed my morning routine and feel overwhelmed. Help me adjust today realistically.',
  'Solved 2 LeetCode DP problems for 50 minutes.',
  'Give me a quick French quiz focused on my weak topics.',
  'Summarise my tracked GitHub repositories and pending issues.',
  'How are my yoga and self-care routines going this week?',
  'What can I eat from today’s mess menu?',
  'Log my breakfast. I had poha and milk.',
  'How much protein have I consumed?',
  'Show my weekly nutrition report.',
];

export const AiPlannerView: React.FC = () => {
  const preferences = useAppStore((s) => s.preferences);
  const hydrate = useAppStore((s) => s.hydrate);
  const pushToast = useAppStore((s) => s.pushToast);
  const rootRef = useRef<HTMLDivElement>(null);
  useSectionMotion(rootRef, []);

  const [messages, setMessages] = useState<ConversationMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/ai/conversations');
      if (!res.ok) throw new Error('Could not load conversation history.');
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    const currentDate = getTodayIsoIst();
    const currentTime = getNowTimeIst();

    try {
      const res = await authFetch('/api/ai/plan', {
        method: 'POST',
        body: JSON.stringify({ message: text, currentDate, currentTime }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'AI assistant is temporarily unavailable.');
        return;
      }
      setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      if (!promptText) setInput('');
    } catch {
      setError('Network error reaching the AI planner. All manual tasks and calendar tools still work.');
    } finally {
      setSending(false);
    }
  };

  const handleApprove = async (msg: ConversationMsg) => {
    setApprovingId(msg.id);
    try {
      const res = await authFetch(`/api/ai/approve-plan/${msg.id}`, {
        method: 'POST',
        body: JSON.stringify({
          selectedTasks: msg.proposedTasks || [],
          selectedEvents: msg.proposedSchedule?.items || [],
          selectedMeals: msg.proposedSchedule?.proposedMeals || [],
          selectedSkippedMeals: msg.proposedSchedule?.proposedSkippedMeals || [],
          selectedPracticeSessions: msg.proposedSchedule?.proposedPracticeSessions || [],
        }),
      });
      if (!res.ok) throw new Error();
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, approvalStatus: 'approved' } : m)));
      await hydrate();
      pushToast('Approved plan saved.', 'success');
    } catch {
      pushToast('Failed to save approved plan.', 'error');
    } finally {
      setApprovingId(null);
    }
  };

  const handleDismiss = async (id: string) => {
    const res = await authFetch(`/api/ai/dismiss-plan/${id}`, { method: 'POST' });
    if (res.ok) {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, approvalStatus: 'dismissed' } : m)));
    }
  };

  return (
    <div ref={rootRef} className="space-y-6 max-w-4xl">
      <div data-gsap-header>
        <h1 className="life-title text-[var(--text-primary)]">AI Planner</h1>
        <p className="life-subtitle mt-1.5">
          Natural-language planning that respects your {preferences?.productiveHoursPerDay || 5.5}h work cap, fixed calendar events, and {preferences?.bedTime || '23:00'} bedtime. Nothing is saved until you approve.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Prompt Starters */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={sending}
            onClick={() => handleSend(p)}
            className="text-left rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-600 transition-colors"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Conversation Feed */}
      <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-5 min-h-[340px]">
        {loading ? (
          <p className="text-sm text-stone-400">Loading planner history...</p>
        ) : messages.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-500 dark:text-stone-400">
            <p className="font-medium text-stone-700 dark:text-stone-300">Share what is on your plate today.</p>
            <p className="mt-1 text-xs">
              Tone adapts automatically: supportive when overwhelmed, direct when avoiding a task, realistic always.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'space-y-3'}>
              <div
                className={`rounded-xl px-4 py-3 text-sm leading-relaxed max-w-2xl ${
                  m.role === 'user'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                    : 'bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200'
                }`}
              >
                {m.role === 'assistant' && (
                  <p className="text-xs text-stone-500 dark:text-stone-400 mb-1.5">
                    LifeOS Assistant · Tone: {m.toneMode}
                    {m.proposedSchedule?.suggestedMinimumMode ? ' · Minimum-day mode suggested' : ''}
                  </p>
                )}
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.proposedSchedule?.reasoning && (
                  <p className="mt-2.5 pt-2.5 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400">
                    Why prioritized this way: {m.proposedSchedule.reasoning}
                  </p>
                )}
              </div>

              {m.role === 'assistant' &&
                ((m.proposedTasks?.length ?? 0) > 0 ||
                  (m.proposedSchedule?.items?.length ?? 0) > 0 ||
                  (m.proposedSchedule?.proposedMeals?.length ?? 0) > 0 ||
                  (m.proposedSchedule?.proposedSkippedMeals?.length ?? 0) > 0 ||
                  (m.proposedSchedule?.proposedPracticeSessions?.length ?? 0) > 0) && (
                <div className="rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-4 max-w-2xl space-y-4">
                  {(m.proposedTasks?.length ?? 0) > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">Proposed tasks</h3>
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                        {m.proposedTasks!.map((t, idx) => (
                          <li key={idx} className="py-2 flex items-center justify-between gap-2">
                            <span className="font-medium text-stone-900 dark:text-stone-100">{t.title}</span>
                            <span className="text-stone-500 whitespace-nowrap">
                              {t.category} · {t.priority} · {t.isEstimate ? '~' : ''}{t.estimatedMinutes}m (est.)
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(m.proposedSchedule?.items?.length ?? 0) > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">Proposed schedule blocks</h3>
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                        {m.proposedSchedule!.items!.map((ev, idx) => (
                          <li key={idx} className="py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono-num text-stone-500 mr-2">{ev.startTime}–{ev.endTime}</span>
                              <span className="font-medium text-stone-900 dark:text-stone-100">{ev.title}</span>
                            </div>
                            <span className="text-stone-500 shrink-0">{ev.eventType}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(m.proposedSchedule?.proposedMeals?.length ?? 0) > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">Proposed meal log (AI estimate)</h3>
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                        {m.proposedSchedule!.proposedMeals!.map((ml, idx) => {
                          const totalCal = Math.round(ml.items.reduce((a, i) => a + Number(i.caloriesKcal || 0), 0));
                          const totalPro = Math.round(ml.items.reduce((a, i) => a + Number(i.proteinG || 0), 0) * 10) / 10;
                          return (
                            <li key={idx} className="py-2 space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-stone-900 dark:text-stone-100 capitalize">
                                  {ml.mealType.replace('_', ' ')} · {ml.source}
                                </span>
                                <span className="font-mono-num text-stone-500">
                                  ~{totalCal} kcal · {totalPro}g P
                                </span>
                              </div>
                              <p className="text-stone-500">
                                {ml.items.map((i) => `${i.quantity} ${i.unit} ${i.itemName}`).join(', ')}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {(m.proposedSchedule?.proposedSkippedMeals?.length ?? 0) > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">Proposed skipped meal note</h3>
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                        {m.proposedSchedule!.proposedSkippedMeals!.map((sk, idx) => (
                          <li key={idx} className="py-1.5 flex items-center justify-between gap-2 text-stone-600 dark:text-stone-400">
                            <span className="capitalize">{sk.mealType.replace('_', ' ')} ({formatDate(sk.date)})</span>
                            <span>Reason: {sk.reason.replace('_', ' ')}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(m.proposedSchedule?.proposedPracticeSessions?.length ?? 0) > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">Proposed practice log</h3>
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                        {m.proposedSchedule!.proposedPracticeSessions!.map((ps, idx) => (
                          <li key={idx} className="py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-medium text-stone-900 dark:text-stone-100">{ps.problemTitle}</span>
                              <span className="text-stone-500 ml-2">{ps.platform} · {ps.topic}</span>
                            </div>
                            <span className="font-mono-num text-stone-500 shrink-0">
                              {ps.durationMinutes}m · {ps.status}{ps.difficulty ? ` · ${ps.difficulty}` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3">
                    {m.approvalStatus === 'pending' ? (
                      <>
                        <span className="text-xs text-stone-500">Review before adding to your workspace.</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDismiss(m.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs text-stone-700 dark:text-stone-300"
                          >
                            <X className="h-3.5 w-3.5" />
                            Dismiss
                          </button>
                          <button
                            type="button"
                            disabled={approvingId === m.id}
                            onClick={() => handleApprove(m)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-brand text-xs font-medium text-white disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {approvingId === m.id ? 'Saving...' : 'Approve & save'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-stone-500">
                        {m.approvalStatus === 'approved' ? 'Approved and added to your schedule.' : 'Dismissed.'}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-end gap-2"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tell me what you need to finish, your energy level, or what changed today..."
          className="flex-1 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-4 py-3 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 resize-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" />
          {sending ? 'Planning...' : 'Send'}
        </button>
      </form>
    </div>
  );
};
