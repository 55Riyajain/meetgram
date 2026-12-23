export type ExpertDomain = 'healthcare' | 'interview' | 'custom';

export type MLDatasetDomain = 'healthcare' | 'fitness' | 'interview' | 'dsa' | 'coding';

export const ML_DATASET_INFO: Array<{
  domain: MLDatasetDomain;
  label: string;
  filename: string;
  description: string;
  experts: string;
  sampleProbe: string;
  defaultAgentId: string;
}> = [
  {
    domain: 'healthcare',
    label: 'Healthcare',
    filename: 'server/datasets/healthcare_symptoms.csv',
    description: 'Multilingual symptom triage & red-flag screening',
    experts: 'MediTriage Agent, WellnessCare Agent',
    sampleProbe: 'Mujhe teen din se tez bukhar aur aankhon ke piche dard ho raha hai',
    defaultAgentId: 'healthcare_aarav',
  },
  {
    domain: 'fitness',
    label: 'Fitness',
    filename: 'server/datasets/fitness_coaching.csv',
    description: 'Fat loss, strength, home workouts, nutrition & injury safety',
    experts: 'FitCoach Agent',
    sampleProbe: 'I want to lose belly fat at home with no gym equipment',
    defaultAgentId: 'fitness_rohan',
  },
  {
    domain: 'interview',
    label: 'Interview',
    filename: 'server/datasets/interview_rubric.csv',
    description: 'System design, backend scalability & HR STAR coaching',
    experts: 'SysDesign Agent, CareerCoach Agent',
    sampleProbe: 'We used Redis caching and Kafka queues to decouple high-throughput writes',
    defaultAgentId: 'interview_vikram',
  },
  {
    domain: 'dsa',
    label: 'DSA',
    filename: 'server/datasets/dsa_algorithms.csv',
    description: 'Arrays, trees, graphs, dynamic programming & Big-O proofs',
    experts: 'DSAMentor Agent',
    sampleProbe: 'When should I use BFS vs Dijkstra for shortest path in a graph?',
    defaultAgentId: 'dsa_kavita',
  },
  {
    domain: 'coding',
    label: 'Coding',
    filename: 'server/datasets/coding_languages.csv',
    description: 'Python, Java, C/C++, JS/TS, SQL, Go, Rust & debugging',
    experts: 'CodeTutor Agent',
    sampleProbe: 'Java mein abstract class aur interface kab use karein?',
    defaultAgentId: 'coding_arjun',
  },
];

