import React, { useState } from 'react';
import { X, Plus, Trash2, Loader2 } from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  VOICE_PRESETS,
  type ExpertAgent,
  type ExpertDomain,
  type TrainingExample,
} from '../types';

interface AgentCustomizerModalProps {
  agent: ExpertAgent | null;
  existingCustomExamples: TrainingExample[];
  onClose: () => void;
  onSaveAgent: (agentData: Omit<ExpertAgent, 'updatedAt'>, isExisting: boolean) => Promise<void>;
  onAddTrainingExample: (example: {
    agentId: string;
    domain: ExpertDomain;
    text: string;
    intentLabel: string;
    urgencyOrLevel: string;
    guidance: string;
    language: string;
  }) => Promise<void>;
  onDeleteTrainingExample: (id: string) => Promise<void>;
}

const DEFAULT_AVATARS: Record<ExpertDomain, string> = {
  healthcare: '/src/assets/images/agent_meditriage_icon_1797937510432.jpg',
  interview: '/src/assets/images/agent_sysdesign_icon_1797937510893.jpg',
  custom: '/src/assets/images/agent_careercoach_icon_1797937527401.jpg',
};

export const AgentCustomizerModal: React.FC<AgentCustomizerModalProps> = ({
  agent,
  existingCustomExamples,
  onClose,
  onSaveAgent,
  onAddTrainingExample,
  onDeleteTrainingExample,
}) => {
  const isEditing = Boolean(agent);
  const targetId = agent?.id || `custom_${Date.now()}`;

  const [name, setName] = useState(agent?.name || '');
  const [title, setTitle] = useState(agent?.title || '');
  const [domain, setDomain] = useState<ExpertDomain>(agent?.domain || 'healthcare');
  const [specialty, setSpecialty] = useState(agent?.specialty || '');
  const [description, setDescription] = useState(agent?.description || '');
  const [voiceName, setVoiceName] = useState(agent?.voiceName || 'Zephyr');
  const [defaultLanguage, setDefaultLanguage] = useState(agent?.defaultLanguage || 'Auto-Detect');
  const [tone, setTone] = useState(agent?.tone || 'Empathetic, clear, thorough');
  const [systemInstruction, setSystemInstruction] = useState(
    agent?.systemInstruction ||
      'Greet the user warmly in their preferred language. Ask clarifying questions step-by-step and provide structured, accurate guidance.'
  );

  // Quick-add ML training sample state
  const [sampleText, setSampleText] = useState('');
  const [sampleIntent, setSampleIntent] = useState('');
  const [sampleUrgency, setSampleUrgency] = useState('Priority');
  const [sampleGuidance, setSampleGuidance] = useState('');
  const [sampleLang, setSampleLang] = useState('Hinglish');

  const [isSaving, setIsSaving] = useState(false);
  const [isAddingSample, setIsAddingSample] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agentExamples = existingCustomExamples.filter((ex) => ex.agentId === targetId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !title.trim() || !specialty.trim() || !systemInstruction.trim()) {
      setError('Please complete Name, Title, Specialty, and System Instructions.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onSaveAgent(
        {
          id: targetId,
          name: name.trim(),
          title: title.trim(),
          domain,
          specialty: specialty.trim(),
          description: description.trim() || `${title.trim()} specialist.`,
          voiceName,
          defaultLanguage,
          tone: tone.trim(),
          systemInstruction: systemInstruction.trim(),
          avatarUrl: agent?.avatarUrl || DEFAULT_AVATARS[domain],
          isBuiltIn: agent?.isBuiltIn,
          isBuiltInOverride: Boolean(agent?.isBuiltIn || agent?.isBuiltInOverride),
        },
        Boolean(agent && !agent.isBuiltIn) || Boolean(agent?.isBuiltInOverride)
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expert configuration.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickAddSample = async () => {
    if (!sampleText.trim() || !sampleIntent.trim() || !sampleGuidance.trim()) {
      setError('Enter utterance, intent label, and reply guidance to add a training sample.');
      return;
    }
    setIsAddingSample(true);
    setError(null);
    try {
      await onAddTrainingExample({
        agentId: targetId,
        domain,
        text: sampleText.trim(),
        intentLabel: sampleIntent.trim(),
        urgencyOrLevel: sampleUrgency,
        guidance: sampleGuidance.trim(),
        language: sampleLang,
      });
      setSampleText('');
      setSampleIntent('');
      setSampleGuidance('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add training sample.');
    } finally {
      setIsAddingSample(false);
    }
  };

  const modalFieldClass =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25';
  const modalLabelClass = 'text-xs font-medium text-slate-700 dark:text-slate-300';
  const sampleFieldClass =
    'px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {isEditing ? `Customize ${agent?.name}` : 'Create Custom AI Expert'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tailor persona, voice, Indian language behavior, and custom ML training examples
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg px-4 py-2.5 text-xs text-red-800 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className={modalLabelClass}>Expert Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. NutritionGuide Agent"
                className={modalFieldClass}
              />
            </label>

            <label className="space-y-1.5">
              <span className={modalLabelClass}>Role / Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Pediatrician & Nutrition Specialist"
                className={modalFieldClass}
              />
            </label>

            <label className="space-y-1.5">
              <span className={modalLabelClass}>Expert Domain (ML Model)</span>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as ExpertDomain)}
                className={modalFieldClass}
              >
                <option value="healthcare">Healthcare System (Clinical Triage)</option>
                <option value="interview">Interview Expert System (Rubric Scoring)</option>
                <option value="custom">Custom Specialist (Unified ML)</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className={modalLabelClass}>Specialty Tags</span>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="e.g. Cardiology · Hindi & English"
                className={modalFieldClass}
              />
            </label>

            <label className="space-y-1.5">
              <span className={modalLabelClass}>Default Language</span>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value)}
                className={modalFieldClass}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className={modalLabelClass}>Live Voice Preset</span>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className={modalFieldClass}
              >
                {VOICE_PRESETS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className={modalLabelClass}>Communication Tone</span>
            <input
              type="text"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              placeholder="e.g. Warm, reassuring, concise"
              className={modalFieldClass}
            />
          </label>

          <label className="block space-y-1.5">
            <span className={modalLabelClass}>Card Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary shown on the expert directory card"
              className={modalFieldClass}
            />
          </label>

          <label className="block space-y-1.5">
            <span className={modalLabelClass}>
              Expert Protocol &amp; System Instructions
            </span>
            <textarea
              rows={4}
              value={systemInstruction}
              onChange={(e) => setSystemInstruction(e.target.value)}
              className={modalFieldClass}
            />
          </label>

          {/* Custom ML Training Samples Section */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Custom ML Training Examples ({agentExamples.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Teach the ML classifier domain-specific phrases (English, Hindi, or regional) and exact reply protocols.
              </p>
            </div>

            {agentExamples.length > 0 && (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {agentExamples.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-start justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {ex.intentLabel} · <span className="text-slate-500 dark:text-slate-400">{ex.urgencyOrLevel}</span> ·{' '}
                        <span className="text-slate-500 dark:text-slate-400">{ex.language}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">“{ex.text}”</p>
                      <p className="text-slate-500 dark:text-slate-400">Guidance: {ex.guidance}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTrainingExample(ex.id)}
                      className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={sampleIntent}
                  onChange={(e) => setSampleIntent(e.target.value)}
                  placeholder="Intent label (e.g. Thyroid Screening)"
                  className={sampleFieldClass}
                />
                <select
                  value={sampleUrgency}
                  onChange={(e) => setSampleUrgency(e.target.value)}
                  className={sampleFieldClass}
                >
                  <option value="Routine">Routine / Standard</option>
                  <option value="Priority">Priority / Probe Deeper</option>
                  <option value="Urgent">Urgent / Red Flag</option>
                  <option value="Strong Signal">Strong Signal</option>
                </select>
                <select
                  value={sampleLang}
                  onChange={(e) => setSampleLang(e.target.value)}
                  className={sampleFieldClass}
                >
                  {SUPPORTED_LANGUAGES.filter((l) => l !== 'Auto-Detect').map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                placeholder='Example user utterance (e.g. "Mera TSH badha hua hai aur thakan rehti hai")'
                className={`w-full ${sampleFieldClass}`}
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={sampleGuidance}
                  onChange={(e) => setSampleGuidance(e.target.value)}
                  placeholder="Expected expert protocol guidance for this utterance"
                  className={`flex-1 ${sampleFieldClass}`}
                />
                <button
                  type="button"
                  onClick={handleQuickAddSample}
                  disabled={isAddingSample}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Sample
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Expert Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
