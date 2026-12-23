import React, { useEffect, useState } from 'react';
import { RefreshCw, Search, Plus, Trash2, CheckCircle2, Loader2, Code2, Copy, Check, Download, Terminal, Database } from 'lucide-react';
import {
  ML_DATASET_INFO,
  SUPPORTED_LANGUAGES,
  type DomainTrainingReport,
  type ExpertDomain,
  type MLClassification,
  type MLDatasetDomain,
  type TrainingExample,
} from '../types';

interface DatasetRow {
  id: string;
  text: string;
  intentLabel: string;
  urgencyOrLevel: string;
  language: string;
  guidance: string;
  domain: string;
  source: string;
}

interface DatasetManifestItem {
  domain: string;
  label: string;
  filename: string;
  experts?: string;
  rowCount: number;
  intentCount: number;
}

const getFirestoreDomain = (mlDomain: MLDatasetDomain): ExpertDomain =>
  mlDomain === 'healthcare' || mlDomain === 'fitness' ? 'healthcare' : 'interview';

interface MLStudioViewProps {
  customExamples: TrainingExample[];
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

export const MLStudioView: React.FC<MLStudioViewProps> = ({
  customExamples,
  onAddTrainingExample,
  onDeleteTrainingExample,
}) => {
  const [selectedDomain, setSelectedDomain] = useState<MLDatasetDomain>('healthcare');
  const [reports, setReports] = useState<DomainTrainingReport[]>([]);
  const [datasetSamples, setDatasetSamples] = useState<DatasetRow[]>([]);
  const [datasetManifest, setDatasetManifest] = useState<DatasetManifestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  const [retrainNotice, setRetrainNotice] = useState<string | null>(null);

  // Live inference probe
  const [probeText, setProbeText] = useState(ML_DATASET_INFO[0].sampleProbe);
  const [probeResult, setProbeResult] = useState<MLClassification | null>(null);
  const [probing, setProbing] = useState(false);

  // Add training row form
  const [newText, setNewText] = useState('');
  const [newIntent, setNewIntent] = useState('');
  const [newUrgency, setNewUrgency] = useState('Priority');
  const [newLang, setNewLang] = useState('Hinglish');
  const [newGuidance, setNewGuidance] = useState('');
  const [addingRow, setAddingRow] = useState(false);

  // Python ML source code viewer (for college submission & live demo)
  const [mlSource, setMlSource] = useState<{
    filename: string;
    runtime: string;
    algorithm: string;
    lineCount: number;
    datasets?: DatasetManifestItem[];
    code: string;
  } | null>(null);
  const [sourceLoading, setSourceLoading] = useState(true);
  const [codeTab, setCodeTab] = useState<'source' | 'formulas' | 'cli'>('source');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/ml/source')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.code) {
          setMlSource(data);
        }
      })
      .catch(() => {
        // Ignore source fetch error
      })
      .finally(() => {
        if (active) setSourceLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopyPythonCode = async () => {
    if (!mlSource?.code) return;
    try {
      await navigator.clipboard.writeText(mlSource.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadPythonFile = () => {
    if (!mlSource?.code) return;
    const blob = new Blob([mlSource.code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ml_engine.py';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const fetchMlStatus = async (domain: MLDatasetDomain) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/ml/status?domain=${domain}`);
      const data = await res.json();
      if (res.ok) {
        setReports(data.reports || []);
        setDatasetSamples(data.samples || []);
        if (Array.isArray(data.datasets) && data.datasets.length > 0) {
          setDatasetManifest(data.datasets);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMlStatus(selectedDomain);
  }, [selectedDomain]);

  const handleRetrain = async () => {
    setRetraining(true);
    setRetrainNotice(null);
    try {
      const res = await fetch('/api/ml/retrain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customExamples }),
      });
      const data = await res.json();
      if (res.ok) {
        setReports(data.reports || []);
        setRetrainNotice(
          `Retrained all 5 TF-IDF + Multinomial Naive Bayes models (Healthcare, Fitness, Interview, DSA, Coding) + ${customExamples.length} custom samples.`
        );
        await fetchMlStatus(selectedDomain);
      }
    } finally {
      setRetraining(false);
    }
  };

  const handleProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probeText.trim()) return;
    setProbing(true);
    try {
      const res = await fetch('/api/ml/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: probeText.trim(),
          domain: selectedDomain,
          customExamples,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setProbeResult(data);
      }
    } finally {
      setProbing(false);
    }
  };

  const activeDatasetInfo =
    ML_DATASET_INFO.find((info) => info.domain === selectedDomain) || ML_DATASET_INFO[0];

  const handleSelectDomain = (domain: MLDatasetDomain) => {
    const info = ML_DATASET_INFO.find((item) => item.domain === domain);
    setSelectedDomain(domain);
    if (info) {
      setProbeText(info.sampleProbe);
    }
    setProbeResult(null);
  };

  const handleAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim() || !newIntent.trim() || !newGuidance.trim()) return;
    setAddingRow(true);
    try {
      await onAddTrainingExample({
        agentId: activeDatasetInfo.defaultAgentId,
        domain: getFirestoreDomain(selectedDomain),
        text: newText.trim(),
        intentLabel: newIntent.trim(),
        urgencyOrLevel: newUrgency,
        guidance: newGuidance.trim(),
        language: newLang,
      });
      setNewText('');
      setNewIntent('');
      setNewGuidance('');
      await handleRetrain();
    } finally {
      setAddingRow(false);
    }
  };

  const activeReport = reports.find((r) => r.domain === selectedDomain);
  const domainCustomExamples = customExamples.filter((c) => {
    if (c.agentId === activeDatasetInfo.defaultAgentId) return true;
    if (selectedDomain === 'healthcare') {
      return c.domain === 'healthcare' && c.agentId !== 'fitness_rohan';
    }
    if (selectedDomain === 'interview') {
      return c.domain === 'interview' && c.agentId !== 'dsa_kavita' && c.agentId !== 'coding_arjun';
    }
    return false;
  });

  const manifestRows = ML_DATASET_INFO.map((info) => {
    const fromStatus = datasetManifest.find((d) => d.domain === info.domain);
    const fromSource = mlSource?.datasets?.find((d) => d.domain === info.domain);
    const fromReport = reports.find((r) => r.domain === info.domain);
    return {
      ...info,
      rowCount: fromStatus?.rowCount ?? fromSource?.rowCount ?? fromReport?.totalSamples ?? 0,
      intentCount: fromStatus?.intentCount ?? fromSource?.intentCount ?? fromReport?.classCount ?? 0,
    };
  });

  const studioInputClass =
    'px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">ML Dataset &amp; Model Training Lab</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Python 3.11 ML Engine (server/ml/ml_engine.py) — Multinomial Naive Bayes + TF-IDF cosine retrieval trained on 5 CSV datasets (Healthcare, Fitness, Interview, DSA, Coding).
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <a
            href="#python-ml-code"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Code2 className="w-3.5 h-3.5" />
            Python ML Code
          </a>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-lg overflow-x-auto max-w-full">
            {ML_DATASET_INFO.map((info) => (
              <button
                key={info.domain}
                type="button"
                onClick={() => handleSelectDomain(info.domain)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDomain === info.domain
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {info.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRetrain}
            disabled={retraining}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            Retrain Model
          </button>
        </div>
      </div>

      {retrainNotice && (
        <div className="bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/80 rounded-lg px-4 py-2.5 text-xs text-teal-900 dark:text-teal-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-teal-700 dark:text-teal-400" />
          <span>{retrainNotice}</span>
        </div>
      )}

      {/* Evaluation Metrics Row */}
      {activeReport && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Dataset Samples</span>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeReport.totalSamples}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {activeReport.trainSamples} train · {activeReport.validationSamples} val
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Validation Accuracy</span>
            <div className="text-2xl font-semibold text-teal-700 dark:text-teal-400 font-mono tabular-nums">
              {(activeReport.validationAccuracy * 100).toFixed(1)}%
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Stratified 20% holdout</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Macro F1 Score</span>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeReport.macroF1.toFixed(3)}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Across {activeReport.classCount} classes</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Train Accuracy</span>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {(activeReport.trainAccuracy * 100).toFixed(1)}%
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Laplace alpha = 0.35</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Multilingual Vocab</span>
            <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeReport.vocabularySize}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Unigrams + bigrams</p>
          </div>
        </div>
      )}

      {/* Live Inference Test + Add Training Sample */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Test Live Classifier Inference</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter any Hindi, English, Hinglish, or regional sentence to verify ML prediction and protocol routing.
            </p>
          </div>

          <form onSubmit={handleProbe} className="space-y-3">
            <textarea
              rows={3}
              value={probeText}
              onChange={(e) => setProbeText(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25"
            />
            <button
              type="submit"
              disabled={probing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60"
            >
              {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              Run ML Classification
            </button>
          </form>

          {probeResult && (
            <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{probeResult.predictedIntent}</span>
                <span className="font-mono tabular-nums font-medium text-teal-700 dark:text-teal-400">
                  {(probeResult.confidence * 100).toFixed(1)}% confidence
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Signal: <span className="font-medium text-slate-800 dark:text-slate-200">{probeResult.urgencyOrLevel}</span> · Script:{' '}
                <span className="font-medium text-slate-800 dark:text-slate-200">{probeResult.detectedScript}</span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{probeResult.guidance}</p>
            </div>
          )}
        </div>

        {/* Add Custom Dataset Row */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Add Labeled Dataset Sample</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Append new training examples to your profile and immediately retrain the classifier.
            </p>
          </div>

          <form onSubmit={handleAddRow} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newIntent}
                onChange={(e) => setNewIntent(e.target.value)}
                placeholder="Intent / Category"
                className={studioInputClass}
              />
              <select
                value={newUrgency}
                onChange={(e) => setNewUrgency(e.target.value)}
                className={studioInputClass}
              >
                <option value="Routine">Routine</option>
                <option value="Priority">Priority</option>
                <option value="Urgent">Urgent</option>
                <option value="Core Question">Core Question</option>
                <option value="Strong Signal">Strong Signal</option>
                <option value="Probe Deeper">Probe Deeper</option>
              </select>
              <select
                value={newLang}
                onChange={(e) => setNewLang(e.target.value)}
                className={studioInputClass}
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
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Training utterance (English, Hindi, Hinglish, Tamil, etc.)"
              className={`w-full ${studioInputClass}`}
            />
            <input
              type="text"
              value={newGuidance}
              onChange={(e) => setNewGuidance(e.target.value)}
              placeholder="Recommended specialist protocol / follow-up guidance"
              className={`w-full ${studioInputClass}`}
            />
            <button
              type="submit"
              disabled={addingRow || !newText.trim() || !newIntent.trim() || !newGuidance.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50"
            >
              {addingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Save &amp; Retrain Model
            </button>
          </form>
        </div>
      </div>

      {/* Per-Class Evaluation Table */}
      {activeReport && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Per-Class Validation Metrics &amp; Top Features</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Last trained: {new Date(activeReport.trainedAt).toLocaleTimeString()}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">Intent Class</th>
                  <th className="py-2.5 px-4">Default Signal</th>
                  <th className="py-2.5 px-4 text-right">Samples</th>
                  <th className="py-2.5 px-4 text-right">Precision</th>
                  <th className="py-2.5 px-4 text-right">Recall</th>
                  <th className="py-2.5 px-4 text-right">F1</th>
                  <th className="py-2.5 px-4">Top Weighted Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {activeReport.perClass.map((cls) => (
                  <tr key={cls.label} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">{cls.label}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{cls.defaultUrgency}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {cls.support}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {cls.precision.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {cls.recall.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-teal-700 dark:text-teal-400">
                      {cls.f1.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {cls.topTerms.join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User Custom Samples + Base Dataset Preview */}
      {domainCustomExamples.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Your Custom Training Samples ({domainCustomExamples.length})</h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {domainCustomExamples.map((ex) => (
              <div key={ex.id} className="px-5 py-3 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {ex.intentLabel} · <span className="text-slate-500 dark:text-slate-400">{ex.urgencyOrLevel}</span> ·{' '}
                    <span className="text-slate-500 dark:text-slate-400">{ex.language}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{ex.text}</p>
                  <p className="text-slate-500 dark:text-slate-400">Guidance: {ex.guidance}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTrainingExample(ex.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {activeDatasetInfo.label} CSV Dataset Records ({loading ? '...' : datasetSamples.length})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Experts: {activeDatasetInfo.experts} · {activeDatasetInfo.description}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {activeDatasetInfo.filename}
          </span>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {datasetSamples.slice(0, 60).map((row) => (
            <div key={row.id} className="px-5 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {row.intentLabel} · {row.urgencyOrLevel}
                </span>
                <span>{row.language}</span>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{row.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Dedicated Python ML Source Code & Algorithm Section */}
      <section
        id="python-ml-code"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden scroll-mt-6"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Code2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Python ML Model Source Code &amp; Algorithm
              </h3>
              {mlSource && (
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  · {mlSource.filename} · {mlSource.lineCount} lines
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mlSource?.algorithm || 'TF-IDF Vectorization + Multinomial Naive Bayes (Laplace alpha=0.35) + Cosine Similarity Retrieval'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              {(
                [
                  { id: 'source', label: 'ml_engine.py' },
                  { id: 'formulas', label: 'Algorithm Math' },
                  { id: 'cli', label: 'Run Commands' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCodeTab(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    codeTab === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {codeTab === 'source' && mlSource && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyPythonCode()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPythonFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .py
                </button>
              </>
            )}
          </div>
        </div>

        {/* Trained CSV Datasets Overview (All 5 Domain Files) */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Trained CSV Datasets ({manifestRows.length} Files · {manifestRows.reduce((sum, d) => sum + d.rowCount, 0)} Rows)
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any dataset to inspect its rows &amp; metrics above
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {manifestRows.map((ds) => {
              const isSelected = selectedDomain === ds.domain;
              return (
                <button
                  key={ds.domain}
                  type="button"
                  onClick={() => handleSelectDomain(ds.domain)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                    isSelected
                      ? 'border-teal-600/60 bg-teal-50/60 dark:bg-teal-950/40 dark:border-teal-500/60'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{ds.label}</span>
                    <span className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-teal-400">
                      {ds.rowCount} rows
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate" title={ds.filename}>
                    {ds.filename.replace('server/datasets/', '')}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {ds.intentCount} intents · {ds.experts}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pipeline Overview Strip */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <div className="font-mono text-teal-700 dark:text-teal-400 font-semibold">01. Detect Script</div>
            <div className="text-slate-500 dark:text-slate-400">14 Indian scripts</div>
          </div>
          <div>
            <div className="font-mono text-teal-700 dark:text-teal-400 font-semibold">02. Tokenize</div>
            <div className="text-slate-500 dark:text-slate-400">Words, bigrams, 4-grams</div>
          </div>
          <div>
            <div className="font-mono text-teal-700 dark:text-teal-400 font-semibold">03. TF-IDF</div>
            <div className="text-slate-500 dark:text-slate-400">Sublinear + IDF weights</div>
          </div>
          <div>
            <div className="font-mono text-teal-700 dark:text-teal-400 font-semibold">04. Naive Bayes</div>
            <div className="text-slate-500 dark:text-slate-400">MultinomialNB (α=0.35)</div>
          </div>
          <div>
            <div className="font-mono text-teal-700 dark:text-teal-400 font-semibold">05. Retrieval</div>
            <div className="text-slate-500 dark:text-slate-400">Cosine similarity top-K</div>
          </div>
          <div>
            <div className="font-mono text-teal-700 dark:text-teal-400 font-semibold">06. Validate</div>
            <div className="text-slate-500 dark:text-slate-400">80/20 split &amp; pickle</div>
          </div>
        </div>

        {codeTab === 'source' && (
          <div className="bg-slate-950 text-slate-100 max-h-[520px] overflow-auto">
            {sourceLoading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-teal-400" />
                <span>Loading Python ML source code...</span>
              </div>
            ) : mlSource ? (
              <pre className="p-4 text-[11.5px] leading-relaxed font-mono whitespace-pre overflow-x-auto">
                <code>
                  {mlSource.code.split('\n').map((line, i) => (
                    <div key={i} className="flex">
                      <span className="select-none w-10 pr-3 text-right text-slate-500 shrink-0 tabular-nums">
                        {i + 1}
                      </span>
                      <span className="text-slate-100">{line || ' '}</span>
                    </div>
                  ))}
                </code>
              </pre>
            ) : (
              <div className="p-6 text-xs text-slate-400">
                Unable to load server/ml/ml_engine.py from the server.
              </div>
            )}
          </div>
        )}

        {codeTab === 'formulas' && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="font-semibold text-slate-900 dark:text-slate-100">1. Inverse Document Frequency (IDF)</div>
              <code className="block font-mono text-teal-700 dark:text-teal-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                IDF(t) = ln((N + 1) / (df(t) + 1)) + 1
              </code>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Downweights common words across documents while boosting domain-specific clinical and technical terms.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="font-semibold text-slate-900 dark:text-slate-100">2. Multinomial Naive Bayes (Laplace Smoothing)</div>
              <code className="block font-mono text-teal-700 dark:text-teal-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                log P(t | c) = ln((count(t,c) + α) / (Σcount(·,c) + α·|V|))
              </code>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Implemented in Python with α = 0.35 so unseen words never cause zero-probability collapse during prediction.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="font-semibold text-slate-900 dark:text-slate-100">3. Posterior Prediction &amp; Softmax Calibration</div>
              <code className="block font-mono text-teal-700 dark:text-teal-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                score(c) = log P(c) + Σ log P(t | c),  P(c|x) = softmax(score)
              </code>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Selects the highest-probability intent and produces calibrated alternative probabilities for UI inspection.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="font-semibold text-slate-900 dark:text-slate-100">4. Cosine Similarity Retrieval &amp; Macro F1</div>
              <code className="block font-mono text-teal-700 dark:text-teal-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                sim(q, d) = (q · d) / (‖q‖ · ‖d‖),  F1 = 2PR / (P + R)
              </code>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Retrieves the closest CSV training examples to explain each prediction alongside precision, recall, and Macro F1.
              </p>
            </div>
          </div>
        )}

        {codeTab === 'cli' && (
          <div className="p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Terminal className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Run the Python ML model directly from your terminal during your college demo:</span>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 font-mono text-[12px] leading-relaxed overflow-x-auto">
{`# 1. Train all 5 domain models & print 80/20 evaluation metrics
python3 server/ml/ml_engine.py train

# 2. Check status & dataset manifest for any of the 5 models
python3 server/ml/ml_engine.py status --domain healthcare
python3 server/ml/ml_engine.py status --domain fitness
python3 server/ml/ml_engine.py status --domain interview
python3 server/ml/ml_engine.py status --domain dsa
python3 server/ml/ml_engine.py status --domain coding

# 3. Classify sample queries across all 5 datasets
python3 server/ml/ml_engine.py classify --domain healthcare --text "Mujhe bukhar aur sir dard hai"
python3 server/ml/ml_engine.py classify --domain fitness --text "I want to lose belly fat at home with no equipment"
python3 server/ml/ml_engine.py classify --domain interview --text "We used Redis caching and Kafka queues"
python3 server/ml/ml_engine.py classify --domain dsa --text "When should I use BFS vs Dijkstra for shortest path?"
python3 server/ml/ml_engine.py classify --domain coding --text "Java mein abstract class aur interface kab use karein?"`}
            </pre>
            <p className="text-slate-500 dark:text-slate-400">
              No extra pip install required — uses Python 3.11 standard library and saves trained weights to{' '}
              <code className="font-mono">server/ml/trained_models.pkl</code>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