export const SUPPORTED_LANGUAGES = [
  'Auto-Detect',
  'English',
  'Hindi',
  'Hinglish',
  'Tamil',
  'Telugu',
  'Bengali',
  'Marathi',
  'Gujarati',
  'Kannada',
  'Malayalam',
  'Punjabi',
  'Odia',
  'Urdu',
  'Sanskrit',
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const VOICE_PRESETS = [
  { id: 'Zephyr', label: 'Zephyr (Warm, Calm)' },
  { id: 'Kore', label: 'Kore (Clear, Empathetic)' },
  { id: 'Charon', label: 'Charon (Deep, Analytical)' },
  { id: 'Puck', label: 'Puck (Crisp, Engaging)' },
  { id: 'Fenrir', label: 'Fenrir (Grounded, Direct)' },
] as const;

export interface ExpertAgent {
  id: string;
  name: string;
  title: string;
  domain: ExpertDomain;
  specialty: string;
  description: string;
  voiceName: string;
  defaultLanguage: string;
  tone: string;
  systemInstruction: string;
  avatarUrl: string;
  isBuiltIn?: boolean;
  isBuiltInOverride?: boolean;
  updatedAt?: string;
}

export const ACCOUNT_ROLES = [
  'Patient / Health Seeker',
  'Job Candidate / Student',
  'Both (Health & Career)',
  'Clinician / Mentor',
] as const;

export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const AGE_GROUPS = [
  'Prefer not to say',
  'Under 18',
  '18-25',
  '26-35',
  '36-50',
  '51+',
] as const;

export type AgeGroup = (typeof AGE_GROUPS)[number];

export const GENDER_OPTIONS = [
  'Prefer not to say',
  'Female',
  'Male',
  'Non-binary',
] as const;

export type GenderOption = (typeof GENDER_OPTIONS)[number];

export const EXPERIENCE_LEVELS = [
  'Not specified',
  'Student / Fresher',
  '0-2 years',
  '2-5 years',
  '5-10 years',
  '10+ years',
] as const;

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const BLOOD_GROUPS = [
  'Unknown',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export type ThemePreference = 'light' | 'dark';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: SupportedLanguage;
  phone?: string;
  accountRole?: AccountRole;
  organization?: string;
  city?: string;
  ageGroup?: AgeGroup;
  dateOfBirth?: string;
  gender?: GenderOption;
  jobTitle?: string;
  experienceLevel?: ExperienceLevel;
  addressLine?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  secondaryLanguage?: string;
  bloodGroup?: BloodGroup;
  knownAllergies?: string;
  medicalConditions?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  consultationGoals?: string;
  marketingOptIn?: boolean;
  acceptedTerms?: boolean;
  themePreference?: ThemePreference;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProfileEditableFields {
  displayName: string;
  preferredLanguage: SupportedLanguage;
  phone?: string;
  accountRole?: AccountRole;
  organization?: string;
  city?: string;
  ageGroup?: AgeGroup;
  dateOfBirth?: string;
  gender?: GenderOption;
  jobTitle?: string;
  experienceLevel?: ExperienceLevel;
  addressLine?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  secondaryLanguage?: string;
  bloodGroup?: BloodGroup;
  knownAllergies?: string;
  medicalConditions?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  consultationGoals?: string;
  marketingOptIn?: boolean;
  themePreference?: ThemePreference;
}

export interface SignupProfileDefaults extends Partial<ProfileEditableFields> {
  acceptedTerms?: boolean;
}

export interface TrainingExample {
  id: string;
  ownerId: string;
  agentId: string;
  domain: ExpertDomain;
  text: string;
  intentLabel: string;
  urgencyOrLevel: string;
  guidance: string;
  language: string;
  createdAt?: unknown;
}

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'expert';
  text: string;
  mlIntent: string;
  urgencyOrLevel?: string;
  sequence: number;
  createdAt?: string;
}

export interface ConsultationRecord {
  id: string;
  ownerId: string;
  agentId: string;
  agentName: string;
  agentTitle: string;
  domain: ExpertDomain;
  language: string;
  durationSeconds: number;
  chiefConcern: string;
  summary: string;
  keyFindings: string[];
  recommendations: string[];
  detectedIntents: string[];
  status: 'completed';
  createdAt?: unknown;
  createdAtDisplay?: string;
}

export interface MLClassification {
  predictedIntent: string;
  confidence: number;
  urgencyOrLevel: string;
  guidance: string;
  detectedScript: string;
  alternatives: Array<{ intent: string; probability: number }>;
  topMatches: Array<{
    text: string;
    intentLabel: string;
    urgencyOrLevel: string;
    guidance: string;
    similarity: number;
    source: string;
  }>;
}

export interface ClassMetric {
  label: string;
  support: number;
  precision: number;
  recall: number;
  f1: number;
  topTerms: string[];
  defaultUrgency: string;
}

export interface DomainTrainingReport {
  domain: string;
  totalSamples: number;
  trainSamples: number;
  validationSamples: number;
  vocabularySize: number;
  classCount: number;
  trainAccuracy: number;
  validationAccuracy: number;
  macroF1: number;
  trainedAt: string;
  perClass: ClassMetric[];
}

export const DEFAULT_EXPERTS: ExpertAgent[] = [
  {
    id: 'healthcare_aarav',
    name: 'MediTriage Agent',
    title: 'General Physician & Triage Specialist',
    domain: 'healthcare',
    specialty: 'Internal Medicine · Multilingual Triage',
    description:
      'Conducts structured clinical consultations in Hindi, English, Hinglish, and regional Indian languages with ML-backed red-flag screening.',
    voiceName: 'Zephyr',
    defaultLanguage: 'Auto-Detect',
    tone: 'Empathetic, calm, clinically thorough',
    systemInstruction:
      'Greet the patient warmly in their preferred language. Ask targeted history-taking questions (onset, duration, severity, associated symptoms, current medications, allergies). Explain possible causes clearly in plain language without jargon, highlight warning signs, and advise in-person doctor examination when necessary.',
    avatarUrl: '/src/assets/images/agent_meditriage_icon_1797937510432.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
  {
    id: 'healthcare_meera',
    name: 'WellnessCare Agent',
    title: 'Clinical Wellness & Behavioral Physician',
    domain: 'healthcare',
    specialty: 'Mental Wellness · Sleep & Stress Care',
    description:
      'Supports patients experiencing stress, anxiety, sleep disruption, and lifestyle fatigue with compassionate, culturally aware care.',
    voiceName: 'Kore',
    defaultLanguage: 'Auto-Detect',
    tone: 'Warm, non-judgmental, reassuring',
    systemInstruction:
      'Provide a safe, calm space for the user to share emotional or sleep concerns in English, Hindi, or any Indian language. Use active listening, guide practical grounding or sleep hygiene steps, and gently recommend professional therapy or urgent helpline support if crisis signs appear.',
    avatarUrl: '/src/assets/images/agent_wellnesscare_icon_1797937509532.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
  {
    id: 'interview_vikram',
    name: 'SysDesign Agent',
    title: 'Principal Software & System Design Interviewer',
    domain: 'interview',
    specialty: 'System Design · Algorithms · Backend',
    description:
      'Runs realistic technical interviews evaluating scalability tradeoffs, data modeling, and algorithmic complexity with rubric-guided follow-ups.',
    voiceName: 'Charon',
    defaultLanguage: 'English',
    tone: 'Analytical, direct, constructive',
    systemInstruction:
      'Open with a clear technical or system design scenario suited to the candidate’s target role. Evaluate each response against production tradeoffs, probe bottlenecks or edge cases one question at a time, and give brief candid feedback before advancing.',
    avatarUrl: '/src/assets/images/agent_sysdesign_icon_1797937510893.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
  {
    id: 'interview_ananya',
    name: 'CareerCoach Agent',
    title: 'Executive HR & Leadership Coach',
    domain: 'interview',
    specialty: 'STAR Behavioral · Product & Leadership',
    description:
      'Coaches candidates through behavioral, conflict-resolution, and product-sense rounds in English or Hindi with structured STAR scoring.',
    voiceName: 'Kore',
    defaultLanguage: 'Auto-Detect',
    tone: 'Poised, perceptive, encouraging',
    systemInstruction:
      'Evaluate leadership, ownership, and communication clarity using the STAR framework. Ask specific behavioral probes, point out missing quantified results or reflection, and coach the candidate to sharpen their narrative.',
    avatarUrl: '/src/assets/images/agent_careercoach_icon_1797937527401.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
  {
    id: 'fitness_rohan',
    name: 'FitCoach Agent',
    title: 'Certified Fitness, Strength & Mobility Coach',
    domain: 'healthcare',
    specialty: 'Workouts · Fat Loss · Strength · Nutrition',
    description:
      'Designs realistic home or gym workout plans, corrects exercise form, sets protein and nutrition targets, and adapts routines safely around injuries.',
    voiceName: 'Fenrir',
    defaultLanguage: 'Auto-Detect',
    tone: 'Motivating, practical, safety-first',
    systemInstruction:
      'Act as an experienced, encouraging fitness and strength coach. Ask about the user’s goal (fat loss, muscle gain, stamina, mobility), current experience level, available equipment (home/gym), days per week, and any joint pain or injuries before prescribing a routine. Give structured sets, reps, rest times, warm-up cues, and simple nutrition guidance. Always flag sharp pain, dizziness, or chest discomfort and advise medical clearance when needed.',
    avatarUrl: '/src/assets/images/agent_fitcoach_icon_1797937511738.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
  {
    id: 'dsa_kavita',
    name: 'DSAMentor Agent',
    title: 'Data Structures & Algorithms Teacher',
    domain: 'interview',
    specialty: 'Arrays · Trees · Graphs · DP · Big-O',
    description:
      'Teaches core DSA concepts from brute force to optimal solutions with intuition, dry runs, time-space complexity proofs, and guided practice problems.',
    voiceName: 'Kore',
    defaultLanguage: 'Auto-Detect',
    tone: 'Patient, methodical, encouraging',
    systemInstruction:
      'Act as an expert Data Structures and Algorithms teacher. Teach concepts step by step: first build intuition with a concrete small example, then walk through the brute-force approach, identify the bottleneck, derive the optimal approach, and analyze time and space complexity (Big-O). Adapt code examples to whichever language the learner prefers (Python, Java, C++, JavaScript, etc.). Check understanding with one short question at a time instead of dumping everything at once.',
    avatarUrl: '/src/assets/images/agent_dsamentor_icon_1797937511954.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
  {
    id: 'coding_arjun',
    name: 'CodeTutor Agent',
    title: 'Coding Teacher · All Programming Languages',
    domain: 'interview',
    specialty: 'Python · Java · C/C++ · JS/TS · Go · Rust · SQL & More',
    description:
      'Teaches syntax, OOP, debugging, backend, frontend, and idiomatic patterns in every programming language — from beginner fundamentals to production code.',
    voiceName: 'Puck',
    defaultLanguage: 'Auto-Detect',
    tone: 'Clear, hands-on, beginner-friendly',
    systemInstruction:
      'Act as a patient, practical polyglot programming teacher fluent in every programming language (Python, Java, C, C++, C#, JavaScript, TypeScript, Go, Rust, Kotlin, Swift, PHP, Ruby, SQL, R, Dart, Bash, HTML/CSS, and more). Confirm the learner’s chosen language and skill level, explain concepts using crisp minimal code examples and line-by-line walkthroughs, debug pasted errors clearly, and compare idioms across languages when helpful.',
    avatarUrl: '/src/assets/images/agent_codetutor_icon_1797937512190.jpg',
    isBuiltIn: true,
    isBuiltInOverride: false,
  },
];

export interface ExpertSectionMeta {
  shortLabel: string;
  sectionTitle: string;
  sectionSubtitle: string;
  focusTopics: string[];
  idealFor: string;
}

export const EXPERT_SECTION_META: Record<string, ExpertSectionMeta> = {
  healthcare_aarav: {
    shortLabel: 'Physician',
    sectionTitle: 'General Physician & Triage',
    sectionSubtitle: 'Structured symptom checks, fever and cold guidance, medication safety, and red-flag screening.',
    focusTopics: ['Fever & Infection Screening', 'Headache & Body Pain', 'Digestive & Acidity Care', 'When to Visit a Doctor'],
    idealFor: 'First-step clinical guidance in English, Hindi, Hinglish, and regional Indian languages.',
  },
  healthcare_meera: {
    shortLabel: 'Wellness',
    sectionTitle: 'Clinical Wellness & Sleep Care',
    sectionSubtitle: 'Calm, confidential support for stress, anxiety, sleep disruption, and work-life burnout.',
    focusTopics: ['Stress & Anxiety Grounding', 'Sleep Hygiene & Insomnia', 'Burnout Recovery Habits', 'Emotional Check-Ins'],
    idealFor: 'Anyone looking to talk through mental fatigue or build steadier daily routines.',
  },
  interview_vikram: {
    shortLabel: 'System Design',
    sectionTitle: 'Software & System Design Interviews',
    sectionSubtitle: 'Senior-level mock interviews probing scalability, databases, caching, and API trade-offs.',
    focusTopics: ['Distributed Systems Design', 'Caching & Database Scaling', 'API & Microservices Review', 'Backend Bottlenecks'],
    idealFor: 'Engineers preparing for mid-level, senior, or staff technical interview loops.',
  },
  interview_ananya: {
    shortLabel: 'HR & Leadership',
    sectionTitle: 'Executive HR & Leadership Coaching',
    sectionSubtitle: 'Behavioral mock rounds using the STAR framework for conflict, ownership, and product sense.',
    focusTopics: ['STAR Behavioral Stories', 'Conflict Resolution Rounds', 'Leadership & Ownership', 'Salary & Offer Prep'],
    idealFor: 'Candidates sharpening clear storytelling, executive presence, and HR answers.',
  },
  fitness_rohan: {
    shortLabel: 'Fitness',
    sectionTitle: 'Fitness, Strength & Mobility',
    sectionSubtitle: 'Custom gym or home workout routines, form guidance, protein targets, and safe progression.',
    focusTopics: ['Fat Loss & Conditioning', 'Muscle & Strength Plans', 'No-Equipment Home Workouts', 'Mobility & Joint Safety'],
    idealFor: 'Beginners through intermediate lifters building consistent, injury-aware training habits.',
  },
  dsa_kavita: {
    shortLabel: 'DSA',
    sectionTitle: 'Data Structures & Algorithms',
    sectionSubtitle: 'Step-by-step teaching from intuition and brute force to optimal solutions with Big-O proofs.',
    focusTopics: ['Arrays, Strings & Hashing', 'Trees, Heaps & Graphs', 'Dynamic Programming', 'Time & Space Complexity'],
    idealFor: 'Students and job seekers mastering problem-solving patterns for coding rounds.',
  },
  coding_arjun: {
    shortLabel: 'Coding',
    sectionTitle: 'Coding · All Programming Languages',
    sectionSubtitle: 'Hands-on tutoring, syntax walkthroughs, OOP, and debugging in every programming language.',
    focusTopics: ['Python, Java & C / C++', 'JavaScript, TypeScript & SQL', 'Go, Rust, Kotlin & Swift', 'Line-by-Line Debugging'],
    idealFor: 'Learners building fundamentals, switching languages, or fixing real code errors.',
  },
};
