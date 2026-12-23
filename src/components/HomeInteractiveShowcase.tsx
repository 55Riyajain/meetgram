import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CameraOff,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Volume2,
} from 'lucide-react';
import type { MLClassification } from '../types';

const HERO_CONSOLE_IMAGE = '/src/assets/images/hero_clean_voice_wave_1798028800828.jpg';

const HERO_HOTSPOTS = [
  {
    id: 'voice',
    label: 'Voice & Vision',
    title: 'Bidirectional voice across 14 languages',
    detail: 'Speak in English, Hindi, Hinglish, or regional Indian scripts with optional live camera guidance.',
    top: '27%',
    left: '26%',
  },
  {
    id: 'ml',
    label: '10,000-Row ML',
    title: 'Explainable Python 3.11 intent classifier',
    detail: 'TF-IDF + Multinomial Naive Bayes across 5 domain CSVs (2,000 rows each · 98.15% Val Acc combined).',
    top: '44%',
    left: '74%',
  },
  {
    id: 'agents',
    label: '7 AI Agents',
    title: 'Specialized rooms in one workspace',
    detail: 'MediTriage, WellnessCare, FitCoach, SysDesign, CareerCoach, DSAMentor, and CodeTutor.',
    top: '58%',
    left: '26%',
  },
] as const;

