import React, { useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { FrenchDashboard } from '../components/languages/FrenchDashboard';

interface LangTrack {
  id: string;
  language: string;
  currentLevel: string;
  dailyGoalMinutes: number;
  streakDays: number;
}
interface VocabCard {
  id: string;
  trackId: string;
  term: string;
  translation: string;
  pronunciation: string;
  nextReviewDate: string;
  intervalDays: number;
}
interface GeneratedExercise {
  title: string;
  explanation: string;
  items: Array<{ term: string; translation: string; pronunciation: string; exampleSentence?: string }>;
  quizQuestion: string;
  quizAnswer: string;
  accuracyNote: string;
}

export const LanguagesView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [tracks, setTracks] = useState<LangTrack[]>([]);
  const [vocab, setVocab] = useState<VocabCard[]>([]);
  const [activeLang, setActiveLang] = useState<'Tamil' | 'French'>('Tamil');

  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState('');
  const [pron, setPron] = useState('');
  const [skill, setSkill] = useState('phrases');
  const [topic, setTopic] = useState('everyday greetings');
  const [exercise, setExercise] = useState<GeneratedExercise | null>(null);
  const [generating, setGenerating] = useState(false);
  const [revealAnswer, setRevealAnswer] = useState(false);

  const load = async () => {
    const res = await authFetch('/api/languages');
    if (!res.ok) return;
    const data = await res.json();
    setTracks(data.tracks || []);
    setVocab(data.vocabulary || []);
  };

  useEffect(() => {
    load();
  }, []);

  const track = tracks.find((t) => t.language === activeLang);
  const trackCards = vocab.filter((v) => v.trackId === track?.id);
  const today = new Date().toISOString().slice(0, 10);
  const dueCards = trackCards.filter((c) => c.nextReviewDate <= today);

  const handleGenerate = async () => {
    if (!track) return;
    setGenerating(true);
    setRevealAnswer(false);
    try {
      const res = await authFetch('/api/ai/language-practice', {
        method: 'POST',
        body: JSON.stringify({ language: activeLang, level: track.currentLevel, skill, topic }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI unavailable');
      setExercise(data.exercise);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not generate practice.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">Language Learning</h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Separate Tamil & French workspaces with spaced-repetition flashcards and daily practice goals.
          </p>
        </div>
        <div className="flex items-center rounded-lg bg-stone-100 dark:bg-stone-900 p-1 w-fit">
          {(['Tamil', 'French'] as const).map((lang) => (
            <button key={lang} type="button" onClick={() => { setActiveLang(lang); setExercise(null); }} className={`px-4 py-1.5 rounded-md text-xs font-medium ${activeLang === lang ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500'}`}>
              {lang}
            </button>
          ))}
        </div>
      </div>

      {activeLang === 'French' && <FrenchDashboard onDataChanged={load} />}

      {track && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">{track.language}</h2>
                <p className="text-xs text-stone-500">{track.currentLevel} · Daily goal: {track.dailyGoalMinutes} min</p>
              </div>
              <div className="text-right">
                <p className="font-mono-num text-xl font-semibold">{dueCards.length}</p>
                <p className="text-xs text-stone-500">cards due</p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await authFetch('/api/languages/vocabulary', {
                  method: 'POST',
                  body: JSON.stringify({ trackId: track.id, term: term.trim(), translation: translation.trim(), pronunciation: pron.trim() }),
                });
                if (res.ok) {
                  setTerm(''); setTranslation(''); setPron('');
                  pushToast('Flashcard saved.', 'success');
                  load();
                }
              }}
              className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5"
            >
              <h3 className="text-sm font-semibold">Add vocabulary card</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input required value={term} onChange={(e) => setTerm(e.target.value)} placeholder={`${activeLang} word or phrase`} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
                <input required value={translation} onChange={(e) => setTranslation(e.target.value)} placeholder="Meaning / translation" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              </div>
              <div className="flex gap-2">
                <input value={pron} onChange={(e) => setPron(e.target.value)} placeholder="Pronunciation note (optional)" className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
                <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white">Save</button>
              </div>
            </form>

            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Spaced-repetition deck ({trackCards.length})</h3>
              {trackCards.length === 0 ? <p className="text-xs text-stone-500">Add your first card above or generate practice exercises.</p> : (
                <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                  {trackCards.map((c) => (
                    <li key={c.id} className="py-3 space-y-2">
                      <div className="flex justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium">{c.term} <span className="text-stone-400 font-normal">— {c.translation}</span></p>
                          {c.pronunciation && <p className="text-xs text-stone-500">{c.pronunciation}</p>}
                        </div>
                        <span className="font-mono-num text-[11px] text-stone-400 shrink-0">Next: {c.nextReviewDate}</span>
                      </div>
                      <div className="flex gap-1.5">
                        {[
                          { label: 'Again', q: 1 },
                          { label: 'Hard', q: 3 },
                          { label: 'Good', q: 4 },
                          { label: 'Easy', q: 5 },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/languages/vocabulary/${c.id}/review`, { method: 'POST', body: JSON.stringify({ quality: btn.q }) });
                              load();
                            }}
                            className="px-2.5 py-1 rounded border border-stone-200 dark:border-stone-700 text-[11px] hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">AI practice generator ({activeLang})</h3>
              <div className="grid grid-cols-2 gap-2">
                <select value={skill} onChange={(e) => setSkill(e.target.value)} className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs">
                  <option value="phrases">Common phrases</option>
                  <option value="vocabulary">Vocabulary</option>
                  <option value="grammar">Grammar</option>
                  <option value="pronunciation">Pronunciation</option>
                  <option value="reading">Reading</option>
                  <option value="writing">Writing</option>
                  <option value="speaking">Speaking prompt</option>
                </select>
                <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic" className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs" />
              </div>
              <button type="button" onClick={handleGenerate} disabled={generating} className="w-full rounded-lg bg-brand py-2 text-xs font-medium text-white disabled:opacity-60">
                {generating ? 'Generating exercise...' : 'Generate practice'}
              </button>
              <p className="text-[11px] text-stone-400">AI-generated translations and pronunciation notes can have nuances — feel free to edit or double-check them.</p>
            </div>

            {exercise && (
              <div className="surface-card rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                <h3 className="text-sm font-semibold">{exercise.title}</h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">{exercise.explanation}</p>
                <ul className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                  {exercise.items.map((it, idx) => (
                    <li key={idx} className="py-2 flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-stone-900 dark:text-stone-100">{it.term} — {it.translation}</p>
                        <p className="text-stone-500">{it.pronunciation}</p>
                        {it.exampleSentence && <p className="text-stone-400 mt-0.5">{it.exampleSentence}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await authFetch('/api/languages/vocabulary', {
                            method: 'POST',
                            body: JSON.stringify({ trackId: track.id, term: it.term, translation: it.translation, pronunciation: it.pronunciation }),
                          });
                          pushToast('Saved to deck.', 'success');
                          load();
                        }}
                        className="text-brand shrink-0 hover:underline"
                      >
                        + Card
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3 text-xs space-y-1.5">
                  <p className="font-medium">Quick check: {exercise.quizQuestion}</p>
                  <button type="button" onClick={() => setRevealAnswer((r) => !r)} className="text-brand underline">
                    {revealAnswer ? 'Hide answer' : 'Show answer'}
                  </button>
                  {revealAnswer && <p className="text-stone-700 dark:text-stone-300">{exercise.quizAnswer}</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
