// Preloaded Career & Skills Resource Catalog + Safe Generic Starter Routines

export interface PreloadedResourceDef {
  trackMatch: string; // matches skill_tracks.name case-insensitively
  category: string;
  name: string;
  platform: string;
  url: string;
  topic: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced' | 'mixed';
  resourceType:
    | 'practice_platform'
    | 'documentation'
    | 'course'
    | 'tutorial'
    | 'project'
    | 'certification'
    | 'reference_guide';
  estimatedMinutes?: number;
}

export const PRELOADED_RESOURCES: PreloadedResourceDef[] = [
  // DSA & Problem Solving
  { trackMatch: 'dsa', category: 'DSA', name: 'LeetCode', platform: 'LeetCode', url: 'https://leetcode.com/problemset/', topic: 'Interview Problems', difficulty: 'mixed', resourceType: 'practice_platform' },
  { trackMatch: 'dsa', category: 'DSA', name: 'Codeforces', platform: 'Codeforces', url: 'https://codeforces.com/problemset', topic: 'Competitive Programming', difficulty: 'intermediate', resourceType: 'practice_platform' },
  { trackMatch: 'dsa', category: 'DSA', name: 'GeeksforGeeks', platform: 'GeeksforGeeks', url: 'https://www.geeksforgeeks.org/dsa/dsa-tutorial-learn-data-structures-and-algorithms/', topic: 'DSA Tutorials', difficulty: 'beginner', resourceType: 'tutorial' },
  { trackMatch: 'dsa', category: 'DSA', name: 'NeetCode', platform: 'NeetCode', url: 'https://neetcode.io/roadmap', topic: 'Structured Roadmap', difficulty: 'mixed', resourceType: 'reference_guide' },
  { trackMatch: 'dsa', category: 'DSA', name: 'HackerRank', platform: 'HackerRank', url: 'https://www.hackerrank.com/domains/data-structures', topic: 'Core Structures', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'dsa', category: 'DSA', name: 'CSES Problem Set', platform: 'CSES', url: 'https://cses.fi/problemset/', topic: 'Algorithmic Mastery', difficulty: 'intermediate', resourceType: 'practice_platform' },

  // Full-stack Development
  { trackMatch: 'full-stack', category: 'Full-stack', name: 'MDN Web Docs', platform: 'MDN', url: 'https://developer.mozilla.org/en-US/docs/Web', topic: 'HTML/CSS/JS Reference', difficulty: 'mixed', resourceType: 'documentation' },
  { trackMatch: 'full-stack', category: 'Full-stack', name: 'React Docs', platform: 'React', url: 'https://react.dev/learn', topic: 'Components & Hooks', difficulty: 'beginner', resourceType: 'documentation' },
  { trackMatch: 'full-stack', category: 'Full-stack', name: 'TypeScript Handbook', platform: 'TypeScript', url: 'https://www.typescriptlang.org/docs/', topic: 'Static Typing', difficulty: 'intermediate', resourceType: 'documentation' },
  { trackMatch: 'full-stack', category: 'Full-stack', name: 'Node.js Docs', platform: 'Node.js', url: 'https://nodejs.org/en/learn', topic: 'Backend Runtime', difficulty: 'intermediate', resourceType: 'documentation' },
  { trackMatch: 'full-stack', category: 'Full-stack', name: 'PostgreSQL Docs', platform: 'PostgreSQL', url: 'https://www.postgresql.org/docs/current/', topic: 'Relational Databases', difficulty: 'intermediate', resourceType: 'documentation' },
  { trackMatch: 'full-stack', category: 'Full-stack', name: 'Full Stack Open', platform: 'University of Helsinki', url: 'https://fullstackopen.com/en/', topic: 'Modern Full-stack', difficulty: 'intermediate', resourceType: 'course' },

  // AI / ML / GenAI
  { trackMatch: 'ai', category: 'AI/ML/GenAI', name: 'Hugging Face Learn', platform: 'Hugging Face', url: 'https://huggingface.co/learn', topic: 'NLP & Transformers', difficulty: 'intermediate', resourceType: 'course' },
  { trackMatch: 'ai', category: 'AI/ML/GenAI', name: 'Google ML Crash Course', platform: 'Google', url: 'https://developers.google.com/machine-learning/crash-course', topic: 'ML Foundations', difficulty: 'beginner', resourceType: 'course' },
  { trackMatch: 'ai', category: 'AI/ML/GenAI', name: 'Kaggle Learn', platform: 'Kaggle', url: 'https://www.kaggle.com/learn', topic: 'Hands-on Notebooks', difficulty: 'beginner', resourceType: 'course' },
  { trackMatch: 'ai', category: 'AI/ML/GenAI', name: 'PyTorch Tutorials', platform: 'PyTorch', url: 'https://pytorch.org/tutorials/', topic: 'Deep Learning', difficulty: 'intermediate', resourceType: 'tutorial' },
  { trackMatch: 'ai', category: 'AI/ML/GenAI', name: 'scikit-learn Docs', platform: 'scikit-learn', url: 'https://scikit-learn.org/stable/user_guide.html', topic: 'Classical ML', difficulty: 'intermediate', resourceType: 'documentation' },

  // DevOps & Cloud
  { trackMatch: 'devops', category: 'DevOps/Cloud', name: 'Docker Docs', platform: 'Docker', url: 'https://docs.docker.com/get-started/', topic: 'Containers', difficulty: 'beginner', resourceType: 'documentation' },
  { trackMatch: 'devops', category: 'DevOps/Cloud', name: 'Kubernetes Docs', platform: 'Kubernetes', url: 'https://kubernetes.io/docs/tutorials/', topic: 'Orchestration', difficulty: 'intermediate', resourceType: 'tutorial' },
  { trackMatch: 'devops', category: 'DevOps/Cloud', name: 'GitHub Actions Docs', platform: 'GitHub', url: 'https://docs.github.com/en/actions', topic: 'CI/CD Pipelines', difficulty: 'beginner', resourceType: 'documentation' },
  { trackMatch: 'devops', category: 'DevOps/Cloud', name: 'AWS Skill Builder', platform: 'AWS', url: 'https://skillbuilder.aws/', topic: 'Cloud Foundations', difficulty: 'beginner', resourceType: 'certification' },
  { trackMatch: 'devops', category: 'DevOps/Cloud', name: 'Google Cloud Skills Boost', platform: 'Google Cloud', url: 'https://www.cloudskillsboost.google/', topic: 'GCP Labs', difficulty: 'mixed', resourceType: 'certification' },
  { trackMatch: 'devops', category: 'DevOps/Cloud', name: 'Terraform Docs', platform: 'HashiCorp', url: 'https://developer.hashicorp.com/terraform/tutorials', topic: 'Infrastructure as Code', difficulty: 'intermediate', resourceType: 'tutorial' },

  // Cybersecurity
  { trackMatch: 'cyber', category: 'Cybersecurity', name: 'PortSwigger Web Security Academy', platform: 'PortSwigger', url: 'https://portswigger.net/web-security', topic: 'Web App Security', difficulty: 'mixed', resourceType: 'practice_platform' },
  { trackMatch: 'cyber', category: 'Cybersecurity', name: 'OWASP WSTG', platform: 'OWASP', url: 'https://owasp.org/www-project-web-security-testing-guide/', topic: 'Testing Guide', difficulty: 'intermediate', resourceType: 'reference_guide' },
  { trackMatch: 'cyber', category: 'Cybersecurity', name: 'TryHackMe', platform: 'TryHackMe', url: 'https://tryhackme.com/', topic: 'Guided Security Labs', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'cyber', category: 'Cybersecurity', name: 'OverTheWire Wargames', platform: 'OverTheWire', url: 'https://overthewire.org/wargames/', topic: 'Linux & Security Basics', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'cyber', category: 'Cybersecurity', name: 'Hack The Box Academy', platform: 'Hack The Box', url: 'https://academy.hackthebox.com/', topic: 'Security Modules', difficulty: 'intermediate', resourceType: 'course' },

  // System Design & Backend
  { trackMatch: 'system', category: 'System Design', name: 'System Design Primer', platform: 'GitHub', url: 'https://github.com/donnemartin/system-design-primer', topic: 'Distributed Systems', difficulty: 'intermediate', resourceType: 'reference_guide' },
  { trackMatch: 'system', category: 'System Design', name: 'ByteByteGo', platform: 'ByteByteGo', url: 'https://bytebytego.com/', topic: 'Architecture Visuals', difficulty: 'intermediate', resourceType: 'reference_guide' },
  { trackMatch: 'system', category: 'System Design', name: 'PostgreSQL Internals', platform: 'PostgreSQL', url: 'https://www.postgresql.org/docs/current/mvcc.html', topic: 'Indexing & MVCC', difficulty: 'advanced', resourceType: 'documentation' },
  { trackMatch: 'system', category: 'System Design', name: 'Redis Documentation', platform: 'Redis', url: 'https://redis.io/docs/latest/', topic: 'Caching & Queues', difficulty: 'intermediate', resourceType: 'documentation' },
  { trackMatch: 'system', category: 'System Design', name: 'Martin Fowler Architecture', platform: 'MartinFowler.com', url: 'https://martinfowler.com/architecture/', topic: 'Design Patterns', difficulty: 'advanced', resourceType: 'reference_guide' },

  // Open-source
  { trackMatch: 'open', category: 'Open-source', name: 'GitHub Explore', platform: 'GitHub', url: 'https://github.com/explore', topic: 'Discover Repositories', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'open', category: 'Open-source', name: 'GitHub Skills', platform: 'GitHub', url: 'https://skills.github.com/', topic: 'Git & PR Workflows', difficulty: 'beginner', resourceType: 'course' },
  { trackMatch: 'open', category: 'Open-source', name: 'First Contributions', platform: 'GitHub', url: 'https://firstcontributions.github.io/', topic: 'First PR Guide', difficulty: 'beginner', resourceType: 'tutorial' },
  { trackMatch: 'open', category: 'Open-source', name: 'Good First Issue', platform: 'Good First Issue', url: 'https://goodfirstissue.dev/', topic: 'Starter Issues', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'open', category: 'Open-source', name: 'Open Source Guides', platform: 'GitHub', url: 'https://opensource.guide/', topic: 'Maintainer Etiquette', difficulty: 'beginner', resourceType: 'reference_guide' },

  // Freelancing
  { trackMatch: 'freelanc', category: 'Freelancing', name: 'Upwork', platform: 'Upwork', url: 'https://www.upwork.com/', topic: 'Client Proposals', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'freelanc', category: 'Freelancing', name: 'Fiverr', platform: 'Fiverr', url: 'https://www.fiverr.com/', topic: 'Service Packaging', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'freelanc', category: 'Freelancing', name: 'Contra', platform: 'Contra', url: 'https://contra.com/', topic: 'Portfolio Showcase', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'freelanc', category: 'Freelancing', name: 'freeCodeCamp Freelancing Guide', platform: 'freeCodeCamp', url: 'https://www.freecodecamp.org/news/tag/freelancing/', topic: 'Client Delivery', difficulty: 'beginner', resourceType: 'reference_guide' },

  // Building & Launching Products
  { trackMatch: 'product', category: 'Products', name: 'Product Hunt', platform: 'Product Hunt', url: 'https://www.producthunt.com/', topic: 'Product Launches', difficulty: 'beginner', resourceType: 'practice_platform' },
  { trackMatch: 'product', category: 'Products', name: 'Indie Hackers', platform: 'Indie Hackers', url: 'https://www.indiehackers.com/', topic: 'Distribution & Revenue', difficulty: 'intermediate', resourceType: 'reference_guide' },
  { trackMatch: 'product', category: 'Products', name: 'YC Startup School', platform: 'Y Combinator', url: 'https://www.startupschool.org/', topic: 'MVP & Validation', difficulty: 'beginner', resourceType: 'course' },
  { trackMatch: 'product', category: 'Products', name: 'Vercel Docs', platform: 'Vercel', url: 'https://vercel.com/docs', topic: 'Web Deployment', difficulty: 'beginner', resourceType: 'documentation' },
  { trackMatch: 'product', category: 'Products', name: 'Supabase Docs', platform: 'Supabase', url: 'https://supabase.com/docs', topic: 'Backend Launch Stack', difficulty: 'beginner', resourceType: 'documentation' },
];

