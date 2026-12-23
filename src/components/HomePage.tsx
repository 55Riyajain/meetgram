import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Check,
  Menu,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { DEFAULT_EXPERTS, EXPERT_SECTION_META, type ThemePreference } from '../types';
import { MeetGramLogo } from './MeetGramLogo';
import {
  InteractiveHeroVisual,
  InteractiveScriptBridge,
  InteractiveVoiceRoomPreview,
} from './HomeInteractiveShowcase';

interface HomePageProps {
  theme: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

interface DemoScenario {
  id: string;
  language: string;
  script: string;
  userPrompt: string;
  intent: string;
  level: string;
  levelTone: 'high' | 'moderate' | 'standard';
  expertReply: string;
  guidance: string;
  followUp: string;
}

const HEALTHCARE_SCENARIOS: DemoScenario[] = [
  {
    id: 'hc-hi',
    language: 'Hindi',
    script: 'Devanagari',
    userPrompt: 'मुझे दो दिन से तेज़ बुखार और सिरदर्द हो रहा है, और शरीर में दर्द भी है।',
    intent: 'acute_febrile_illness',
    level: 'Moderate Priority',
    levelTone: 'moderate',
    expertReply:
      'मैं समझ सकता हूँ कि दो दिन से बुखार और बदन दर्द परेशान करने वाला है। क्या आपका तापमान थर्मामीटर से नापा गया है, और क्या ठंड लगने, खांसी या उल्टी जैसे लक्षण भी हैं?',
    guidance: 'Screen duration, peak temperature, hydration, and red flags such as stiff neck or shortness of breath.',
    followUp: 'Advises physician review if fever persists beyond 72 hours or rises above 102°F.',
  },
  {
    id: 'hc-hinglish',
    language: 'Hinglish',
    script: 'Latin (Mixed)',
    userPrompt: 'Subah se chest mein halki tightness aur left shoulder mein dard feel ho raha hai.',
    intent: 'cardiac_red_flag_screening',
    level: 'Urgent Attention',
    levelTone: 'high',
    expertReply:
      'Chest tightness with left shoulder discomfort needs prompt medical evaluation. Please stop physical activity immediately and seek in-person emergency care right away, especially if you feel sweating or breathlessness.',
    guidance: 'Flag potential cardiac warning signs immediately before routine history questions.',
    followUp: 'Directs user to nearest emergency room or local medical helpline without delay.',
  },
  {
    id: 'hc-en',
    language: 'English',
    script: 'Latin',
    userPrompt: 'I have been waking up three times a night for the past month due to work stress.',
    intent: 'sleep_and_stress_disruption',
    level: 'Routine Care',
    levelTone: 'standard',
    expertReply:
      'Frequent night awakenings over several weeks can drain daytime focus. When you wake up, do you feel racing thoughts, and roughly how late do you drink caffeine or check work messages?',
    guidance: 'Assess sleep onset, stress triggers, caffeine timing, and daytime fatigue.',
    followUp: 'Offers structured wind-down habits and tracks triggers in your saved summary.',
  },
];

const INTERVIEW_SCENARIOS: DemoScenario[] = [
  {
    id: 'iv-en',
    language: 'English',
    script: 'Latin',
    userPrompt: 'I would place a Redis cache in front of PostgreSQL with a 5-minute TTL for the feed endpoint.',
    intent: 'system_design_caching',
    level: 'Strong Foundation',
    levelTone: 'standard',
    expertReply:
      'Good starting point for read-heavy traffic. How would you prevent a cache stampede if a popular key expires during peak load, and what happens to feed freshness when a user edits a post?',
    guidance: 'Probe invalidation policy, thundering herd mitigation, and fallback latency under cache miss.',
    followUp: 'Logs concrete trade-off strengths and follow-up areas in the post-interview report.',
  },
  {
    id: 'iv-hinglish',
    language: 'Hinglish',
    script: 'Latin (Mixed)',
    userPrompt: 'Last quarter jab production outage hua, maine logs check karke rollback trigger kiya aur team ko update diya.',
    intent: 'behavioral_ownership_star',
    level: 'Needs Metrics',
    levelTone: 'moderate',
    expertReply:
      'That shows clear ownership under pressure. To make the STAR result sharper, how quickly did service recover after your rollback, and what automated safeguard did you introduce afterward?',
    guidance: 'Verify Situation, Task, Action, and quantified Result with post-incident learning.',
    followUp: 'Guides candidate to close behavioral answers with measurable recovery outcomes.',
  },
  {
    id: 'iv-hi',
    language: 'Hindi',
    script: 'Devanagari',
    userPrompt: 'मैं एक ही समय में दो अलग-अलग टीमों की प्राथमिकताओं के बीच टकराव को डेटा के आधार पर सुलझाऊँगा।',
    intent: 'stakeholder_conflict_resolution',
    level: 'Balanced Approach',
    levelTone: 'standard',
    expertReply:
      'डेटा-आधारित तरीका अच्छा है। क्या आप एक वास्तविक उदाहरण साझा कर सकते हैं जहाँ आपको किसी वरिष्ठ स्टेकहोल्डर को मनाने के लिए कठिन निर्णय लेना पड़ा हो?',
    guidance: 'Push beyond hypothetical framing to a specific lived example and concrete outcome.',
    followUp: 'Encourages structured storytelling with trade-offs and alignment steps.',
  },
];

const LANGUAGE_SHOWCASE = [
  { name: 'English', script: 'Latin', greeting: 'How can I help you prepare or feel better today?' },
  { name: 'Hindi', script: 'Devanagari', greeting: 'आज मैं आपकी स्वास्थ्य सलाह या इंटरव्यू तैयारी में कैसे मदद करूँ?' },
  { name: 'Hinglish', script: 'Latin (Mixed)', greeting: 'Aaj kis symptom ya interview topic par baat karni hai?' },
  { name: 'Tamil', script: 'Tamil', greeting: 'இன்று உங்கள் ஆலோசனைக்கு நான் எவ்வாறு உதவ முடியும்?' },
  { name: 'Telugu', script: 'Telugu', greeting: 'ఈ రోజు మీ సంప్రదింపులో నేను ఎలా సహాయపడగలను?' },
  { name: 'Bengali', script: 'Bengali', greeting: 'আজ আপনার পরামর্শ বা প্রস্তুতিতে আমি কীভাবে সাহায্য করতে পারি?' },
  { name: 'Marathi', script: 'Devanagari', greeting: 'आज मी तुम्हाला सल्ला किंवा मुलाखत तयारीसाठी कशी मदत करू?' },
  { name: 'Gujarati', script: 'Gujarati', greeting: 'આજે હું તમને કઈ રીતે મદદ કરી શકું?' },
  { name: 'Kannada', script: 'Kannada', greeting: 'ಇಂದು ನಿಮ್ಮ ಸಮಾಲೋಚನೆಗೆ ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?' },
  { name: 'Malayalam', script: 'Malayalam', greeting: 'ഇന്ന് നിങ്ങളുടെ സംശയങ്ങൾക്ക് ഞാൻ എങ്ങനെ സഹായിക്കാം?' },
  { name: 'Punjabi', script: 'Gurmukhi', greeting: 'ਅੱਜ ਮੈਂ ਤੁਹਾਡੀ ਸਲਾਹ ਜਾਂ ਤਿਆਰੀ ਵਿੱਚ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?' },
  { name: 'Odia', script: 'Odia', greeting: 'ଆଜି ମୁଁ ଆପଣଙ୍କୁ ସ୍ୱାସ୍ଥ୍ୟ ପରାମର୍ଶ କିମ୍ବା ସାକ୍ଷାତକାର ପ୍ରସ୍ତୁତିରେ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?' },
  { name: 'Urdu', script: 'Urdu (Nastaliq)', greeting: 'آج میں آپ کی صحت کے مشورے یا انٹرویو کی تیاری میں کس طرح مدد کر سکتا ہوں؟' },
  { name: 'Sanskrit', script: 'Devanagari', greeting: 'अद्य अहं भवतः स्वास्थ्यपरामर्शे साक्षात्कारसज्जायां वा कथं साहाय्यं कर्तुं शक्नोमि?' },
] as const;

const TONE_OPTIONS = [
  {
    id: 'empathetic',
    label: 'Empathetic',
    sample: 'Ask calm, unhurried follow-ups in plain words. Acknowledge discomfort before giving next steps.',
  },
  {
    id: 'analytical',
    label: 'Analytical',
    sample: 'Probe assumptions, edge cases, and trade-offs one question at a time with structured rubric checks.',
  },
  {
    id: 'direct',
    label: 'Direct',
    sample: 'Keep guidance concise and prioritized. Lead with the clearest action and highlight urgent risks first.',
  },
] as const;

const INTENT_DISTRIBUTION = [
  { label: 'Healthcare (11 classes)', share: '2,000', accuracy: '97.50% Val', width: 'w-full' },
  { label: 'Fitness (6 classes)', share: '2,000', accuracy: '99.75% Val', width: 'w-full' },
  { label: 'Interview (8 classes)', share: '2,000', accuracy: '98.25% Val', width: 'w-full' },
  { label: 'DSA (6 classes)', share: '2,000', accuracy: '100.0% Val', width: 'w-full' },
  { label: 'Coding (7 classes)', share: '2,000', accuracy: '97.49% Val', width: 'w-full' },
] as const;

function SafeImage({
  src,
  alt,
  className,
  fallbackIcon: FallbackIcon,
}: {
  src: string;
  alt: string;
  className: string;
  fallbackIcon: React.ComponentType<{ className?: string }>;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex flex-col items-center justify-center gap-2 p-6 text-slate-400 dark:text-slate-500">
        <FallbackIcon className="w-8 h-8" />
        <span className="text-xs font-medium text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function HomePage({ theme, onThemeChange, onOpenAuth }: HomePageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoDomain, setDemoDomain] = useState<'healthcare' | 'interview'>('healthcare');
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [selectedLangIdx, setSelectedLangIdx] = useState(1);
  const [selectedToneId, setSelectedToneId] = useState<(typeof TONE_OPTIONS)[number]['id']>('empathetic');
  const [selectedExpertIdx, setSelectedExpertIdx] = useState(0);

  const scenarios = demoDomain === 'healthcare' ? HEALTHCARE_SCENARIOS : INTERVIEW_SCENARIOS;
  const activeScenario = scenarios[scenarioIdx] ?? scenarios[0];
  const activeLang = LANGUAGE_SHOWCASE[selectedLangIdx] ?? LANGUAGE_SHOWCASE[0];
  const activeTone = TONE_OPTIONS.find((t) => t.id === selectedToneId) ?? TONE_OPTIONS[0];
  const activeExpert = DEFAULT_EXPERTS[selectedExpertIdx] ?? DEFAULT_EXPERTS[0];
  const activeExpertMeta = EXPERT_SECTION_META[activeExpert.id];
  const ActiveExpertIcon = activeExpert.domain === 'healthcare' ? Activity : Briefcase;
  const activeExpertFirstName = activeExpert.name.startsWith('Dr. ')
    ? activeExpert.name.split(' ').slice(0, 2).join(' ')
    : activeExpert.name.split(' ')[0];
  const isDark = theme === 'dark';

  const handleDomainSwitch = (domain: 'healthcare' | 'interview') => {
    setDemoDomain(domain);
    setScenarioIdx(0);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand logo + wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-md"
          >
            <MeetGramLogo size={28} />
            <span>Meet Gram AI</span>
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#preview"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Live Preview
            </a>
            <a
              href="#capabilities"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#specialists"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Specialists
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="hidden md:inline-flex items-center justify-center px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
            >
              Create Account
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 space-y-3">
            <nav className="flex flex-col space-y-1 text-sm font-medium text-slate-700 dark:text-slate-200">
              <a href="#preview" onClick={() => setMobileMenuOpen(false)} className="py-2.5">
                Live Preview
              </a>
              <a href="#capabilities" onClick={() => setMobileMenuOpen(false)} className="py-2.5">
                Capabilities
              </a>
              <a href="#specialists" onClick={() => setMobileMenuOpen(false)} className="py-2.5">
                Specialists
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-2.5">
                How It Works
              </a>
            </nav>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('signup');
                }}
                className="flex-1 px-4 py-2.5 text-sm font-medium bg-teal-700 dark:bg-teal-600 text-white rounded-lg"
              >
                Create Account
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Section: Asymmetric Split with single dominant focal anchor */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-8 py-2">
              <div className="space-y-6">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-2">
                  <span className="text-teal-700 dark:text-teal-400 font-semibold">Multilingual voice platform</span>
                  <span aria-hidden="true">·</span>
                  <span>Healthcare triage &amp; interview prep</span>
                </p>

                <h1
                  className="font-display font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.08] text-balance"
                  style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.65rem)' }}
                >
                  Speak naturally. Get structured expert guidance.
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Meet with AI physicians and interview specialists over live voice or text in English, Hindi, Hinglish, and regional Indian languages. Every session classifies intent in real time and saves a structured summary to your account.
                </p>
              </div>

              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
                  >
                    Create Free Account
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <a
                    href="#preview"
                    className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Try interactive preview
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Private account storage · Customize agent tone &amp; prompts · Light and dark workspace
                </p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <InteractiveHeroVisual onOpenAuth={onOpenAuth} />
            </div>
          </div>

