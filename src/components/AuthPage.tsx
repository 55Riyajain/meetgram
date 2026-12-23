import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  formatAuthError,
  refreshCurrentUser,
  resendVerificationEmail,
  resetPasswordWithEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from '../firebase';
import {
  ACCOUNT_ROLES,
  DEFAULT_EXPERTS,
  EXPERIENCE_LEVELS,
  GENDER_OPTIONS,
  type AccountRole,
  type AgeGroup,
  type ExperienceLevel,
  type GenderOption,
  type SignupProfileDefaults,
} from '../types';
import { MeetGramLogo } from './MeetGramLogo';

type AuthMode = 'login' | 'signup' | 'forgot';
type SignupStep = 1 | 2;

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  onBackToHome?: () => void;
  onSignupDefaults: (defaults: SignupProfileDefaults) => void;
}

const SIGNUP_STEPS: Array<{ step: SignupStep; label: string; desc: string }> = [
  { step: 1, label: 'Account', desc: 'Personal & login info' },
  { step: 2, label: 'Background', desc: 'Work & location' },
];

function deriveAgeGroupFromDob(dob: string): AgeGroup | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  if (age < 18) return 'Under 18';
  if (age <= 25) return '18-25';
  if (age <= 35) return '26-35';
  if (age <= 50) return '36-50';
  return '51+';
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function BrandMark() {
  return <MeetGramLogo size={28} />;
}

function getPasswordStrength(password: string): { score: number; label: string; colorClass: string } {
  if (!password) return { score: 0, label: '', colorClass: 'bg-slate-200' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', colorClass: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'Fair', colorClass: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', colorClass: 'bg-teal-600' };
  return { score: 4, label: 'Strong', colorClass: 'bg-emerald-600' };
}

const inputBaseClass =
  'w-full min-h-[40px] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-700 dark:focus:ring-teal-500 focus:border-teal-700 dark:focus:border-teal-500 transition-shadow';

