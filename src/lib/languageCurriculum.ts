export const SUPPORTED_LANGUAGES = ['French', 'Tamil', 'Sanskrit', 'German', 'Spanish'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function isSupportedLanguage(val: unknown): val is SupportedLanguage {
  return typeof val === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(val);
}

export type LessonSkillType =
  | 'vocabulary'
  | 'grammar'
  | 'reading'
  | 'writing'
  | 'listening'
  | 'speaking'
  | 'assessment'
  | 'pronunciation';

export interface CurriculumLesson {
  key: string;
  title: string;
  skillType: LessonSkillType;
  topics: string[];
  vocabularyFocus: string[];
  grammarFocus: string[];
  exercisePrompt: string;
  completionCriteria: string;
  trackLabel?: string; // e.g., Spoken Tamil / Reading Tamil / Writing Tamil / Listening Comprehension
}

export interface CurriculumUnit {
  key: string;
  title: string;
  summary: string;
  lessons: CurriculumLesson[];
}

export interface CurriculumLevel {
  code: string;
  label: string;
  framework: 'CEFR' | 'Custom';
  description: string;
  units: CurriculumUnit[];
}

export interface BuiltInResource {
  title: string;
  url: string;
  description: string;
  category: string;
}

export interface LanguageMeta {
  language: SupportedLanguage;
  nativeName: string;
  flag: string;
  accentClass: string;
  framework: 'CEFR' | 'Custom';
  frameworkLabel: string;
  levels: CurriculumLevel[];
  duolingoCourseUrl?: string;
  duolingoProviderKey?: string;
  resources: BuiltInResource[];
  skillTracks?: string[];
  levelOptions: string[];
}

const FRENCH_LEVELS: CurriculumLevel[] = [
  {
    code: 'A1',
    label: 'A1 — Breakthrough',
    framework: 'CEFR',
    description: 'Essential greetings, sounds, everyday survival expressions, and core present-tense patterns.',
    units: [
      {
        key: 'fr-a1-u1',
        title: 'Foundations & Pronunciation',
        summary: 'French vowel sounds, nasal vowels, liaisons, greetings, and introductions.',
        lessons: [
          {
            key: 'fr-a1-u1-l1',
            title: 'Alphabet, accents & nasal vowels',
            skillType: 'pronunciation',
            topics: ['Accent aigu/grave/circonflexe', 'Silent final consonants', 'Basic liaison'],
            vocabularyFocus: ['Bonjour', 'Merci', 'S’il vous plaît', 'Au revoir'],
            grammarFocus: ['Letter-sound mapping', 'Cedilla (ç)'],
            exercisePrompt: 'Read 10 French words aloud marking silent final letters.',
            completionCriteria: 'Pronounce accents and common liaisons clearly.',
          },
          {
            key: 'fr-a1-u1-l2',
            title: 'Introducing yourself & numbers',
            skillType: 'speaking',
            topics: ['Name, city, age, nationality', 'Numbers 0–60', 'Formal vs informal (tu/vous)'],
            vocabularyFocus: ['Je m’appelle', 'J’habite à', 'Étudiant(e)', 'Enchanté(e)'],
            grammarFocus: ['Subject pronouns', 'Être & Avoir in present tense'],
            exercisePrompt: 'Record or practice a 4-sentence self-introduction.',
            completionCriteria: 'Introduce yourself smoothly using être, avoir, and s’appeler.',
          },
        ],
      },
      {
        key: 'fr-a1-u2',
        title: 'Articles, Nouns & Daily Life',
        summary: 'Gender agreement, regular verbs, and describing everyday routines.',
        lessons: [
          {
            key: 'fr-a1-u2-l1',
            title: 'Definite & indefinite articles + gender',
            skillType: 'grammar',
            topics: ['le/la/l’/les', 'un/une/des', 'Noun gender clues', 'Basic plurals'],
            vocabularyFocus: ['Classroom objects', 'Food basics', 'Home & furniture'],
            grammarFocus: ['Gender agreement', 'Adjective placement basics'],
            exercisePrompt: 'Classify 20 nouns with the correct un/une and le/la articles.',
            completionCriteria: '80%+ accuracy on gender and article pairing.',
          },
          {
            key: 'fr-a1-u2-l2',
            title: 'Regular -er verbs & simple questions',
            skillType: 'writing',
            topics: ['Present tense -er conjugation', 'Negation (ne...pas)', 'Est-ce que questions'],
            vocabularyFocus: ['Parler', 'Aimer', 'Travailler', 'Habiter', 'Étudier'],
            grammarFocus: ['Present tense conjugation', 'Negation brackets'],
            exercisePrompt: 'Write a 6-sentence paragraph about your weekday routine.',
            completionCriteria: 'Conjugate -er verbs and form negative sentences accurately.',
          },
          {
            key: 'fr-a1-u2-l3',
            title: 'A1 Checkpoint Assessment',
            skillType: 'assessment',
            topics: ['Self-intro', 'Time & ordering', 'Present tense review'],
            vocabularyFocus: ['Core 150 A1 words'],
            grammarFocus: ['Être, avoir, aller, -er verbs, articles'],
            exercisePrompt: 'Complete a timed mini-quiz and write a short café dialogue.',
            completionCriteria: 'Score 75%+ or note weak topics for revision.',
          },
        ],
      },
    ],
  },
  {
    code: 'A2',
    label: 'A2 — Waystage',
    framework: 'CEFR',
    description: 'Past and near-future narration, travel scenarios, shopping, and simple opinions.',
    units: [
      {
        key: 'fr-a2-u1',
        title: 'Past & Future Narration',
        summary: 'Talking about yesterday, plans ahead, and habitual past events.',
        lessons: [
          {
            key: 'fr-a2-u1-l1',
            title: 'Passé composé with avoir & être',
            skillType: 'grammar',
            topics: ['Past participles', 'DR & MRS VANDERTRAMP verbs', 'Agreement with être'],
            vocabularyFocus: ['Hier', 'La semaine dernière', 'Déjà', 'Jamais'],
            grammarFocus: ['Auxiliary choice', 'Past negation'],
            exercisePrompt: 'Summarize what you did last weekend in 6 sentences.',
            completionCriteria: 'Use avoir/être auxiliaries accurately.',
          },
          {
            key: 'fr-a2-u1-l2',
            title: 'Futur proche & listening in travel contexts',
            skillType: 'listening',
            topics: ['Aller + infinitive', 'Train/bus announcements', 'Directions & tickets'],
            vocabularyFocus: ['Billet', 'Gare', 'Quai', 'En retard', 'À tout à l’heure'],
            grammarFocus: ['Futur proche vs présent'],
            exercisePrompt: 'Listen to a short travel clip and note departure time and platform.',
            completionCriteria: 'Capture key factual details from slow French audio.',
          },
        ],
      },
    ],
  },
  {
    code: 'B1',
    label: 'B1 — Threshold',
    framework: 'CEFR',
    description: 'Independent conversation, imparfait vs passé composé, pronouns, and structured paragraphs.',
    units: [
      {
        key: 'fr-b1-u1',
        title: 'Storytelling & Nuance',
        summary: 'Combining past tenses, object pronouns, and giving reasoned opinions.',
        lessons: [
          {
            key: 'fr-b1-u1-l1',
            title: 'Imparfait vs Passé composé',
            skillType: 'reading',
            topics: ['Background descriptions vs completed actions', 'Narrative connectors'],
            vocabularyFocus: ['Pendant que', 'Soudain', 'D’abord', 'Ensuite', 'Finalement'],
            grammarFocus: ['Aspect distinction in past narration'],
            exercisePrompt: 'Read a short French story and label each verb as imparfait or passé composé.',
            completionCriteria: 'Justify tense choice for 80% of clauses.',
          },
          {
            key: 'fr-b1-u1-l2',
            title: 'Object pronouns (COD/COI/y/en) & opinion essays',
            skillType: 'writing',
            topics: ['Direct & indirect object pronouns', 'Pronoun placement', 'Expressing viewpoints'],
            vocabularyFocus: ['À mon avis', 'Cependant', 'En revanche', 'Par conséquent'],
            grammarFocus: ['Pronoun order before verbs and infinitives'],
            exercisePrompt: 'Write a 150-word opinion response on technology and study habits.',
            completionCriteria: 'Clear structure with accurate connectors.',
          },
        ],
      },
    ],
  },
  {
    code: 'B2',
    label: 'B2 — Vantage',
    framework: 'CEFR',
    description: 'Subjunctive mood, nuanced argumentation, authentic media comprehension, and fluency.',
    units: [
      {
        key: 'fr-b2-u1',
        title: 'Argumentation & Subjunctive',
        summary: 'Debating ideas, understanding news broadcasts, and complex syntax.',
        lessons: [
          {
            key: 'fr-b2-u1-l1',
            title: 'Subjonctif présent & hypothesis (si clauses)',
            skillType: 'grammar',
            topics: ['Necessity, emotion, doubt triggers', 'Conditionnel présent/passé'],
            vocabularyFocus: ['Il faut que', 'Bien que', 'À moins que', 'Si j’avais su'],
            grammarFocus: ['Indicative vs subjunctive', 'Si-clause sequence'],
            exercisePrompt: 'Write 8 sentences contrasting necessity, doubt, and hypothetical results.',
            completionCriteria: 'Consistent mood selection with common triggers.',
          },
          {
            key: 'fr-b2-u1-l2',
            title: 'Authentic listening & summary speaking',
            skillType: 'speaking',
            topics: ['Podcast/news comprehension', 'Oral summary & counter-argument'],
            vocabularyFocus: ['Nuance & hedging phrases'],
            grammarFocus: ['Reported speech (discours indirect)'],
            exercisePrompt: 'Listen to a 3-minute clip and deliver a 90-second oral summary.',
            completionCriteria: 'Summarize main thesis and two supporting points.',
          },
        ],
      },
    ],
  },
  {
    code: 'C1',
    label: 'C1 — Effective Operational',
    framework: 'CEFR',
    description: 'Idiomatic expression, formal registers, literature excerpts, and persuasive essays.',
    units: [
      {
        key: 'fr-c1-u1',
        title: 'Registers, Precision & Synthesis',
        summary: 'Mastering academic and professional French across spoken and written formats.',
        lessons: [
          {
            key: 'fr-c1-u1-l1',
            title: 'Synthèse de documents & formal discourse',
            skillType: 'writing',
            topics: ['Synthesizing opposing sources', 'Nominalization', 'Register shifts'],
            vocabularyFocus: ['Academic connectors & idiomatic collocations'],
            grammarFocus: ['Participial clauses', 'Subtle negation'],
            exercisePrompt: 'Draft a 250-word synthesis comparing two viewpoints on education.',
            completionCriteria: 'Neutral, well-structured C1-register prose.',
          },
        ],
      },
    ],
  },
  {
    code: 'C2',
    label: 'C2 — Mastery',
    framework: 'CEFR',
    description: 'Near-native stylistic command, literary appreciation, humor, and effortless nuance.',
    units: [
      {
        key: 'fr-c2-u1',
        title: 'Mastery & Independent Exploration',
        summary: 'Analyzing literature, rhetoric, and spontaneous nuanced debate.',
        lessons: [
          {
            key: 'fr-c2-u1-l1',
            title: 'Literary style & rhetorical analysis',
            skillType: 'reading',
            topics: ['Passé simple recognition', 'Stylistic devices', 'Cultural allusions'],
            vocabularyFocus: ['Rare idioms, register precision'],
            grammarFocus: ['Literary tense harmony'],
            exercisePrompt: 'Analyze tone, syntax, and register in a classic French prose passage.',
            completionCriteria: 'Articulate subtle stylistic nuances independently.',
          },
        ],
      },
    ],
  },
];

const GERMAN_LEVELS: CurriculumLevel[] = [
  {
    code: 'A1',
    label: 'A1 — Breakthrough',
    framework: 'CEFR',
    description: 'Pronunciation, grammatical gender, Nominativ/Akkusativ basics, and daily survival German.',
    units: [
      {
        key: 'de-a1-u1',
        title: 'Alphabet, Sounds & First Sentences',
        summary: 'Umlauts, eszett, ch/sch sounds, greetings, and V2 word order.',
        lessons: [
          {
            key: 'de-a1-u1-l1',
            title: 'Alphabet, umlauts (ä, ö, ü, ß) & pronunciation',
            skillType: 'pronunciation',
            topics: ['ei vs ie', 'ich-Laut vs ach-Laut', 'sch, sp, st', 'Final devoicing'],
            vocabularyFocus: ['Guten Tag', 'Hallo', 'Danke', 'Bitte', 'Tschüss'],
            grammarFocus: ['Noun capitalization rule'],
            exercisePrompt: 'Read 12 German words contrasting ei/ie and umlaut vowels aloud.',
            completionCriteria: 'Distinguish ei/ie and umlauts accurately.',
          },
          {
            key: 'de-a1-u1-l2',
            title: 'Articles, grammatical gender (der/die/das) & plurals',
            skillType: 'grammar',
            topics: ['der/die/das', 'ein/eine', 'Common plural endings (-e, -er, -en, -s)', 'Gender suffixes'],
            vocabularyFocus: ['Classroom, home, everyday nouns (always with article)'],
            grammarFocus: ['Definite vs indefinite articles', 'Kein negation'],
            exercisePrompt: 'Create flashcards for 20 nouns ALWAYS paired with their article and plural.',
            completionCriteria: 'Recall articles and plurals with 80% accuracy.',
          },
          {
            key: 'de-a1-u1-l3',
            title: 'Present-tense verb conjugation & V2 word order',
            skillType: 'writing',
            topics: ['Regular verb endings', 'sein & haben', 'Stem-vowel change verbs', 'Verb in position 2'],
            vocabularyFocus: ['lernen', 'wohnen', 'sprechen', 'fahren', 'machen'],
            grammarFocus: ['V2 statement rule', 'Yes/No question inversion'],
            exercisePrompt: 'Write 8 sentences shifting time expressions to position 1 while keeping the verb second.',
            completionCriteria: 'Consistent verb-second word order.',
          },
        ],
      },
      {
        key: 'de-a1-u2',
        title: 'Akkusativ & Everyday Conversations',
        summary: 'Direct objects, ordering food, telling time, and separable verbs.',
        lessons: [
          {
            key: 'de-a1-u2-l1',
            title: 'Nominativ vs Akkusativ introduction',
            skillType: 'grammar',
            topics: ['der → den / ein → einen', 'Common Akkusativ verbs', 'Direct object pronouns'],
            vocabularyFocus: ['kaufen', 'suchen', 'finden', 'brauchen', 'essen'],
            grammarFocus: ['Masculine Akkusativ shift'],
            exercisePrompt: 'Rewrite 10 sentences swapping subjects and masculine direct objects.',
            completionCriteria: 'Accurate der/den and ein/einen selection.',
          },
          {
            key: 'de-a1-u2-l2',
            title: 'A1 Checkpoint Assessment',
            skillType: 'assessment',
            topics: ['Introductions', 'Time & shopping', 'Articles & V2 order'],
            vocabularyFocus: ['Core 150 A1 German words'],
            grammarFocus: ['Nominativ, Akkusativ, present tense, kein/nicht'],
            exercisePrompt: 'Complete a timed vocabulary + case quiz and write a 6-sentence bio.',
            completionCriteria: 'Score 75%+ or flag weak case endings for revision.',
          },
        ],
      },
    ],
  },
  {
    code: 'A2',
    label: 'A2 — Waystage',
    framework: 'CEFR',
    description: 'Dativ case, separable verbs, Perfekt past tense, modal verbs, and practical dialogs.',
    units: [
      {
        key: 'de-a2-u1',
        title: 'Dativ, Modals & Perfekt',
        summary: 'Mastering indirect objects, everyday past narration, and expressing obligation/ability.',
        lessons: [
          {
            key: 'de-a2-u1-l1',
            title: 'Dativ case & two-way prepositions',
            skillType: 'grammar',
            topics: ['dem/der/den+n', 'Dativ verbs (helfen, danken, gefallen)', 'Wo (Dativ) vs Wohin (Akkusativ)'],
            vocabularyFocus: ['Location prepositions: in, auf, an, unter, neben'],
            grammarFocus: ['Dativ noun endings', 'Pronoun order'],
            exercisePrompt: 'Describe your room using 8 sentences contrasting static location and movement.',
            completionCriteria: 'Correct case selection for Wo vs Wohin.',
          },
          {
            key: 'de-a2-u1-l2',
            title: 'Perfekt tense (haben/sein) & speaking about yesterday',
            skillType: 'speaking',
            topics: ['Partizip II formation', 'Motion/change-of-state verbs with sein', 'Sentence bracket'],
            vocabularyFocus: ['gestern', 'vorgestern', 'letzte Woche', 'danach'],
            grammarFocus: ['Satzklammer (verb bracket)'],
            exercisePrompt: 'Narrate your previous day aloud using 6 Perfekt sentences.',
            completionCriteria: 'Partizip II placed correctly at the end of clauses.',
          },
        ],
      },
    ],
  },
  {
    code: 'B1',
    label: 'B1 — Threshold',
    framework: 'CEFR',
    description: 'Subordinate clauses, Präteritum, Konjunktiv II politeness, and adjective endings.',
    units: [
      {
        key: 'de-b1-u1',
        title: 'Subordinate Clauses & Adjective Declension',
        summary: 'Connecting complex thoughts smoothly with verb-final Nebensätze.',
        lessons: [
          {
            key: 'de-b1-u1-l1',
            title: 'weil, dass, wenn, obwohl & verb-final order',
            skillType: 'writing',
            topics: ['Subordinating conjunctions', 'Relative clauses', 'zu + Infinitiv'],
            vocabularyFocus: ['Reason, contrast, and condition connectors'],
            grammarFocus: ['Comma rules and verb-end placement'],
            exercisePrompt: 'Write a 150-word email giving reasons and alternatives for a schedule change.',
            completionCriteria: 'Accurate verb-final placement in subordinate clauses.',
          },
          {
            key: 'de-b1-u1-l2',
            title: 'Adjective endings & Genitiv essentials',
            skillType: 'grammar',
            topics: ['Weak/mixed/strong declension', 'Genitiv possession & prepositions (wegen, trotz)'],
            vocabularyFocus: ['Descriptive adjectives in daily speech'],
            grammarFocus: ['Case + gender + article matrix'],
            exercisePrompt: 'Drill 15 noun phrases across Nominativ, Akkusativ, Dativ, and Genitiv.',
            completionCriteria: '80% accuracy on common adjective endings.',
          },
        ],
      },
    ],
  },
  {
    code: 'B2',
    label: 'B2 — Vantage',
    framework: 'CEFR',
    description: 'Passive voice, Konjunktiv II/I, extended participial attributes, and workplace German.',
    units: [
      {
        key: 'de-b2-u1',
        title: 'Passive Voice & Complex Arguments',
        summary: 'Understanding formal articles, structuring debates, and abstract vocabulary.',
        lessons: [
          {
            key: 'de-b2-u1-l1',
            title: 'Vorgangspassiv, Zustandspassiv & Konjunktiv II',
            skillType: 'reading',
            topics: ['werden + Partizip II', 'Counterfactual wishes', 'Indirect speech basics'],
            vocabularyFocus: ['Academic & technical connectors'],
            grammarFocus: ['Passiv-Ersatzformen'],
            exercisePrompt: 'Read a short German news article and underline all passive constructions.',
            completionCriteria: 'Accurately paraphrase passive statements into active voice.',
          },
        ],
      },
    ],
  },
  {
    code: 'C1',
    label: 'C1 — Effective Operational',
    framework: 'CEFR',
    description: 'Funktionsverbgefüge, modal particles, academic essays, and rapid native media.',
    units: [
      {
        key: 'de-c1-u1',
        title: 'Nuance, Particles & Formal Writing',
        summary: 'Sounding natural with Modalpartikeln and writing crisp analytical German.',
        lessons: [
          {
            key: 'de-c1-u1-l1',
            title: 'Modal particles & Funktionsverbgefüge',
            skillType: 'listening',
            topics: ['doch, mal, halt, ja, eigentlich', 'Nominalized academic style'],
            vocabularyFocus: ['Stellung nehmen, in Frage stellen, zur Verfügung stehen'],
            grammarFocus: ['Extended participial phrases'],
            exercisePrompt: 'Identify how modal particles alter tone in 5 spoken clip transcripts.',
            completionCriteria: 'Explain speaker attitude accurately from particles.',
          },
        ],
      },
    ],
  },
  {
    code: 'C2',
    label: 'C2 — Mastery',
    framework: 'CEFR',
    description: 'Near-native precision across literature, scientific writing, humor, and dialects.',
    units: [
      {
        key: 'de-c2-u1',
        title: 'Stylistic Mastery',
        summary: 'Sustaining spontaneous complex argumentation and literary appreciation.',
        lessons: [
          {
            key: 'de-c2-u1-l1',
            title: 'Rhetoric, register & literary German',
            skillType: 'writing',
            topics: ['Subtle idiomatic precision', 'Essay structure & irony'],
            vocabularyFocus: ['Idioms & elevated lexicon'],
            grammarFocus: ['Complex stylistic inversion'],
            exercisePrompt: 'Draft a critical commentary on an essay or film in natural C2 German.',
            completionCriteria: 'Consistent nuance and native-like cohesion.',
          },
        ],
      },
    ],
  },
];

const SPANISH_LEVELS: CurriculumLevel[] = [
  {
    code: 'A1',
    label: 'A1 — Breakthrough',
    framework: 'CEFR',
    description: 'Phonetic spelling, gender & articles, ser vs estar basics, and core present tense.',
    units: [
      {
        key: 'es-a1-u1',
        title: 'Sounds, Greetings & Gender',
        summary: 'Clear Spanish vowels, stress rules, introductions, and noun-adjective agreement.',
        lessons: [
          {
            key: 'es-a1-u1-l1',
            title: 'Alphabet, vowels, ñ, rr & stress rules',
            skillType: 'pronunciation',
            topics: ['5 pure vowels', 'j/g/h/ll/ñ sounds', 'Written accent marks (tildes)'],
            vocabularyFocus: ['Hola', 'Buenos días', 'Gracias', 'Por favor', 'Hasta luego'],
            grammarFocus: ['Natural stress rules'],
            exercisePrompt: 'Read 12 Spanish words aloud focusing on crisp vowels and stress placement.',
            completionCriteria: 'Predict stress accurately on accented and unaccented words.',
          },
          {
            key: 'es-a1-u1-l2',
            title: 'Gender, articles & noun-adjective agreement',
            skillType: 'grammar',
            topics: ['el/la/los/las', 'un/una/unos/unas', 'Adjective placement after nouns', 'Plurals'],
            vocabularyFocus: ['Colors, sizes, classroom & home nouns'],
            grammarFocus: ['Masculine/feminine exceptions (-ma, -sión, -dad)'],
            exercisePrompt: 'Write 12 noun-adjective pairs converting singular to plural.',
            completionCriteria: 'Consistent number and gender agreement.',
          },
        ],
      },
      {
        key: 'es-a1-u2',
        title: 'Present Tense & Ser vs Estar',
        summary: 'Regular -ar/-er/-ir verbs, core irregulars, and expressing location vs identity.',
        lessons: [
          {
            key: 'es-a1-u2-l1',
            title: 'Present tense (-ar/-er/-ir) & ser vs estar',
            skillType: 'grammar',
            topics: ['Regular conjugations', 'tener, ir, hacer', 'Identity vs state/location'],
            vocabularyFocus: ['hablar', 'comer', 'vivir', 'estudiar', 'trabajar'],
            grammarFocus: ['Subject pronoun omission', 'DOCTOR vs PLACE heuristic'],
            exercisePrompt: 'Write 10 sentences contrasting ser and estar in everyday contexts.',
            completionCriteria: '80%+ accuracy on ser vs estar and verb endings.',
          },
          {
            key: 'es-a1-u2-l2',
            title: 'A1 Checkpoint Assessment',
            skillType: 'assessment',
            topics: ['Self-intro', 'Family & food', 'Present tense & agreement'],
            vocabularyFocus: ['Core 150 A1 Spanish words'],
            grammarFocus: ['ser/estar, gustar basics, articles'],
            exercisePrompt: 'Take a timed quiz and practice a short café conversation.',
            completionCriteria: 'Score 75%+ or tag weak areas for revision.',
          },
        ],
      },
    ],
  },
  {
    code: 'A2',
    label: 'A2 — Waystage',
    framework: 'CEFR',
    description: 'Past narration (pretérito & imperfecto), future plans (ir a), and travel communication.',
    units: [
      {
        key: 'es-a2-u1',
        title: 'Past Tenses & Everyday Plans',
        summary: 'Talking about what happened, childhood habits, and upcoming plans.',
        lessons: [
          {
            key: 'es-a2-u1-l1',
            title: 'Pretérito indefinido vs Imperfecto',
            skillType: 'reading',
            topics: ['Completed past events vs descriptions/habits', 'Key irregular preterites'],
            vocabularyFocus: ['ayer', 'siempre', 'de niño', 'de repente'],
            grammarFocus: ['Time-frame contrast'],
            exercisePrompt: 'Read a short anecdote and annotate why each verb uses preterite or imperfect.',
            completionCriteria: 'Distinguish interrupted actions from background context.',
          },
          {
            key: 'es-a2-u1-l2',
            title: 'Future (ir a + inf / futuro simple) & object pronouns',
            skillType: 'speaking',
            topics: ['lo/la/los/las & le/les', 'Plans & predictions', 'Por vs para intro'],
            vocabularyFocus: ['mañana', 'la próxima semana', 'viajar', 'reservar'],
            grammarFocus: ['Pronoun placement before conjugated verbs'],
            exercisePrompt: 'Describe your plans for next week aloud in 6 sentences.',
            completionCriteria: 'Speak fluidly using future structures and basic pronouns.',
          },
        ],
      },
    ],
  },
  {
    code: 'B1',
    label: 'B1 — Threshold',
    framework: 'CEFR',
    description: 'Subjunctive mood introduction, conditional, por vs para mastery, and clear storytelling.',
    units: [
      {
        key: 'es-b1-u1',
        title: 'Subjunctive & Connected Discourse',
        summary: 'Expressing wishes, advice, doubts, and nuanced causes.',
        lessons: [
          {
            key: 'es-b1-u1-l1',
            title: 'Presente de subjuntivo & por vs para',
            skillType: 'writing',
            topics: ['WEIRDO triggers', 'Commands (imperativo)', 'Por vs para contrasts'],
            vocabularyFocus: ['espero que', 'es importante que', 'para que', 'sin embargo'],
            grammarFocus: ['Indicative vs subjunctive clause contrast'],
            exercisePrompt: 'Write a 150-word advice letter to a friend starting university.',
            completionCriteria: 'Use at least 5 accurate subjunctive triggers.',
          },
        ],
      },
    ],
  },
  {
    code: 'B2',
    label: 'B2 — Vantage',
    framework: 'CEFR',
    description: 'Imperfect subjunctive, si-clauses, idioms, and natural-speed listening comprehension.',
    units: [
      {
        key: 'es-b2-u1',
        title: 'Complex Clauses & Natural Speed',
        summary: 'Understanding podcasts/news across accents and crafting persuasive arguments.',
        lessons: [
          {
            key: 'es-b2-u1-l1',
            title: 'Imperfect subjunctive & hypothetical si-clauses',
            skillType: 'listening',
            topics: ['Si tuviera... haría', 'Regional vocabulary awareness (Spain vs LatAm)'],
            vocabularyFocus: ['Idioms & conversational fillers'],
            grammarFocus: ['Past subjunctive sequence of tenses'],
            exercisePrompt: 'Listen to a 3-minute Spanish podcast segment and summarize 3 arguments.',
            completionCriteria: 'Comprehend gist and nuanced speaker stance.',
          },
        ],
      },
    ],
  },
  {
    code: 'C1',
    label: 'C1 — Effective Operational',
    framework: 'CEFR',
    description: 'Advanced connectors, subtle mood contrasts, formal essays, and effortless discussion.',
    units: [
      {
        key: 'es-c1-u1',
        title: 'Academic & Professional Fluency',
        summary: 'Precision in register, discourse markers, and nuanced written argumentation.',
        lessons: [
          {
            key: 'es-c1-u1-l1',
            title: 'Discourse markers & advanced argumentation',
            skillType: 'writing',
            topics: ['A pesar de que / dado que / en cuanto', 'Register adaptation'],
            vocabularyFocus: ['Formal essay phrasing'],
            grammarFocus: ['Nuanced aspect & periphrastic verbs'],
            exercisePrompt: 'Write a 250-word opinion essay evaluating a cultural or tech topic.',
            completionCriteria: 'Cohesive C1 prose with minimal grammatical friction.',
          },
        ],
      },
    ],
  },
  {
    code: 'C2',
    label: 'C2 — Mastery',
    framework: 'CEFR',
    description: 'Near-native stylistic fluency across literature, regional idioms, and spontaneous debate.',
    units: [
      {
        key: 'es-c2-u1',
        title: 'Mastery & Cultural Fluency',
        summary: 'Engaging deeply with Hispanic literature, rhetoric, and subtle humor.',
        lessons: [
          {
            key: 'es-c2-u1-l1',
            title: 'Literary reading & stylistic commentary',
            skillType: 'reading',
            topics: ['Regional idioms', 'Literary nuance', 'Irony & tone'],
            vocabularyFocus: ['Elevated & regional expressions'],
            grammarFocus: ['Full command of all moods & registers'],
            exercisePrompt: 'Analyze tone and literary devices in a short Spanish story excerpt.',
            completionCriteria: 'Interpret implicit meaning with precision.',
          },
        ],
      },
    ],
  },
];

const TAMIL_LEVELS: CurriculumLevel[] = [
  {
    code: 'L1',
    label: 'Level 1: Foundations',
    framework: 'Custom',
    description: 'Tamil script (Uyir, Mei, Uyirmei), pronunciation, greetings, numbers, and basic everyday words.',
    units: [
      {
        key: 'ta-l1-u1',
        title: 'Tamil Script & Sounds',
        summary: 'Reading and writing vowels (உயிர்), consonants (மெய்), and compound letters (உயிர்மெய்).',
        lessons: [
          {
            key: 'ta-l1-u1-l1',
            title: 'Vowels (Uyir Ezhuthukkal — அ to ஔ)',
            skillType: 'reading',
            trackLabel: 'Reading Tamil',
            topics: ['12 vowels: short (குறில்) & long (நெடில்)', 'Ayutha ezhuthu (ஃ)'],
            vocabularyFocus: ['அம்மா', 'ஆடு', 'இலை', 'ஈ', 'உலகம்', 'ஊர்'],
            grammarFocus: ['Vowel duration contrast'],
            exercisePrompt: 'Write each vowel 5 times and pronounce short vs long pairs cleanly.',
            completionCriteria: 'Recognize and write all 12 vowels + ஃ without looking.',
          },
          {
            key: 'ta-l1-u1-l2',
            title: 'Consonants (Mei Ezhuthukkal — க் to ன்)',
            skillType: 'writing',
            trackLabel: 'Writing Tamil',
            topics: ['Vallinam, Mellinam, Idaiyinam', 'Special retroflex sounds (ழ, ள, ண, ன)'],
            vocabularyFocus: ['Consonant-vowel syllable building (Uyirmei)'],
            grammarFocus: ['Pulli (dot) vs inherent “a” sound'],
            exercisePrompt: 'Practice writing the 18 consonants and pairing them with அ, ஆ, இ, ஈ.',
            completionCriteria: 'Distinguish ல, ள, ழ and ந, ண, ன in reading and writing.',
          },
          {
            key: 'ta-l1-u1-l3',
            title: 'Greetings, introductions & numbers',
            skillType: 'speaking',
            trackLabel: 'Spoken Tamil',
            topics: ['வணக்கம்', 'Self-introduction', 'Polite forms', 'Numbers 1–50'],
            vocabularyFocus: ['வணக்கம்', 'நன்றி', 'என் பெயர்...', 'எப்படி இருக்கீங்க?'],
            grammarFocus: ['Spoken vs written pronunciation differences'],
            exercisePrompt: 'Practice introducing yourself aloud in natural spoken Tamil.',
            completionCriteria: 'Greet someone, share your name/city, and count 1–20 comfortably.',
          },
        ],
      },
    ],
  },
  {
    code: 'L2',
    label: 'Level 2: Everyday Communication',
    framework: 'Custom',
    description: 'Practical spoken conversations, family, food, travel, daily routines, and simple sentences.',
    units: [
      {
        key: 'ta-l2-u1',
        title: 'Daily Life & Conversations',
        summary: 'Handling real-world interactions warmly in spoken Tamil.',
        lessons: [
          {
            key: 'ta-l2-u1-l1',
            title: 'Family, relationships & food ordering',
            skillType: 'speaking',
            trackLabel: 'Spoken Tamil',
            topics: ['Kinship terms', 'Ordering meals', 'Preferences (பிடிக்கும் / பிடிக்காது)'],
            vocabularyFocus: ['அப்பா, அம்மா, அண்ணா, அக்கா, சாப்பாடு, தண்ணி, போதும்'],
            grammarFocus: ['Dative subject constructions (எனக்கு பிடிக்கும்)'],
            exercisePrompt: 'Roleplay ordering breakfast and asking for water or less spice.',
            completionCriteria: 'Hold a 2-minute meal ordering dialogue comfortably.',
          },
          {
            key: 'ta-l2-u1-l2',
            title: 'Travel, directions & daily routines',
            skillType: 'listening',
            trackLabel: 'Listening Comprehension',
            topics: ['Asking directions', 'Auto/bus phrases', 'Times of day'],
            vocabularyFocus: ['எங்கே', 'வலது', 'இடது', 'நேராக', 'எவ்வளவு', 'எப்போது'],
            grammarFocus: ['Simple SOV sentence construction'],
            exercisePrompt: 'Listen to a short spoken Tamil street-directions dialog and trace the route.',
            completionCriteria: 'Understand direction markers and price questions by ear.',
          },
          {
            key: 'ta-l2-u1-l3',
            title: 'Level 2 Reading & Writing Checkpoint',
            skillType: 'assessment',
            trackLabel: 'Reading Tamil',
            topics: ['Short signs & simple sentences', 'Basic spoken-to-written comparison'],
            vocabularyFocus: ['100 everyday Tamil words'],
            grammarFocus: ['SOV order & question particles (ஆ)'],
            exercisePrompt: 'Read 10 simple Tamil signs/sentences and write 5 sentences about your day.',
            completionCriteria: 'Read without transliteration and write coherent simple sentences.',
          },
        ],
      },
    ],
  },
  {
    code: 'L3',
    label: 'Level 3: Grammar & Fluency',
    framework: 'Custom',
    description: 'Verb conjugations, tenses, pronouns, case suffixes (வேற்றுமை), and natural listening.',
    units: [
      {
        key: 'ta-l3-u1',
        title: 'Verbs, Tenses & Sentence Structure',
        summary: 'Moving from memorized phrases to building original Tamil sentences.',
        lessons: [
          {
            key: 'ta-l3-u1-l1',
            title: 'Pronouns, present/past/future tense suffixes',
            skillType: 'grammar',
            trackLabel: 'Writing Tamil',
            topics: ['நான்/நீ/நீங்கள்/அவன்/அவள்/அவர்கள்', 'Tense markers', 'Negation (இல்லை / மாட்டேன்)'],
            vocabularyFocus: ['25 high-frequency action verbs'],
            grammarFocus: ['Person-number-gender (PNG) endings'],
            exercisePrompt: 'Conjugate 8 core verbs across past, present, future, and negative forms.',
            completionCriteria: 'Accurate PNG agreement across tenses.',
          },
          {
            key: 'ta-l3-u1-l2',
            title: 'Listening comprehension & conversation drills',
            skillType: 'listening',
            trackLabel: 'Listening Comprehension',
            topics: ['Natural spoken contractions', 'Storytelling clips', 'Active shadowing'],
            vocabularyFocus: ['Conversational connectors (அப்புறம், ஆனால், அதனால)'],
            grammarFocus: ['Colloquial Tamil vs literary Tamil'],
            exercisePrompt: 'Shadow 3 minutes of natural Tamil conversation and list 5 new expressions.',
            completionCriteria: 'Follow everyday spoken topics without word-for-word translation.',
          },
        ],
      },
    ],
  },
  {
    code: 'L4',
    label: 'Level 4: Advanced Communication',
    framework: 'Custom',
    description: 'Reading passages, paragraph writing, idioms, and switching fluently between formal and informal Tamil.',
    units: [
      {
        key: 'ta-l4-u1',
        title: 'Passage Reading, Writing & Register',
        summary: 'Expressing nuanced ideas gracefully in both formal (செந்தமிழ்) and spoken registers.',
        lessons: [
          {
            key: 'ta-l4-u1-l1',
            title: 'Reading passages, idioms & formal vs informal Tamil',
            skillType: 'reading',
            trackLabel: 'Reading Tamil',
            topics: ['Short news/story passages', 'Idioms & proverbs (பழமொழிகள்)', 'Register switching'],
            vocabularyFocus: ['Abstract nouns & literary expressions'],
            grammarFocus: ['Complex relative participles (பெயரெச்சம் / வினையெச்சம்)'],
            exercisePrompt: 'Read a short Tamil article, write a 6-sentence summary, and explain it casually aloud.',
            completionCriteria: 'Switch smoothly between formal written and informal spoken Tamil.',
          },
          {
            key: 'ta-l4-u1-l2',
            title: 'Paragraph writing & natural discussion',
            skillType: 'writing',
            trackLabel: 'Writing Tamil',
            topics: ['Cohesive paragraphs', 'Cultural nuance', 'Expressing opinions'],
            vocabularyFocus: ['Argument & reflection connectors'],
            grammarFocus: ['Compound clauses'],
            exercisePrompt: 'Write a 150-word Tamil reflection on a book, film, or personal experience.',
            completionCriteria: 'Clear, accurate Tamil prose with natural phrasing.',
          },
        ],
      },
    ],
  },
];

const SANSKRIT_LEVELS: CurriculumLevel[] = [
  {
    code: 'L1',
    label: 'Level 1: Foundations',
    framework: 'Custom',
    description: 'Devanagari script, vowels & consonants, exact pronunciation, and foundational vocabulary.',
    units: [
      {
        key: 'sa-l1-u1',
        title: 'Devanagari Script & Varnamala',
        summary: 'Mastering script, articulation points (उच्चारणस्थानानि), and simple spoken expressions.',
        lessons: [
          {
            key: 'sa-l1-u1-l1',
            title: 'Devanagari vowels (Svara) & consonants (Vyanjana)',
            skillType: 'reading',
            topics: ['ह्रस्व & दीर्घ vowels', 'Vargas (क-वर्ग to प-वर्ग)', 'Anusvara & Visarga', 'Conjuncts (संयुक्ताक्षराणि)'],
            vocabularyFocus: ['अक्षर, स्वर, व्यञ्जन, नमः, धन्यवादः'],
            grammarFocus: ['Articulation places & aspiration contrast'],
            exercisePrompt: 'Read and write all vowels, consonants, and 15 common conjunct letters.',
            completionCriteria: 'Read Devanagari words cleanly with accurate aspiration and vowel length.',
          },
          {
            key: 'sa-l1-u1-l2',
            title: 'Basic words, greetings & simple expressions',
            skillType: 'speaking',
            topics: ['नमस्ते / शुभप्रभातम्', 'Simple naming (एषः / एषा / एतत्)', 'Numbers 1–20'],
            vocabularyFocus: ['मम नाम', 'भवान् / भवती', 'आम् / न', 'समीचीनम्'],
            grammarFocus: ['Gender introduction (पुंलिङ्ग, स्त्रीलिङ्ग, नपुंसकलिङ्ग)'],
            exercisePrompt: 'Introduce yourself and name 10 objects around your desk in Sanskrit.',
            completionCriteria: 'Use एषः/एषा/एतत् with accurate gender agreement.',
          },
        ],
      },
    ],
  },
  {
    code: 'L2',
    label: 'Level 2: Grammar Foundations',
    framework: 'Custom',
    description: 'Sandhi introduction, Subanta basics, noun declensions, pronouns, and simple verb conjugations.',
    units: [
      {
        key: 'sa-l2-u1',
        title: 'Subanta, Pronouns & First Conjugations',
        summary: 'Building the core structural skeleton of Sanskrit sentences.',
        lessons: [
          {
            key: 'sa-l2-u1-l1',
            title: 'Sandhi introduction (Svara Sandhi basics)',
            skillType: 'grammar',
            topics: ['दीर्घ, गुण, वृद्धि, यण् sandhi', 'Recognizing sandhi splits (विच्छेदः)'],
            vocabularyFocus: ['Common sandhi pairs in shlokas'],
            grammarFocus: ['Vowel fusion rules'],
            exercisePrompt: 'Split and join 12 common Svara Sandhi examples.',
            completionCriteria: 'Correctly identify and apply the 4 core Svara Sandhis.',
          },
          {
            key: 'sa-l2-u1-l2',
            title: 'Subanta: basic noun declensions & pronouns',
            skillType: 'grammar',
            topics: ['राम / लता / फल paradigms', 'अस्मद् / युष्मद् / तद् pronouns', '3 numbers (एक/द्वि/बहु)'],
            vocabularyFocus: ['25 core nouns across three genders'],
            grammarFocus: ['Vibhakti overview (1st to 7th + Sambodhana)'],
            exercisePrompt: 'Recite and write key vibhakti forms for राम, लता, and फल.',
            completionCriteria: 'Identify case and number accurately in simple sentences.',
          },
          {
            key: 'sa-l2-u1-l3',
            title: 'Verb roots (Dhatu) & Lat Lakara conjugations',
            skillType: 'writing',
            topics: ['Present tense (लट् लकार)', 'Parasmaipada endings', 'Simple sentences'],
            vocabularyFocus: ['पठ्, गम्, लिख्, खाद्, वद्, अस्'],
            grammarFocus: ['Person-number agreement (प्रथम, मध्यम, उत्तम पुरुष)'],
            exercisePrompt: 'Compose 10 simple Sanskrit sentences using 5 different verbs and pronouns.',
            completionCriteria: 'Construct grammatically accurate Subject–Object–Verb sentences.',
          },
        ],
      },
    ],
  },
  {
    code: 'L3',
    label: 'Level 3: Intermediate Sanskrit',
    framework: 'Custom',
    description: 'Lakara tenses, full Vibhakti usage, Samasa compounds, deeper Dhatu study, and translation.',
    units: [
      {
        key: 'sa-l3-u1',
        title: 'Lakaras, Vibhakti & Samasa',
        summary: 'Moving cleanly into past/future/imperative forms and compound words.',
        lessons: [
          {
            key: 'sa-l3-u1-l1',
            title: 'Core Lakaras (लङ्, लृट्, लोट्, विधिलिङ्)',
            skillType: 'grammar',
            topics: ['Past, future, imperative, potential moods', 'क्त/क्तवतु participles intro'],
            vocabularyFocus: ['Common narrative verbs'],
            grammarFocus: ['Temporal markers & root modifications'],
            exercisePrompt: 'Convert 8 present-tense sentences into past, future, and imperative forms.',
            completionCriteria: 'Distinguish and form the 5 essential Lakaras.',
          },
          {
            key: 'sa-l3-u1-l2',
            title: 'Vibhakti nuance, Samasa & translation exercises',
            skillType: 'writing',
            topics: ['Karaka relations', 'तत्पुरुष, द्वन्द्व, कर्मधारय, बहुव्रीहि intro', 'Simple translation'],
            vocabularyFocus: ['Upasargas (prefixes) & indeclinables (अव्ययानि)'],
            grammarFocus: ['Parsing compound words (विग्रहवाक्यम्)'],
            exercisePrompt: 'Break down 8 simple Samasas and translate 6 English sentences into Sanskrit.',
            completionCriteria: 'Identify compound types and case roles accurately.',
          },
        ],
      },
    ],
  },
  {
    code: 'L4',
    label: 'Level 4: Reading & Comprehension',
    framework: 'Custom',
    description: 'Reading simple passages, Panchatantra-style stories, Subhashitas, and basic shlokas.',
    units: [
      {
        key: 'sa-l4-u1',
        title: 'Stories, Subhashitas & Shlokas',
        summary: 'Applying grammar directly to authentic Sanskrit verses and prose.',
        lessons: [
          {
            key: 'sa-l4-u1-l1',
            title: 'Simple Sanskrit passages & short stories',
            skillType: 'reading',
            topics: ['Anvaya (prose word order)', 'Story vocabulary', 'Comprehension Q&A'],
            vocabularyFocus: ['Narrative connectors (एकदा, ततः, तदनन्तरम्)'],
            grammarFocus: ['Gerunds (क्त्वा / ल्यप्) in narration'],
            exercisePrompt: 'Read one short Sanskrit story, write its Anvaya, and answer 4 questions in Sanskrit.',
            completionCriteria: 'Comprehend plot and key modifiers without relying solely on translation.',
          },
          {
            key: 'sa-l4-u1-l2',
            title: 'Subhashitas, basic shlokas & translation practice',
            skillType: 'listening',
            topics: ['Padaccheda (word splitting)', 'Anvaya & Bhavartha', 'Chanting rhythm (छन्दस् basics)'],
            vocabularyFocus: ['Wisdom verse keywords'],
            grammarFocus: ['Sandhi splitting in verse'],
            exercisePrompt: 'Analyze 3 Subhashitas: split sandhi, arrange prose order, and write your English meaning.',
            completionCriteria: 'Independently parse short verses into meaning.',
          },
        ],
      },
    ],
  },
  {
    code: 'L5',
    label: 'Level 5: Advanced Study',
    framework: 'Custom',
    description: 'Advanced grammar, classical literature, complex sentence analysis, and independent translation.',
    units: [
      {
        key: 'sa-l5-u1',
        title: 'Classical Texts & Independent Analysis',
        summary: 'Approaching traditional commentaries, kavya, and philosophical prose directly.',
        lessons: [
          {
            key: 'sa-l5-u1-l1',
            title: 'Advanced grammar, literature & complex sentence analysis',
            skillType: 'assessment',
            topics: ['Passive/Karmani Prayoga', 'Participles & Kridanta', 'Classical prose translation'],
            vocabularyFocus: ['Literary & philosophical lexicon'],
            grammarFocus: ['Paninian terminology awareness'],
            exercisePrompt: 'Independently translate a classical passage and annotate sandhi, samasa, and lakara.',
            completionCriteria: 'Produce accurate annotated translation with dictionary support.',
          },
        ],
      },
    ],
  },
];

export const LANGUAGE_CURRICULA: Record<SupportedLanguage, LanguageMeta> = {
  French: {
    language: 'French',
    nativeName: 'Français',
    flag: 'FR',
    accentClass: 'text-blue-600 dark:text-blue-400',
    framework: 'CEFR',
    frameworkLabel: 'CEFR A1–C2',
    levels: FRENCH_LEVELS,
    duolingoCourseUrl: 'https://www.duolingo.com/course/fr/en/Learn-French',
    duolingoProviderKey: 'duolingo',
    levelOptions: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    resources: [
      {
        title: 'Duolingo French Course',
        url: 'https://www.duolingo.com/course/fr/en/Learn-French',
        description: 'Official Duolingo French course page (linked shortcut — log sessions manually in LifeOS).',
        category: 'companion',
      },
      {
        title: 'TV5MONDE Apprendre le français',
        url: 'https://apprendre.tv5monde.com/',
        description: 'Free listening, video, and reading comprehension exercises graded A1–B2.',
        category: 'listening',
      },
      {
        title: 'Lawless French',
        url: 'https://www.lawlessfrench.com/',
        description: 'Clear grammar guides, verb conjugation charts, and pronunciation references.',
        category: 'grammar',
      },
    ],
  },
  Tamil: {
    language: 'Tamil',
    nativeName: 'தமிழ்',
    flag: 'TA',
    accentClass: 'text-amber-600 dark:text-amber-400',
    framework: 'Custom',
    frameworkLabel: 'Levels 1–4 (Custom)',
    levels: TAMIL_LEVELS,
    skillTracks: ['Spoken Tamil', 'Reading Tamil', 'Writing Tamil', 'Listening Comprehension'],
    levelOptions: ['Level 1: Foundations', 'Level 2: Everyday Communication', 'Level 3: Grammar & Fluency', 'Level 4: Advanced Communication'],
    resources: [
      {
        title: 'Tamil Virtual Academy / TVAPAYIL',
        url: 'https://www.tamilvu.org/',
        description: 'Structured government-backed Tamil script, grammar, literature, and graded learning portal.',
        category: 'course',
      },
      {
        title: 'LearnLike Tamizh',
        url: 'https://learnlike.in/tamizh.php',
        description: 'Practical spoken and everyday Tamil lessons with approachable examples.',
        category: 'speaking',
      },
      {
        title: 'Tamil4Me',
        url: 'https://tamil4.me/',
        description: 'Interactive beginner-to-intermediate Tamil exercises, reading, and vocabulary practice.',
        category: 'practice',
      },
    ],
  },
  Sanskrit: {
    language: 'Sanskrit',
    nativeName: 'संस्कृतम्',
    flag: 'SA',
    accentClass: 'text-orange-600 dark:text-orange-400',
    framework: 'Custom',
    frameworkLabel: 'Levels 1–5 (Custom)',
    levels: SANSKRIT_LEVELS,
    levelOptions: ['Level 1: Foundations', 'Level 2: Grammar Foundations', 'Level 3: Intermediate Sanskrit', 'Level 4: Reading & Comprehension', 'Level 5: Advanced Study'],
    resources: [
      {
        title: 'Samskrita Bharati',
        url: 'https://samskritabharati.in/',
        description: 'Spoken Sanskrit movement, correspondence courses, study material, and guided practice.',
        category: 'course',
      },
      {
        title: 'Bhāshikā app',
        url: 'https://play.google.com/store/apps/details?id=in.samskritabharati.bhshik',
        description: 'Official Samskrita Bharati mobile app for conversational and foundational Sanskrit.',
        category: 'mobile_app',
      },
      {
        title: 'Nakshatrapedia Learn Samskrutam',
        url: 'https://play.google.com/store/apps/details?id=com.nakshatrapedia.lms',
        description: 'Structured mobile lessons covering script, grammar, and guided Samskrutam practice.',
        category: 'mobile_app',
      },
      {
        title: 'Sanskrit Sarathi',
        url: 'https://play.google.com/store/apps/details?id=com.sanskritsarathi.app',
        description: 'Companion Android app for daily Sanskrit exercises, vocabulary, and grammar revision.',
        category: 'mobile_app',
      },
    ],
  },
  German: {
    language: 'German',
    nativeName: 'Deutsch',
    flag: 'DE',
    accentClass: 'text-emerald-600 dark:text-emerald-400',
    framework: 'CEFR',
    frameworkLabel: 'CEFR A1–C2',
    levels: GERMAN_LEVELS,
    duolingoCourseUrl: 'https://www.duolingo.com/course/de/en/Learn-German',
    duolingoProviderKey: 'duolingo_german',
    levelOptions: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    resources: [
      {
        title: 'Duolingo German Course',
        url: 'https://www.duolingo.com/course/de/en/Learn-German',
        description: 'Official Duolingo German course page (linked shortcut — log sessions manually in LifeOS).',
        category: 'companion',
      },
      {
        title: 'Deutsche Welle — Nicos Weg',
        url: 'https://learngerman.dw.com/',
        description: 'Free structured A1–B1 video course with grammar notes and interactive exercises.',
        category: 'course',
      },
      {
        title: 'Goethe-Institut Practice',
        url: 'https://www.goethe.de/en/spr/ueb.html',
        description: 'Official CEFR-aligned reading, listening, and exam prep material.',
        category: 'assessment',
      },
    ],
  },
  Spanish: {
    language: 'Spanish',
    nativeName: 'Español',
    flag: 'ES',
    accentClass: 'text-rose-600 dark:text-rose-400',
    framework: 'CEFR',
    frameworkLabel: 'CEFR A1–C2',
    levels: SPANISH_LEVELS,
    duolingoCourseUrl: 'https://www.duolingo.com/course/es/en/Learn-Spanish',
    duolingoProviderKey: 'duolingo_spanish',
    levelOptions: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
    resources: [
      {
        title: 'Duolingo Spanish Course',
        url: 'https://www.duolingo.com/course/es/en/Learn-Spanish',
        description: 'Official Duolingo Spanish course page (linked shortcut — log sessions manually in LifeOS).',
        category: 'companion',
      },
      {
        title: 'SpanishDictionary Grammar & Verbs',
        url: 'https://www.spanishdict.com/guide',
        description: 'Practical conjugation drills, pronunciation guides, and tense explanations.',
        category: 'grammar',
      },
      {
        title: 'Instituto Cervantes AVE',
        url: 'https://cvc.cervantes.es/',
        description: 'Authentic cultural readings and graded Spanish comprehension exercises.',
        category: 'reading',
      },
    ],
  },
};

export function flattenRoadmapLessons(language: SupportedLanguage): Array<CurriculumLesson & { levelCode: string; unitTitle: string }> {
  const meta = LANGUAGE_CURRICULA[language];
  const out: Array<CurriculumLesson & { levelCode: string; unitTitle: string }> = [];
  for (const level of meta.levels) {
    for (const unit of level.units) {
      for (const lesson of unit.lessons) {
        out.push({ ...lesson, levelCode: level.code, unitTitle: unit.title });
      }
    }
  }
  return out;
}
