import fs from 'node:fs';
import path from 'node:path';

export type ExpertDomain = 'healthcare' | 'interview' | 'custom';

export interface DatasetSample {
  id: string;
  text: string;
  intentLabel: string;
  urgencyOrLevel: string;
  language: string;
  guidance: string;
  domain: ExpertDomain;
  source: 'base-dataset' | 'user-custom';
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
  domain: ExpertDomain;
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

export interface ClassificationResult {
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

interface ModelCore {
  domain: ExpertDomain;
  vocab: Map<string, number>;
  idf: number[];
  classNames: string[];
  classLogPriors: number[];
  classTokenLogProbs: number[][];
  sampleVectors: Array<{ sample: DatasetSample; vec: Map<number, number>; norm: number }>;
  classMetadata: Map<string, { urgencyCounts: Map<string, number>; guidances: string[] }>;
}

interface TrainedDomainModel extends ModelCore {
  samples: DatasetSample[];
  report: DomainTrainingReport;
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'as', 'it', 'this',
  'that', 'my', 'me', 'i', 'you', 'we', 'have', 'has', 'had', 'do', 'does', 'did',
  'aur', 'hai', 'hain', 'ho', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'par', 'bhi',
  'तो', 'है', 'हैं', 'का', 'की', 'के', 'को', 'से', 'में', 'पर', 'और', 'भी', 'यह', 'मैं', 'मुझे',
]);

// Lightweight cross-script clinical & technical concept normalization so Hindi/Hinglish/English share semantic anchors
const CONCEPT_ALIASES: Array<[RegExp, string]> = [
  [/\b(bukhar|bukhaar|temperature)\b|बुखार|ज्वर|காய்ச்சல்|జ్వరం/gi, ' __fever__ '],
  [/\b(dard|pain|ache|dukh|dukhna)\b|दर्द|नొప్పులు|வலி/gi, ' __pain__ '],
  [/\b(seena|seene|chhati|chest)\b|सीने|छाती/gi, ' __chest__ '],
  [/\b(saans|breath|breathlessness|breathing|dum)\b|सांस|दम/gi, ' __breath__ '],
  [/\b(pasina|sweat|sweating)\b|पसीना/gi, ' __sweat__ '],
  [/\b(khansi|khasi|cough)\b|खांसी|खाँसी|காசி|কাশির/gi, ' __cough__ '],
  [/\b(gala|gale|throat)\b|गले|गला|தொண்டை/gi, ' __throat__ '],
  [/\b(pet|stomach|abdomen|pait)\b|पेट/gi, ' __stomach__ '],
  [/\b(jalan|burning|acidity|acid|reflux|dakarein|dakar)\b|जलन|एसिडिटी|डकारें/gi, ' __acidity__ '],
  [/\b(sar|sir|head|headache|aadhe)\b|सिर|आधे|डोके/gi, ' __headache__ '],
  [/\b(neend|sleep|neendh)\b|नींद/gi, ' __sleep__ '],
  [/\b(ghabrahat|tension|stress|bechaini|anxious|anxiety|udaasi)\b|घबराहट|तनाव|चिंता/gi, ' __anxiety__ '],
  [/\b(bp|blood\s*pressure)\b|ब्लड\s*प्रेशर/gi, ' __bp__ '],
  [/\b(sugar|glucose|diabetes|insulin)\b|शुगर|इंसुलिन/gi, ' __sugar__ '],
  [/\b(khujli|rash|daane|skin|allergy|chakatte)\b|खुजली|चकत्ते|त्वचा|दाने/gi, ' __skin__ '],
  [/\b(kamar|ghutno|ghutna|joint|knee|back|sujan)\b|कमर|घुटनों|सूजन/gi, ' __joint__ '],
  [/\b(loose\s*motion|diarrhea|dast|ulti|vomiting)\b|दस्त|उल्टी/gi, ' __gastro__ '],
  [/\b(scale|sharding|cache|redis|kafka|websocket|load\s*balancer)\b|स्केल|शार्डिंग|वेबसॉकेट/gi, ' __sysdesign__ '],
  [/\b(binary\s*search|sliding\s*window|linked\s*list|stack|pointer|complexity|o\(n\)|o\(log)\b|बाइनरी|लिंक्ड|कॉम्प्लेक्सिटी/gi, ' __dsa__ '],
  [/\b(idempotency|rate\s*limit|indexing|pooling|saga|microservice|rest\s*api)\b|इडेम्पोटेंसी|इंडेक्सिंग|माइक्रोसर्विसेज/gi, ' __backend__ '],
  [/\b(overfitting|imbalance|leakage|cross\s*validation|regularization|pr-auc|f1)\b|ओवरफिटिंग|लीकेज|रेगुलराइजेशन/gi, ' __ml__ '],
  [/\b(stakeholder|star|deadline|postmortem|manager|mvp|convince)\b|स्टेकहोल्डर|पोस्टमॉर्टम/gi, ' __behavioral__ '],
  [/\b(conflict|disagree|disagreement|rfc|tradeoff\s*matrix|prototype)\b|मतभेद/gi, ' __conflict__ '],
  [/\b(retention|onboarding|funnel|cohort|a\/b|rice)\b/gi, ' __product__ '],
  [/\b(react|profiler|virtualization|windowing|re-render|usememo)\b/gi, ' __frontend__ '],
];

export function parseCsv(content: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        if (currentRow.some((cell) => cell.trim().length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else if (ch !== '\r') {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim().length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rec[headers[c]] = (row[c] ?? '').trim();
    }
    records.push(rec);
  }
  return records;
}

export function detectScript(text: string): string {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasTamil = /[\u0B80-\u0BFF]/.test(text);
  const hasTelugu = /[\u0C00-\u0C7F]/.test(text);
  const hasBengali = /[\u0980-\u09FF]/.test(text);
  const hasGujarati = /[\u0A80-\u0AFF]/.test(text);
  const hasKannada = /[\u0C80-\u0CFF]/.test(text);
  const hasMalayalam = /[\u0D00-\u0D7F]/.test(text);
  const hasGurmukhi = /[\u0A00-\u0A7F]/.test(text);
  const hasOdia = /[\u0B00-\u0B7F]/.test(text);
  const hasUrdu = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
  const hasLatin = /[a-zA-Z]/.test(text);

  if (hasDevanagari && hasLatin) return 'Hindi + English (Mixed)';
  if (hasDevanagari) return 'Devanagari (Hindi / Marathi / Sanskrit)';
  if (hasOdia) return 'Odia';
  if (hasTamil) return 'Tamil';
  if (hasTelugu) return 'Telugu';
  if (hasUrdu) return 'Urdu';
  if (hasBengali) return 'Bengali';
  if (hasGujarati) return 'Gujarati';
  if (hasKannada) return 'Kannada';
  if (hasMalayalam) return 'Malayalam';
  if (hasGurmukhi) return 'Punjabi (Gurmukhi)';
  return 'English / Hinglish';
}

export function tokenizeMultilingual(text: string): string[] {
  let enriched = text.toLowerCase();
  for (const [pattern, conceptToken] of CONCEPT_ALIASES) {
    if (pattern.test(enriched)) {
      enriched += conceptToken;
    }
  }

  const normalized = enriched
    .replace(/[^\p{L}\p{N}\s_/+()-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return [];
  const words = normalized
    .split(' ')
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w));

  const tokens: string[] = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}+${words[i + 1]}`);
  }
  // Subword character 4-grams for morphological robustness across Indian & English words
  for (const w of words) {
    if (!w.startsWith('__') && w.length >= 5) {
      for (let j = 0; j <= w.length - 4; j++) {
        tokens.push(`~${w.slice(j, j + 4)}`);
      }
    }
  }
  return tokens;
}

function deterministicShuffle<T>(items: T[], seed = 42): T[] {
  const copy = [...items];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildModelCore(samples: DatasetSample[], domain: ExpertDomain): ModelCore {
  const vocab = new Map<string, number>();
  const tokenized = samples.map((s) => tokenizeMultilingual(s.text));

  for (const tokens of tokenized) {
    for (const tok of tokens) {
      if (!vocab.has(tok)) {
        vocab.set(tok, vocab.size);
      }
    }
  }

  const V = Math.max(vocab.size, 1);
  const N = Math.max(samples.length, 1);

  const df = new Array<number>(V).fill(0);
  for (const tokens of tokenized) {
    const seen = new Set<number>();
    for (const tok of tokens) {
      const idx = vocab.get(tok);
      if (idx !== undefined && !seen.has(idx)) {
        df[idx] += 1;
        seen.add(idx);
      }
    }
  }

  const idf = df.map((count) => Math.log((N + 1) / (count + 1)) + 1);

  const classIndices = new Map<string, number>();
  const classNames: string[] = [];
  const classDocCounts: number[] = [];
  const classTermCounts: number[][] = [];
  const classTotalTerms: number[] = [];
  const classMetadata = new Map<string, { urgencyCounts: Map<string, number>; guidances: string[] }>();

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    let cIdx = classIndices.get(s.intentLabel);
    if (cIdx === undefined) {
      cIdx = classNames.length;
      classIndices.set(s.intentLabel, cIdx);
      classNames.push(s.intentLabel);
      classDocCounts.push(0);
      classTermCounts.push(new Array<number>(V).fill(0));
      classTotalTerms.push(0);
      classMetadata.set(s.intentLabel, { urgencyCounts: new Map(), guidances: [] });
    }

    classDocCounts[cIdx] += 1;
    const meta = classMetadata.get(s.intentLabel)!;
    meta.urgencyCounts.set(s.urgencyOrLevel, (meta.urgencyCounts.get(s.urgencyOrLevel) ?? 0) + 1);
    if (s.guidance && !meta.guidances.includes(s.guidance)) {
      meta.guidances.push(s.guidance);
    }

    const tokens = tokenized[i];
    for (const tok of tokens) {
      const tIdx = vocab.get(tok);
      if (tIdx !== undefined) {
        const conceptBoost = tok.startsWith('__') ? 2.5 : tok.startsWith('~') ? 0.55 : 1.0;
        const weight = conceptBoost * (1 + 0.4 * (idf[tIdx] - 1));
        classTermCounts[cIdx][tIdx] += weight;
        classTotalTerms[cIdx] += weight;
      }
    }
  }

  const alpha = 0.35;
  const classLogPriors = classDocCounts.map((count) =>
    Math.log((count + 0.5) / (N + 0.5 * classNames.length))
  );
  const classTokenLogProbs: number[][] = [];

  for (let c = 0; c < classNames.length; c++) {
    const denom = classTotalTerms[c] + alpha * V;
    const logProbs = classTermCounts[c].map((val) => Math.log((val + alpha) / denom));
    classTokenLogProbs.push(logProbs);
  }

  const sampleVectors = samples.map((sample, idx) => {
    const tf = new Map<number, number>();
    const tokens = tokenized[idx];
    for (const tok of tokens) {
      const tIdx = vocab.get(tok);
      if (tIdx !== undefined) {
        tf.set(tIdx, (tf.get(tIdx) ?? 0) + 1);
      }
    }
    const vec = new Map<number, number>();
    let sqSum = 0;
    for (const [tIdx, count] of tf.entries()) {
      const val = (1 + Math.log(count)) * idf[tIdx];
      vec.set(tIdx, val);
      sqSum += val * val;
    }
    return { sample, vec, norm: Math.sqrt(sqSum) || 1 };
  });

  return {
    domain,
    vocab,
    idf,
    classNames,
    classLogPriors,
    classTokenLogProbs,
    sampleVectors,
    classMetadata,
  };
}

function predictRaw(
  core: ModelCore,
  text: string
): {
  bestLabel: string;
  probabilities: Array<{ intent: string; probability: number }>;
  topMatches: ClassificationResult['topMatches'];
} {
  const tokens = tokenizeMultilingual(text);
  if (core.classNames.length === 0) {
    return {
      bestLabel: 'General Consultation',
      probabilities: [{ intent: 'General Consultation', probability: 1 }],
      topMatches: [],
    };
  }

  const logScores = new Array<number>(core.classNames.length).fill(0);
  for (let c = 0; c < core.classNames.length; c++) {
    let score = core.classLogPriors[c];
    const tokenProbs = core.classTokenLogProbs[c];
    for (const tok of tokens) {
      const tIdx = core.vocab.get(tok);
      if (tIdx !== undefined) {
        score += tokenProbs[tIdx];
      }
    }
    logScores[c] = score;
  }

  let maxLog = -Infinity;
  for (let c = 0; c < logScores.length; c++) {
    if (logScores[c] > maxLog) maxLog = logScores[c];
  }

  const expScores = logScores.map((s) => Math.exp(Math.max(s - maxLog, -50)));
  const sumExp = expScores.reduce((acc, v) => acc + v, 0) || 1;

  // Cosine similarity exemplar lookup
  const queryTf = new Map<number, number>();
  for (const tok of tokens) {
    const tIdx = core.vocab.get(tok);
    if (tIdx !== undefined) {
      queryTf.set(tIdx, (queryTf.get(tIdx) ?? 0) + 1);
    }
  }
  const queryVec = new Map<number, number>();
  let querySq = 0;
  for (const [tIdx, count] of queryTf.entries()) {
    const val = (1 + Math.log(count)) * core.idf[tIdx];
    queryVec.set(tIdx, val);
    querySq += val * val;
  }
  const queryNorm = Math.sqrt(querySq) || 1;

  const classMaxSim = new Map<string, number>();
  const matches = core.sampleVectors
    .map((sv) => {
      let dot = 0;
      for (const [tIdx, val] of queryVec.entries()) {
        const other = sv.vec.get(tIdx);
        if (other !== undefined) {
          dot += val * other;
        }
      }
      const sim = dot / (queryNorm * sv.norm);
      const prevMax = classMaxSim.get(sv.sample.intentLabel) ?? 0;
      if (sim > prevMax) classMaxSim.set(sv.sample.intentLabel, sim);
      return {
        text: sv.sample.text,
        intentLabel: sv.sample.intentLabel,
        urgencyOrLevel: sv.sample.urgencyOrLevel,
        guidance: sv.sample.guidance,
        similarity: Number(sim.toFixed(4)),
        source: sv.sample.source,
      };
    })
    .filter((m) => m.similarity > 0)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);

  // Hybrid Naive Bayes probability + Cosine exemplar alignment
  const rawCombined = core.classNames.map((intent, c) => {
    const nbProb = expScores[c] / sumExp;
    const simBoost = classMaxSim.get(intent) ?? 0;
    return {
      intent,
      score: 0.65 * nbProb + 0.35 * simBoost,
    };
  });
  const totalCombined = rawCombined.reduce((acc, r) => acc + r.score, 0) || 1;
  const probabilities = rawCombined
    .map((r) => ({
      intent: r.intent,
      probability: Number((r.score / totalCombined).toFixed(4)),
    }))
    .sort((a, b) => b.probability - a.probability);

  return {
    bestLabel: probabilities[0]?.intent ?? 'General Consultation',
    probabilities: probabilities.slice(0, 4),
    topMatches: matches,
  };
}

function trainAndEvaluateDomain(samples: DatasetSample[], domain: ExpertDomain): TrainedDomainModel {
  const byClass = new Map<string, DatasetSample[]>();
  for (const s of samples) {
    const arr = byClass.get(s.intentLabel) ?? [];
    arr.push(s);
    byClass.set(s.intentLabel, arr);
  }

  const trainSplit: DatasetSample[] = [];
  const valSplit: DatasetSample[] = [];

  for (const [, classItems] of byClass.entries()) {
    const shuffled = deterministicShuffle(classItems, 42 + domain.length);
    if (shuffled.length === 1) {
      trainSplit.push(shuffled[0]);
    } else {
      const valCount = Math.max(1, Math.round(shuffled.length * 0.2));
      valSplit.push(...shuffled.slice(0, valCount));
      trainSplit.push(...shuffled.slice(valCount));
    }
  }

  const evalCore = buildModelCore(trainSplit, domain);

  let trainCorrect = 0;
  for (const s of trainSplit) {
    const pred = predictRaw(evalCore, s.text);
    if (pred.bestLabel === s.intentLabel) trainCorrect++;
  }

  const tp = new Map<string, number>();
  const fp = new Map<string, number>();
  const fn = new Map<string, number>();
  let valCorrect = 0;

  for (const s of valSplit) {
    const pred = predictRaw(evalCore, s.text);
    if (pred.bestLabel === s.intentLabel) {
      valCorrect++;
      tp.set(s.intentLabel, (tp.get(s.intentLabel) ?? 0) + 1);
    } else {
      fp.set(pred.bestLabel, (fp.get(pred.bestLabel) ?? 0) + 1);
      fn.set(s.intentLabel, (fn.get(s.intentLabel) ?? 0) + 1);
    }
  }

  const fullCore = buildModelCore(samples, domain);
  const reverseVocab = new Array<string>(fullCore.vocab.size);
  for (const [term, idx] of fullCore.vocab.entries()) {
    reverseVocab[idx] = term;
  }

  const perClass: ClassMetric[] = [];
  let f1Sum = 0;

  for (let c = 0; c < fullCore.classNames.length; c++) {
    const label = fullCore.classNames[c];
    const classSamples = byClass.get(label) ?? [];
    const cTp = tp.get(label) ?? 0;
    const cFp = fp.get(label) ?? 0;
    const cFn = fn.get(label) ?? 0;

    const precision = cTp + cFp > 0 ? cTp / (cTp + cFp) : 1;
    const recall = cTp + cFn > 0 ? cTp / (cTp + cFn) : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    f1Sum += f1;

    const logProbs = fullCore.classTokenLogProbs[c];
    const termScores: Array<{ term: string; score: number }> = [];
    for (let v = 0; v < reverseVocab.length; v++) {
      const term = reverseVocab[v];
      if (!term.includes('+') && !term.startsWith('~') && !term.startsWith('__') && term.length > 2) {
        termScores.push({ term, score: logProbs[v] });
      }
    }
    termScores.sort((a, b) => b.score - a.score);

    const meta = fullCore.classMetadata.get(label);
    let defaultUrgency = 'Standard';
    let bestCount = -1;
    if (meta) {
      for (const [urg, count] of meta.urgencyCounts.entries()) {
        if (count > bestCount) {
          bestCount = count;
          defaultUrgency = urg;
        }
      }
    }

    perClass.push({
      label,
      support: classSamples.length,
      precision: Number(precision.toFixed(3)),
      recall: Number(recall.toFixed(3)),
      f1: Number(f1.toFixed(3)),
      topTerms: termScores.slice(0, 5).map((t) => t.term),
      defaultUrgency,
    });
  }

  const trainAccuracy = trainSplit.length > 0 ? trainCorrect / trainSplit.length : 1;
  const validationAccuracy = valSplit.length > 0 ? valCorrect / valSplit.length : trainAccuracy;
  const macroF1 = perClass.length > 0 ? f1Sum / perClass.length : 1;

  return {
    ...fullCore,
    samples,
    report: {
      domain,
      totalSamples: samples.length,
      trainSamples: trainSplit.length,
      validationSamples: valSplit.length,
      vocabularySize: fullCore.vocab.size,
      classCount: fullCore.classNames.length,
      trainAccuracy: Number(trainAccuracy.toFixed(4)),
      validationAccuracy: Number(validationAccuracy.toFixed(4)),
      macroF1: Number(macroF1.toFixed(4)),
      trainedAt: new Date().toISOString(),
      perClass,
    },
  };
}

class ExpertMLRegistry {
  private baseSamples: Record<'healthcare' | 'interview', DatasetSample[]> = {
    healthcare: [],
    interview: [],
  };
  private models = new Map<string, TrainedDomainModel>();
  private initialized = false;
  private datasetsLoaded = false;

  private ensureDatasetsLoaded() {
    if (this.datasetsLoaded) return;
    this.loadBaseDatasets();
    this.datasetsLoaded = true;
  }

  private ensureInitialized() {
    if (this.initialized) return;
    this.ensureDatasetsLoaded();
    this.retrainAll();
  }

  private loadBaseDatasets() {
    const datasetsDir = path.resolve(process.cwd(), 'server', 'datasets');

    const healthCsv = fs.readFileSync(path.join(datasetsDir, 'healthcare_symptoms.csv'), 'utf-8');
    const healthRows = parseCsv(healthCsv);
    this.baseSamples.healthcare = healthRows
      .filter((r) => r.text && r.intentLabel)
      .map((r, idx) => ({
        id: `hc-${idx + 1}`,
        text: r.text,
        intentLabel: r.intentLabel,
        urgencyOrLevel: r.urgencyOrLevel || 'Routine',
        language: r.language || 'English',
        guidance: r.guidance || '',
        domain: 'healthcare',
        source: 'base-dataset',
      }));

    const interviewCsv = fs.readFileSync(path.join(datasetsDir, 'interview_rubric.csv'), 'utf-8');
    const interviewRows = parseCsv(interviewCsv);
    this.baseSamples.interview = interviewRows
      .filter((r) => r.text && r.intentLabel)
      .map((r, idx) => ({
        id: `iv-${idx + 1}`,
        text: r.text,
        intentLabel: r.intentLabel,
        urgencyOrLevel: r.urgencyOrLevel || 'Core Question',
        language: r.language || 'English',
        guidance: r.guidance || '',
        domain: 'interview',
        source: 'base-dataset',
      }));
  }

  public retrainAll(customSamples: DatasetSample[] = []) {
    this.ensureDatasetsLoaded();
    const healthcareSamples = [
      ...this.baseSamples.healthcare,
      ...customSamples.filter((s) => s.domain === 'healthcare'),
    ];
    const interviewSamples = [
      ...this.baseSamples.interview,
      ...customSamples.filter((s) => s.domain === 'interview'),
    ];
    const customOnlySamples = [
      ...this.baseSamples.healthcare,
      ...this.baseSamples.interview,
      ...customSamples,
    ];

    this.models.set('healthcare', trainAndEvaluateDomain(healthcareSamples, 'healthcare'));
    this.models.set('interview', trainAndEvaluateDomain(interviewSamples, 'interview'));
    this.models.set('custom', trainAndEvaluateDomain(customOnlySamples, 'custom'));
    this.initialized = true;
  }

  public getReports(): DomainTrainingReport[] {
    this.ensureInitialized();
    return ['healthcare', 'interview', 'custom']
      .map((d) => this.models.get(d)?.report)
      .filter((r): r is DomainTrainingReport => Boolean(r));
  }

  public getDatasetSamples(domain?: ExpertDomain): DatasetSample[] {
    this.ensureInitialized();
    if (domain && this.models.has(domain)) {
      return this.models.get(domain)!.samples;
    }
    return [
      ...(this.models.get('healthcare')?.samples ?? []),
      ...(this.models.get('interview')?.samples ?? []),
    ];
  }

  public classify(text: string, domain: ExpertDomain, customSamples: DatasetSample[] = []): ClassificationResult {
    this.ensureInitialized();
    let model = this.models.get(domain) ?? this.models.get('healthcare')!;

    if (customSamples.length > 0) {
      const relevantCustom = customSamples.filter((s) =>
        domain === 'custom' ? true : s.domain === domain
      );
      if (relevantCustom.length > 0) {
        const merged =
          domain === 'healthcare'
            ? [...this.baseSamples.healthcare, ...relevantCustom]
            : domain === 'interview'
            ? [...this.baseSamples.interview, ...relevantCustom]
            : [...this.baseSamples.healthcare, ...this.baseSamples.interview, ...relevantCustom];
        model = trainAndEvaluateDomain(merged, domain);
      }
    }

    const raw = predictRaw(model, text);
    const meta = model.classMetadata.get(raw.bestLabel);

    let urgencyOrLevel = raw.topMatches[0]?.urgencyOrLevel ?? 'Routine';
    if (meta) {
      let bestCount = -1;
      for (const [urg, count] of meta.urgencyCounts.entries()) {
        if (count > bestCount) {
          bestCount = count;
          urgencyOrLevel = urg;
        }
      }
    }

    const guidance =
      raw.topMatches[0]?.guidance ??
      meta?.guidances[0] ??
      'Listen carefully, ask clarifying questions, and provide structured specialist guidance.';

    return {
      predictedIntent: raw.bestLabel,
      confidence: raw.probabilities[0]?.probability ?? 0.5,
      urgencyOrLevel,
      guidance,
      detectedScript: detectScript(text),
      alternatives: raw.probabilities,
      topMatches: raw.topMatches,
    };
  }
}

export const mlRegistry = new ExpertMLRegistry();
