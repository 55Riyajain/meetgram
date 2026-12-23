import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Download,
  Trash2,
  Clock,
  FileText,
  User as UserIcon,
  Loader2,
  Search,
  Sun,
  Moon,
  Mail,
} from 'lucide-react';
import {
  ACCOUNT_ROLES,
  AGE_GROUPS,
  BLOOD_GROUPS,
  EXPERIENCE_LEVELS,
  GENDER_OPTIONS,
  SUPPORTED_LANGUAGES,
  type AccountRole,
  type AgeGroup,
  type BloodGroup,
  type ConsultationRecord,
  type ExperienceLevel,
  type GenderOption,
  type ProfileEditableFields,
  type SupportedLanguage,
  type ThemePreference,
  type TranscriptMessage,
  type UserProfile,
} from '../types';
import { auth, loadConsultationMessages, requestLoginAlertEmail } from '../firebase';
import { downloadConsultationReportPdf } from '../lib/reportPdf';

interface HistoryViewProps {
  userId: string;
  consultations: ConsultationRecord[];
  loading: boolean;
  onDeleteConsultation: (id: string) => Promise<void>;
  onStartConsultation: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  userId,
  consultations,
  loading,
  onDeleteConsultation,
  onStartConsultation,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'all' | 'healthcare' | 'interview' | 'custom'>('all');
  const [selected, setSelected] = useState<ConsultationRecord | null>(null);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [loadingTranscript, setLoadingTranscript] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const handleOpenDetail = async (record: ConsultationRecord) => {
    setSelected(record);
    setPdfError(null);
    setLoadingTranscript(true);
    try {
      const msgs = await loadConsultationMessages(userId, record.id);
      setTranscript(msgs);
    } finally {
      setLoadingTranscript(false);
    }
  };

  const handleDownloadPdf = async (record: ConsultationRecord, msgs?: TranscriptMessage[]) => {
    if (downloadingId) return;
    setDownloadingId(record.id);
    setPdfError(null);
    try {
      let reportMessages = msgs;
      if (!reportMessages) {
        try {
          reportMessages = await loadConsultationMessages(userId, record.id);
        } catch {
          reportMessages = [];
        }
      }
      await downloadConsultationReportPdf(record, reportMessages);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setDownloadingId(null);
    }
  };

  const filtered = consultations.filter((c) => {
    if (domainFilter !== 'all' && c.domain !== domainFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.chiefConcern.toLowerCase().includes(q) ||
      c.agentName.toLowerCase().includes(q) ||
      c.summary.toLowerCase().includes(q)
    );
  });

