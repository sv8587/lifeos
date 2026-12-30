import type {
  BeginnerExerciseSpec,
  LifestyleFitnessProfile,
  LifestyleHairProfile,
  LifestyleHobbiesProfile,
  LifestyleScheduleProfile,
  LifestyleSkinProfile,
} from '../db/schema';

export type RoutineDomain =
  | 'skincare'
  | 'haircare'
  | 'yoga'
  | 'fitness'
  | 'kathak'
  | 'creative'
  | 'reading'
  | 'journaling'
  | 'grooming';

export interface LifestyleProfilePayload {
  scheduleProfile: LifestyleScheduleProfile;
  skinProfile: LifestyleSkinProfile;
  hairProfile: LifestyleHairProfile;
  fitnessProfile: LifestyleFitnessProfile;
  hobbiesProfile: LifestyleHobbiesProfile;
  adaptationMode: 'hybrid' | 'manual';
  hideSensitiveMetrics: boolean;
}

export interface GeneratedRoutineBlueprintItem {
  domain: RoutineDomain;
  slot: 'morning' | 'midday' | 'evening' | 'night' | 'flexible' | 'weekly';
  title: string;
  windowLabel: string;
  durationMinutes: number;
  minimumDurationMinutes: number;
  frequencyLabel: string;
  weekdays: number[]; // 0=Sun..6=Sat
  instructions: string[];
  minimumSteps: string[];
  beginnerExercises: BeginnerExerciseSpec[];
  productsUsed: string[];
  notes: string;
  sortOrder: number;
}

export const DEFAULT_LIFESTYLE_PROFILE: LifestyleProfilePayload = {
  scheduleProfile: {
    collegeWakeEarly: '06:00',
    collegeWakeLate: '09:00',
    collegeSleepStart: '23:30',
    collegeSleepEnd: '00:30',
    weekendWakeStart: '09:00',
    weekendWakeEnd: '10:00',
    weekendSleepStart: '00:00',
    weekendSleepEnd: '02:00',
    commuteMinutes: 10,
    commuteMode: 'walking',
    productivePattern: 'Most productive late at night; energy varies by day.',
    dailyPersonalMinutesMin: 60,
    dailyPersonalMinutesMax: 120,
    schedulePreference: 'flexible',
    gymAvailable: true,
    timetableStatus: 'pending_upload',
    fixedCommitmentsNotes: 'College timetable to be uploaded later; routines use flexible windows.',
    weekendNotes: 'Courses, skills, personal projects, relaxation and entertainment.',
  },
  skinProfile: {
    age: 20,
    skinType: 'dry',
    sensitivity: 'high',
    concerns: [
      'forehead bumps',
      'blackheads around nose',
      'cyst-like cheek acne',
      'acne marks & pigmentation',
      'dark circles',
      'tanning',
      'dryness & flakiness',
      'uneven texture',
    ],
    tightnessAfterWash: true,
    sunExposure: 'frequent_outdoor',
    sunscreenFrequency: 'once_daily',
    priorActivesExperience: 'Used active ingredients previously without known reactions.',
    existingProducts: [
      'Dot & Key Barrier Repair Gentle Face Wash',
      'Himalaya Nourishing Skin Cream',
      'Hyphen Sunscreen',
    ],
    monthlyBudgetInr: 1000,
    morningMinutes: 30,
    nightMinutes: 30,
    weeklyExtraMinutes: 60,
    preferSimpleHomeCare: true,
  },
  hairProfile: {
    length: 'shoulder_to_mid_back',
    thickness: 'medium',
    texture: 'wavy',
    frizzAfterWash: true,
    scalpType: 'dry',
    regularDandruff: true,
    significantFlakes: true,
    scalpItching: true,
    hairFallThroughoutDay: true,
    noticeableThinning: true,
    heatOrChemicalTreatments: false,
    preferredWashTime: 'morning',
    washesPerWeek: 3,
    oilFrequencyPerWeek: 2,
    oilsOvernight: true,
    existingProducts: [
      'TRESemmé Shampoo',
      'Sunsilk Conditioner',
      "L'Oréal Hair Mask",
      'Livon / Indulekha Serum',
      'Homemade oil blend (castor, coconut, almond, rosemary, argan)',
    ],
    monthlyBudgetInr: 1000,
    dermAssessmentFlag: true,
  },
  fitnessProfile: {
    priorities: ['flexibility', 'strength', 'weight_management'],
    additionalGoals: [
      'stamina',
      'posture',
      'core strength',
      'stress management',
      'better sleep',
      'dance mobility',
    ],
    level: 'beginner',
    enjoyedActivities: [
      'Yoga',
      'Pilates',
      'Walking',
      'Strength training',
      'Dance workouts',
      'Stretching',
      'Home workouts',
    ],
    daysPerWeek: 6,
    sessionMinutesMin: 20,
    sessionMinutesMax: 30,
    hostelGymAvailable: true,
    injuriesOrRestrictions: 'None reported',
    preferBeforeCollege: true,
    dailyShortYogaOnGymDays: true,
  },
  hobbiesProfile: {
    kathakDays: [3, 5], // Wednesday, Friday
    kathakHoursPerWeek: 3.5,
    kathakFocusRotation: [
      'Tatkar and footwork',
      'Chakkars',
      'Hastaks and movements',
      'Taal and rhythm',
      'Abhinaya',
      'Full choreography and repertoire',
    ],
    kathakChoreoSessionsPerWeek: 2,
    videoEditingSessionsPerWeek: 2,
    videoEditingMinutes: 45,
    photographySessionsPerWeek: 2,
    readingDaily: true,
    journalingNightly: true,
    weekendFocus: ['Learning courses and skills', 'Personal projects', 'Relaxation and entertainment'],
    notes: 'No separate Kathak content-production schedule or regular theory revision required.',
  },
  adaptationMode: 'hybrid',
  hideSensitiveMetrics: false,
};

