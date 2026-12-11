import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  RefreshCw,
  Server,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { buildAiPromptForProvider } from '../db/aiPromptTemplates';
import { createStorageProvider } from '../db/providerFactory';
import { SETUP_GUIDES } from '../db/setupGuides';
import { getSqlTemplateForProvider } from '../db/sqlTemplates';
import {
  ConnectionStatus,
  DbProviderId,
  DbSettings,
  sanitizeErrorMessage,
} from '../db/types';

interface DatabaseSettingsModalProps {
  isOpen: boolean;
  settings: DbSettings;
  connectionStatus: ConnectionStatus;
  statusMessage: string;
  hasPendingSync: boolean;
  onSaveSettings: (next: DbSettings) => Promise<void>;
  onTestConnection: (candidate: DbSettings) => Promise<{ ok: boolean; message: string }>;
  onPushLocalToRemote: (candidate: DbSettings) => Promise<void>;
  onPullRemoteToLocal: (candidate: DbSettings) => Promise<void>;
  onClose: () => void;
}

type ModalTab = 'connection' | 'guide';
type GuideSubTab = 'instructions' | 'sql' | 'prompt';

const PROVIDER_META: {
  id: DbProviderId;
  label: string;
  subtitle: string;
}[] = [
  { id: 'local', label: 'Local / JSON', subtitle: 'Browser localStorage' },
  { id: 'supabase', label: 'Supabase', subtitle: 'PostgreSQL + Realtime' },
  { id: 'firebase', label: 'Firebase', subtitle: 'Firestore / RTDB' },
  { id: 'rest', label: 'Custom REST API', subtitle: 'Webhook / SQL proxy' },
];