export function matchTrackForResource(
  tracks: Array<{ id: string; name: string }>,
  trackMatch: string,
): string | null {
  const m = trackMatch.toLowerCase();
  const found = tracks.find((t) => {
    const n = t.name.toLowerCase();
    if (m === 'dsa') return n.includes('dsa') || n.includes('algorithm') || n.includes('problem');
    if (m === 'full-stack') return n.includes('full') || n.includes('web');
    if (m === 'ai') return n.includes('ai') || n.includes('ml') || n.includes('gen');
    if (m === 'devops') return n.includes('devops') || n.includes('cloud');
    if (m === 'cyber') return n.includes('cyber') || n.includes('security');
    if (m === 'system') return n.includes('system') || n.includes('backend');
    if (m === 'open') return n.includes('open');
    if (m === 'freelanc') return n.includes('freelanc');
    if (m === 'product') return n.includes('product') || n.includes('launch') || n.includes('startup') || n.includes('entrepreneur');
    return n.includes(m);
  });
  return found?.id ?? tracks[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Safe Generic Skincare / Haircare Starter Steps (NO active prescriptions)
// ---------------------------------------------------------------------------

export const DEFAULT_SKINCARE_STEPS = {
  morning: [
    { stepOrder: 1, stepName: 'Gentle Cleanser (lukewarm water)', isMinimumStep: true, notes: 'Avoid harsh scrubbing.' },
    { stepOrder: 2, stepName: 'Lightweight Moisturizer', isMinimumStep: false, notes: 'Apply to slightly damp skin.' },
    { stepOrder: 3, stepName: 'Broad-Spectrum Sunscreen', isMinimumStep: true, notes: 'Essential daily protection before stepping out.' },
  ],
  evening: [
    { stepOrder: 1, stepName: 'Gentle Cleanser (remove sunscreen & dust)', isMinimumStep: true, notes: 'Wash thoroughly for 30-45 seconds.' },
    { stepOrder: 2, stepName: 'Moisturizer', isMinimumStep: true, notes: 'Focus on dry areas; skip stinging products.' },
    { stepOrder: 3, stepName: 'Lip Balm', isMinimumStep: false, notes: 'Simple overnight comfort.' },
  ],
};

export function generateHaircareStarterWeek(washFrequencyPerWeek = 2) {
  const freq = Math.max(1, Math.min(7, Math.round(washFrequencyPerWeek || 2)));
  const washDays = new Set<number>();
  if (freq === 1) washDays.add(0);
  else if (freq === 2) { washDays.add(0); washDays.add(3); }
  else if (freq === 3) { washDays.add(0); washDays.add(2); washDays.add(5); }
  else if (freq === 4) { washDays.add(0); washDays.add(2); washDays.add(4); washDays.add(6); }
  else {
    for (let i = 0; i < freq && i < 7; i++) washDays.add(i);
  }
  const steps: Array<{ weekday: number; stepOrder: number; stepName: string; activityType: string; isMinimumStep: boolean; notes: string }> = [];
  for (let d = 0; d < 7; d++) {
    if (washDays.has(d)) {
      steps.push({ weekday: d, stepOrder: 1, stepName: 'Gentle scalp cleanse (shampoo)', activityType: 'wash', isMinimumStep: true, notes: 'Focus shampoo on scalp; avoid harsh hot water.' });
      steps.push({ weekday: d, stepOrder: 2, stepName: 'Condition lengths & ends', activityType: 'condition', isMinimumStep: true, notes: 'Detangle gently with wide-tooth comb.' });
    } else if (d === 6 && freq <= 3) {
      steps.push({ weekday: d, stepOrder: 1, stepName: 'Optional light pre-wash oiling or scalp massage', activityType: 'oil', isMinimumStep: false, notes: 'Skip if scalp feels oily or irritated.' });
    } else {
      steps.push({ weekday: d, stepOrder: 1, stepName: 'Low-friction protective style & gentle brush', activityType: 'rest', isMinimumStep: true, notes: 'Keep hair loosely tied; avoid tight tension.' });
    }
  }
  return steps;
}

// ---------------------------------------------------------------------------
// 7-Day Balanced Starter Yoga Programme (Beginner-friendly w/ safety notes)
// ---------------------------------------------------------------------------

export const DEFAULT_YOGA_WEEK = [
  {
    weekday: 1, // Monday
    title: 'Surya Namaskar & Full-Body Mobility',
    focus: 'Warm-up, spine mobility & steady breath',
    durationMinutes: 20,
    minimumDurationMinutes: 7,
    intensity: 'moderate',
    poses: [
      { id: 'm1', name: 'Easy Seated Breathing', durationSeconds: 120, instructions: 'Sit tall with relaxed shoulders and inhale/exhale evenly through the nose.', beginnerMod: 'Sit on a folded towel or cushion.', safetyNote: 'Stop if you feel dizzy.' },
      { id: 'm2', name: 'Cat-Cow Flow', durationSeconds: 180, instructions: 'Alternate gentle spinal arching and rounding with breath.', beginnerMod: 'Keep range small if wrists feel sensitive.', safetyNote: 'Pad knees with a blanket if needed.' },
      { id: 'm3', name: 'Gentle Surya Namaskar (3–5 rounds)', durationSeconds: 480, instructions: 'Move slowly between mountain, fold, lunge, plank, and cobra.', beginnerMod: 'Drop knees during plank and use chair/wall support for lunges.', safetyNote: 'Avoid locking elbows or straining the lower back.' },
      { id: 'm4', name: 'Child’s Pose Rest', durationSeconds: 180, instructions: 'Hips toward heels, arms resting forward, slow exhales.', beginnerMod: 'Widen knees or rest forehead on forearms.', safetyNote: 'Ease out if knee pressure occurs.' },
    ],
  },
  {
    weekday: 2, // Tuesday
    title: 'Hip Mobility & Posture Reset',
    focus: 'Desk-posture relief & lower-body ease',
    durationMinutes: 18,
    minimumDurationMinutes: 7,
    intensity: 'gentle',
    poses: [
      { id: 't1', name: 'Standing Shoulder Rolls & Neck Release', durationSeconds: 120, instructions: 'Slow circles backwards and gentle ear-to-shoulder tilt.', beginnerMod: 'Can be performed seated.', safetyNote: 'Never force the neck backwards.' },
      { id: 't2', name: 'Low Lunge (Anjaneyasana)', durationSeconds: 240, instructions: 'Step one foot forward, sink gently forward (2 min per side).', beginnerMod: 'Use blocks or chair beside front leg.', safetyNote: 'Keep front knee above ankle, not sharply past toes.' },
      { id: 't3', name: 'Seated Butterfly (Baddha Konasana)', durationSeconds: 240, instructions: 'Bring soles of feet together, keep spine long.', beginnerMod: 'Slide heels further away from hips.', safetyNote: 'Do not press knees down forcefully.' },
      { id: 't4', name: 'Supine Figure-4 Stretch', durationSeconds: 240, instructions: 'Lie on back, ankle over opposite knee, gentle hug in.', beginnerMod: 'Keep bottom foot resting on the floor.', safetyNote: 'Relax head and jaw on the mat.' },
    ],
  },
  {
    weekday: 3, // Wednesday
    title: 'Strength, Balance & Core',
    focus: 'Stability, leg strength & steady core engagement',
    durationMinutes: 22,
    minimumDurationMinutes: 8,
    intensity: 'active',
    poses: [
      { id: 'w1', name: 'Downward Dog Warm-up', durationSeconds: 120, instructions: 'Pedal heels slowly and lengthen the spine.', beginnerMod: 'Bend knees generously.', safetyNote: 'Distribute weight across fingers, not just wrists.' },
      { id: 'w2', name: 'Warrior II (Virabhadrasana II)', durationSeconds: 240, instructions: 'Hold strong wide stance with relaxed shoulders (both sides).', beginnerMod: 'Shorten stance for comfort.', safetyNote: 'Track front knee toward middle toes.' },
      { id: 'w3', name: 'Tree Pose (Vrikshasana)', durationSeconds: 180, instructions: 'Place foot at ankle or calf, hands at chest.', beginnerMod: 'Keep toes on floor or hold a wall.', safetyNote: 'Never press foot directly against the knee joint.' },
      { id: 'w4', name: 'Forearm Plank / Modified Boat', durationSeconds: 180, instructions: 'Hold steady core engagement in short 20–30s intervals.', beginnerMod: 'Lower knees down for forearm plank.', safetyNote: 'Stop if lower back arches painfully.' },
    ],
  },
  {
    weekday: 4, // Thursday
    title: 'Gentle Recovery & Tension Release',
    focus: 'Upper back, hamstrings & nervous system reset',
    durationMinutes: 15,
    minimumDurationMinutes: 6,
    intensity: 'gentle',
    poses: [
      { id: 'th1', name: 'Thread the Needle', durationSeconds: 180, instructions: 'Glide one arm under torso to stretch shoulders gently.', beginnerMod: 'Stay higher with forearm support.', safetyNote: 'Move slowly out of the twist.' },
      { id: 'th2', name: 'Seated Forward Fold (gentle)', durationSeconds: 180, instructions: 'Hinge from hips with a soft bend in the knees.', beginnerMod: 'Loop a towel around feet.', safetyNote: 'Stop before sharp hamstring pulling.' },
      { id: 'th3', name: 'Supine Gentle Spinal Twist', durationSeconds: 240, instructions: 'Drop knees softly to each side with arms open.', beginnerMod: 'Place a pillow between knees.', safetyNote: 'Ease back if lower back feels pinched.' },
      { id: 'th4', name: 'Legs Up the Wall', durationSeconds: 240, instructions: 'Rest heels lightly up a wall with calm breathing.', beginnerMod: 'Keep knees bent on a chair seat.', safetyNote: 'Roll to one side before standing up.' },
    ],
  },
  {
    weekday: 5, // Friday
    title: 'Full-Body Energising Flow',
    focus: 'Integrated mobility, stamina & crisp finish',
    durationMinutes: 22,
    minimumDurationMinutes: 8,
    intensity: 'moderate',
    poses: [
      { id: 'f1', name: 'Sun Breath Standing Flow', durationSeconds: 150, instructions: 'Sweep arms up on inhale, fold softly on exhale.', beginnerMod: 'Keep knees bent on folds.', safetyNote: 'Rise up slowly to avoid lightheadedness.' },
      { id: 'f2', name: 'Crescent Lunge to Twist', durationSeconds: 240, instructions: 'Balanced lunge with gentle open-arm rotation.', beginnerMod: 'Keep back knee resting on mat.', safetyNote: 'Twist from upper back, not lower spine.' },
      { id: 'f3', name: 'Bridge Pose (Setu Bandhasana)', durationSeconds: 180, instructions: 'Press feet into floor, lift hips smoothly.', beginnerMod: 'Use small lift height.', safetyNote: 'Keep neck neutral; do not turn head side to side.' },
      { id: 'f4', name: 'Standing Side Stretch & Savasana', durationSeconds: 240, instructions: 'Lengthen both sides, then rest flat for 2 minutes.', beginnerMod: 'Keep eyes open softly if preferred.', safetyNote: 'Breathe naturally without holding breath.' },
    ],
  },
  {
    weekday: 6, // Saturday
    title: 'Restorative Stretch & Deep Unwind',
    focus: 'Longer holds for calm recovery',
    durationMinutes: 20,
    minimumDurationMinutes: 7,
    intensity: 'gentle',
    poses: [
      { id: 'sa1', name: 'Wide-Knee Child’s Pose', durationSeconds: 240, instructions: 'Relax chest down and breathe into back ribs.', beginnerMod: 'Hug a pillow underneath torso.', safetyNote: 'Exit slowly if hips feel tight.' },
      { id: 'sa2', name: 'Sphinx Pose', durationSeconds: 180, instructions: 'Prop on forearms with shoulders away from ears.', beginnerMod: 'Slide elbows slightly forward to reduce arch.', safetyNote: 'Lower down if lower back compresses.' },
      { id: 'sa3', name: 'Reclined Bound Angle', durationSeconds: 240, instructions: 'Rest on back with feet together, knees supported.', beginnerMod: 'Place folded towels under both thighs.', safetyNote: 'Keep breathing slow and unforced.' },
      { id: 'sa4', name: 'Guided Savasana', durationSeconds: 240, instructions: 'Scan from toes to forehead, letting muscles soften.', beginnerMod: 'Support knees with a cushion.', safetyNote: 'Roll sideways gently when finishing.' },
    ],
  },
  {
    weekday: 0, // Sunday
    title: 'Relaxation & Breathwork Reset',
    focus: 'Parasympathetic rest & weekly preparation',
    durationMinutes: 15,
    minimumDurationMinutes: 5,
    intensity: 'gentle',
    poses: [
      { id: 'su1', name: 'Box Breathing (4-4-4-4)', durationSeconds: 240, instructions: 'Inhale 4s, gentle pause 4s, exhale 4s, rest 4s.', beginnerMod: 'Use 3-3-3-3 if pauses feel tight.', safetyNote: 'Drop pauses completely if uncomfortable.' },
      { id: 'su2', name: 'Gentle Seated Side Bends', durationSeconds: 180, instructions: 'Reach one arm overhead softly, alternating sides.', beginnerMod: 'Sit on a chair.', safetyNote: 'Keep both sit-bones grounded.' },
      { id: 'su3', name: 'Nadi Shodhana (Alternate Nostril)', durationSeconds: 240, instructions: 'Quietly alternate breaths through left and right nostrils.', beginnerMod: 'Simply imagine breathing left then right.', safetyNote: 'Never force breath or block nostrils harshly.' },
      { id: 'su4', name: 'Quiet Rest (Savasana)', durationSeconds: 240, instructions: 'Rest completely still and reflect briefly on the week.', beginnerMod: 'Play soft ambient sound or sit comfortably.', safetyNote: 'Stand up slowly afterwards.' },
    ],
  },
];