export const ROUTINE_DOMAIN_META: Record<
  RoutineDomain,
  { label: string; shortLabel: string; description: string }
> = {
  skincare: {
    label: 'Skincare',
    shortLabel: 'Skin',
    description: 'Barrier-friendly AM/PM & weekly care using affordable products you already own.',
  },
  haircare: {
    label: 'Haircare',
    shortLabel: 'Hair',
    description: 'Morning wash cadence, conditioning for wavy frizz-prone lengths & gentle scalp care.',
  },
  yoga: {
    label: 'Yoga & Mobility',
    shortLabel: 'Yoga',
    description: 'Short daily mobility & flexibility flow, including quick 5–7 min gym-day versions.',
  },
  fitness: {
    label: 'Fitness & Strength',
    shortLabel: 'Fitness',
    description: 'Beginner-friendly hostel gym & Pilates template prioritizing flexibility, strength, and balance.',
  },
  kathak: {
    label: 'Kathak Practice',
    shortLabel: 'Kathak',
    description: 'Rotating Wednesday & Friday practice across footwork, chakkars, hastaks, taal, abhinaya, and repertoire.',
  },
  creative: {
    label: 'Creative Hobbies',
    shortLabel: 'Creative',
    description: 'Kathak choreography, video editing, and photography/design spread gently across the week.',
  },
  reading: {
    label: 'Reading',
    shortLabel: 'Reading',
    description: 'Calm daily reading habit with an effortless 5-minute hectic-day version.',
  },
  journaling: {
    label: 'Night Journaling',
    shortLabel: 'Journal',
    description: 'Short nightly reflection to decompress and track mood, energy, and recovery.',
  },
  grooming: {
    label: 'Grooming & Personal Reset',
    shortLabel: 'Reset',
    description: 'Weekly laundry, room reset, nail care, body care, and low-stress maintenance.',
  },
};

export const BEGINNER_STRENGTH_A: BeginnerExerciseSpec[] = [
  {
    name: 'Goblet Squat (light dumbbell or bodyweight)',
    sets: '3',
    reps: '8–10',
    restSeconds: 60,
    cues: 'Chest tall, feet shoulder-width, press through whole foot, lower slowly to comfortable depth.',
    progression: 'Increase reps to 12 before stepping up weight by 1–2 kg.',
  },
  {
    name: 'Incline or Wall Push-Up',
    sets: '3',
    reps: '8–10',
    restSeconds: 60,
    cues: 'Body in one straight line, elbows angled ~45°, gently brace core.',
    progression: 'Lower bench height as control improves, moving toward knee or full push-ups.',
  },
  {
    name: 'Single-Arm Dumbbell Row (supported on bench)',
    sets: '3',
    reps: '10 / side',
    restSeconds: 60,
    cues: 'Neutral spine, pull elbow toward hip, pause 1 second at top for posture support.',
    progression: 'Hold the top squeeze for 2 seconds or increase dumbbell weight slightly.',
  },
  {
    name: 'Glute Bridge',
    sets: '3',
    reps: '12',
    restSeconds: 45,
    cues: 'Squeeze glutes at the top without arching lower back; steady breathing.',
    progression: 'Pause 3 seconds at top or progress to single-leg variation.',
  },
  {
    name: 'Dead Bug (core stability)',
    sets: '2',
    reps: '8 / side',
    restSeconds: 45,
    cues: 'Keep lower back gently pressed to mat while extending opposite arm and leg slowly.',
    progression: 'Extend legs closer to floor while keeping spine neutral.',
  },
];

export const BEGINNER_STRENGTH_B: BeginnerExerciseSpec[] = [
  {
    name: 'Dumbbell Romanian Deadlift (light)',
    sets: '3',
    reps: '10',
    restSeconds: 60,
    cues: 'Soft knees, hinge hips back, keep weights close to shins until mild hamstring stretch.',
    progression: 'Slow 3-second lowering phase before adding weight.',
  },
  {
    name: 'Seated or Standing Overhead Dumbbell Press',
    sets: '3',
    reps: '8–10',
    restSeconds: 60,
    cues: 'Ribs stacked over hips, press straight overhead without shrugging shoulders.',
    progression: 'Add 1–2 reps per set while maintaining calm neck posture.',
  },
  {
    name: 'Reverse Lunge (assisted if needed)',
    sets: '2',
    reps: '8 / side',
    restSeconds: 60,
    cues: 'Step softly backward, upright torso, front knee tracks comfortably over toes.',
    progression: 'Move to 3 sets or hold light dumbbells at sides.',
  },
  {
    name: 'Lat Pulldown or Band Pull-Apart',
    sets: '3',
    reps: '10–12',
    restSeconds: 60,
    cues: 'Draw shoulder blades down and back, avoid swinging torso.',
    progression: 'Control a 2-second return to build upper-back endurance.',
  },
  {
    name: 'Forearm or Incline Plank',
    sets: '2',
    reps: '20–30 sec',
    restSeconds: 45,
    cues: 'Keep neck long, breathe steadily, stop if lower back sags.',
    progression: 'Add 5 seconds each week when form feels steady.',
  },
];