  if (selected) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Back to Consultation History
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={downloadingId === selected.id}
              onClick={() => void handleDownloadPdf(selected, transcript)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 dark:bg-teal-600 rounded-lg hover:bg-teal-800 dark:hover:bg-teal-500 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {downloadingId === selected.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloadingId === selected.id ? 'Generating...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onDeleteConsultation(selected.id);
                setSelected(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg hover:bg-red-100 dark:hover:bg-red-950 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Record
            </button>
          </div>
        </div>

        {pdfError && (
          <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
            {pdfError}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span>{selected.agentName}</span>
              <span aria-hidden="true">·</span>
              <span>{selected.language}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{selected.durationSeconds}s</span>
              <span aria-hidden="true">·</span>
              <span>{selected.createdAtDisplay}</span>
            </div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{selected.chiefConcern}</h2>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Summary</h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{selected.summary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Key Findings</h4>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {selected.keyFindings.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Recommendations</h4>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {selected.recommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Saved Transcript</h3>
            {loadingTranscript ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-4">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading transcript...
              </div>
            ) : transcript.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No transcript messages stored for this session.</p>
            ) : (
              <div className="space-y-2.5">
                {transcript.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-lg text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-slate-900 dark:bg-teal-700 text-white ml-8'
                        : 'bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 mr-8'
                    }`}
                  >
                    <div className="font-medium opacity-75 mb-1">
                      {m.role === 'user' ? 'You' : selected.agentName}
                      {m.mlIntent ? ` · ${m.mlIntent}` : ''}
                    </div>
                    <p>{m.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Consultation History</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            All saved healthcare consultations, interview feedback reports, and multilingual transcripts.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search summaries..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-lg">
            {(['all', 'healthcare', 'interview', 'custom'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDomainFilter(tab)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  domainFilter === tab
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab === 'all' ? 'All' : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading consultation history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">No consultations saved yet</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Start a voice or text meeting with a Healthcare Physician or Interview Specialist, then click End & Save Summary to store your report here.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartConsultation}
            className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors"
          >
            Browse Available Experts
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {pdfError && (
            <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
              {pdfError}
            </div>
          )}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleOpenDetail(item)}
                  className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-teal-700 dark:text-teal-400 capitalize">{item.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.agentName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.language}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3 h-3" />
                      {item.durationSeconds}s
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.chiefConcern}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">{item.summary}</p>
                </button>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                    {item.createdAtDisplay}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf(item)}
                    disabled={downloadingId === item.id}
                    title="Download watermarked PDF report"
                    aria-label={`Download PDF report for ${item.chiefConcern}`}
                    className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {downloadingId === item.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDetail(item)}
                    aria-label={`Open ${item.chiefConcern}`}
                    className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface ProfileViewProps {
  profile: UserProfile;
  theme: ThemePreference;
  consultationsCount: number;
  customAgentsCount: number;
  trainingExamplesCount: number;
  onThemeChange: (nextTheme: ThemePreference) => void | Promise<void>;
  onUpdateProfile: (updates: ProfileEditableFields) => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  theme,
  consultationsCount,
  customAgentsCount,
  trainingExamplesCount,
  onThemeChange,
  onUpdateProfile,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth || '');
  const [gender, setGender] = useState<GenderOption>(profile.gender || 'Prefer not to say');
  const [accountRole, setAccountRole] = useState<AccountRole>(profile.accountRole || 'Both (Health & Career)');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(profile.experienceLevel || 'Not specified');
  const [organization, setOrganization] = useState(profile.organization || '');
  const [jobTitle, setJobTitle] = useState(profile.jobTitle || '');
  const [addressLine, setAddressLine] = useState(profile.addressLine || '');
  const [city, setCity] = useState(profile.city || '');
  const [stateName, setStateName] = useState(profile.state || '');
  const [postalCode, setPostalCode] = useState(profile.postalCode || '');
  const [country, setCountry] = useState(profile.country || 'India');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(profile.preferredLanguage);
  const [secondaryLanguage, setSecondaryLanguage] = useState(profile.secondaryLanguage || 'None');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(profile.ageGroup || 'Prefer not to say');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(profile.bloodGroup || 'Unknown');
  const [knownAllergies, setKnownAllergies] = useState(profile.knownAllergies || '');
  const [medicalConditions, setMedicalConditions] = useState(profile.medicalConditions || '');
  const [emergencyContactName, setEmergencyContactName] = useState(profile.emergencyContactName || '');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(profile.emergencyContactPhone || '');
  const [consultationGoals, setConsultationGoals] = useState(profile.consultationGoals || '');
  const [marketingOptIn, setMarketingOptIn] = useState(Boolean(profile.marketingOptIn));

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [emailStatusMsg, setEmailStatusMsg] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/api/auth/email-status')
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((data: { configured?: boolean }) => {
        if (active) setEmailConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setEmailConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSendTestLoginEmail = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setSendingTestEmail(true);
    setEmailStatusMsg(null);
    try {
      const result = await requestLoginAlertEmail(currentUser, 'test');
      setEmailConfigured(result.configured);
      if (result.sent) {
        setEmailStatusMsg({
          tone: 'success',
          text: `Test email sent to ${result.to || profile.email}. Check your inbox or spam folder.`,
        });
      } else if (result.skipped) {
        setEmailStatusMsg({
          tone: 'info',
          text: result.reason || 'Please wait a moment before trying again.',
        });
      } else {
        setEmailStatusMsg({
          tone: 'error',
          text: result.reason || 'Email delivery is not configured yet.',
        });
      }
    } catch {
      setEmailStatusMsg({
        tone: 'error',
        text: 'Unable to send test email right now.',
      });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onUpdateProfile({
        displayName,
        preferredLanguage,
        phone: phone.trim(),
        dateOfBirth,
        gender,
        accountRole,
        experienceLevel,
        organization: organization.trim(),
        jobTitle: jobTitle.trim(),
        addressLine: addressLine.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: country.trim() || 'India',
        secondaryLanguage,
        ageGroup,
        bloodGroup,
        knownAllergies: knownAllergies.trim(),
        medicalConditions: medicalConditions.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactPhone: emergencyContactPhone.trim(),
        consultationGoals: consultationGoals.trim(),
        marketingOptIn,
        themePreference: theme,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const isDark = theme === 'dark';
  const fieldClass =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600';
  const labelClass = 'text-xs font-medium text-slate-700 dark:text-slate-300';

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Profile &amp; Settings</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your appearance, account details, and defaults for voice consultations and summaries.
        </p>
      </div>

      {/* Appearance / Dark Theme Toggle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-teal-400 shrink-0">
            {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </div>
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isDark ? 'Dark mode is active.' : 'Light mode is active.'} Saved automatically to this device and your profile.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300 select-none">
            {isDark ? 'Dark' : 'Light'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label="Toggle dark theme"
            onClick={() => void onThemeChange(isDark ? 'light' : 'dark')}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${
              isDark
                ? 'bg-teal-600 border-teal-500'
                : 'bg-slate-200 border-slate-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                isDark ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Login Email Alerts */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-teal-400 shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Login Email Alerts</h3>
                <span className="text-xs text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
                <span
                  className={`text-xs font-medium ${
                    emailConfigured === null
                      ? 'text-slate-500 dark:text-slate-400'
                      : emailConfigured
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {emailConfigured === null
                    ? 'Checking'
                    : emailConfigured
                      ? 'Active'
                      : 'SMTP setup needed'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {emailConfigured
                  ? `Meet Gram AI automatically sends a sign-in alert to ${profile.email} whenever you log in.`
                  : 'Add SMTP_USER and SMTP_PASS (Gmail App Password) in server Secrets to send real login emails to your inbox.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSendTestLoginEmail()}
            disabled={sendingTestEmail}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {sendingTestEmail && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{sendingTestEmail ? 'Sending...' : 'Send Test Email'}</span>
          </button>
        </div>

        {emailStatusMsg && (
          <p
            className={`text-xs pt-2 border-t border-slate-100 dark:border-slate-800 ${
              emailStatusMsg.tone === 'success'
                ? 'text-teal-700 dark:text-teal-400'
                : emailStatusMsg.tone === 'error'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {emailStatusMsg.text}
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Saved Consultations</span>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {consultationsCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">Customized Experts</span>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {customAgentsCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
          <span className="text-xs text-slate-500 dark:text-slate-400">ML Training Samples</span>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {trainingExamplesCount}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{profile.email}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Verified Account · {accountRole}</div>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wide">Personal Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className={labelClass}>Display Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={100}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Phone Number</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                maxLength={30}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Date of Birth</span>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Gender</span>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderOption)}
                className={fieldClass}
              >
                {GENDER_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wide">Background &amp; Location</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className={labelClass}>Account Role</span>
              <select
                value={accountRole}
                onChange={(e) => setAccountRole(e.target.value as AccountRole)}
                className={fieldClass}
              >
                {ACCOUNT_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Experience Level</span>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className={fieldClass}
              >
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Company or College</span>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. IIT Delhi or Acme Health"
                maxLength={120}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Job Title / Field of Study</span>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Software Engineer / B.Tech"
                maxLength={100}
                className={fieldClass}
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className={labelClass}>Street / Area Address</span>
            <input
              type="text"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="House / Flat No., Street, Locality"
              maxLength={200}
              className={fieldClass}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className={labelClass}>City</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru"
                maxLength={100}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>State / Province</span>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="e.g. Karnataka"
                maxLength={80}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>PIN / Postal Code</span>
              <input
                type="text"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="e.g. 560001"
                maxLength={20}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Country</span>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India"
                maxLength={80}
                className={fieldClass}
              />
            </label>
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-200 uppercase tracking-wide">Health Context &amp; Preferences</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className={labelClass}>Default Consultation Language</span>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
                className={fieldClass}
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Secondary Language</span>
              <select
                value={secondaryLanguage}
                onChange={(e) => setSecondaryLanguage(e.target.value)}
                className={fieldClass}
              >
                <option value="None">None</option>
                {SUPPORTED_LANGUAGES.filter((l) => l !== 'Auto-Detect').map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Age Group</span>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                className={fieldClass}
              >
                {AGE_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Blood Group</span>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className={fieldClass}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Known Allergies</span>
              <input
                type="text"
                value={knownAllergies}
                onChange={(e) => setKnownAllergies(e.target.value)}
                placeholder="e.g. Penicillin, Peanuts, None"
                maxLength={240}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Existing Medical Conditions</span>
              <input
                type="text"
                value={medicalConditions}
                onChange={(e) => setMedicalConditions(e.target.value)}
                placeholder="e.g. Asthma, BP, None"
                maxLength={300}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Emergency Contact Name</span>
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                maxLength={100}
                className={fieldClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={labelClass}>Emergency Contact Phone</span>
              <input
                type="tel"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                maxLength={30}
                className={fieldClass}
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className={labelClass}>Consultation Goals / Notes</span>
            <textarea
              rows={2}
              value={consultationGoals}
              onChange={(e) => setConsultationGoals(e.target.value)}
              maxLength={400}
              className={`${fieldClass} resize-none`}
            />
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={marketingOptIn}
              onChange={(e) => setMarketingOptIn(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-700 dark:bg-slate-950"
            />
            <span className="text-xs text-slate-600 dark:text-slate-400">
              Receive email reminders for consultation summaries and new specialist updates
            </span>
          </label>
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedNotice ? (
            <span className="text-xs font-medium text-teal-700 dark:text-teal-400">Preferences saved to profile.</span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium bg-slate-900 dark:bg-teal-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
};