          {/* Full-width 4-column quiet facts strip below the hero split */}
          <div className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-1">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">10,000</div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Labeled ML samples</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">2,000 rows per domain CSV</div>
            </div>
            <div className="space-y-1">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">14</div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Languages &amp; scripts</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Auto-detect across Indian regions</div>
            </div>
            <div className="space-y-1">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">7</div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Built-in AI agents</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Plus unlimited custom experts</div>
            </div>
            <div className="space-y-1">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">5</div>
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Trainable ML domains</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">38 intent classes · retrain live</div>
            </div>
          </div>
        </section>

        {/* Interactive Product Preview: Try the real consultation flow */}
        <section id="preview" className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">Interactive walkthrough</p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-display text-slate-900 dark:text-slate-100 text-balance">
                  See how each turn is classified and guided
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  Switch domains and choose a sample prompt in English, Hindi, or Hinglish to preview the live consultation room output.
                </p>
              </div>

              {/* Interactive Segmented Domain Switch */}
              <div
                className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg self-start"
                role="tablist"
                aria-label="Preview consultation domain"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={demoDomain === 'healthcare'}
                  onClick={() => handleDomainSwitch('healthcare')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    demoDomain === 'healthcare'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Healthcare Triage
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={demoDomain === 'interview'}
                  onClick={() => handleDomainSwitch('interview')}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    demoDomain === 'interview'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Interview Prep
                </button>
              </div>
            </div>

            {/* Clean two-column live console preview separated by hairline divider */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              {/* Left: Sample prompt selector + conversation turn */}
              <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-8 lg:border-r border-b lg:border-b-0 border-slate-200 dark:border-slate-800">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Select a sample utterance
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg">
                      {scenarios.map((sc, idx) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setScenarioIdx(idx)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            scenarioIdx === idx
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {sc.language}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Conversation transcript */}
                  <div className="space-y-5 pt-2">
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">You</span>
                        <span aria-hidden="true">·</span>
                        <span>{activeScenario.language}</span>
                      </div>
                      <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 leading-relaxed">
                        {activeScenario.userPrompt}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <span className="font-semibold text-teal-700 dark:text-teal-400">
                          {demoDomain === 'healthcare' ? 'MediTriage Agent' : 'SysDesign Agent'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{demoDomain === 'healthcare' ? 'General Physician' : 'System Design Interviewer'}</span>
                      </div>
                      <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed pl-1">
                        {activeScenario.expertReply}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Voice and text modes available in the live room
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    Open full workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Right: Structured ML signal panel */}
              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-white dark:bg-slate-900">
                <div className="space-y-6">
                  <div className="pb-4 border-b border-slate-200 dark:border-slate-800 space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Structured Guidance Output
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Updated on every turn and attached to your consultation record
                    </p>
                  </div>

                  <dl className="space-y-5 text-sm">
                    <div className="space-y-1">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Detected intent</dt>
                      <dd className="font-mono text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                        {activeScenario.intent}
                      </dd>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <dt className="text-xs text-slate-500 dark:text-slate-400">Script detected</dt>
                        <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {activeScenario.script}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-xs text-slate-500 dark:text-slate-400">Priority level</dt>
                        <dd
                          className={`text-sm font-semibold ${
                            activeScenario.levelTone === 'high'
                              ? 'text-red-700 dark:text-red-400'
                              : activeScenario.levelTone === 'moderate'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-teal-700 dark:text-teal-400'
                          }`}
                        >
                          {activeScenario.level}
                        </dd>
                      </div>
                    </div>

                    <div className="space-y-1 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Protocol check</dt>
                      <dd className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {activeScenario.guidance}
                      </dd>
                    </div>

                    <div className="space-y-1">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Saved summary note</dt>
                      <dd className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {activeScenario.followUp}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities: Asymmetric Bento Grid */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16 lg:py-24 space-y-10">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">Core capabilities</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-display text-slate-900 dark:text-slate-100 text-balance">
              Built for real conversations, not static chat windows
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Bento 01: Wide */}
            <article className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <div className="p-6 sm:p-8 space-y-2">
                <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                  01. Live Voice &amp; Text Consultation Rooms
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Switch smoothly between speaking aloud and typing in the same session. Each room tracks live transcripts, lets you change language mid-call, and generates a structured takeaway summary when you wrap up.
                </p>
              </div>
              <div className="mt-auto">
                <InteractiveVoiceRoomPreview />
              </div>
            </article>

            {/* Bento 02: Compact */}
            <article className="lg:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                  02. Trainable ML Lab
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Add your own phrases, intent labels, and guidance notes in any script, then retrain the classifier from the ML Training Lab and probe accuracy on custom test inputs.
                </p>
              </div>

              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">10,000 rows · 38 intent classes</p>
                {INTENT_DISTRIBUTION.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 dark:text-slate-200 truncate">{item.label}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {item.share} · {item.accuracy}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full bg-teal-700 dark:bg-teal-500 ${item.width}`} />
                    </div>
                  </div>
                ))}
              </div>
            </article>

