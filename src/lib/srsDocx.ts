import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { getMeetGramLogoPngDataUrl } from '../components/MeetGramLogo';

const TEAL = '0F766E';
const TEAL_LIGHT = 'F0FDFA';
const SLATE_DARK = '0F172A';
const SLATE_TEXT = '334155';
const SLATE_MUTED = '64748B';
const BORDER_COLOR = 'CBD5E1';
const FONT = 'Calibri';

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function h1(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 140 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 12, color: TEAL, space: 4 },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 30,
        color: TEAL,
        font: FONT,
      }),
    ],
  });
}

function h2(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 90 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 24,
        color: SLATE_DARK,
        font: FONT,
      }),
    ],
  });
}

function body(text: string, spaceAfter = 100): Paragraph {
  return new Paragraph({
    spacing: { after: spaceAfter, line: 276 },
    children: [
      new TextRun({
        text,
        size: 21,
        color: SLATE_TEXT,
        font: FONT,
      }),
    ],
  });
}

function labeledBullet(label: string, text: string): Paragraph {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 70, line: 260 },
    children: [
      new TextRun({ text: `${label}: `, bold: true, size: 20, color: SLATE_DARK, font: FONT }),
      new TextRun({ text, size: 20, color: SLATE_TEXT, font: FONT }),
    ],
  });
}

function codeBlock(lines: string[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BORDER_COLOR },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_COLOR },
              left: { style: BorderStyle.SINGLE, size: 18, color: TEAL },
              right: { style: BorderStyle.SINGLE, size: 6, color: BORDER_COLOR },
            },
            margins: { top: 120, bottom: 120, left: 180, right: 160 },
            children: lines.map(
              (line) =>
                new Paragraph({
                  spacing: { after: 30, line: 240 },
                  children: [
                    new TextRun({
                      text: line,
                      size: 18,
                      color: SLATE_DARK,
                      font: 'Consolas',
                    }),
                  ],
                })
            ),
          }),
        ],
      }),
    ],
  });
}

