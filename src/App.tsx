import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  Briefcase,
  Cpu,
  History,
  LogOut,
  Plus,
  Settings2,
  Sliders,
  User as UserIcon,
  Video,
  Trash2,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import {
  auth,
  deleteConsultationRecord,
  deleteCustomAgent,
  deleteTrainingExample,
  ensureUserProfile,
  loadConsultations,
  loadCustomAgents,
  loadTrainingExamples,
  saveCustomAgent,
  signOutUser,
  updateUserProfile,
  updateUserThemePreference,
  addTrainingExample,
} from './firebase';
import {
  DEFAULT_EXPERTS,
  EXPERT_SECTION_META,
  type ConsultationRecord,
  type ExpertAgent,
  type ExpertDomain,
  type ProfileEditableFields,
  type SignupProfileDefaults,
  type ThemePreference,
  type TrainingExample,
  type UserProfile,
} from './types';
import { MeetingRoom } from './components/MeetingRoom';
import { AgentCustomizerModal } from './components/AgentCustomizerModal';
import { MLStudioView } from './components/MLStudioView';
import { HistoryView, ProfileView } from './components/HistoryAndProfileView';
import { AuthPage, EmailVerificationGate } from './components/AuthPage';
import { HomePage } from './components/HomePage';
import { MeetGramLogo } from './components/MeetGramLogo';

type NavTab = 'experts' | 'history' | 'ml-lab' | 'profile';

const SIGNUP_DEFAULTS_KEY = 'meet_gram_pending_signup';
const THEME_STORAGE_KEY = 'meet_gram_theme';