export function evaluateDermSafetyFlag(hair: LifestyleHairProfile): boolean {
  return Boolean(
    hair.dermAssessmentFlag ||
      hair.noticeableThinning ||
      (hair.regularDandruff && hair.scalpItching) ||
      (hair.significantFlakes && hair.hairFallThroughoutDay),
  );
}

export function getKathakFocusForDate(dateIso: string, rotation: string[]): string {
  const safeRotation = rotation.length > 0 ? rotation : DEFAULT_LIFESTYLE_PROFILE.hobbiesProfile.kathakFocusRotation;
  const epochDays = Math.floor(Date.parse(`${dateIso}T12:00:00Z`) / 86_400_000);
  const idx = Math.abs(Math.floor(epochDays / 3)) % safeRotation.length;
  return safeRotation[idx];
}

export function generatePersonalizedRoutine(
  profile: LifestyleProfilePayload,
): GeneratedRoutineBlueprintItem[] {
  const { scheduleProfile, skinProfile, hairProfile, fitnessProfile, hobbiesProfile } = profile;
  const morningWin =
    scheduleProfile.collegeWakeEarly <= '06:30'
      ? 'Flexible morning window (after waking, before college)'
      : 'Flexible morning window';
  const washDays =
    hairProfile.washesPerWeek >= 4
      ? [0, 2, 4, 6]
      : hairProfile.washesPerWeek === 3
        ? [1, 3, 6]
        : hairProfile.washesPerWeek === 2
          ? [2, 6]
          : [0];
  const oilDays =
    hairProfile.oilFrequencyPerWeek >= 3
      ? [0, 3, 5]
      : hairProfile.oilFrequencyPerWeek === 2
        ? [2, 5]
        : [5];
  const kathakDays = hobbiesProfile.kathakDays.length >= 1 ? hobbiesProfile.kathakDays : [3, 5];

  const items: GeneratedRoutineBlueprintItem[] = [
    // SKINCARE
    {
      domain: 'skincare',
      slot: 'morning',
      title: 'AM Barrier-Gentle Skincare',
      windowLabel: `${morningWin} (~10–${Math.min(30, skinProfile.morningMinutes)} min)`,
      durationMinutes: Math.min(15, skinProfile.morningMinutes || 15),
      minimumDurationMinutes: 3,
      frequencyLabel: 'Daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      instructions: [
        'Cleanse gently with Dot & Key Barrier Repair Gentle Face Wash using lukewarm water (no harsh scrubbing).',
        'Pat lightly damp and apply a light layer of Himalaya Nourishing Skin Cream (focus on dry/flaky spots).',
        'Apply generous Hyphen Sunscreen (two-finger amount) to face and neck 15 min before stepping outdoors.',
        'Reapply sunscreen midday if spending extended time outdoors in direct sun.',
      ],
      minimumSteps: [
        'Rinse or gentle cleanse (30s).',
        'Thin layer of moisturizer if skin feels tight.',
        'Apply Hyphen Sunscreen before heading out.',
      ],
      beginnerExercises: [],
      productsUsed: skinProfile.existingProducts.slice(0, 3),
      notes:
        'Barrier-first baseline within your ~₹1,000/month budget. LifeOS never auto-changes products or active ingredients; consult a dermatologist for persistent cyst-like cheek acne.',
      sortOrder: 10,
    },
    {
      domain: 'skincare',
      slot: 'evening',
      title: 'PM Recovery Skincare',
      windowLabel: 'Flexible night window (before sleep)',
      durationMinutes: Math.min(15, skinProfile.nightMinutes || 15),
      minimumDurationMinutes: 3,
      frequencyLabel: 'Daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      instructions: [
        'Wash off sunscreen, sweat and dust with Dot & Key Barrier Repair Gentle Face Wash.',
        'Apply Himalaya Nourishing Skin Cream on slightly damp skin to ease tightness and flakiness.',
        'Optional: keep hands off cheek blemishes; use a clean pillowcase to reduce friction.',
        'Only layer active treatments you have personally approved — never stack multiple new actives at once.',
      ],
      minimumSteps: [
        'Gentle cleanse to remove sunscreen.',
        'Apply moisturizer to damp skin.',
      ],
      beginnerExercises: [],
      productsUsed: skinProfile.existingProducts.filter((p) => !/sunscreen/i.test(p)),
      notes: 'If skin feels tight, stinging, or unusually irritated, pause any extras and stick strictly to cleanse + moisturize.',
      sortOrder: 70,
    },
    {
      domain: 'skincare',
      slot: 'weekly',
      title: 'Weekly Extra Skin Care & Reset',
      windowLabel: 'Sunday relaxed window (flexible)',
      durationMinutes: Math.min(60, skinProfile.weeklyExtraMinutes || 45),
      minimumDurationMinutes: 10,
      frequencyLabel: 'Weekly (Sunday)',
      weekdays: [0],
      instructions: [
        'Swap pillowcase and gently clean sunglasses/phone screen.',
        'Simple soothing home care (e.g., lukewarm compress + extra barrier moisturizer — avoid harsh DIY scrubs or lemon).',
        'Check how skin felt across the week: tightness, bumps, dryness, or new irritation.',
        'Note product finish dates so replacements stay inside your ₹1,000 monthly budget.',
      ],
      minimumSteps: [
        'Fresh pillowcase + generous evening barrier moisturizer.',
      ],
      beginnerExercises: [],
      productsUsed: skinProfile.existingProducts,
      notes: 'Gentle weekly reset — no harsh exfoliation when skin feels dry or reactive.',
      sortOrder: 90,
    },

    // HAIRCARE
    {
      domain: 'haircare',
      slot: 'morning',
      title: 'Hair Wash & Frizz-Control Care',
      windowLabel: 'Preferred morning wash window (flexible)',
      durationMinutes: 25,
      minimumDurationMinutes: 10,
      frequencyLabel: `${washDays.length}× weekly`,
      weekdays: washDays,
      instructions: [
        'Detangle gently from ends upward with wide-tooth comb before wetting.',
        'Dilute TRESemmé Shampoo and massage softly onto scalp only with fingertips (avoid nails on itchy areas).',
        'Apply Sunsilk Conditioner on mid-lengths to ends for 2–3 min; rinse with cool/lukewarm water.',
        'Squeeze excess water with a soft cotton T-shirt/microfiber towel and apply a pea-sized drop of Livon / Indulekha serum on damp lengths.',
      ],
      minimumSteps: [
        'Quick diluted scalp wash + conditioner on ends only.',
        'Gentle squeeze-dry + light serum on lengths.',
      ],
      beginnerExercises: [],
      productsUsed: hairProfile.existingProducts.filter((p) => !/oil|mask/i.test(p)),
      notes: evaluateDermSafetyFlag(hairProfile)
        ? 'Persistent dandruff, flaking, itching, and thinning are flagged for optional dermatologist assessment — LifeOS does not diagnose or promise regrowth.'
        : 'Keep scalp gentle and avoid hot water.',
      sortOrder: 20,
    },
    {
      domain: 'haircare',
      slot: 'evening',
      title: 'Light Hair-Length Oiling & Scalp Check',
      windowLabel: 'Flexible evening window (pre-wash care)',
      durationMinutes: 10,
      minimumDurationMinutes: 3,
      frequencyLabel: `${oilDays.length}× weekly`,
      weekdays: oilDays,
      instructions: [
        'Warm a small amount of your homemade oil blend (castor, coconut, almond, rosemary, argan) lightly in palms.',
        'Focus primarily on dry mid-lengths and ends to reduce frizz.',
        'With visible dandruff/itching, consider keeping scalp oiling light and short (1–2 hours before morning wash) rather than heavy overnight buildup — approve any change yourself.',
        'Braid loosely before sleep to minimize friction and tangling.',
      ],
      minimumSteps: [
        'Apply 2–3 drops of oil on dry ends + loose braid.',
      ],
      beginnerExercises: [],
      productsUsed: hairProfile.existingProducts.filter((p) => /oil/i.test(p)),
      notes: 'Note how itching/flakes react the day after oiling so the Sunday review can spot patterns.',
      sortOrder: 75,
    },
    {
      domain: 'haircare',
      slot: 'weekly',
      title: 'Deep Conditioning Hair Mask',
      windowLabel: 'Weekend morning wash window',
      durationMinutes: 20,
      minimumDurationMinutes: 5,
      frequencyLabel: 'Weekly (Saturday)',
      weekdays: [6],
      instructions: [
        "After shampooing, apply L'Oréal Hair Mask from mid-lengths to ends (avoid heavy buildup on scalp).",
        'Leave for 5–10 minutes while completing body care, then rinse thoroughly.',
        'Air-dry gently without heat styling to preserve your natural wavy pattern.',
      ],
      minimumSteps: [
        'Swap regular conditioner for 3-minute mask on ends.',
      ],
      beginnerExercises: [],
      productsUsed: hairProfile.existingProducts.filter((p) => /mask/i.test(p)),
      notes: 'Supports frizz management on shoulder-to-mid-back wavy hair.',
      sortOrder: 25,
    },

    // YOGA & MOBILITY (daily short flow, including gym days)
    {
      domain: 'yoga',
      slot: 'morning',
      title: 'Daily Yoga & Dance Mobility Flow',
      windowLabel: fitnessProfile.preferBeforeCollege
        ? 'Before college (flexible 10–15 min)'
        : 'Flexible daily window',
      durationMinutes: 12,
      minimumDurationMinutes: 6,
      frequencyLabel: 'Daily (short even on gym days)',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      instructions: [
        'Neck rolls, shoulder circles & gentle spinal waves (2 min).',
        'Cat-Cow + Child’s Pose to decompress back & hips (3 min).',
        'Low lunge hip-flexor opener & seated hamstring stretch for Kathak mobility (4 min).',
        '5 slow rounds of belly breathing to lower stress and sharpen posture (3 min).',
      ],
      minimumSteps: [
        'Cat-Cow (1 min), forward fold + shoulder opener (2 min), 5 slow breaths (2 min).',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Priority #1 is flexibility & gentle consistency. On hectic days, the 6-minute flow counts fully.',
      sortOrder: 15,
    },

    // FITNESS (exact weekly template)
    {
      domain: 'fitness',
      slot: 'morning',
      title: 'Strength Training A (Full-Body Beginner)',
      windowLabel: 'Before college — Hostel gym (flexible 25–30 min)',
      durationMinutes: Math.min(30, fitnessProfile.sessionMinutesMax || 30),
      minimumDurationMinutes: 12,
      frequencyLabel: 'Weekly (Monday)',
      weekdays: [1],
      instructions: [
        'Warm up 3–4 minutes: arm circles, bodyweight hip hinges, marching in place.',
        'Complete beginner sets below at a calm, controlled tempo (leave 2–3 reps in reserve).',
        'Cool down with 2–3 min shoulder & hamstring stretching.',
      ],
      minimumSteps: [
        '1 round of squats, incline push-ups & glute bridges + gentle stretch (12 min).',
      ],
      beginnerExercises: BEGINNER_STRENGTH_A,
      productsUsed: [],
      notes: 'Priority order: 1. Flexibility, 2. Strength, 3. Weight management. Increase difficulty only when recovery & energy feel steady.',
      sortOrder: 30,
    },
    {
      domain: 'fitness',
      slot: 'morning',
      title: 'Yoga & Pilates (Core, Posture & Flexibility)',
      windowLabel: 'Before college / flexible (20–30 min)',
      durationMinutes: 25,
      minimumDurationMinutes: 10,
      frequencyLabel: 'Weekly (Tuesday)',
      weekdays: [2],
      instructions: [
        'Pilates Hundred prep & pelvic tilts for core awareness (5 min).',
        'Bird-Dog & Glute Bridge holds for posture stability (8 min).',
        'Sun Salutation A (slow beginner pace) + hip/hamstring mobility (10 min).',
        'Savasana / breathing reset (2 min).',
      ],
      minimumSteps: [
        'Cat-Cow + 8 Bird-Dogs per side + 2-min deep breathing.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Complements Kathak posture and builds core stamina gently.',
      sortOrder: 30,
    },
    {
      domain: 'fitness',
      slot: 'morning',
      title: 'Strength Training B (Posture & Lower Body)',
      windowLabel: 'Before college — Hostel gym (flexible 25–30 min)',
      durationMinutes: Math.min(30, fitnessProfile.sessionMinutesMax || 30),
      minimumDurationMinutes: 12,
      frequencyLabel: 'Weekly (Thursday)',
      weekdays: [4],
      instructions: [
        'Warm up 3–4 minutes: torso twists, ankle rolls, light glute activation.',
        'Perform beginner Strength B exercises with full control and steady breathing.',
        'Finish with calves, ankles & chest opener stretches.',
      ],
      minimumSteps: [
        '1 round of RDLs, reverse lunges & wall/band pulls + ankle stretch (12 min).',
      ],
      beginnerExercises: BEGINNER_STRENGTH_B,
      productsUsed: [],
      notes: 'Ankle & posterior chain strength support Kathak footwork and posture.',
      sortOrder: 30,
    },
    {
      domain: 'fitness',
      slot: 'flexible',
      title: 'Walking / Active Recovery',
      windowLabel: 'Flexible weekend window (20–30 min)',
      durationMinutes: 25,
      minimumDurationMinutes: 10,
      frequencyLabel: 'Weekly (Saturday)',
      weekdays: [6],
      instructions: [
        'Easy-to-moderate outdoor walk (music or quiet recharge).',
        'Keep pace conversational — supports stamina, mood & sleep without fatigue.',
        'Finish with 3 min calf & hip stretches.',
      ],
      minimumSteps: [
        '10-minute gentle walk around campus or hostel.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Low-impact recovery that balances the weekday strength and Kathak schedule.',
      sortOrder: 35,
    },
    {
      domain: 'fitness',
      slot: 'flexible',
      title: 'Rest & Gentle Full-Body Stretching',
      windowLabel: 'Sunday relaxed window (15–20 min)',
      durationMinutes: 15,
      minimumDurationMinutes: 5,
      frequencyLabel: 'Weekly (Sunday)',
      weekdays: [0],
      instructions: [
        'No heavy training today — honor recovery.',
        'Gentle seated twist, butterfly hip opener, calves, shoulders & spine decompression.',
      ],
      minimumSteps: [
        '5 min comfortable floor or bed stretching.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Recovery is part of progress, never a missed workout.',
      sortOrder: 35,
    },

    // KATHAK (Wed & Fri, rotating focus — no regular theory revision)
    {
      domain: 'kathak',
      slot: 'evening',
      title: 'Kathak Practice Session',
      windowLabel: 'Flexible afternoon/evening window (~90–120 min)',
      durationMinutes: 90,
      minimumDurationMinutes: 15,
      frequencyLabel: 'Wednesday & Friday',
      weekdays: kathakDays,
      instructions: [
        'Quick ankle, knee, hip & wrist warm-up (5 min).',
        `Rotate focus across: ${hobbiesProfile.kathakFocusRotation.join(' • ')}.`,
        'Wednesday: Emphasize technique (Tatkar, Chakkars, Taal/rhythm).',
        'Friday: Emphasize expression & mobility (Hastaks, Abhinaya, full choreography/repertoire + cool-down).',
      ],
      minimumSteps: [
        '10 min gentle tatkar warm-up + 5 min hastaks or favorite tukda.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: '3–4 hours weekly total across Wed & Fri. Regular theory revision is intentionally skipped.',
      sortOrder: 45,
    },

    // CREATIVE HOBBIES
    {
      domain: 'creative',
      slot: 'flexible',
      title: 'Kathak Choreography & Creative Flow',
      windowLabel: 'Flexible afternoon/evening window (30–40 min)',
      durationMinutes: 35,
      minimumDurationMinutes: 10,
      frequencyLabel: `${hobbiesProfile.kathakChoreoSessionsPerWeek}× weekly (Tue & Sat)`,
      weekdays: [2, 6],
      instructions: [
        'Explore a musical phrase, movement idea, or short choreography clip.',
        'No rigid content-production pressure — keep it playful and creative.',
      ],
      minimumSteps: [
        'Save 1 music reference or jot a 2-line movement idea.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Two relaxed sessions weekly without separate production overhead.',
      sortOrder: 50,
    },
    {
      domain: 'creative',
      slot: 'flexible',
      title: 'Video Editing Session',
      windowLabel: 'Flexible evening / weekend window (45 min)',
      durationMinutes: hobbiesProfile.videoEditingMinutes || 45,
      minimumDurationMinutes: 10,
      frequencyLabel: `${hobbiesProfile.videoEditingSessionsPerWeek}× weekly (Thu & Sun)`,
      weekdays: [4, 0],
      instructions: [
        'Pick one clip/timeline milestone: rough cut, rhythm sync, or color polish.',
        'Wrap up cleanly when the 45-min block ends so late-night energy stays balanced.',
      ],
      minimumSteps: [
        'Import footage or make one rough trim pass (10 min).',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Scheduled twice weekly for 45 minutes.',
      sortOrder: 52,
    },
    {
      domain: 'creative',
      slot: 'flexible',
      title: 'Photography & Creative Design',
      windowLabel: 'Flexible weekend / light day window (30–40 min)',
      durationMinutes: 35,
      minimumDurationMinutes: 10,
      frequencyLabel: `${hobbiesProfile.photographySessionsPerWeek}× weekly (Mon & Sat)`,
      weekdays: [1, 6],
      instructions: [
        'Practice framing, light study, poster/layout sketch, or photo curation.',
        'Save favorites to your personal reference folder.',
      ],
      minimumSteps: [
        'Take 3 intentional photos or save 2 visual inspiration references.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Two light creative design sessions per week.',
      sortOrder: 54,
    },

    // READING (daily)
    {
      domain: 'reading',
      slot: 'night',
      title: 'Daily Reading',
      windowLabel: 'Flexible evening / wind-down window (15–20 min)',
      durationMinutes: 15,
      minimumDurationMinutes: 5,
      frequencyLabel: 'Daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      instructions: [
        'Read fiction, non-fiction, or anything enjoyable away from study pressure.',
        'Leave a bookmark without worrying about page counts.',
      ],
      minimumSteps: [
        'Read 2–3 pages (5 minutes).',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Consistent low-friction daily joy.',
      sortOrder: 80,
    },

    // JOURNALING (nightly)
    {
      domain: 'journaling',
      slot: 'night',
      title: 'Night Journaling & Quick Check-in',
      windowLabel: 'Before sleep (5–10 min)',
      durationMinutes: 8,
      minimumDurationMinutes: 2,
      frequencyLabel: 'Nightly',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      instructions: [
        'Write 3 brief lines: what went well, how energy/mood felt, and one gentle intention for tomorrow.',
        'Log mood, energy, skin/scalp notes inside the Daily Routine Check-in.',
      ],
      minimumSteps: [
        'Write 1 honest sentence about today (2 minutes).',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Pairs naturally with late-night calm wind-down.',
      sortOrder: 85,
    },

    // GROOMING & PERSONAL RESET (weekly)
    {
      domain: 'grooming',
      slot: 'weekly',
      title: 'Weekly Personal Reset & Grooming',
      windowLabel: 'Sunday relaxed window (flexible 35–45 min)',
      durationMinutes: 40,
      minimumDurationMinutes: 10,
      frequencyLabel: 'Weekly (Sunday)',
      weekdays: [0],
      instructions: [
        'Laundry & fresh pillowcase / towel swap.',
        'Tidy desk & room reset for a calm start to Monday.',
        'Nail care, body exfoliation/lotion & basic grooming.',
        'Complete your 3-minute Sunday Weekly Check-in inside LifeOS.',
      ],
      minimumSteps: [
        'Fresh pillowcase + 5-minute desk tidy + quick Sunday check-in.',
      ],
      beginnerExercises: [],
      productsUsed: [],
      notes: 'Groups weekly life-maintenance once instead of scattering daily chores.',
      sortOrder: 95,
    },
  ];

  return items;
}

export interface AdaptiveSuggestionDraft {
  domain: RoutineDomain | 'all';
  feedbackType: string;
  message: string;
  suggestionText: string;
  proposedChange: Record<string, unknown>;
}

/**
 * Transparent, approval-gated hybrid adaptation engine.
 * - Timings/windows can adjust automatically.
 * - Substantive activity/duration/intensity/product changes ALWAYS require approval.
 * - Never changes skincare products, active ingredients, medications or diagnoses.
 */
export function buildWeeklyAdaptationAnalysis(params: {
  items: Array<{
    id: string;
    domain: string;
    title: string;
    durationMinutes: number;
    minimumDurationMinutes: number;
    weekdays: number[];
    isActive: boolean;
  }>;
  instances: Array<{
    itemId: string;
    date: string;
    status: string;
    skipReason: string;
    actualMinutes: number | null;
  }>;
  dailyFeedbacks: Array<{
    date: string;
    energy: number | null;
    stress: number | null;
    sleepQuality: number | null;
    soreness: number | null;
    skinCondition: string;
    scalpCondition: string;
    hairFallPerception: string;
  }>;
  weekAnswers: Record<string, unknown>;
  hairProfile?: LifestyleHairProfile | null;
}) {
  const { items, instances, dailyFeedbacks, weekAnswers, hairProfile } = params;
  const activeItems = items.filter((i) => i.isActive);
  const byItem = new Map(activeItems.map((i) => [i.id, i]));

  const completedOrMin = instances.filter((x) => x.status === 'completed' || x.status === 'minimum');
  const skipped = instances.filter((x) => x.status === 'skipped');
  const trackedTotal = completedOrMin.length + skipped.length;
  const completionPct = trackedTotal > 0 ? Math.round((completedOrMin.length / trackedTotal) * 100) : 0;

  const domainCounts = new Map<string, { done: number; min: number; skipped: number }>();
  const skipReasonsMap = new Map<string, number>();
  for (const inst of instances) {
    const item = byItem.get(inst.itemId);
    if (!item) continue;
    const cur = domainCounts.get(item.domain) || { done: 0, min: 0, skipped: 0 };
    if (inst.status === 'completed') cur.done += 1;
    else if (inst.status === 'minimum') cur.min += 1;
    else if (inst.status === 'skipped') {
      cur.skipped += 1;
      const r = inst.skipReason?.trim() || 'Not specified';
      skipReasonsMap.set(r, (skipReasonsMap.get(r) || 0) + 1);
    }
    domainCounts.set(item.domain, cur);
  }

  const domainCompletion = Array.from(domainCounts.entries()).map(([domain, c]) => {
    const denom = c.done + c.min + c.skipped;
    return {
      domain,
      completed: c.done,
      minimum: c.min,
      skipped: c.skipped,
      pct: denom > 0 ? Math.round(((c.done + c.min) / denom) * 100) : 0,
    };
  });

  const improvements: string[] = [];
  const difficulties: string[] = [];
  const suggestedAdjustments: AdaptiveSuggestionDraft[] = [];

  for (const dc of domainCompletion) {
    if (dc.pct >= 75 && dc.completed + dc.minimum >= 2) {
      improvements.push(`Strong consistency in ${dc.domain} (${dc.pct}%, minimum-mode wins counted).`);
    }
    if (dc.skipped >= 2) {
      difficulties.push(`${dc.domain} was skipped ${dc.skipped} time(s) this week.`);
      suggestedAdjustments.push({
        domain: (dc.domain as RoutineDomain) || 'yoga',
        feedbackType: 'missed_pattern',
        message: `${dc.domain} was skipped ${dc.skipped} times this week.`,
        suggestionText: `Shorten your ${dc.domain} sessions temporarily or shift to a more flexible window so it feels lighter? (Approval required before changing routine.)`,
        proposedChange: { action: 'reduce_domain_duration', domain: dc.domain, factor: 0.75 },
      });
    }
  }

  // Average recovery signals
  const energies = dailyFeedbacks.map((f) => f.energy).filter((n): n is number => typeof n === 'number');
  const stresses = dailyFeedbacks.map((f) => f.stress).filter((n): n is number => typeof n === 'number');
  const sorenessVals = dailyFeedbacks.map((f) => f.soreness).filter((n): n is number => typeof n === 'number');
  const avgEnergy = energies.length ? +(energies.reduce((a, b) => a + b, 0) / energies.length).toFixed(1) : null;
  const avgStress = stresses.length ? +(stresses.reduce((a, b) => a + b, 0) / stresses.length).toFixed(1) : null;
  const avgSoreness = sorenessVals.length ? +(sorenessVals.reduce((a, b) => a + b, 0) / sorenessVals.length).toFixed(1) : null;

  if ((avgEnergy !== null && avgEnergy <= 2.4) || (avgStress !== null && avgStress >= 4) || (avgSoreness !== null && avgSoreness >= 4)) {
    difficulties.push('Energy, stress, or soreness signals suggest heavier recovery load this week.');
    suggestedAdjustments.push({
      domain: 'fitness',
      feedbackType: 'too_long',
      message: 'Your logged energy/stress/soreness points to higher fatigue this week.',
      suggestionText: 'Temporarily trim strength & fitness durations by ~20% for next week while keeping short daily yoga? (Requires your approval.)',
      proposedChange: { action: 'reduce_domain_duration', domain: 'fitness', factor: 0.8 },
    });
  } else if (avgEnergy !== null && avgEnergy >= 3.8 && (avgSoreness === null || avgSoreness <= 2.5)) {
    const fitnessStats = domainCounts.get('fitness');
    if (fitnessStats && fitnessStats.done >= 3) {
      improvements.push('Solid fitness completion with steady recovery & energy.');
      suggestedAdjustments.push({
        domain: 'fitness',
        feedbackType: 'helpful',
        message: 'Your fitness performance and recovery looked steady this week.',
        suggestionText: 'Optionally add +1–2 reps per set or +5 minutes to your beginner workouts next week? (Approval required.)',
        proposedChange: { action: 'gentle_fitness_progression', addMinutes: 5 },
      });
    }
  }

  // Skin / Scalp non-diagnostic observation check (never alters products automatically!)
  const irritatedSkin = dailyFeedbacks.filter((f) => /tight|irritat|itch|burn|flake|dry/i.test(f.skinCondition)).length;
  const scalpIssues = dailyFeedbacks.filter((f) => /dandruff|flake|itch|dry/i.test(f.scalpCondition)).length;
  if (irritatedSkin >= 2) {
    difficulties.push(`Skin felt dry, tight, or irritated on ${irritatedSkin} logged day(s).`);
    suggestedAdjustments.push({
      domain: 'skincare',
      feedbackType: 'irritation',
      message: `You logged skin dryness/tightness/irritation on ${irritatedSkin} day(s).`,
      suggestionText: 'Consider switching to the gentle cleanse + moisturizer + sunscreen minimum flow for a few days. LifeOS never changes your products or actives automatically; consult a dermatologist if persistent.',
      proposedChange: { action: 'flag_minimum_skincare', domain: 'skincare' },
    });
  }
  if (scalpIssues >= 2 || (hairProfile && evaluateDermSafetyFlag(hairProfile))) {
    suggestedAdjustments.push({
      domain: 'haircare',
      feedbackType: 'irritation',
      message: 'Ongoing scalp flaking, itching, or noticeable hair thinning was logged.',
      suggestionText: 'Consider a dermatologist assessment for persistent scalp symptoms. LifeOS never diagnoses or promises regrowth, and will not change your hair products without your approval.',
      proposedChange: { action: 'note_derm_review', domain: 'haircare' },
    });
  }

  const exhaustingNote = typeof weekAnswers['exhausting'] === 'string' ? weekAnswers['exhausting'].trim() : '';
  if (exhaustingNote) {
    difficulties.push(`Reported tiring routine: ${exhaustingNote}`);
  }

  if (improvements.length === 0 && completedOrMin.length > 0) {
    improvements.push(`You showed up ${completedOrMin.length} time(s) this week — every gentle or minimum check-in counts.`);
  }

  const missedActivities = skipped.slice(0, 10).map((s) => ({
    title: byItem.get(s.itemId)?.title || 'Activity',
    domain: byItem.get(s.itemId)?.domain || 'routine',
    date: s.date,
    reason: s.skipReason || 'Not specified',
  }));

  const upcomingPrioritiesRaw = typeof weekAnswers['nextWeekPriorities'] === 'string' ? weekAnswers['nextWeekPriorities'].trim() : '';
  const upcomingPriorities = upcomingPrioritiesRaw
    ? upcomingPrioritiesRaw.split(/[\n,;]+/).map((p) => p.trim()).filter(Boolean).slice(0, 6)
    : ['Keep short daily yoga steady', 'Maintain AM/PM barrier-gentle skincare', 'Honor recovery when energy dips'];

  return {
    completionPct,
    completedCount: completedOrMin.length,
    minimumCount: completedOrMin.filter((x) => x.status === 'minimum').length,
    skippedCount: skipped.length,
    avgEnergy,
    avgStress,
    avgSoreness,
    domainCompletion,
    skipReasons: Array.from(skipReasonsMap.entries()).map(([reason, count]) => ({ reason, count })),
    improvements,
    difficulties,
    missedActivities,
    suggestedAdjustments,
    upcomingPriorities,
    disclaimer:
      'Routine insights track consistency and self-reported patterns only — they do not guarantee skin improvement, hair growth, or weight loss and are not medical advice.',
  };
}