export const DatabaseSettingsModal: React.FC<DatabaseSettingsModalProps> = ({
  isOpen,
  settings,
  connectionStatus,
  statusMessage,
  hasPendingSync,
  onSaveSettings,
  onTestConnection,
  onPushLocalToRemote,
  onPullRemoteToLocal,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('connection');
  const [guideSubTab, setGuideSubTab] = useState<GuideSubTab>('instructions');
  const [draft, setDraft] = useState<DbSettings>(settings);

  const [showSupabaseKey, setShowSupabaseKey] = useState(false);
  const [showFirebaseKey, setShowFirebaseKey] = useState(false);
  const [showRestToken, setShowRestToken] = useState(false);

  const [firebaseJsonOpen, setFirebaseJsonOpen] = useState(false);
  const [firebaseJsonInput, setFirebaseJsonInput] = useState('');
  const [firebaseJsonError, setFirebaseJsonError] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState<'push' | 'pull' | null>(null);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(settings);
      setTestFeedback(null);
      setFirebaseJsonOpen(false);
      setFirebaseJsonError(null);
      setShowSupabaseKey(false);
      setShowFirebaseKey(false);
      setShowRestToken(false);
    }
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedProvider = draft.activeProvider;
  const setupGuide = SETUP_GUIDES[selectedProvider];
  const sqlTemplate = getSqlTemplateForProvider(selectedProvider);
  const aiPrompt = buildAiPromptForProvider(selectedProvider);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setTestFeedback({ ok: false, message: 'Clipboard access blocked by browser.' });
    }
  };

  const handleParseFirebaseJson = () => {
    try {
      const cleaned = firebaseJsonInput
        .trim()
        .replace(/^const\s+\w+\s*=\s*/, '')
        .replace(/;$/, '');
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      setDraft((prev) => ({
        ...prev,
        firebase: {
          ...prev.firebase,
          apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : prev.firebase.apiKey,
          authDomain:
            typeof parsed.authDomain === 'string'
              ? parsed.authDomain
              : prev.firebase.authDomain,
          projectId:
            typeof parsed.projectId === 'string'
              ? parsed.projectId
              : prev.firebase.projectId,
          databaseURL:
            typeof parsed.databaseURL === 'string'
              ? parsed.databaseURL
              : prev.firebase.databaseURL,
          storageBucket:
            typeof parsed.storageBucket === 'string'
              ? parsed.storageBucket
              : prev.firebase.storageBucket,
          appId: typeof parsed.appId === 'string' ? parsed.appId : prev.firebase.appId,
        },
      }));
      setFirebaseJsonOpen(false);
      setFirebaseJsonInput('');
      setFirebaseJsonError(null);
      setTestFeedback({ ok: true, message: 'Firebase config fields populated.' });
    } catch {
      setFirebaseJsonError('Invalid JSON. Paste a valid JSON object from Firebase Console.');
    }
  };

  const handleRunTest = async () => {
    setTesting(true);
    setTestFeedback(null);
    try {
      const result = await onTestConnection(draft);
      setTestFeedback(result);
    } catch (err) {
      setTestFeedback({ ok: false, message: sanitizeErrorMessage(err) });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestFeedback(null);
    try {
      await onSaveSettings(draft);
    } finally {
      setSaving(false);
    }
  };

  const handlePush = async () => {
    setSyncing('push');
    setTestFeedback(null);
    try {
      await onPushLocalToRemote(draft);
      setTestFeedback({ ok: true, message: 'Local trackers & bindings pushed to remote database.' });
    } catch (err) {
      setTestFeedback({ ok: false, message: sanitizeErrorMessage(err, 'Failed to push local data.') });
    } finally {
      setSyncing(null);
    }
  };

  const handlePull = async () => {
    setSyncing('pull');
    setTestFeedback(null);
    try {
      await onPullRemoteToLocal(draft);
      setTestFeedback({ ok: true, message: 'Remote data pulled and synced locally.' });
    } catch (err) {
      setTestFeedback({ ok: false, message: sanitizeErrorMessage(err, 'Failed to pull remote data.') });
    } finally {
      setSyncing(null);
    }
  };

  const draftAdapter = createStorageProvider(draft);
  const draftConfigured = draftAdapter.isConfigured();

  const renderStatusBadge = () => {
    if (selectedProvider === 'local') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1f2328] dark:text-[#e6edf3]">
          <HardDrive className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
          Local JSON active
        </span>
      );
    }
    if (draft.activeProvider === settings.activeProvider) {
      if (connectionStatus === 'connected') {
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Connected{hasPendingSync ? ' (pending local changes)' : ''}
          </span>
        );
      }
      if (connectionStatus === 'connecting') {
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#656d76] dark:text-[#8b949e]">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            Connecting…
          </span>
        );
      }
      if (connectionStatus === 'error') {
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
            <AlertCircle className="w-3.5 h-3.5" />
            Disconnected ({statusMessage || 'Fallback to local cache'})
          </span>
        );
      }
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        <WifiOff className="w-3.5 h-3.5" />
        {draftConfigured ? 'Not yet connected — test or save' : 'Configuration required'}
      </span>
    );
  };

  const fullGuideText = [
    `${setupGuide.headline}`,
    setupGuide.summary,
    '',
    ...setupGuide.steps.map((s) => `${s.title}\n${s.detail}`),
  ].join('\n\n');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="db-settings-title"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] shadow-2xl text-[#1f2328] dark:text-[#e6edf3]"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#d0d7de] dark:border-[#30363d]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Database className="w-4 h-4 text-[#656d76] dark:text-[#8b949e] shrink-0" />
            <h2 id="db-settings-title" className="text-base sm:text-lg font-semibold tracking-tight truncate">
              Database & Storage Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close database settings"
            className="p-1.5 rounded-md text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Modal Tabs */}
        <div className="px-6 pt-3 border-b border-[#d0d7de] dark:border-[#30363d] flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('connection')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'connection'
                ? 'border-[#1f883d] dark:border-[#3fb950] text-[#1f2328] dark:text-[#e6edf3]'
                : 'border-transparent text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3]'
            }`}
          >
            Connection & Providers
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'guide'
                ? 'border-[#1f883d] dark:border-[#3fb950] text-[#1f2328] dark:text-[#e6edf3]'
                : 'border-transparent text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3]'
            }`}
          >
            Setup Guide, SQL & AI Prompt
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeTab === 'connection' ? (
            <form onSubmit={handleSave} className="space-y-5">
              {/* Provider Selector */}
              <div>
                <span className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-2">
                  Storage Provider
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {PROVIDER_META.map((p) => {
                    const isSelected = draft.activeProvider === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, activeProvider: p.id }));
                          setTestFeedback(null);
                        }}
                        className={`flex flex-col items-start p-3 rounded-lg border text-left transition-colors ${
                          isSelected
                            ? 'border-[#1f883d] dark:border-[#3fb950] bg-[#f6f8fa] dark:bg-[#0d1117]'
                            : 'border-[#d0d7de] dark:border-[#30363d] hover:bg-[#f6f8fa] dark:hover:bg-[#0d1117]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full gap-1 mb-1">
                          <span className="text-sm font-semibold">{p.label}</span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-[#1f883d] dark:text-[#3fb950] shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] text-[#656d76] dark:text-[#8b949e]">
                          {p.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Connection Status & Test Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117]">
                <div className="min-w-0">{renderStatusBadge()}</div>
                {selectedProvider !== 'local' && (
                  <button
                    type="button"
                    onClick={handleRunTest}
                    disabled={testing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium hover:bg-[#eaeef2] dark:hover:bg-[#21262d] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                    {testing ? 'Testing…' : 'Test Connection'}
                  </button>
                )}
              </div>

              {testFeedback && (
                <div
                  role="status"
                  className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                    testFeedback.ok
                      ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                  }`}
                >
                  {testFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{testFeedback.message}</span>
                </div>
              )}

              {/* Provider Specific Fields */}
              {selectedProvider === 'local' && (
                <div className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] p-4 text-sm text-[#656d76] dark:text-[#8b949e] leading-relaxed">
                  Local / JSON mode stores trackers, daily activity counts, and source bindings directly in browser <code className="font-mono text-xs text-[#1f2328] dark:text-[#e6edf3]">localStorage</code>. External sync is disabled, and all JSON Export / Import tools remain active.
                </div>
              )}

              {selectedProvider === 'supabase' && (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="sb-url"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                    >
                      Supabase Project URL
                    </label>
                    <input
                      id="sb-url"
                      type="url"
                      value={draft.supabase.url}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          supabase: { ...prev.supabase, url: e.target.value },
                        }))
                      }
                      placeholder="https://your-project-ref.supabase.co"
                      className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono text-[#1f2328] dark:text-[#e6edf3] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sb-key"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                    >
                      Anon / Public Key <span className="font-normal">(stored locally, masked)</span>
                    </label>
                    <div className="relative">
                      <input
                        id="sb-key"
                        type={showSupabaseKey ? 'text' : 'password'}
                        autoComplete="off"
                        value={draft.supabase.anonKey}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            supabase: { ...prev.supabase, anonKey: e.target.value },
                          }))
                        }
                        placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] pl-3 pr-10 py-2 text-sm font-mono text-[#1f2328] dark:text-[#e6edf3] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSupabaseKey((v) => !v)}
                        aria-label={showSupabaseKey ? 'Hide anon key' : 'Show anon key'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3]"
                      >
                        {showSupabaseKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-3 p-3 rounded-lg border border-[#d0d7de] dark:border-[#30363d] cursor-pointer hover:bg-[#f6f8fa] dark:hover:bg-[#0d1117]/60">
                    <input
                      type="checkbox"
                      checked={draft.supabase.realtime}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          supabase: { ...prev.supabase, realtime: e.target.checked },
                        }))
                      }
                      className="mt-0.5 rounded border-[#d0d7de] dark:border-[#30363d] text-[#1f883d] focus:ring-emerald-500"
                    />
                    <div>
                      <div className="text-sm font-medium">Enable Supabase Realtime Sync</div>
                      <div className="text-xs text-[#656d76] dark:text-[#8b949e]">
                        Subscribe to live PostgreSQL table changes so updates appear immediately across tabs and devices.
                      </div>
                    </div>
                  </label>
                </div>
              )}

              {selectedProvider === 'firebase' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-1 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117]">
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            firebase: { ...prev.firebase, engine: 'firestore' },
                          }))
                        }
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                          draft.firebase.engine === 'firestore'
                            ? 'bg-white dark:bg-[#161b22] text-[#1f2328] dark:text-[#e6edf3] shadow-xs'
                            : 'text-[#656d76] dark:text-[#8b949e]'
                        }`}
                      >
                        Cloud Firestore
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            firebase: { ...prev.firebase, engine: 'rtdb' },
                          }))
                        }
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                          draft.firebase.engine === 'rtdb'
                            ? 'bg-white dark:bg-[#161b22] text-[#1f2328] dark:text-[#e6edf3] shadow-xs'
                            : 'text-[#656d76] dark:text-[#8b949e]'
                        }`}
                      >
                        Realtime Database
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFirebaseJsonOpen((v) => !v)}
                      className="text-xs font-medium text-[#0969da] dark:text-[#58a6ff] hover:underline"
                    >
                      {firebaseJsonOpen ? 'Hide JSON Paste' : 'Paste firebaseConfig JSON'}
                    </button>
                  </div>

                  {firebaseJsonOpen && (
                    <div className="p-3 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] space-y-2">
                      <textarea
                        rows={4}
                        value={firebaseJsonInput}
                        onChange={(e) => {
                          setFirebaseJsonInput(e.target.value);
                          setFirebaseJsonError(null);
                        }}
                        placeholder='{"apiKey": "...", "projectId": "...", "databaseURL": "..."}'
                        className="w-full rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] p-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                      {firebaseJsonError && (
                        <p className="text-xs text-red-600 dark:text-red-400">{firebaseJsonError}</p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleParseFirebaseJson}
                          className="px-3 py-1.5 rounded-md bg-[#1f883d] dark:bg-[#238636] text-white text-xs font-medium hover:bg-[#1a7f37] dark:hover:bg-[#2ea043]"
                        >
                          Apply JSON
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="fb-apikey"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        Web API Key
                      </label>
                      <div className="relative">
                        <input
                          id="fb-apikey"
                          type={showFirebaseKey ? 'text' : 'password'}
                          autoComplete="off"
                          value={draft.firebase.apiKey}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              firebase: { ...prev.firebase, apiKey: e.target.value },
                            }))
                          }
                          placeholder="AIzaSy..."
                          className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] pl-3 pr-10 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                        <button
                          type="button"
                          onClick={() => setShowFirebaseKey((v) => !v)}
                          aria-label={showFirebaseKey ? 'Hide API key' : 'Show API key'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#656d76] dark:text-[#8b949e]"
                        >
                          {showFirebaseKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="fb-projectid"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        Project ID
                      </label>
                      <input
                        id="fb-projectid"
                        type="text"
                        value={draft.firebase.projectId}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            firebase: { ...prev.firebase, projectId: e.target.value },
                          }))
                        }
                        placeholder="my-daygrid-app"
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="fb-authdomain"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        Auth Domain <span className="font-normal">(optional)</span>
                      </label>
                      <input
                        id="fb-authdomain"
                        type="text"
                        value={draft.firebase.authDomain}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            firebase: { ...prev.firebase, authDomain: e.target.value },
                          }))
                        }
                        placeholder="my-daygrid-app.firebaseapp.com"
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="fb-prefix"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        Collection / Path Prefix
                      </label>
                      <input
                        id="fb-prefix"
                        type="text"
                        value={draft.firebase.collectionPrefix}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            firebase: { ...prev.firebase, collectionPrefix: e.target.value },
                          }))
                        }
                        placeholder="daygrid"
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                  </div>

                  {draft.firebase.engine === 'rtdb' && (
                    <div>
                      <label
                        htmlFor="fb-dburl"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        Realtime Database URL
                      </label>
                      <input
                        id="fb-dburl"
                        type="url"
                        value={draft.firebase.databaseURL}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            firebase: { ...prev.firebase, databaseURL: e.target.value },
                          }))
                        }
                        placeholder="https://my-daygrid-app-default-rtdb.firebaseio.com"
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                  )}

                  <label className="flex items-start gap-3 p-3 rounded-lg border border-[#d0d7de] dark:border-[#30363d] cursor-pointer hover:bg-[#f6f8fa] dark:hover:bg-[#0d1117]/60">
                    <input
                      type="checkbox"
                      checked={draft.firebase.realtime}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          firebase: { ...prev.firebase, realtime: e.target.checked },
                        }))
                      }
                      className="mt-0.5 rounded border-[#d0d7de] dark:border-[#30363d] text-[#1f883d] focus:ring-emerald-500"
                    />
                    <div>
                      <div className="text-sm font-medium">Enable Firebase Realtime Listener</div>
                      <div className="text-xs text-[#656d76] dark:text-[#8b949e]">
                        Attach live Firestore onSnapshot or RTDB onValue listeners to sync updates instantly.
                      </div>
                    </div>
                  </label>
                </div>
              )}

              {selectedProvider === 'rest' && (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="rest-url"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                    >
                      API Base URL
                    </label>
                    <input
                      id="rest-url"
                      type="url"
                      value={draft.rest.baseUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          rest: { ...prev.rest, baseUrl: e.target.value },
                        }))
                      }
                      placeholder="https://api.example.com/daygrid"
                      className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="rest-scheme"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        Auth Header
                      </label>
                      <select
                        id="rest-scheme"
                        value={draft.rest.authScheme}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            rest: {
                              ...prev.rest,
                              authScheme: e.target.value as 'Bearer' | 'X-API-Key' | 'None',
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      >
                        <option value="Bearer">Authorization: Bearer</option>
                        <option value="X-API-Key">X-API-Key</option>
                        <option value="None">None</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="rest-token"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
                      >
                        API Key / Bearer Token <span className="font-normal">(optional, masked)</span>
                      </label>
                      <div className="relative">
                        <input
                          id="rest-token"
                          type={showRestToken ? 'text' : 'password'}
                          autoComplete="off"
                          disabled={draft.rest.authScheme === 'None'}
                          value={draft.rest.authToken}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              rest: { ...prev.rest, authToken: e.target.value },
                            }))
                          }
                          placeholder={
                            draft.rest.authScheme === 'None' ? 'Authentication disabled' : 'Enter token'
                          }
                          className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] pl-3 pr-10 py-2 text-sm font-mono disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRestToken((v) => !v)}
                          aria-label={showRestToken ? 'Hide token' : 'Show token'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#656d76] dark:text-[#8b949e]"
                        >
                          {showRestToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-[#d0d7de] dark:border-[#30363d]">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.rest.enablePolling}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            rest: { ...prev.rest, enablePolling: e.target.checked },
                          }))
                        }
                        className="rounded border-[#d0d7de] dark:border-[#30363d] text-[#1f883d]"
                      />
                      <span className="text-sm font-medium">Background Polling Sync</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#656d76] dark:text-[#8b949e]">Every</span>
                      <input
                        type="number"
                        min={5}
                        max={3600}
                        disabled={!draft.rest.enablePolling}
                        value={draft.rest.pollingIntervalSec}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            rest: {
                              ...prev.rest,
                              pollingIntervalSec: Math.max(5, Number(e.target.value) || 30),
                            },
                          }))
                        }
                        className="w-20 rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-50"
                      />
                      <span className="text-xs text-[#656d76] dark:text-[#8b949e]">sec</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Migration & Sync Tools for External Providers */}
              {selectedProvider !== 'local' && draftConfigured && (
                <div className="pt-2 border-t border-[#d0d7de] dark:border-[#30363d]">
                  <div className="text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-2">
                    Manual Sync & Migration (Local Cache ↔ Remote Database)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePush}
                      disabled={syncing !== null}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] text-xs font-medium hover:bg-[#eaeef2] dark:hover:bg-[#21262d] disabled:opacity-50 transition-colors"
                    >
                      <ArrowUpFromLine className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
                      {syncing === 'push' ? 'Pushing…' : 'Push Local Data to Remote'}
                    </button>
                    <button
                      type="button"
                      onClick={handlePull}
                      disabled={syncing !== null}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] text-xs font-medium hover:bg-[#eaeef2] dark:hover:bg-[#21262d] disabled:opacity-50 transition-colors"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
                      {syncing === 'pull' ? 'Pulling…' : 'Pull Remote Data Locally'}
                    </button>
                  </div>
                </div>
              )}

              {/* Save Footer */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#d0d7de] dark:border-[#30363d]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-[#656d76] dark:text-[#8b949e] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-[#1f883d] dark:bg-[#238636] text-white hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] disabled:opacity-50 transition-colors"
                >
                  {saving ? 'Saving…' : 'Save & Apply'}
                </button>
              </div>
            </form>
          ) : (
            /* Setup Guide, SQL & AI Prompt Tab */
            <div className="space-y-4">
              {/* Sub-navigation + Provider context */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117]">
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('instructions')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      guideSubTab === 'instructions'
                        ? 'bg-white dark:bg-[#161b22] text-[#1f2328] dark:text-[#e6edf3] shadow-xs'
                        : 'text-[#656d76] dark:text-[#8b949e]'
                    }`}
                  >
                    1. Setup Guide
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('sql')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      guideSubTab === 'sql'
                        ? 'bg-white dark:bg-[#161b22] text-[#1f2328] dark:text-[#e6edf3] shadow-xs'
                        : 'text-[#656d76] dark:text-[#8b949e]'
                    }`}
                  >
                    2. SQL Schema
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('prompt')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      guideSubTab === 'prompt'
                        ? 'bg-white dark:bg-[#161b22] text-[#1f2328] dark:text-[#e6edf3] shadow-xs'
                        : 'text-[#656d76] dark:text-[#8b949e]'
                    }`}
                  >
                    3. AI Prompt
                  </button>
                </div>

                {/* Quick provider switcher inside guide */}
                <div className="flex items-center gap-2 text-xs">
                  <Server className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
                  <span className="text-[#656d76] dark:text-[#8b949e]">Target:</span>
                  <select
                    aria-label="Guide target provider"
                    value={selectedProvider}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        activeProvider: e.target.value as DbProviderId,
                      }))
                    }
                    className="rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-2.5 py-1 text-xs font-medium"
                  >
                    {PROVIDER_META.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {guideSubTab === 'instructions' && (
                <div className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] p-4 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold">{setupGuide.headline}</h3>
                      <p className="text-xs text-[#656d76] dark:text-[#8b949e] mt-1 leading-relaxed">
                        {setupGuide.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('guide', fullGuideText)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium hover:bg-[#eaeef2] dark:hover:bg-[#21262d] whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'guide' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Guide
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-3 pt-1">
                    {setupGuide.steps.map((step, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-md border border-[#d0d7de] dark:border-[#21262d] bg-white dark:bg-[#161b22]"
                      >
                        <div className="text-xs font-semibold mb-1">{step.title}</div>
                        <p className="text-xs text-[#656d76] dark:text-[#8b949e] leading-relaxed">
                          {step.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {guideSubTab === 'sql' && (
                <div className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22]">
                    <div>
                      <span className="text-xs font-semibold">{sqlTemplate.title}</span>
                      <span className="text-[11px] text-[#656d76] dark:text-[#8b949e] ml-2">
                        · {sqlTemplate.languageLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('sql', sqlTemplate.code)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] text-xs font-medium hover:bg-[#eaeef2] dark:hover:bg-[#21262d] whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'sql' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Copied SQL
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy SQL
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-[11.5px] leading-relaxed font-mono overflow-x-auto max-h-[380px] text-[#1f2328] dark:text-[#e6edf3]">
                    <code>{sqlTemplate.code}</code>
                  </pre>
                </div>
              )}

              {guideSubTab === 'prompt' && (
                <div className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22]">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
                      <span className="text-xs font-semibold">
                        Ready-to-Use AI Integration Prompt
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('prompt', aiPrompt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] text-xs font-medium hover:bg-[#eaeef2] dark:hover:bg-[#21262d] whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'prompt' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Copied Prompt
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Prompt
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 text-xs leading-relaxed font-mono whitespace-pre-wrap overflow-y-auto max-h-[380px] text-[#1f2328] dark:text-[#e6edf3]">
                    {aiPrompt}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