function readInitialTheme(): ThemePreference {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [verifiedVersion, setVerifiedVersion] = useState(0);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [customAgents, setCustomAgents] = useState<ExpertAgent[]>([]);
  const [customExamples, setCustomExamples] = useState<TrainingExample[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [theme, setTheme] = useState<ThemePreference>(readInitialTheme);
  const [signedOutView, setSignedOutView] = useState<'home' | 'login' | 'signup'>('home');
  const [activeTab, setActiveTab] = useState<NavTab>('experts');
  const [domainFilter, setDomainFilter] = useState<'all' | ExpertDomain>('all');
  const [focusedExpertId, setFocusedExpertId] = useState<string>('all');
  const [activeMeetingAgent, setActiveMeetingAgent] = useState<ExpertAgent | null>(null);
  const [customizingAgent, setCustomizingAgent] = useState<ExpertAgent | null | undefined>(undefined);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setProfile(null);
      setCustomAgents([]);
      setCustomExamples([]);
      setConsultations([]);
      return;
    }

    let cancelled = false;
    const bootstrap = async () => {
      setLoadingWorkspace(true);
      try {
        let signupDefaults: SignupProfileDefaults | undefined;
        try {
          const raw = sessionStorage.getItem(SIGNUP_DEFAULTS_KEY);
          if (raw) {
            signupDefaults = JSON.parse(raw) as SignupProfileDefaults;
            sessionStorage.removeItem(SIGNUP_DEFAULTS_KEY);
          }
        } catch {
          // Ignore sessionStorage errors
        }

        const [prof, agents, examples, history] = await Promise.all([
          ensureUserProfile(user, signupDefaults),
          loadCustomAgents(user.uid),
          loadTrainingExamples(user.uid),
          loadConsultations(user.uid),
        ]);
        if (cancelled) return;
        setProfile(prof);
        if (prof.themePreference === 'light' || prof.themePreference === 'dark') {
          setTheme(prof.themePreference);
        }
        setCustomAgents(agents);
        setCustomExamples(examples);
        setConsultations(history);

        // Sync user's custom ML samples to Node.js ML registry
        if (examples.length > 0) {
          await fetch('/api/ml/retrain', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customExamples: examples }),
          });
        }
      } catch (err) {
        console.error('Workspace load error:', err);
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, verifiedVersion]);

  const mergedExperts = useMemo(() => {
    const overrideMap = new Map<string, ExpertAgent>();
    const standaloneCustom: ExpertAgent[] = [];

    for (const ca of customAgents) {
      if (ca.isBuiltInOverride) {
        overrideMap.set(ca.id, { ...ca, isBuiltIn: true, isBuiltInOverride: true });
      } else {
        standaloneCustom.push(ca);
      }
    }

    const defaults = DEFAULT_EXPERTS.map((def) => overrideMap.get(def.id) ?? def);
    return [...defaults, ...standaloneCustom];
  }, [customAgents]);

  const filteredExperts = useMemo(() => {
    if (domainFilter === 'all') return mergedExperts;
    return mergedExperts.filter((a) => a.domain === domainFilter);
  }, [mergedExperts, domainFilter]);

  const handleSignupDefaults = (defaults: SignupProfileDefaults) => {
    try {
      sessionStorage.setItem(SIGNUP_DEFAULTS_KEY, JSON.stringify(defaults));
    } catch {
      // Ignore sessionStorage errors
    }
  };

  const handleSaveAgent = async (
    agentData: Omit<ExpertAgent, 'updatedAt'>,
    isExisting: boolean
  ) => {
    if (!user) return;
    const saved = await saveCustomAgent(user.uid, agentData, isExisting);
    setCustomAgents((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      return exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [...prev, saved];
    });
  };

  const handleResetOrDeleteAgent = async (agent: ExpertAgent) => {
    if (!user) return;
    await deleteCustomAgent(user.uid, agent.id);
    setCustomAgents((prev) => prev.filter((a) => a.id !== agent.id));
  };

  const handleAddExample = async (input: {
    agentId: string;
    domain: ExpertDomain;
    text: string;
    intentLabel: string;
    urgencyOrLevel: string;
    guidance: string;
    language: string;
  }) => {
    if (!user) return;
    const created = await addTrainingExample(user.uid, input);
    const updatedList = [...customExamples, created];
    setCustomExamples(updatedList);
    await fetch('/api/ml/retrain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customExamples: updatedList }),
    });
  };

  const handleDeleteExample = async (exampleId: string) => {
    if (!user) return;
    await deleteTrainingExample(user.uid, exampleId);
    const updatedList = customExamples.filter((e) => e.id !== exampleId);
    setCustomExamples(updatedList);
    await fetch('/api/ml/retrain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customExamples: updatedList }),
    });
  };

  const handleDeleteConsultation = async (id: string) => {
    if (!user) return;
    await deleteConsultationRecord(user.uid, id);
    setConsultations((prev) => prev.filter((c) => c.id !== id));
  };

  const handleThemeChange = async (nextTheme: ThemePreference) => {
    setTheme(nextTheme);
    if (!user || !profile) return;
    setProfile((prev) => (prev ? { ...prev, themePreference: nextTheme } : prev));
    try {
      const updated = await updateUserThemePreference(user.uid, profile, nextTheme);
      setProfile(updated);
    } catch (err) {
      console.error('Failed to persist theme preference:', err);
    }
  };

  const handleUpdateProfile = async (updates: ProfileEditableFields) => {
    if (!user || !profile) return;
    const nextTheme = updates.themePreference ?? theme;
    const updated = await updateUserProfile(user.uid, profile, {
      ...updates,
      themePreference: nextTheme,
    });
    setProfile(updated);
    if (nextTheme === 'light' || nextTheme === 'dark') {
      setTheme(nextTheme);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
          <span>Initializing workspace...</span>
        </div>
      </div>
    );
  }

  // Signed-Out SaaS Home Page & Login / Sign-Up Flow
  if (!user) {
    if (signedOutView === 'home') {
      return (
        <HomePage
          theme={theme}
          onThemeChange={handleThemeChange}
          onOpenAuth={(nextMode) => setSignedOutView(nextMode)}
        />
      );
    }
    return (
      <AuthPage
        initialMode={signedOutView}
        onBackToHome={() => setSignedOutView('home')}
        onSignupDefaults={handleSignupDefaults}
      />
    );
  }

  // Unverified Email Gate (protects Firestore rules requiring email_verified == true)
  if (!user.emailVerified) {
    return (
      <EmailVerificationGate
        user={user}
        onVerified={(refreshedUser) => {
          setUser(refreshedUser);
          setVerifiedVersion((v) => v + 1);
        }}
      />
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'experts', label: 'Available Experts', icon: Video },
    { id: 'history', label: 'Consultation History', icon: History },
    { id: 'ml-lab', label: 'ML Training Lab', icon: Cpu },
    { id: 'profile', label: 'Profile & Settings', icon: UserIcon },
  ];

  const breadcrumbLabel =
    activeMeetingAgent
      ? `Meeting · ${activeMeetingAgent.name}`
      : navItems.find((n) => n.id === activeTab)?.label || 'Workspace';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex transition-colors duration-200">
      {/* Left Sidebar */}
      <aside className="hidden md:flex w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col justify-between shrink-0 transition-colors duration-200">
        <div className="p-5 space-y-6">
          <div className="px-2 flex items-center gap-2.5">
            <MeetGramLogo size={28} />
            <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap">
              Meet Gram AI
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = !activeMeetingAgent && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveMeetingAgent(null);
                    setActiveTab(item.id);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 dark:bg-teal-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="px-2 space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {profile?.displayName || user.displayName || 'User'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3.5 flex items-center justify-between gap-8 transition-colors duration-200">
          <div className="flex items-center gap-3 text-sm min-w-0">
            <span className="md:hidden inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              <MeetGramLogo size={24} />
              <span>Meet Gram AI</span>
            </span>
            <span className="text-slate-400 dark:text-slate-500 hidden md:inline">Workspace</span>
            <span className="text-slate-300 dark:text-slate-700 hidden md:inline">/</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{breadcrumbLabel}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!activeMeetingAgent && (
              <button
                type="button"
                onClick={() => setCustomizingAgent(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                New Custom Expert
              </button>
            )}
          </div>
        </header>

        {/* Mobile Tab Strip */}
        {!activeMeetingAgent && (
          <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'bg-slate-900 dark:bg-teal-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Active Viewport */}
        {activeMeetingAgent ? (
          <main className="flex-1 min-h-0">
            <MeetingRoom
              agent={activeMeetingAgent}
              userId={user.uid}
              initialLanguage={profile?.preferredLanguage || 'Auto-Detect'}
              customExamples={customExamples}
              onClose={() => setActiveMeetingAgent(null)}
              onSavedConsultation={(record) => {
                setConsultations((prev) => [record, ...prev]);
              }}
            />
          </main>
        ) : (
          <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
            {loadingWorkspace && (
              <div className="mb-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-400" />
                <span>Syncing profile and saved records...</span>
              </div>
            )}

            {activeTab === 'experts' && (
              <div className="space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-display">
                      AI Specialist Sections
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Each specialist has a dedicated section below. Choose one to start a live voice or text session in any supported language.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-lg">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'healthcare', label: 'Health & Fitness' },
                        { id: 'interview', label: 'Tech, DSA & Coding' },
                        { id: 'custom', label: 'Custom' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setDomainFilter(tab.id);
                          setFocusedExpertId('all');
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          domainFilter === tab.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick-Select Section Bar for Every Expert */}
                {filteredExperts.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setFocusedExpertId('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        focusedExpertId === 'all'
                          ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      All Sections ({filteredExperts.length})
                    </button>
                    {filteredExperts.map((agent) => {
                      const meta = EXPERT_SECTION_META[agent.id];
                      const chipLabel = meta?.shortLabel || agent.name.split(' ')[0];
                      const isActive = focusedExpertId === agent.id;
                      return (
                        <button
                          key={agent.id}
                          type="button"
                          onClick={() => setFocusedExpertId(agent.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive
                              ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {chipLabel}
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredExperts.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                    <Sliders className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        No custom experts in this category yet
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Create your own domain specialist or customize an existing built-in expert.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomizingAgent(null)}
                      className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      Create Custom Expert
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredExperts
                      .filter((agent) => focusedExpertId === 'all' || agent.id === focusedExpertId)
                      .map((agent, index) => {
                        const DomainIcon = agent.domain === 'healthcare' ? Activity : Briefcase;
                        const meta = EXPERT_SECTION_META[agent.id];
                        const sectionNumber = String(index + 1).padStart(2, '0');
                        const sectionTitle = meta?.sectionTitle || agent.title;
                        const sectionSubtitle = meta?.sectionSubtitle || agent.description;
                        const focusTopics = meta?.focusTopics || [agent.specialty, agent.tone, `${agent.defaultLanguage} support`];
                        const idealFor = meta?.idealFor || 'Tailored live voice and text consultation.';

                        return (
                          <section
                            key={agent.id}
                            id={`expert-section-${agent.id}`}
                            className={`${index === 0 ? 'pt-2 pb-10' : 'py-10'} space-y-5`}
                          >
                            {/* Distinct Section Header */}
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div className="space-y-1">
                                <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
                                  {sectionNumber}. {sectionTitle}
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                  {sectionSubtitle}
                                </p>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 whitespace-nowrap">
                                <span className="font-medium text-teal-700 dark:text-teal-400 capitalize">
                                  {agent.domain}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{agent.defaultLanguage}</span>
                                <span aria-hidden="true">·</span>
                                <span>Voice: {agent.voiceName}</span>
                              </div>
                            </div>

                            {/* Featured Expert Section Card */}
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                              {/* Left: Portrait + Bio */}
                              <div className="lg:col-span-7 flex flex-col sm:flex-row items-start gap-5">
                                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                                  {agent.avatarUrl ? (
                                    <img
                                      src={agent.avatarUrl}
                                      alt={agent.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover object-top"
                                    />
                                  ) : (
                                    <DomainIcon className="w-8 h-8 text-slate-400 dark:text-slate-500" />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1 space-y-2">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 font-display">
                                      {agent.name}
                                    </h3>
                                    {agent.isBuiltInOverride && (
                                      <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                                        · Customized
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                    {agent.title}
                                  </p>
                                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                                    {agent.description}
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                                    Best for: {idealFor}
                                  </p>
                                </div>
                              </div>

                              {/* Right: Topics + Actions */}
                              <div className="lg:col-span-5 flex flex-col justify-between gap-5 lg:pl-6 lg:border-l border-t lg:border-t-0 pt-5 lg:pt-0 border-slate-100 dark:border-slate-800">
                                <div className="space-y-2.5">
                                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Topics covered in this section
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {focusTopics.map((topic) => (
                                      <button
                                        key={topic}
                                        type="button"
                                        onClick={() => setActiveMeetingAgent(agent)}
                                        className="text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-lg hover:border-teal-600/50 dark:hover:border-teal-500/50 hover:text-teal-800 dark:hover:text-teal-300 transition-colors cursor-pointer truncate"
                                      >
                                        {topic}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-3 pt-1">
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setCustomizingAgent(agent)}
                                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      <Settings2 className="w-3.5 h-3.5" />
                                      Customize
                                    </button>

                                    {agent.isBuiltInOverride && (
                                      <button
                                        type="button"
                                        onClick={() => handleResetOrDeleteAgent(agent)}
                                        title="Reset to built-in default"
                                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      </button>
                                    )}

                                    {!agent.isBuiltIn && (
                                      <button
                                        type="button"
                                        onClick={() => handleResetOrDeleteAgent(agent)}
                                        title="Delete custom expert"
                                        className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => setActiveMeetingAgent(agent)}
                                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-lg hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <Video className="w-3.5 h-3.5" />
                                    Start Session
                                  </button>
                                </div>
                              </div>
                            </div>
                          </section>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <HistoryView
                userId={user.uid}
                consultations={consultations}
                loading={loadingWorkspace}
                onDeleteConsultation={handleDeleteConsultation}
                onStartConsultation={() => setActiveTab('experts')}
              />
            )}

            {activeTab === 'ml-lab' && (
              <MLStudioView
                customExamples={customExamples}
                onAddTrainingExample={handleAddExample}
                onDeleteTrainingExample={handleDeleteExample}
              />
            )}

            {activeTab === 'profile' && profile && (
              <ProfileView
                profile={profile}
                theme={theme}
                consultationsCount={consultations.length}
                customAgentsCount={customAgents.length}
                trainingExamplesCount={customExamples.length}
                onThemeChange={handleThemeChange}
                onUpdateProfile={handleUpdateProfile}
              />
            )}
          </main>
        )}
      </div>

      {customizingAgent !== undefined && (
        <AgentCustomizerModal
          agent={customizingAgent}
          existingCustomExamples={customExamples}
          onClose={() => setCustomizingAgent(undefined)}
          onSaveAgent={handleSaveAgent}
          onAddTrainingExample={handleAddExample}
          onDeleteTrainingExample={handleDeleteExample}
        />
      )}
    </div>
  );
}