export function InteractiveHeroVisual({ onOpenAuth }: { onOpenAuth: (mode: 'login' | 'signup') => void }) {
  const [view, setView] = useState<'visual' | 'classifier'>('visual');
  const [activeSpotId, setActiveSpotId] = useState<(typeof HERO_HOTSPOTS)[number]['id']>('ml');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [imgFailed, setImgFailed] = useState(false);

  const activeSpot = HERO_HOTSPOTS.find((s) => s.id === activeSpotId) ?? HERO_HOTSPOTS[1];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -(py * 7), ry: px * 9 });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  if (view === 'classifier') {
    return (
      <div className="h-full flex flex-col gap-2.5">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setView('visual')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            Back to interactive visual
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <HeroLiveClassifierStage onOpenAuth={onOpenAuth} />
        </div>
      </div>
    );
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative h-full min-h-[340px] lg:min-h-[450px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 select-none"
    >
      {/* Parallax 3D-tilting hero visual */}
      {imgFailed ? (
        <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-teal-950 flex items-center justify-center p-8 text-slate-300 text-sm">
          Meet Gram AI — Acoustic Consultation Console
        </div>
      ) : (
        <img
          src={HERO_CONSOLE_IMAGE}
          alt="Bright studio render of frosted pearl and emerald-teal glass voice ribbons representing Meet Gram AI"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-200 ease-out will-change-transform"
          style={{
            transform: `perspective(1100px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale(1.06)`,
          }}
        />
      )}

      {/* Subtle bottom contrast scrim for crisp 4.5:1 legibility */}
      <div
        className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-slate-950/15 pointer-events-none"
        aria-hidden="true"
      />

      {/* Interactive Hotspot Pins */}
      {HERO_HOTSPOTS.map((spot, idx) => {
        const isActive = spot.id === activeSpotId;
        return (
          <button
            key={spot.id}
            type="button"
            onClick={() => setActiveSpotId(spot.id)}
            aria-label={`Explore ${spot.label}`}
            aria-pressed={isActive}
            style={{ top: spot.top, left: spot.left }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium backdrop-blur-md transition-transform duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
              isActive
                ? 'bg-teal-600 text-white shadow-lg scale-105 ring-2 ring-white/50'
                : 'bg-slate-950/75 text-slate-100 border border-white/25 hover:bg-slate-900/90'
            }`}
          >
            <span className="font-mono tabular-nums text-[10px] opacity-80">{idx + 1}</span>
            <span>{spot.label}</span>
          </button>
        );
      })}

      {/* Bottom Interactive Caption & Switch to Live Classifier */}
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 max-w-md" aria-live="polite">
          <div className="text-xs font-medium text-teal-300">
            {activeSpot.label}
          </div>
          <h2 className="text-base sm:text-lg font-semibold font-display text-white leading-snug">
            {activeSpot.title}
          </h2>
          <p className="text-xs text-slate-200/90 leading-relaxed">
            {activeSpot.detail}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setView('classifier')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-white text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-end cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          Try live classifier
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

type MlDomainKey = 'healthcare' | 'fitness' | 'interview' | 'dsa' | 'coding';

interface DomainPreset {
  id: MlDomainKey;
  label: string;
  agent: string;
  placeholder: string;
  samples: Array<{ lang: string; text: string }>;
}

const DOMAIN_PRESETS: DomainPreset[] = [
  {
    id: 'healthcare',
    label: 'Healthcare',
    agent: 'MediTriage Agent',
    placeholder: 'Type symptoms in any language...',
    samples: [
      { lang: 'Hinglish', text: 'Mujhe 3 din se tez bukhar aur sar dard hai' },
      { lang: 'Hindi', text: 'सुबह से सीने में हल्का दबाव और सांस फूल रही है' },
      { lang: 'English', text: 'Persistent dry cough and sore throat for 5 days' },
    ],
  },
  {
    id: 'fitness',
    label: 'Fitness',
    agent: 'FitCoach Agent',
    placeholder: 'Ask about workouts, fat loss, or form...',
    samples: [
      { lang: 'English', text: 'Plan a 4-day home bodyweight workout for fat loss' },
      { lang: 'Hinglish', text: 'Daily protein kitna lena chahiye muscle gain ke liye?' },
      { lang: 'Hindi', text: 'घुटने में हल्का दर्द हो रहा है स्क्वैट्स करते समय' },
    ],
  },
  {
    id: 'interview',
    label: 'Interview',
    agent: 'SysDesign Agent',
    placeholder: 'Practice system design or STAR answers...',
    samples: [
      { lang: 'English', text: 'How do I prevent cache stampede with Redis TTL?' },
      { lang: 'Hinglish', text: 'Production outage me maine rollback karke team ko update diya' },
      { lang: 'Hindi', text: 'दो टीमों के बीच प्राथमिकताओं का टकराव कैसे सुलझाएं?' },
    ],
  },
  {
    id: 'dsa',
    label: 'DSA',
    agent: 'DSAMentor Agent',
    placeholder: 'Ask about arrays, DP, graphs, or trees...',
    samples: [
      { lang: 'Tamil', text: 'Dijkstra negative edge weight வந்தால் ஏன் fail ஆகிறது?' },
      { lang: 'English', text: 'Optimize longest substring without repeating characters' },
      { lang: 'Hinglish', text: '0/1 knapsack me reverse loop kyu lagate hain?' },
    ],
  },
  {
    id: 'coding',
    label: 'Coding',
    agent: 'CodeTutor Agent',
    placeholder: 'Ask about Python, Java, C++, SQL, JS...',
    samples: [
      { lang: 'Urdu', text: 'پائتھن میں میوٹیبل ڈیفالٹ آرگیومنٹ کا بگ کیوں آتا ہے؟' },
      { lang: 'English', text: 'Find second highest salary using DENSE_RANK in SQL' },
      { lang: 'Hinglish', text: 'React useEffect infinite re-render kaise fix karein?' },
    ],
  },
];

const INITIAL_RESULT: MLClassification = {
  predictedIntent: 'Viral Fever & Dengue Screening',
  confidence: 0.6916,
  urgencyOrLevel: 'Priority',
  guidance: 'Screen duration, peak temperature, hydration, and warning signs such as rash, bleeding, or stiff neck.',
  detectedScript: 'English / Hinglish (Latin)',
  alternatives: [
    { intent: 'Viral Fever & Dengue Screening', probability: 0.6916 },
    { intent: 'Migraine & Headache', probability: 0.142 },
  ],
  topMatches: [],
};

export function HeroLiveClassifierStage({ onOpenAuth }: { onOpenAuth: (mode: 'login' | 'signup') => void }) {
  const [domain, setDomain] = useState<MlDomainKey>('healthcare');
  const [query, setQuery] = useState(DOMAIN_PRESETS[0].samples[0].text);
  const [result, setResult] = useState<MLClassification>(INITIAL_RESULT);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const preset = DOMAIN_PRESETS.find((d) => d.id === domain) ?? DOMAIN_PRESETS[0];

  const runClassify = async (textToClassify: string, targetDomain: MlDomainKey) => {
    const trimmed = textToClassify.trim();
    if (!trimmed) return;
    setLoading(true);
    setErrorMsg(null);
    const t0 = performance.now();
    try {
      const resp = await fetch('/api/ml/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, domain: targetDomain }),
      });
      if (!resp.ok) {
        throw new Error('Classification service is temporarily unavailable.');
      }
      const data = (await resp.json()) as MLClassification;
      setResult(data);
      setLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to classify right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Run one live classification against the real Python engine on mount so values are authentic
    void runClassify(DOMAIN_PRESETS[0].samples[0].text, 'healthcare');
  }, []);

  const handleDomainChange = (next: MlDomainKey) => {
    setDomain(next);
    const nextPreset = DOMAIN_PRESETS.find((d) => d.id === next) ?? DOMAIN_PRESETS[0];
    setQuery(nextPreset.samples[0].text);
    void runClassify(nextPreset.samples[0].text, next);
  };

  const handleSampleClick = (text: string) => {
    setQuery(text);
    void runClassify(text, domain);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runClassify(query, domain);
  };

  const confidencePct = Math.round((result.confidence || 0) * 100);
  const urgencyTone =
    /urgent|safety|red flag/i.test(result.urgencyOrLevel)
      ? 'text-red-700 dark:text-red-400'
      : /priority|deep dive|moderate/i.test(result.urgencyOrLevel)
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-teal-700 dark:text-teal-400';

  return (
    <div className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between overflow-hidden">
      {/* Header row with segmented domain tabs */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              Try the live intent classifier
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Powered by the 10,000-row Python 3.11 model · {preset.agent}
            </p>
          </div>
          {latencyMs !== null && (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {latencyMs} ms
            </span>
          )}
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg overflow-x-auto"
          role="tablist"
          aria-label="Choose classifier domain"
        >
          {DOMAIN_PRESETS.map((d) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={domain === d.id}
              onClick={() => handleDomainChange(d.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                domain === d.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input & Quick Multilingual Prompts */}
      <div className="p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between">
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <label htmlFor="hero-ml-input" className="sr-only">
              Enter a message to classify
            </label>
            <input
              id="hero-ml-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={preset.placeholder}
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-700 dark:focus:ring-teal-500"
            />
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Classify</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {preset.samples.map((s) => {
              const active = query === s.text;
              return (
                <button
                  key={s.lang + s.text}
                  type="button"
                  onClick={() => handleSampleClick(s.text)}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                    active
                      ? 'border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  Try {s.lang}
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 dark:text-red-400" role="alert">
              {errorMsg}
            </p>
          )}

          {/* Live Classification Output */}
          <div
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 transition-opacity duration-200"
            style={{ opacity: loading ? 0.65 : 1 }}
            aria-live="polite"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Predicted intent · {result.detectedScript}
                </div>
                <div className="text-base sm:text-lg font-bold font-display text-slate-900 dark:text-slate-100 leading-snug">
                  {result.predictedIntent}
                </div>
              </div>
              <div className="text-right shrink-0 space-y-0.5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Confidence</div>
                <div className="text-base font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {confidencePct}%
                </div>
              </div>
            </div>

            {/* Confidence bar */}
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-teal-700 dark:bg-teal-500 transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, result.confidence || 0))})` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div className="space-y-0.5">
                <div className="text-slate-500 dark:text-slate-400">Signal level</div>
                <div className={`font-semibold ${urgencyTone}`}>{result.urgencyOrLevel}</div>
              </div>
              <div className="sm:col-span-2 space-y-0.5">
                <div className="text-slate-500 dark:text-slate-400">Routing guidance</div>
                <div className="text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
                  {result.guidance}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer action */}
        <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {result.alternatives?.[1]
              ? `Next match: ${result.alternatives[1].intent} (${Math.round(result.alternatives[1].probability * 100)}%)`
              : 'Live TF-IDF + Multinomial Naive Bayes'}
          </span>
          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open ML Lab
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

const VOICE_PRESETS = [
  {
    name: 'Zephyr',
    role: 'Warm clinical & coaching',
    caption: 'I hear you. Let us check how long the fever has lasted and whether you have measured your temperature.',
  },
  {
    name: 'Kore',
    role: 'Calm wellness guidance',
    caption: 'Take one slow breath in. When did you first start noticing these wake-ups at night?',
  },
  {
    name: 'Charon',
    role: 'Direct interview evaluator',
    caption: 'Solid cache design. Now walk me through how you handle sudden key expiry under peak traffic.',
  },
  {
    name: 'Puck',
    role: 'Energetic coding tutor',
    caption: 'Great instinct using a hash map. Let us trace the edge case where the array holds duplicate values.',
  },
  {
    name: 'Fenrir',
    role: 'Steady fitness mentor',
    caption: 'Pause the set if your knee feels sharp pain. Keep your heels grounded and control the tempo.',
  },
] as const;

const WAVE_HEIGHTS = [0.35, 0.72, 0.48, 0.92, 0.56, 1, 0.64, 0.85, 0.42, 0.78, 0.52, 0.9, 0.4, 0.68, 0.5, 0.82];

export function InteractiveVoiceRoomPreview() {
  const [voiceIdx, setVoiceIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [mode, setMode] = useState<'voice' | 'text'>('voice');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 160);
    return () => window.clearInterval(id);
  }, [playing]);

  const activeVoice = VOICE_PRESETS[voiceIdx];

  return (
    <div className="p-6 sm:p-8 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 space-y-5">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('voice')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'voice'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Voice Room
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'text'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Text Transcript
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {VOICE_PRESETS.map((v, idx) => (
            <button
              key={v.name}
              type="button"
              onClick={() => setVoiceIdx(idx)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                voiceIdx === idx
                  ? 'bg-slate-900 dark:bg-teal-600 text-white font-medium'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {v.name}
            </button>
          ))}
        </div>
      </div>

      {/* Simulated room viewport */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        {mode === 'voice' ? (
          <div className="flex items-center gap-5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause voice preview' : 'Play voice preview'}
              className="w-11 h-11 rounded-full bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  {activeVoice.name} · {activeVoice.role}
                </span>
                <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {playing ? 'Playing' : 'Paused'}
                </span>
              </div>

              <div className="h-9 flex items-center gap-1" aria-hidden="true">
                {WAVE_HEIGHTS.map((base, i) => {
                  const wave = playing
                    ? 0.25 + Math.abs(Math.sin((tick + i * 0.7) * 0.65)) * 0.75
                    : base * 0.45;
                  return (
                    <span
                      key={i}
                      className="flex-1 h-full rounded-full bg-teal-700/80 dark:bg-teal-500/85 origin-center transition-transform duration-150"
                      style={{ transform: `scaleY(${wave.toFixed(2)})` }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Live caption · Voice preset: {activeVoice.name}
            </div>
            <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
              &ldquo;{activeVoice.caption}&rdquo;
            </p>
          </div>
        )}

        {/* Room hardware toggles */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMicOn((m) => !m)}
            aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
            aria-pressed={micOn}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              micOn
                ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400'
            }`}
          >
            {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setCamOn((c) => !c)}
            aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}
            aria-pressed={camOn}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              camOn
                ? 'border-teal-600 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {camOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {micOn ? 'Microphone active' : 'Microphone muted'} · {camOn ? 'Camera vision sharing ready' : 'Voice-only mode'} · Switch between speaking and typing inside the full room
      </p>
    </div>
  );
}

interface ConceptNode {
  id: string;
  label: string;
  token: string;
  agent: string;
  terms: Record<string, string>;
}

const CONCEPT_BRIDGE: ConceptNode[] = [
  {
    id: 'fever',
    label: 'Fever',
    token: '__fever__',
    agent: 'MediTriage Agent',
    terms: {
      English: 'high fever',
      Hindi: 'तेज़ बुखार',
      Hinglish: 'tez bukhar',
      Tamil: 'காய்ச்சல்',
      Telugu: 'జ్వరం',
      Bengali: 'জ্বর',
      Marathi: 'ताप',
      Gujarati: 'તાવ',
      Kannada: 'ಜ್ವರ',
      Malayalam: 'പനി',
      Punjabi: 'ਬੁਖਾਰ',
      Odia: 'ଜ୍ୱର',
      Urdu: 'تیز بخار',
      Sanskrit: 'ज्वरः',
    },
  },
  {
    id: 'chest',
    label: 'Chest Pain',
    token: '__chest_pain__',
    agent: 'MediTriage Agent',
    terms: {
      English: 'chest pressure',
      Hindi: 'सीने में दबाव',
      Hinglish: 'seene me dard',
      Tamil: 'நெஞ்சு வலி',
      Telugu: 'ఛాతీ నొప్పి',
      Bengali: 'বুকে ব্যথা',
      Marathi: 'छातीत दुखणे',
      Gujarati: 'છાતીમાં દુખાવો',
      Kannada: 'ಎದೆ ನೋವು',
      Malayalam: 'നെഞ്ച് വേദന',
      Punjabi: 'ਛਾਤੀ ਵਿੱਚ ਦਰਦ',
      Odia: 'ଛାତି ଯନ୍ତ୍ରଣା',
      Urdu: 'سینے میں درد',
      Sanskrit: 'वक्षोवेदना',
    },
  },
  {
    id: 'dp',
    label: 'Dynamic Prog.',
    token: '__dp__',
    agent: 'DSAMentor Agent',
    terms: {
      English: 'knapsack DP',
      Hindi: 'नैपसैक डीपी',
      Hinglish: 'dp memoization',
      Tamil: 'DP transition',
      Telugu: 'DP tabulation',
      Bengali: 'ডায়নামিক প্রোগ্রামিং',
      Marathi: 'डायनॅमिक प्रोग्रामिंग',
      Gujarati: 'ડાયનેમિક પ્રોગ્રામિંગ',
      Kannada: 'ಡೈನಾಮಿಕ್ ಪ್ರೋಗ್ರಾಮಿಂಗ್',
      Malayalam: 'ഡൈനാമിക് പ്രോഗ്രാമിംഗ്',
      Punjabi: 'ਡਾਇਨਾਮਿਕ ਪ੍ਰੋਗਰਾਮਿੰਗ',
      Odia: 'knapsack DP',
      Urdu: 'ڈائنامک پروگرامنگ',
      Sanskrit: 'गत्यात्मक-योजना',
    },
  },
  {
    id: 'sql',
    label: 'SQL Joins',
    token: '__sql__',
    agent: 'CodeTutor Agent',
    terms: {
      English: 'LEFT JOIN query',
      Hindi: 'जॉइन और NULL जांच',
      Hinglish: 'WHERE vs HAVING',
      Tamil: 'DENSE_RANK SQL',
      Telugu: 'NOT EXISTS query',
      Bengali: 'SQL ইন্ডেক্স',
      Marathi: 'SQL क्वेरी',
      Gujarati: 'SQL ક્વેરી',
      Kannada: 'SQL ಜಾಯಿನ್',
      Malayalam: 'SQL ക്വറി',
      Punjabi: 'SQL ਕੁਐਰੀ',
      Odia: 'WHERE au HAVING',
      Urdu: 'SQL ونڈو فنکشن',
      Sanskrit: 'दत्तांश-प्रश्नः',
    },
  },
];

export function InteractiveScriptBridge({ activeLanguageName }: { activeLanguageName: string }) {
  const [conceptIdx, setConceptIdx] = useState(0);
  const concept = CONCEPT_BRIDGE[conceptIdx];
  const nativeTerm = concept.terms[activeLanguageName] || concept.terms.English;

  return (
    <div className="h-full p-6 sm:p-8 flex flex-col justify-between gap-6 bg-slate-50 dark:bg-slate-950/70">
      <div className="space-y-2">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Cross-script concept normalization
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CONCEPT_BRIDGE.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setConceptIdx(idx)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                conceptIdx === idx
                  ? 'bg-teal-700 dark:bg-teal-600 text-white font-medium'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive 3-step SVG/UI flow diagram */}
      <div className="space-y-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{activeLanguageName}</span>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 text-right truncate">
            {nativeTerm}
          </span>
        </div>

        <div className="flex justify-center" aria-hidden="true">
          <svg width="24" height="22" viewBox="0 0 24 22" className="text-teal-700 dark:text-teal-400">
            <line x1="12" y1="0" x2="12" y2="15" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
            <path d="M7 12L12 18L17 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <div className="rounded-xl border border-teal-700/30 dark:border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/40 px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-teal-800 dark:text-teal-300 shrink-0">Canonical ML token</span>
          <span className="text-xs font-mono font-semibold text-teal-900 dark:text-teal-200 truncate">
            {concept.token}
          </span>
        </div>

        <div className="flex justify-center" aria-hidden="true">
          <svg width="24" height="22" viewBox="0 0 24 22" className="text-teal-700 dark:text-teal-400">
            <line x1="12" y1="0" x2="12" y2="15" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
            <path d="M7 12L12 18L17 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">Routed agent</span>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {concept.agent}
          </span>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        44 cross-script alias rules map equivalent terms across Indian languages to shared tokens before classification.
      </p>
    </div>
  );
}