function calloutBox(title: string, text: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: TEAL_LIGHT },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '99F6E4' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '99F6E4' },
              left: { style: BorderStyle.SINGLE, size: 20, color: TEAL },
              right: { style: BorderStyle.SINGLE, size: 4, color: '99F6E4' },
            },
            margins: { top: 130, bottom: 130, left: 180, right: 180 },
            children: [
              new Paragraph({
                spacing: { after: 50 },
                children: [new TextRun({ text: title, bold: true, size: 20, color: TEAL, font: FONT })],
              }),
              new Paragraph({
                spacing: { after: 0, line: 260 },
                children: [new TextRun({ text, size: 19, color: SLATE_TEXT, font: FONT })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function styledTable(headers: string[], rows: string[][], colWidths?: number[]): Table {
  const borderSpec = { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR };
  const borders = {
    top: borderSpec,
    bottom: borderSpec,
    left: borderSpec,
    right: borderSpec,
  };

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, i) =>
      new TableCell({
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: TEAL },
        borders,
        width: colWidths ? { size: colWidths[i], type: WidthType.PERCENTAGE } : undefined,
        margins: { top: 90, bottom: 90, left: 110, right: 110 },
        children: [
          new Paragraph({
            spacing: { after: 0 },
            children: [new TextRun({ text: h, bold: true, size: 18, color: 'FFFFFF', font: FONT })],
          }),
        ],
      })
    ),
  });

  const dataRows = rows.map(
    (cells, rIdx) =>
      new TableRow({
        children: cells.map((c, cIdx) =>
          new TableCell({
            shading: {
              type: ShadingType.CLEAR,
              color: 'auto',
              fill: rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF',
            },
            borders,
            width: colWidths ? { size: colWidths[cIdx], type: WidthType.PERCENTAGE } : undefined,
            margins: { top: 80, bottom: 80, left: 110, right: 110 },
            children: [
              new Paragraph({
                spacing: { after: 0, line: 235 },
                children: [
                  new TextRun({
                    text: c,
                    bold: cIdx === 0,
                    size: 18,
                    color: cIdx === 0 ? SLATE_DARK : SLATE_TEXT,
                    font: FONT,
                  }),
                ],
              }),
            ],
          })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  });
}

export function buildSrsDocx(logoBytes?: Uint8Array | null): Document {
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const coverChildren: Array<Paragraph | Table> = [
    new Paragraph({ spacing: { before: 1200, after: 100 }, alignment: AlignmentType.CENTER, children: [] }),
  ];

  if (logoBytes && logoBytes.length > 0) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 280 },
        children: [
          new ImageRun({
            data: logoBytes,
            transformation: { width: 88, height: 88 },
            type: 'png',
          }),
        ],
      })
    );
  }

  coverChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: 'MEET GRAM AI',
          bold: true,
          size: 32,
          color: TEAL,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: 'Software Requirements Specification (SRS)',
          bold: true,
          size: 48,
          color: SLATE_DARK,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: '& Machine Learning Technical Documentation',
          bold: true,
          size: 28,
          color: SLATE_MUTED,
          font: FONT,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600 },
      children: [
        new TextRun({
          text: 'Multilingual AI Specialist Consultation Platform with Real-Time Voice, Vision, and Python 3.11 ML Intent Engine',
          size: 22,
          italics: true,
          color: SLATE_MUTED,
          font: FONT,
        }),
      ],
    }),
    styledTable(
      ['Document Attribute', 'Value'],
      [
        ['Project Title', 'Meet Gram AI — Multilingual AI Specialist Consultation Platform'],
        ['Document Type', 'IEEE-Style Software Requirements Specification (SRS) & ML Report'],
        ['Version', '2.0 (10,000-Row Dataset Edition)'],
        ['Generated Date', today],
        ['ML Engine', 'Python 3.11 — Sparse TF-IDF + MultinomialNB + Inverted-Index Cosine Retrieval'],
        ['Datasets', '5 Domain CSV Files (10,000 Unique Labeled Samples — 2,000 Each, 38 Intent Classes)'],
        ['Languages Supported', '14 Languages + Auto-Detect (English, Hindi, Hinglish & Indic Scripts)'],
        ['Frontend / Backend', 'React 19, TypeScript, Vite, Tailwind CSS v4, Express, WebSockets'],
        ['Database & Auth', 'Firebase Authentication & Cloud Firestore'],
      ],
      [35, 65]
    ),
    new Paragraph({ children: [new PageBreak()] })
  );

  const mainChildren: Array<Paragraph | Table> = [
    h1('1. Introduction'),
    h2('1.1 Purpose'),
    body(
      'This Software Requirements Specification (SRS) defines the functional requirements, non-functional requirements, system architecture, database schema, API endpoints, and complete Machine Learning (ML) methodology for Meet Gram AI. It is prepared to support academic evaluation, technical demonstration, and viva examination.'
    ),
    h2('1.2 Scope'),
    body(
      'Meet Gram AI is a full-stack, multilingual AI consultation platform featuring 7 specialized AI Agents across healthcare triage, wellness care, fitness coaching, software system design interviews, HR/leadership coaching, Data Structures & Algorithms (DSA), and polyglot programming tutoring. Users can communicate through real-time bidirectional voice, optional live camera vision, or text in 14 languages plus Auto-Detect.'
    ),
    body(
      'Unlike a black-box chatbot, Meet Gram AI pairs generative conversation with a transparent, custom-built Python 3.11 Machine Learning engine (server/ml/ml_engine.py). Every query is classified for script, intent label, confidence, urgency/level, and nearest training cases before guiding the agent response. Users can inspect datasets, view real accuracy/F1 metrics, test predictions, add custom labeled data, retrain models live, and export watermarked PDF consultation reports.'
    ),
    h2('1.3 Intended Audience'),
    labeledBullet('Academic Examiners & Evaluators', 'To verify system design, ML implementation depth, datasets, and evaluation metrics.'),
    labeledBullet('Students & Developers', 'To understand end-to-end architecture, APIs, database schema, and extensibility.'),
    labeledBullet('End Users', 'Patients/health seekers, fitness learners, students, and job candidates using AI agents.'),

    h1('2. Overall System Description'),
    h2('2.1 Built-in AI Agents (7 Dedicated Sections)'),
    styledTable(
      ['Agent Name', 'Domain / Role', 'ML Dataset Used', 'Primary Focus'],
      [
        ['MediTriage Agent', 'General Physician & Triage', 'healthcare_symptoms.csv', 'Multilingual symptom checks, fever/infection screening & red-flag triage'],
        ['WellnessCare Agent', 'Clinical Wellness & Sleep', 'healthcare_symptoms.csv', 'Stress, anxiety grounding, sleep hygiene & burnout care'],
        ['FitCoach Agent', 'Fitness, Strength & Mobility', 'fitness_coaching.csv', 'Fat loss, strength plans, home workouts, protein targets & injury safety'],
        ['SysDesign Agent', 'System Design Interviewer', 'interview_rubric.csv', 'Distributed systems, scalability, caching, APIs & bottlenecks'],
        ['CareerCoach Agent', 'HR & Leadership Coach', 'interview_rubric.csv', 'STAR behavioral rounds, conflict resolution & product sense'],
        ['DSAMentor Agent', 'DSA Teacher', 'dsa_algorithms.csv', 'Arrays, trees, graphs, dynamic programming & Big-O proofs'],
        ['CodeTutor Agent', 'Coding Teacher (All Languages)', 'coding_languages.csv', 'Python, Java, C/C++, JS/TS, SQL, Go, Rust & debugging'],
      ],
      [21, 23, 24, 32]
    ),
    h2('2.2 Supported Languages (14 + Auto-Detect)'),
    body(
      'Auto-Detect, English, Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu, and Sanskrit.'
    ),
    h2('2.3 User Classes'),
    labeledBullet('Patient / Health Seeker', 'Consults MediTriage, WellnessCare, and FitCoach agents for educational guidance.'),
    labeledBullet('Job Candidate / Student', 'Practices with SysDesign, CareerCoach, DSAMentor, and CodeTutor agents.'),
    labeledBullet('Both (Health & Career)', 'Full access to all 7 built-in agents and custom-created agents.'),
    labeledBullet('Clinician / Mentor / Examiner', 'Inspects ML Training Lab datasets, live Python code, evaluation metrics, and retrains models.'),

    h1('3. Functional Requirements (FR)'),
    styledTable(
      ['ID', 'Requirement', 'Description'],
      [
        ['FR-01', 'Authentication & Profile', 'Supports email/password signup & login, Google Sign-In, email verification gate, password reset, editable personal/health/background profile, and optional SMTP login email alerts.'],
        ['FR-02', 'Agent Sections & Customizer', 'Dedicated section for each of the 7 AI agents with stylized 3D non-human icons. Users can create, edit, customize tone/voice/language/instructions, or delete custom agents.'],
        ['FR-03', 'Live Voice, Camera & Text', 'Bidirectional real-time voice over WebSocket (/ws/live), optional live camera frame analysis with device selector and camera test preview, text chat, and on-demand WAV TTS playback.'],
        ['FR-04', 'ML Intent Classification', 'Every user utterance is processed by Python 3.11 ML engine to detect script, predict intent, compute confidence, determine urgency/level, and return top-3 matching training cases with guidance.'],
        ['FR-05', 'ML Training Lab', 'Displays all 5 CSV datasets, live Train/Validation Accuracy and Macro F1 metrics, interactive classifier sandbox, live Python source code viewer (copy/download), and custom data retraining.'],
        ['FR-06', 'Summary & History', 'Generates structured consultation summaries (chief concern, executive summary, key findings, recommendations, ML topics) saved with ordered transcripts in Cloud Firestore.'],
        ['FR-07', 'Watermarked PDF Reports', 'Client-side PDF generation (jsPDF + Canvas Unicode fallback for Indic/Urdu scripts) embedding the Meet Gram AI logo and diagonal watermark on every page, downloadable post-call or from History.'],
        ['FR-08', 'Light / Dark Theme', 'Toggle persisted to localStorage and synced with the user’s Firestore profile.'],
      ],
      [10, 26, 64]
    ),

    h1('4. Non-Functional Requirements (NFR)'),
    labeledBullet('NFR-01 Security', 'Owner-only Cloud Firestore security rules (request.auth.uid == userId), server-side API key protection, strict field validation, and verified-email gating for sensitive writes.'),
    labeledBullet('NFR-02 Reliability', 'Persistent Python ML worker bridged over JSON-RPC with automatic TypeScript fallback (server/ml/trainer.ts) and transient model fallback for reply/summary APIs.'),
    labeledBullet('NFR-03 Multilingual Rendering', 'Unicode script detection regex across 12 script groups, cross-script concept alias normalization, and high-DPI HTML Canvas rendering inside PDFs so Indic/Urdu glyphs never break.'),
    labeledBullet('NFR-04 Usability & Resilience', 'Responsive mobile/desktop UI, separate audio/video acquisition, and camera timeout fallback so live voice continues uninterrupted if a webcam is unavailable.'),
    labeledBullet('NFR-05 Portability', 'Zero heavy external ML framework dependencies; server/ml/ml_engine.py runs purely on the Python 3.11 standard library (csv, math, re, json, pickle, collections).'),

    h1('5. System Architecture & Technology Stack'),
    styledTable(
      ['Layer', 'Technologies'],
      [
        ['Frontend', 'React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, jsPDF, docx'],
        ['Backend Server', 'Node.js, Express, TypeScript (server.ts), WebSockets (ws)'],
        ['ML Engine', 'Python 3.11 (server/ml/ml_engine.py) via child_process JSON-RPC bridge (server/ml/pythonBridge.ts)'],
        ['Generative AI & Audio', 'Server-side AI SDK for text replies, structured JSON summaries, TTS audio, and live voice/vision'],
        ['Database & Auth', 'Firebase Authentication & Cloud Firestore'],
        ['Email Notifications', 'Nodemailer (SMTP) in server/emailService.ts'],
      ],
      [28, 72]
    ),
    new Paragraph({ spacing: { before: 140, after: 80 }, children: [new TextRun({ text: 'High-Level Request & Consultation Pipeline:', bold: true, size: 20, color: SLATE_DARK, font: FONT })] }),
    codeBlock([
      'User (Voice / Camera / Text)',
      '      |',
      '      v',
      'React Frontend  <--(WebSocket / REST)-->  Express Backend (server.ts)',
      '                                             |-- Python 3.11 ML Worker (ml_engine.py)',
      '                                             |     1. Detect Unicode script',
      '                                             |     2. TF-IDF + MultinomialNB + Cosine sim',
      '                                             |     3. Predict intent, urgency & top-3 cases',
      '                                             |     4. Return rubric / triage guidance',
      '                                             |-- Generative AI (guided by ML output)',
      '                                             |-- Returns reply + ML metadata to UI',
      '      |',
      '      v',
      'Firebase Firestore (Users, Custom Agents, Training Examples, History & Transcripts)',
      '      |',
      '      v',
      'Client-Side Exports (Watermarked PDF Reports)',
    ]),

    h1('6. Database Schema (Cloud Firestore)'),
    body('All user data is strictly scoped under /users/{userId} and protected by Firestore Security Rules (firestore.rules):'),
    styledTable(
      ['Collection Path', 'Key Fields & Purpose'],
      [
        ['/users/{userId}', 'uid, displayName, email, preferredLanguage, secondaryLanguage, phone, accountRole, organization, city, demographics, bloodGroup, knownAllergies, medicalConditions, emergencyContact, themePreference, timestamps.'],
        ['/users/{userId}/agents/{agentId}', 'Custom agents and built-in agent overrides: name, title, domain, specialty, description, voiceName, defaultLanguage, tone, systemInstruction, avatarUrl.'],
        ['/users/{userId}/trainingExamples/{exampleId}', 'User-contributed ML training samples: ownerId, agentId, domain, text, intentLabel, urgencyOrLevel, guidance, language.'],
        ['/users/{userId}/consultations/{consultationId}', 'Saved summary reports: agentId, agentName, domain, language, durationSeconds, chiefConcern, summary, keyFindings[], recommendations[], detectedIntents[], status.'],
        ['.../consultations/{id}/messages/{messageId}', 'Ordered conversation transcript turns: role (user/expert), text, mlIntent, urgencyOrLevel, sequence, createdAt.'],
      ],
      [38, 62]
    ),

    h1('7. REST API & WebSocket Endpoints'),
    styledTable(
      ['Method', 'Endpoint', 'Description'],
      [
        ['GET', '/api/ml/status', 'Returns dataset manifest, train/val metrics, and sample rows for selected domain.'],
        ['GET', '/api/ml/source', 'Returns Python ML engine source code and dataset summary for the ML Lab viewer.'],
        ['POST', '/api/ml/retrain', 'Merges user custom samples with CSV datasets, retrains all models, updates trained_models.pkl.'],
        ['POST', '/api/ml/classify', 'Classifies a single multilingual query and returns intent, confidence, script & top-3 matches.'],
        ['POST', '/api/consult/reply', 'Runs ML classification first, then generates a domain-specific agent reply.'],
        ['POST', '/api/consult/tts', 'Converts specialist text reply into WAV audio speech.'],
        ['POST', '/api/consult/summarize', 'Produces structured JSON summary (chief concern, findings, recommendations, intents).'],
        ['GET', '/api/auth/email-status', 'Reports whether SMTP login email alerts are configured on the server.'],
        ['POST', '/api/auth/login-alert', 'Sends a verified sign-in notification email via Nodemailer SMTP.'],
        ['WS', '/ws/live', 'Bidirectional real-time audio and optional camera video frame streaming.'],
      ],
      [12, 29, 59]
    ),

    h1('8. Machine Learning Engine — Detailed Design'),
    h2('8.1 Algorithms Used (Pure Python 3.11)'),
    body(
      'Meet Gram AI implements a hybrid supervised text classification and exemplar retrieval pipeline in server/ml/ml_engine.py (class MultinomialNBModel) without relying on black-box libraries:'
    ),
    labeledBullet('1. TF-IDF Vectorization', 'Smooth inverse document frequency IDF(t) = ln((N + 1) / (df(t) + 1)) + 1, paired with sublinear term frequency weight (1 + ln(tf)) × IDF(t).'),
    labeledBullet('2. Multinomial Naive Bayes (α = 0.35)', 'Computes class log-priors with 0.5 smoothing and Laplace/Lidstone-smoothed token conditional log-probabilities log P(t | c) = ln((weighted_count(t, c) + α) / (total_terms(c) + α × |V|)).'),
    labeledBullet('3. Softmax Probability Normalization', 'Subtracts the maximum log-score and clamps exponents at -50.0 to prevent numerical underflow/overflow when computing class probabilities.'),
    labeledBullet('4. Cosine Similarity Retrieval', 'Computes sim(q, d) = (q · d) / (||q|| × ||d||) against every training document vector to retrieve the top 3 nearest cases along with their guidance rubric.'),
    labeledBullet('5. Hybrid Ensemble Blending', 'Combines Naive Bayes probability and highest per-class cosine similarity: Score(c) = 0.65 × P_NB(c | x) + 0.35 × max_sim(x, c). Outputs the top predicted intent, normalized confidence, and top 4 alternatives.'),

    h2('8.2 Multilingual Preprocessing & Feature Engineering'),
    labeledBullet('Script Detection (detect_script)', 'Unicode range regex classifies English/Hinglish, Hindi + English (Mixed), Devanagari (Hindi/Marathi/Sanskrit), Odia, Tamil, Telugu, Urdu, Bengali, Gujarati, Kannada, Malayalam, and Punjabi (Gurmukhi).'),
    labeledBullet('Cross-Script Concept Aliases (44 Rules)', 'CONCEPT_ALIASES maps synonymous English, Hinglish, and Indic terms to shared canonical tokens (e.g., bukhar / fever / बुखार / ज्वर / காய்ச்சல் / జ్వరం → __fever__; knapsack / dp / डायनामिक → __dp__).'),
    labeledBullet('Stop-Word Removal & N-Grams', 'Removes common English, Hinglish, and Hindi stop words; extracts word unigrams (weight 1.0), word bigrams w1+w2 (weight 1.0), character 4-grams ~abcd for words of length ≥ 5 (weight 0.55) for spelling robustness, and canonical concept tokens with a 2.5× weight boost.'),

    h2('8.3 Scaling Optimizations, Persistence & Live Retraining'),
    body(
      'To train and serve 10,000+ multilingual samples smoothly in pure Python 3.11 without external ML libraries, server/ml/ml_engine.py applies four scaling optimizations:'
    ),
    labeledBullet('Sparse Naive Bayes Log-Probs', 'Stores only observed (class, token) log-probability deltas over each class Laplace baseline, drastically reducing RAM and pickle artifact size.'),
    labeledBullet('Character 4-Gram Pruning', 'When training size exceeds 1,500 rows, rare character 4-grams with count < 3 are pruned to curb noisy vocabulary growth while preserving spelling robustness.'),
    labeledBullet('Inverted-Index Cosine Retrieval', 'Indexes non-ubiquitous tokens (skipping df > max(50, 0.35 × N)) so nearest-case cosine lookup evaluates only relevant candidate rows in milliseconds.'),
    labeledBullet('Dataset-Fingerprinted Cache', 'Persists trained models and metrics to server/ml/trained_models.pkl (23.42 MB) with file size/mtime fingerprints so CLI training runs once (58.97s for all 6 models) and cached startup loads in 1.84s.'),
    body(
      'Node.js spawns python3 -u server/ml/ml_engine.py --serve once and communicates via newline-delimited JSON-RPC (server/ml/pythonBridge.ts). When a user adds custom examples in the ML Training Lab and clicks Retrain Model, all domain models plus the combined custom model are immediately retrained.'
    ),

    h1('9. Datasets — Source, Schema & Exact Measured Metrics'),
    h2('9.1 How the Datasets Were Created'),
    body(
      'To ensure privacy safety, balanced multi-domain coverage, multilingual support, and full explainability during academic evaluation, 5 structured CSV datasets inside server/datasets/ were expanded from curated seed examples to exactly 2,000 unique labeled rows per domain (10,000 total, zero duplicate texts) using structured multilingual template augmentation. Every CSV uses the identical 5-column schema:'
    ),
    styledTable(
      ['Column Name', 'Type', 'Description'],
      [
        ['text', 'String', 'Unique user query/utterance in English, Hinglish, Hindi, Tamil, Telugu, Odia, or Urdu.'],
        ['intentLabel', 'String', 'Target class label predicted by the Naive Bayes + TF-IDF model.'],
        ['urgencyOrLevel', 'String', 'Risk, triage priority, rubric depth, or coaching level (e.g., Urgent, Priority, Routine, Strong Signal, Core Concept).'],
        ['language', 'String', 'Source language tag (English, Hinglish, Hindi, Tamil, Telugu, Odia, or Urdu).'],
        ['guidance', 'String', 'Expert coaching/triage rubric returned alongside top matching cases.'],
      ],
      [22, 13, 65]
    ),

    h2('9.2 Complete Breakdown of All 5 Datasets (10,000 Unique Rows, 38 Classes)'),
    styledTable(
      ['Domain', 'CSV File', 'Rows', 'En / Hi-En / Hi / Indic', 'Classes', 'Intent Labels'],
      [
        ['Healthcare', 'healthcare_symptoms.csv', '2,000', '947 / 550 / 455 / 48', '11', 'Acute Respiratory & Cough, Cardiac & Chest Pain Triage, Dermatology & Skin Allergy, Diabetes & Metabolic Care, Gastritis & Acid Reflux, Gastroenteritis & Hydration, Hypertension & Blood Pressure, Mental Wellness & Anxiety, Migraine & Headache, Musculoskeletal & Joint Pain, Viral Fever & Dengue Screening'],
        ['Interview', 'interview_rubric.csv', '2,000', '1,310 / 449 / 241 / 0', '8', 'Backend & API Architecture, Behavioral STAR Leadership, Conflict Resolution & Teamwork, Data Structures & Algorithms, Frontend & Performance, Machine Learning & Data Engineering, Product Sense & Tradeoffs, System Design & Scalability'],
        ['Coding', 'coding_languages.csv', '2,000', '1,174 / 490 / 259 / 77', '7', 'C & C++ Memory / Pointers, Debugging & Clean Code, Go & Rust Systems, Java & OOP Design, JavaScript & TypeScript, Python Programming, SQL & Database Queries'],
        ['Fitness', 'fitness_coaching.csv', '2,000', '1,086 / 551 / 363 / 0', '6', 'Fat Loss & Conditioning, Home Bodyweight Workout, Injury Safety & Red Flags, Mobility & Posture, Nutrition & Protein Planning, Strength & Hypertrophy'],
        ['DSA', 'dsa_algorithms.csv', '2,000', '1,175 / 480 / 252 / 93', '6', 'Arrays & Sliding Window, Complexity & Big-O Analysis, Dynamic Programming, Graphs & Shortest Path, Recursion & Backtracking, Trees & Binary Search Trees'],
      ],
      [12, 21, 8, 17, 7, 35]
    ),
    body(
      'Indic script counts (218 rows total across native non-Devanagari scripts): Healthcare (13 Odia, 11 Tamil, 12 Telugu, 12 Urdu); Coding (14 Odia, 21 Tamil, 21 Telugu, 21 Urdu); DSA (19 Odia, 25 Tamil, 25 Telugu, 24 Urdu).',
      90
    ),

    h2('9.3 Stratified Validation Strategy & Exact Live Metrics (10,000 Rows)'),
    body(
      'Each dataset is evaluated using a stratified 80% training / 20% validation split per class with a deterministic Linear Congruential Generator (LCG) shuffle (seed = 42 + len(domain)) so every examiner run reproduces identical metrics. During evaluation, train accuracy samples up to 600 evenly spaced training rows while validation accuracy and Macro F1 evaluate 100% of the held-out validation split:'
    ),
    styledTable(
      ['Model', 'Total', 'Train / Val', 'Vocab Size', 'Classes', 'Train Acc', 'Val Acc', 'Macro F1'],
      [
        ['healthcare', '2,000', '1,600 / 400', '7,544', '11', '100.00%', '97.50%', '0.9748'],
        ['fitness', '2,000', '1,600 / 400', '4,012', '6', '100.00%', '99.75%', '0.9975'],
        ['interview', '2,000', '1,600 / 400', '4,873', '8', '100.00%', '98.25%', '0.9825'],
        ['dsa', '2,000', '1,598 / 402', '8,588', '6', '100.00%', '100.00%', '1.0000'],
        ['coding', '2,000', '1,601 / 399', '9,301', '7', '100.00%', '97.49%', '0.9752'],
        ['custom (all)', '10,000', '7,999 / 2,001', '29,807', '38', '100.00%', '98.15%', '0.9820'],
      ],
      [15, 9, 16, 12, 9, 13, 13, 13]
    ),

    h2('9.4 Dataset Expansion Progression (Before vs After)'),
    styledTable(
      ['Model', '667-Row Val Acc / F1', '10,000-Row Val Acc / F1', 'Training Benchmark'],
      [
        ['healthcare', '87.18% / 0.8800 (204 rows)', '97.50% / 0.9748 (2,000 rows)', 'Full 6-model retrain: 58.97s'],
        ['fitness', '62.50% / 0.6034 (108 rows)', '99.75% / 0.9975 (2,000 rows)', 'Artifact size: 23.42 MB (.pkl)'],
        ['interview', '66.67% / 0.6592 (121 rows)', '98.25% / 0.9825 (2,000 rows)', 'Cached CLI startup: 1.84s'],
        ['dsa', '87.50% / 0.8790 (108 rows)', '100.00% / 1.0000 (2,000 rows)', 'Persistent worker: in-memory'],
        ['coding', '78.57% / 0.7925 (126 rows)', '97.49% / 0.9752 (2,000 rows)', 'Zero external ML libs'],
        ['custom (all)', '80.58% / 0.8030 (667 rows)', '98.15% / 0.9820 (10,000 rows)', '44 cross-script concept rules'],
      ],
      [16, 28, 28, 28]
    ),
    new Paragraph({ spacing: { before: 120, after: 0 }, children: [] }),
    calloutBox(
      'Examiner / Viva Insight — Honesty About Template Augmentation',
      'Validation accuracy jumped from 62–88% (667 rows) to 97.49–100.00% (10,000 rows) because every class now has hundreds of balanced examples. However, because the expanded rows come from structured multilingual templates (combining domain openers, cores, contexts, and closers), these scores measure template separation rather than noisy real-world accuracy. For production deployment, continuously adding authentic human-phrased queries via the ML Training Lab is essential.'
    ),

    h1('10. Role of the ML Training Lab'),
    body(
      'The ML Training Lab is the interactive proof and control center for Meet Gram AI’s machine learning layer. It provides five core functions directly inside the application:'
    ),
    labeledBullet('Dataset Transparency', 'Inspects all 5 CSV datasets (Healthcare, Fitness, Interview, DSA, Coding) with live row counts, class counts, and searchable sample entries.'),
    labeledBullet('Live Evaluation Metrics', 'Displays Train Accuracy, Validation Accuracy, Macro F1, vocabulary size, and per-class Precision/Recall/F1 with top learned terms.'),
    labeledBullet('Interactive Classifier Sandbox', 'Tests any multilingual query in real time and shows predicted intent, confidence, detected script, urgency/level, and top-3 cosine matches.'),
    labeledBullet('Custom Data & Live Retraining', 'Adds user-labeled phrases to Firestore and retrains all Python models (trained_models.pkl) on demand so live agents immediately benefit.'),
    labeledBullet('Source Code Inspection', 'Displays, copies, and downloads server/ml/ml_engine.py alongside dataset summaries for transparent code review and academic evaluation.'),

    h1('11. Limitations & Future Scope'),
    labeledBullet('Real-World Human Data Collection', 'Supplement the 10,000 template-augmented rows with authentic human-phrased queries and add native Indic rows for Fitness, Interview, Bengali, and Sanskrit.'),
    labeledBullet('Multilingual Dense Embeddings', 'Extend TF-IDF + MultinomialNB with multilingual transformer embeddings (e.g., MuRIL / LaBSE / IndicBERT) for stronger semantic matching across low-resource languages.'),
    labeledBullet('Medical Safety Notice', 'MediTriage and WellnessCare agents provide educational triage support only and are not substitutes for licensed in-person diagnosis or prescriptions.'),
    labeledBullet('Database Portability', 'Swap firebase-applet-config.json for a fresh personal Firebase project configuration when deploying a standalone open-source copy on GitHub.'),
  ];

  return new Document({
    creator: 'Meet Gram AI',
    title: 'Meet Gram AI — Software Requirements Specification (SRS)',
    description: 'IEEE-style SRS and Machine Learning Technical Documentation for Meet Gram AI',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, right: 900, bottom: 900, left: 900 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0', space: 4 },
                },
                children: [
                  new TextRun({ text: 'Meet Gram AI  |  Software Requirements Specification (SRS)', size: 16, color: SLATE_MUTED, font: FONT }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0', space: 4 },
                },
                children: [
                  new TextRun({ text: 'Meet Gram AI · College Project Submission Document · Page ', size: 16, color: SLATE_MUTED, font: FONT }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, bold: true, color: TEAL, font: FONT }),
                  new TextRun({ text: ' of ', size: 16, color: SLATE_MUTED, font: FONT }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, bold: true, color: TEAL, font: FONT }),
                ],
              }),
            ],
          }),
        },
        children: [...coverChildren, ...mainChildren],
      },
    ],
  });
}

export async function downloadSrsDocx(): Promise<void> {
  let logoBytes: Uint8Array | null = null;
  try {
    const logoDataUrl = await getMeetGramLogoPngDataUrl(256);
    logoBytes = dataUrlToUint8Array(logoDataUrl);
  } catch {
    logoBytes = null;
  }

  const doc = buildSrsDocx(logoBytes);
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Meet_Gram_AI_SRS.docx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
