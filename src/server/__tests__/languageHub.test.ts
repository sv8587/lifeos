import assert from 'node:assert/strict';
import {
  computeLanguageStreak,
  computeLearningStatus,
  computeNextSrs,
  isVocabMastered,
} from '../../lib/languageSrs.ts';
import {
  LANGUAGE_CURRICULA,
  SUPPORTED_LANGUAGES,
  flattenRoadmapLessons,
} from '../../lib/languageCurriculum.ts';

// 1. SM-2 SRS calculations
{
  const today = '2026-12-30';
  const again = computeNextSrs({ easeFactor: 1.35, intervalDays: 10, repetitions: 3 }, 'again', today);
  assert.equal(again.repetitions, 0);
  assert.equal(again.intervalDays, 1);
  assert.equal(again.nextReviewDate, '2026-12-31');
  assert.ok(again.easeFactor >= 1.3, 'Ease factor must stay >= 1.3');
  assert.equal(again.difficulty, 'hard');

  const firstGood = computeNextSrs({ easeFactor: 2.5, intervalDays: 1, repetitions: 0 }, 'good', today);
  assert.equal(firstGood.repetitions, 1);
  assert.equal(firstGood.intervalDays, 1);

  const secondGood = computeNextSrs(firstGood, 'good', today);
  assert.equal(secondGood.repetitions, 2);
  assert.equal(secondGood.intervalDays, 3);

  const thirdGood = computeNextSrs(secondGood, 'good', today);
  assert.equal(thirdGood.repetitions, 3);
  assert.ok(thirdGood.intervalDays >= 4);

  const firstEasy = computeNextSrs({ easeFactor: 2.5, intervalDays: 1, repetitions: 0 }, 'easy', today);
  assert.equal(firstEasy.intervalDays, 4);
  assert.equal(firstEasy.difficulty, 'easy');

  const hardAfterReps = computeNextSrs({ easeFactor: 2.5, intervalDays: 10, repetitions: 3 }, 'hard', today);
  assert.ok(hardAfterReps.intervalDays >= 12);

  assert.equal(isVocabMastered({ repetitions: 3, intervalDays: 14 }), true);
  assert.equal(isVocabMastered({ repetitions: 2, intervalDays: 20 }), false);
  assert.equal(isVocabMastered({ repetitions: 4, intervalDays: 10 }), false);
}

// 2. Streak calculation
{
  const today = '2026-12-30';
  assert.equal(computeLanguageStreak([], today), 0);
  assert.equal(computeLanguageStreak(['2026-12-30', '2026-12-29', '2026-12-28'], today), 3);
  // Alive if practiced yesterday
  assert.equal(computeLanguageStreak(['2026-12-29', '2026-12-28'], today), 2);
  // Resets after gap
  assert.equal(computeLanguageStreak(['2026-12-27', '2026-12-26'], today), 0);
}

// 3. Learning status classification
{
  assert.equal(
    computeLearningStatus({
      totalMinutes: 0,
      lessonsCompleted: 0,
      vocabCount: 0,
      streakDays: 0,
      dueCardsCount: 0,
      revisionLessonsCount: 0,
      daysSinceLastPractice: null,
    }),
    'not_started',
  );
  assert.equal(
    computeLearningStatus({
      totalMinutes: 120,
      lessonsCompleted: 3,
      vocabCount: 15,
      streakDays: 5,
      dueCardsCount: 2,
      revisionLessonsCount: 0,
      daysSinceLastPractice: 0,
    }),
    'consistent',
  );
  assert.equal(
    computeLearningStatus({
      totalMinutes: 60,
      lessonsCompleted: 1,
      vocabCount: 10,
      streakDays: 5,
      dueCardsCount: 5,
      revisionLessonsCount: 0,
      daysSinceLastPractice: 0,
    }),
    'needs_revision',
  );
  assert.equal(
    computeLearningStatus({
      totalMinutes: 60,
      lessonsCompleted: 1,
      vocabCount: 5,
      streakDays: 0,
      dueCardsCount: 0,
      revisionLessonsCount: 0,
      daysSinceLastPractice: 9,
    }),
    'needs_revision',
  );
}

// 4. Curriculum structure & exact required URLs/frameworks
{
  assert.deepEqual([...SUPPORTED_LANGUAGES], ['French', 'Tamil', 'Sanskrit', 'German', 'Spanish']);

  for (const lang of ['French', 'German', 'Spanish'] as const) {
    const meta = LANGUAGE_CURRICULA[lang];
    assert.equal(meta.framework, 'CEFR');
    assert.deepEqual(meta.levels.map((l) => l.code), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    assert.ok(meta.duolingoCourseUrl?.startsWith('https://www.duolingo.com/course/'));
  }

  assert.equal(LANGUAGE_CURRICULA.French.duolingoCourseUrl, 'https://www.duolingo.com/course/fr/en/Learn-French');
  assert.equal(LANGUAGE_CURRICULA.German.duolingoCourseUrl, 'https://www.duolingo.com/course/de/en/Learn-German');
  assert.equal(LANGUAGE_CURRICULA.Spanish.duolingoCourseUrl, 'https://www.duolingo.com/course/es/en/Learn-Spanish');

  // Tamil must use Custom levels (NOT CEFR) + 4 skill tracks + exact 3 resources
  const tamil = LANGUAGE_CURRICULA.Tamil;
  assert.equal(tamil.framework, 'Custom');
  assert.equal(tamil.levels.length, 4);
  assert.ok(tamil.levels.every((l) => l.framework === 'Custom'));
  assert.deepEqual(tamil.skillTracks, [
    'Spoken Tamil',
    'Reading Tamil',
    'Writing Tamil',
    'Listening Comprehension',
  ]);
  const tamilUrls = tamil.resources.map((r) => r.url);
  assert.ok(tamilUrls.includes('https://www.tamilvu.org/'));
  assert.ok(tamilUrls.includes('https://learnlike.in/tamizh.php'));
  assert.ok(tamilUrls.includes('https://tamil4.me/'));

  // Sanskrit must use Custom levels (NOT CEFR) + exact 4 resources
  const sanskrit = LANGUAGE_CURRICULA.Sanskrit;
  assert.equal(sanskrit.framework, 'Custom');
  assert.equal(sanskrit.levels.length, 5);
  assert.ok(sanskrit.levels.every((l) => l.framework === 'Custom'));
  const sanskritUrls = sanskrit.resources.map((r) => r.url);
  assert.ok(sanskritUrls.includes('https://samskritabharati.in/'));
  assert.ok(sanskritUrls.includes('https://play.google.com/store/apps/details?id=in.samskritabharati.bhshik'));
  assert.ok(sanskritUrls.includes('https://play.google.com/store/apps/details?id=com.nakshatrapedia.lms'));
  assert.ok(sanskritUrls.includes('https://play.google.com/store/apps/details?id=com.sanskritsarathi.app'));

  for (const lang of SUPPORTED_LANGUAGES) {
    assert.ok(flattenRoadmapLessons(lang).length > 0, `${lang} must have roadmap lessons`);
  }
}

console.log('languageHub.test.ts: ALL ASSERTIONS PASSED');