export function AuthPage({ initialMode = 'login', onBackToHome, onSignupDefaults }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [signupStep, setSignupStep] = useState<SignupStep>(1);

  // Step 1: Account & Personal
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<GenderOption>('Prefer not to say');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Background & Location
  const [accountRole, setAccountRole] = useState<AccountRole>('Both (Health & Career)');
  const [organization, setOrganization] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('Not specified');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('India');

  // Derived / Consent
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('Prefer not to say');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  // Login options
  const [rememberMe, setRememberMe] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsConsoleSetup, setNeedsConsoleSetup] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setSignupStep(1);
    setErrorMsg(null);
    setNeedsConsoleSetup(false);
    setResetSentTo(null);
  };

  const handleDobChange = (val: string) => {
    setDateOfBirth(val);
    const derived = deriveAgeGroupFromDob(val);
    if (derived) setAgeGroup(derived);
  };

  const validateStep1 = (): boolean => {
    const trimmedEmail = email.trim();
    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return false;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return false;
    }
    if (phone.trim() && !/^[+\d][\d\s\-()]{6,20}$/.test(phone.trim())) {
      setErrorMsg('Please enter a valid phone number or leave it blank.');
      return false;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return false;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter them.');
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    if (postalCode.trim() && !/^[a-zA-Z0-9\s-]{3,15}$/.test(postalCode.trim())) {
      setErrorMsg('Please enter a valid PIN / postal code or leave it blank.');
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    setErrorMsg(null);
    if (signupStep === 1 && !validateStep1()) return;
    setSignupStep(2);
  };

  const handleJumpToStep = (target: SignupStep) => {
    setErrorMsg(null);
    if (target === 1) {
      setSignupStep(1);
    } else if (target === 2 && validateStep1()) {
      setSignupStep(2);
    }
  };

  const handleGoogleAuth = async () => {
    setGoogleLoading(true);
    setErrorMsg(null);
    setNeedsConsoleSetup(false);
    try {
      await signInWithGoogle();
    } catch (err) {
      const formatted = formatAuthError(err);
      setErrorMsg(formatted.message);
      setNeedsConsoleSetup(Boolean(formatted.needsConsoleSetup));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsConsoleSetup(false);

    const trimmedEmail = email.trim();

    if (mode === 'forgot') {
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
      setSubmitting(true);
      try {
        await resetPasswordWithEmail(trimmedEmail);
        setResetSentTo(trimmedEmail);
      } catch (err) {
        const formatted = formatAuthError(err);
        setErrorMsg(formatted.message);
        setNeedsConsoleSetup(Boolean(formatted.needsConsoleSetup));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'login') {
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
      if (!password) {
        setErrorMsg('Please enter your password.');
        return;
      }
      setSubmitting(true);
      try {
        await signInWithEmail(trimmedEmail, password, rememberMe);
      } catch (err) {
        const formatted = formatAuthError(err);
        setErrorMsg(formatted.message);
        setNeedsConsoleSetup(Boolean(formatted.needsConsoleSetup));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Signup flow: advance from Step 1 to Step 2
    if (signupStep < 2) {
      handleNextStep();
      return;
    }

    if (!validateStep1() || !validateStep2()) return;
    if (!acceptedTerms) {
      setErrorMsg('Please agree to the Terms of Service and Privacy Policy to create your account.');
      return;
    }

    setSubmitting(true);
    try {
      onSignupDefaults({
        displayName: fullName.trim(),
        phone: phone.trim(),
        dateOfBirth,
        gender,
        accountRole,
        organization: organization.trim(),
        jobTitle: jobTitle.trim(),
        experienceLevel,
        addressLine: addressLine.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: country.trim() || 'India',
        ageGroup,
        marketingOptIn,
        acceptedTerms: true,
      });
      await signUpWithEmail(fullName, trimmedEmail, password);
    } catch (err) {
      const formatted = formatAuthError(err);
      setErrorMsg(formatted.message);
      setNeedsConsoleSetup(Boolean(formatted.needsConsoleSetup));
    } finally {
      setSubmitting(false);
    }
  };

  const isBusy = submitting || googleLoading;

  return (
    <div className="min-h-screen w-full bg-white dark:bg-slate-950 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand & Product Showcase Column (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 bg-slate-900 dark:border-r dark:border-slate-800 text-white p-10 xl:p-12 flex-col justify-between relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark />
            <span className="text-lg font-semibold tracking-tight font-display whitespace-nowrap">
              Meet Gram AI
            </span>
          </div>
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          )}
        </div>

        <div className="relative z-10 space-y-7 my-auto py-8 max-w-lg">
          <div className="space-y-3">
            <p className="text-xs font-medium text-teal-300 tracking-wide">
              Multilingual AI Consultation Platform
            </p>
            <h1 className="text-3xl font-semibold tracking-tight leading-tight text-balance font-display">
              {mode === 'signup'
                ? 'Set up your profile for personalized clinical & interview guidance.'
                : 'Real-time voice, video, and ML-guided expert consultations.'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {mode === 'signup'
                ? 'Set up your account details and background once so Meet Gram AI specialists can deliver relevant, personalized consultations.'
                : 'Meet with Healthcare Physicians and Interview Experts across English, Hindi, Hinglish, and regional Indian languages with structured reports saved to your profile.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {DEFAULT_EXPERTS.slice(0, 4).map((exp) => (
              <div
                key={exp.id}
                className="relative rounded-xl overflow-hidden bg-slate-800 border border-slate-700/80 aspect-[16/10]"
              >
                <img
                  src={exp.avatarUrl}
                  alt={exp.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-end p-2.5">
                  <span className="text-xs font-semibold text-white truncate">{exp.name}</span>
                  <span className="text-[11px] text-slate-300 truncate">
                    {exp.domain === 'healthcare' ? 'Healthcare Triage' : 'Interview Rubric'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-5 pt-5 border-t border-slate-800">
            <div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white">14+</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Indian Languages</div>
            </div>
            <div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white">88.2%</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Healthcare ML Acc.</div>
            </div>
            <div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white">91.7%</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Interview ML Acc.</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 pt-4 border-t border-slate-800/80">
          <span>Meet Gram AI</span>
          <span>Encrypted Auth &amp; Private Profile</span>
        </div>
      </aside>

      {/* Right Authentication Form Column */}
      <main className="lg:col-span-7 xl:col-span-7 bg-slate-50 dark:bg-slate-950 flex flex-col min-h-screen">
        {/* Mobile Brand Header */}
        <header className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap">
              Meet Gram AI
            </span>
          </div>
          {onBackToHome ? (
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Secure Access</span>
          )}
        </header>

        <div className="flex-1 flex items-center justify-center px-5 py-8 sm:px-8">
          <div className={`w-full space-y-5 transition-all ${mode === 'signup' ? 'max-w-[600px]' : 'max-w-[430px]'}`}>
            {/* Mode Switcher */}
            {mode !== 'forgot' && (
              <div
                className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-lg"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {/* Heading */}
            <div className="flex items-end justify-between gap-4">
              <div className="space-y-1">
                {mode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 mb-2 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to sign in
                  </button>
                )}
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
                  {mode === 'login' && 'Welcome back'}
                  {mode === 'signup' && 'Create your account'}
                  {mode === 'forgot' && 'Reset your password'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {mode === 'login' && 'Sign in to access your specialists, ML lab, and consultation history.'}
                  {mode === 'signup' && SIGNUP_STEPS[signupStep - 1].desc}
                  {mode === 'forgot' && 'Enter your email address and we will send you a password reset link.'}
                </p>
              </div>
              {mode === 'signup' && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  Step {signupStep} of 2
                </span>
              )}
            </div>

            {/* 2-Step Onboarding Progress Bar (Create Account) */}
            {mode === 'signup' && (
              <div className="grid grid-cols-2 gap-2.5" aria-label="Registration steps">
                {SIGNUP_STEPS.map(({ step, label }) => {
                  const isActive = signupStep === step;
                  const isCompleted = signupStep > step;
                  return (
                    <button
                      key={step}
                      type="button"
                      onClick={() => handleJumpToStep(step)}
                      className={`text-left rounded-lg border px-3 py-2 transition-colors ${
                        isActive
                          ? 'bg-white dark:bg-slate-900 border-teal-700 dark:border-teal-500 text-slate-900 dark:text-slate-100'
                          : isCompleted
                            ? 'bg-teal-50/60 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/60'
                            : 'bg-white/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span
                          className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-mono tabular-nums shrink-0 ${
                            isActive
                              ? 'bg-teal-700 dark:bg-teal-600 text-white'
                              : isCompleted
                                ? 'bg-teal-700 dark:bg-teal-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {isCompleted ? <Check className="w-2.5 h-2.5" /> : step}
                        </span>
                        <span className="truncate">{label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-xs">
              {(mode === 'login' || (mode === 'signup' && signupStep === 1)) && (
                <>
                  <button
                    type="button"
                    onClick={handleGoogleAuth}
                    disabled={isBusy}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-slate-400 dark:hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {googleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-600 dark:text-slate-300" />
                    ) : (
                      <GoogleMark />
                    )}
                    <span>
                      {googleLoading
                        ? 'Connecting to Google...'
                        : mode === 'signup'
                          ? 'Quick sign up with Google'
                          : 'Continue with Google'}
                    </span>
                  </button>

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                    <span className="px-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {mode === 'signup' ? 'or register with full details' : 'or continue with email'}
                    </span>
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  </div>
                </>
              )}

              {/* Error Alert */}
              {errorMsg && (
                <div
                  role="alert"
                  className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg p-3 flex items-start gap-2.5 text-xs text-red-800 dark:text-red-300 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 min-w-0">
                    <p>{errorMsg}</p>
                    {needsConsoleSetup && (
                      <button
                        type="button"
                        onClick={handleGoogleAuth}
                        disabled={isBusy}
                        className="font-semibold text-red-900 dark:text-red-200 underline underline-offset-2 hover:text-red-700 dark:hover:text-red-100"
                      >
                        Use Google Sign-In instead
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Reset Link Sent Confirmation */}
              {mode === 'forgot' && resetSentTo ? (
                <div className="space-y-4">
                  <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 rounded-lg p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                      <p className="font-semibold">Reset link sent</p>
                      <p>
                        Check <span className="font-medium">{resetSentTo}</span> for instructions to choose a new password.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors"
                  >
                    Return to Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
                  {/* FORGOT PASSWORD */}
                  {mode === 'forgot' && (
                    <div className="space-y-1.5">
                      <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className={`${inputBaseClass} pl-9`}
                        />
                      </div>
                    </div>
                  )}

                  {/* LOGIN MODE */}
                  {mode === 'login' && (
                    <>
                      <div className="space-y-1.5">
                        <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Email address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className={`${inputBaseClass} pl-9`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:underline underline-offset-2 transition-colors"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className={`${inputBaseClass} pl-9 pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950 text-teal-700 focus:ring-teal-700"
                        />
                        <span className="text-xs text-slate-600 dark:text-slate-400">Keep me signed in on this device</span>
                      </label>
                    </>
                  )}

                  {/* SIGNUP STEP 1: ACCOUNT & PERSONAL */}
                  {mode === 'signup' && signupStep === 1 && (
                    <div className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Full name <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-name"
                              type="text"
                              autoComplete="name"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Riya Sharma"
                              maxLength={100}
                              className={`${inputBaseClass} pl-9`}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Phone number <span className="text-slate-400 font-normal">(optional)</span>
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-phone"
                              type="tel"
                              autoComplete="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="+91 98765 43210"
                              maxLength={30}
                              className={`${inputBaseClass} pl-9`}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Email address <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className={`${inputBaseClass} pl-9`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label htmlFor="auth-dob" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Date of birth <span className="text-slate-400 font-normal">(optional)</span>
                          </label>
                          <div className="relative">
                            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-dob"
                              type="date"
                              value={dateOfBirth}
                              onChange={(e) => handleDobChange(e.target.value)}
                              className={`${inputBaseClass} pl-9`}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="auth-gender" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Gender
                          </label>
                          <select
                            id="auth-gender"
                            value={gender}
                            onChange={(e) => setGender(e.target.value as GenderOption)}
                            className={inputBaseClass}
                          >
                            {GENDER_OPTIONS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="space-y-1 pt-1">
                          <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Password <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-password"
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Min. 6 characters"
                              className={`${inputBaseClass} pl-9 pr-10`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1 pt-1">
                          <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Confirm password <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-confirm-password"
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              required
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter password"
                              className={`${inputBaseClass} pl-9`}
                            />
                          </div>
                        </div>
                      </div>

                      {password.length > 0 && (
                        <div className="space-y-1">
                          <div className="grid grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((level) => (
                              <div
                                key={level}
                                className={`h-1 rounded-full transition-colors ${
                                  passwordStrength.score >= level
                                    ? passwordStrength.colorClass
                                    : 'bg-slate-200 dark:bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Use 8+ chars with upper, lower, and a number</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300">{passwordStrength.label}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* SIGNUP STEP 2: BACKGROUND & LOCATION */}
                  {mode === 'signup' && signupStep === 2 && (
                    <div className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label htmlFor="auth-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Primary purpose
                          </label>
                          <div className="relative">
                            <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <select
                              id="auth-role"
                              value={accountRole}
                              onChange={(e) => setAccountRole(e.target.value as AccountRole)}
                              className={`${inputBaseClass} pl-9`}
                            >
                              {ACCOUNT_ROLES.map((role) => (
                                <option key={role} value={role}>
                                  {role}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="auth-exp" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Experience level
                          </label>
                          <select
                            id="auth-exp"
                            value={experienceLevel}
                            onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                            className={inputBaseClass}
                          >
                            {EXPERIENCE_LEVELS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {lvl}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label htmlFor="auth-org" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Company or college <span className="text-slate-400 font-normal">(optional)</span>
                          </label>
                          <div className="relative">
                            <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-org"
                              type="text"
                              autoComplete="organization"
                              value={organization}
                              onChange={(e) => setOrganization(e.target.value)}
                              placeholder="e.g. IIT Delhi / Apollo Clinic"
                              maxLength={120}
                              className={`${inputBaseClass} pl-9`}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="auth-job" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Job title or field of study
                          </label>
                          <input
                            id="auth-job"
                            type="text"
                            value={jobTitle}
                            onChange={(e) => setJobTitle(e.target.value)}
                            placeholder="e.g. Software Engineer / B.Tech"
                            maxLength={100}
                            className={inputBaseClass}
                          />
                        </div>
                      </div>

                      <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <label htmlFor="auth-address" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Street / Area address <span className="text-slate-400 font-normal">(optional)</span>
                        </label>
                        <div className="relative">
                          <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-address"
                            type="text"
                            autoComplete="street-address"
                            value={addressLine}
                            onChange={(e) => setAddressLine(e.target.value)}
                            placeholder="House / Flat No., Street, Locality"
                            maxLength={200}
                            className={`${inputBaseClass} pl-9`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label htmlFor="auth-city" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            City
                          </label>
                          <input
                            id="auth-city"
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="e.g. Bengaluru"
                            maxLength={100}
                            className={inputBaseClass}
                          />
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="auth-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            State / Province
                          </label>
                          <input
                            id="auth-state"
                            type="text"
                            value={stateName}
                            onChange={(e) => setStateName(e.target.value)}
                            placeholder="e.g. Karnataka"
                            maxLength={80}
                            className={inputBaseClass}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label htmlFor="auth-pin" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            PIN / Postal code
                          </label>
                          <input
                            id="auth-pin"
                            type="text"
                            autoComplete="postal-code"
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value)}
                            placeholder="e.g. 560001"
                            maxLength={20}
                            className={inputBaseClass}
                          />
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="auth-country" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Country
                          </label>
                          <div className="relative">
                            <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-country"
                              type="text"
                              autoComplete="country-name"
                              value={country}
                              onChange={(e) => setCountry(e.target.value)}
                              placeholder="India"
                              maxLength={80}
                              className={`${inputBaseClass} pl-9`}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={acceptedTerms}
                            onChange={(e) => setAcceptedTerms(e.target.checked)}
                            className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950 text-teal-700 focus:ring-teal-700"
                          />
                          <span className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            I agree to the <span className="font-medium text-slate-800 dark:text-slate-200">Terms of Service</span> and <span className="font-medium text-slate-800 dark:text-slate-200">Privacy Policy</span>, and understand AI healthcare triage is informational only and not a substitute for emergency medical care. <span className="text-red-500">*</span>
                          </span>
                        </label>

                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={marketingOptIn}
                            onChange={(e) => setMarketingOptIn(e.target.checked)}
                            className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950 text-teal-700 focus:ring-teal-700"
                          />
                          <span className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            Send me consultation summary reminders and new AI specialist updates by email.
                          </span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* ACTION BUTTONS */}
                  {mode === 'signup' ? (
                    <div className="flex items-center justify-between gap-3 pt-2">
                      {signupStep > 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setSignupStep(1);
                          }}
                          disabled={isBusy}
                          className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Back</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="submit"
                        disabled={isBusy}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 transition-colors disabled:opacity-60 ml-auto"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>
                          {signupStep < 2
                            ? `Continue to ${SIGNUP_STEPS[1].label}`
                            : submitting
                              ? 'Creating account...'
                              : 'Create Account'}
                        </span>
                        {signupStep < 2 && <ArrowRight className="w-4 h-4" />}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 transition-colors disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {mode === 'login' && (submitting ? 'Signing in...' : 'Sign In')}
                        {mode === 'forgot' && (submitting ? 'Sending link...' : 'Send Reset Link')}
                      </span>
                    </button>
                  )}
                </form>
              )}

              {/* Footer Switch Link */}
              {mode !== 'forgot' && (
                <div className="pt-1 text-center text-xs text-slate-600 dark:text-slate-400">
                  {mode === 'login' ? (
                    <>
                      New to Meet Gram AI?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:underline underline-offset-2"
                      >
                        Create an account
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:underline underline-offset-2"
                      >
                        Sign in
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Quiet Security Note */}
            <div className="flex items-start justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 text-center px-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                Your personal details and consultation history stay private and scoped to your verified account.
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

interface EmailVerificationGateProps {
  user: User;
  onVerified: (refreshed: User) => void;
}

export function EmailVerificationGate({ user, onVerified }: EmailVerificationGateProps) {
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const handleCheckVerified = async () => {
    setChecking(true);
    setStatusMsg(null);
    try {
      const updated = await refreshCurrentUser(user);
      if (updated.emailVerified) {
        onVerified(updated);
      } else {
        setStatusMsg({
          type: 'info',
          text: 'Your email is not verified yet. Please click the link we sent to your inbox, then try again.',
        });
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: formatAuthError(err).message });
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setStatusMsg(null);
    try {
      await resendVerificationEmail(user);
      setStatusMsg({
        type: 'info',
        text: `A fresh verification link was sent to ${user.email}.`,
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: formatAuthError(err).message });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-display">
            Meet Gram AI
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 font-display">
            Verify your email address
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            To protect your account details and consultation history in Firestore, we sent a verification link to{' '}
            <span className="font-medium text-slate-900 dark:text-slate-100">{user.email}</span>.
          </p>
        </div>

        {statusMsg && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
              statusMsg.type === 'error'
                ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/70 text-red-800 dark:text-red-300'
                : 'bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800/80 text-teal-900 dark:text-teal-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={checking}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors disabled:opacity-60"
          >
            {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>{checking ? 'Checking status...' : 'I have verified — continue'}</span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
          >
            {resending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{resending ? 'Sending...' : 'Resend verification email'}</span>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Wrong account?</span>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