            {/* Bento 03: Compact interactive tone selector */}
            <article className="lg:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                  03. Custom Specialist Builder
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Edit any built-in physician or interviewer, or create a brand-new specialist with your preferred voice, language, and response style.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
                  {TONE_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedToneId(t.id)}
                      className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        selectedToneId === t.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed min-h-[48px]">
                  {activeTone.sample}
                </p>
              </div>
            </article>

            {/* Bento 04: Wide multilingual showcase */}
            <article className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                    04. Regional Indian Script Coverage
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Choose a language below to preview how specialists greet users natively while detecting script automatically.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {LANGUAGE_SHOWCASE.map((lang, idx) => (
                      <button
                        key={lang.name}
                        type="button"
                        onClick={() => setSelectedLangIdx(idx)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          selectedLangIdx === idx
                            ? 'bg-slate-900 dark:bg-teal-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {lang.name}
                      </button>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {activeLang.name} · {activeLang.script}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                      {activeLang.greeting}
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-6 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800">
                <InteractiveScriptBridge activeLanguageName={activeLang.name} />
              </div>
            </article>
          </div>
        </section>

        {/* All 7 Specialists Together in One Row + Interactive Detail Panel */}
        <section id="specialists" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 py-16 lg:py-24">
          <div className="max-w-7xl mx-auto px-6 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">Built-in AI specialists</p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-display text-slate-900 dark:text-slate-100 text-balance">
                  Seven specialists in one workspace
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                Or build your own specialist →
              </button>
            </div>

            {/* Single-line row containing all 7 specialists */}
            <div
              role="tablist"
              aria-label="Choose a specialist"
              className="flex lg:grid lg:grid-cols-7 gap-3 overflow-x-auto pb-2 lg:pb-0 snap-x snap-mandatory"
            >
              {DEFAULT_EXPERTS.map((expert, idx) => {
                const Icon = expert.domain === 'healthcare' ? Activity : Briefcase;
                const meta = EXPERT_SECTION_META[expert.id];
                const isActive = idx === selectedExpertIdx;
                const shortName = expert.name.replace(/\s+Agent$/, '');

                return (
                  <button
                    key={expert.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedExpertIdx(idx)}
                    className={`min-w-[148px] lg:min-w-0 snap-start rounded-2xl border p-3.5 text-left transition-colors flex flex-col items-center gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                      isActive
                        ? 'border-teal-700 dark:border-teal-500 bg-teal-50/70 dark:bg-teal-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-900 ring-1 ring-white/10 shrink-0">
                      <SafeImage
                        src={expert.avatarUrl}
                        alt={expert.name}
                        className="w-full h-full object-cover"
                        fallbackIcon={Icon}
                      />
                    </div>
                    <div className="w-full text-center space-y-0.5 min-w-0">
                      <div
                        className={`text-xs font-semibold truncate ${
                          isActive
                            ? 'text-teal-800 dark:text-teal-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {shortName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {meta?.shortLabel || expert.domain}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Specialist Interactive Detail Panel */}
            <article
              role="tabpanel"
              aria-live="polite"
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              <div className="lg:col-span-3 flex justify-center">
                <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800 ring-1 ring-white/10 shrink-0">
                  <SafeImage
                    src={activeExpert.avatarUrl}
                    alt={activeExpert.name}
                    className="w-full h-full object-cover"
                    fallbackIcon={ActiveExpertIcon}
                  />
                </div>
              </div>

              <div className="lg:col-span-9 space-y-5">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-2">
                    <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                      {String(selectedExpertIdx + 1).padStart(2, '0')} / {String(DEFAULT_EXPERTS.length).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{activeExpert.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeExpert.defaultLanguage}</span>
                    <span aria-hidden="true">·</span>
                    <span>Voice: {activeExpert.voiceName}</span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight font-display text-slate-900 dark:text-slate-100">
                    {activeExpertMeta?.sectionTitle || activeExpert.title}
                  </h3>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {activeExpert.name} · {activeExpert.title}
                  </p>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                    {activeExpertMeta?.sectionSubtitle || activeExpert.description}
                  </p>
                </div>

                {activeExpertMeta?.focusTopics && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-1 max-w-2xl">
                    {activeExpertMeta.focusTopics.map((topic) => (
                      <div
                        key={topic}
                        className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300"
                      >
                        <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                        <span>{topic}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-5">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold bg-slate-900 dark:bg-teal-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start with {activeExpertFirstName}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {activeExpertMeta?.idealFor && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {activeExpertMeta.idealFor}
                    </span>
                  )}
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* How It Works: Clean editorial 3-step sequence */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="space-y-2 max-w-2xl mb-12">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">How it works</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-display text-slate-900 dark:text-slate-100 text-balance">
              From sign-up to saved summary in three steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 border-t border-slate-200 dark:border-slate-800 pt-10">
            <div className="space-y-3">
              <div className="text-xs font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                01. Create your account
              </div>
              <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                Set your profile once
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Complete the quick two-step sign-up with your background and preferred language so every consultation starts in the right context.
              </p>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                02. Pick or customize an expert
              </div>
              <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                Start speaking or typing
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Launch a live room with MediTriage, WellnessCare, FitCoach, SysDesign, CareerCoach, DSAMentor, CodeTutor, or your own custom agent trained with sample phrases.
              </p>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                03. Review saved history
              </div>
              <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-slate-100">
                Keep every takeaway organized
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                When you finish a session, Meet Gram AI saves key findings, detected intents, and recommendations to your private consultation history.
              </p>
            </div>
          </div>
        </section>

        {/* Closing Conversion Section */}
        <section className="max-w-7xl mx-auto px-6 pb-20">
          <div className="rounded-2xl bg-slate-900 dark:bg-slate-900 border border-slate-800 px-8 py-12 sm:px-12 sm:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8 text-white">
            <div className="space-y-3 max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight font-display text-balance">
                Start your first multilingual consultation today
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Create your account to access all seven specialists, the trainable ML Lab, saved session history, and persistent light or dark appearance settings.
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-teal-400" />
                  Live voice &amp; text rooms
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-teal-400" />
                  Private saved records
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-teal-400" />
                  Custom expert builder
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                Create Free Account
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-5 py-3 text-sm font-medium text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-sm font-bold font-display text-slate-900 dark:text-slate-100">
              <MeetGramLogo size={24} />
              <span>Meet Gram AI</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Multilingual healthcare triage and interview preparation platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            <a href="#preview" className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">
              Live Preview
            </a>
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">
              Capabilities
            </a>
            <a href="#specialists" className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors">
              Specialists
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onThemeChange(isDark ? 'light' : 'dark')}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
