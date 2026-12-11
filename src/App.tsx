import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Link2,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
  WifiOff,
} from 'lucide-react';
import { COLOR_THEMES } from './constants/themes';
import { BindingsModal } from './components/BindingsModal';
import { DatabaseSettingsModal } from './components/DatabaseSettingsModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { HeatmapCard } from './components/HeatmapCard';
import { LogActivityModal } from './components/LogActivityModal';
import { TrackerModal } from './components/TrackerModal';
import { createStorageProvider } from './db/providerFactory';
import {
  getPendingSyncFlag,
  isValidBinding,
  loadDbSettings,
  loadLocalBindings,
  loadLocalTrackers,
  saveDbSettings,
  saveLocalBindings,
  saveLocalSnapshot,
  saveLocalTrackers,
  setPendingSyncFlag,
} from './db/settingsStorage';
import {
  ConnectionStatus,
  DbProviderId,
  DbSettings,
  sanitizeErrorMessage,
} from './db/types';
import {
  ActivityBinding,
  AggregationMode,
  AppExportPayload,
  ColorThemeId,
  ThemeMode,
  Tracker,
  ViewRange,
} from './types';
import {
  generateHeatmapGrid,
  getAvailableYears,
  getTodayKey,
} from './utils/dateGrid';
import { createSampleTrackers } from './utils/sampleData';

const THEME_STORAGE_KEY = 'daygrid_theme';

interface NoticeState {
  type: 'success' | 'error';
  message: string;
}

const PROVIDER_SHORT_LABELS: Record<DbProviderId, string> = {
  local: 'Local JSON',
  supabase: 'Supabase',
  firebase: 'Firebase',
  rest: 'REST API',
};

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Default to dark mode
  }
  return 'dark';
}

function sanitizeEntries(rawEntries: Record<string, unknown>): Record<string, number> {
  const clean: Record<string, number> = {};
  for (const [key, val] of Object.entries(rawEntries)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        clean[key] = num;
      }
    }
  }
  return clean;
}

export default function App() {
  const [trackers, setTrackers] = useState<Tracker[]>(loadLocalTrackers);
  const [bindings, setBindings] = useState<ActivityBinding[]>(loadLocalBindings);
  const [themeMode, setThemeMode] = useState<ThemeMode>(loadInitialTheme);
  const [viewRange, setViewRange] = useState<ViewRange>('rolling');

  const [dbSettings, setDbSettings] = useState<DbSettings>(loadDbSettings);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() =>
    loadDbSettings().activeProvider === 'local' ? 'local' : 'disconnected'
  );
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [hasPendingSync, setHasPendingSync] = useState<boolean>(getPendingSyncFlag);

  const [trackerModalState, setTrackerModalState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    target: Tracker | null;
  }>({ isOpen: false, mode: 'create', target: null });

  const [logModalState, setLogModalState] = useState<{
    isOpen: boolean;
    trackerId?: string;
  }>({ isOpen: false });

  const [bindingsModalState, setBindingsModalState] = useState<{
    isOpen: boolean;
    trackerId?: string;
  }>({ isOpen: false });

  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tracker | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeProvider = useMemo(
    () => createStorageProvider(dbSettings),
    [dbSettings]
  );

  // Always keep local cache updated so no data is ever lost on disconnect
  useEffect(() => {
    saveLocalTrackers(trackers);
  }, [trackers]);

  useEffect(() => {
    saveLocalBindings(bindings);
  }, [bindings]);

  // Sync dark/light class and preference
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage errors
    }
  }, [themeMode]);

  // Auto-dismiss transient toast notice
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Connect & subscribe to active external provider when configured
  useEffect(() => {
    if (dbSettings.activeProvider === 'local') {
      setConnectionStatus('local');
      setStatusMessage('');
      return;
    }

    if (!activeProvider.isConfigured()) {
      setConnectionStatus('disconnected');
      setStatusMessage('Not configured');
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const connect = async () => {
      setConnectionStatus('connecting');
      const test = await activeProvider.testConnection();
      if (cancelled) return;

      if (!test.ok) {
        setConnectionStatus('error');
        setStatusMessage(test.message);
        return;
      }

      try {
        const remote = await activeProvider.loadAll();
        if (cancelled) return;
        // Preserve local data if remote is completely empty on first connect
        if (remote.trackers.length > 0 || remote.bindings.length > 0) {
          setTrackers(remote.trackers);
          setBindings(remote.bindings);
          saveLocalSnapshot(remote);
          setPendingSyncFlag(false);
          setHasPendingSync(false);
        }
        setConnectionStatus('connected');
        setStatusMessage(test.message);

        if (activeProvider.subscribe) {
          unsubscribe = activeProvider.subscribe(
            (snapshot) => {
              if (cancelled) return;
              setTrackers(snapshot.trackers);
              setBindings(snapshot.bindings);
              saveLocalSnapshot(snapshot);
            },
            (status, msg) => {
              if (cancelled) return;
              setConnectionStatus(status);
              if (msg) setStatusMessage(msg);
            }
          );
        }
      } catch (err) {
        if (cancelled) return;
        setConnectionStatus('error');
        setStatusMessage(sanitizeErrorMessage(err));
      }
    };

    void connect();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [activeProvider, dbSettings.activeProvider]);

  const markRemoteFailure = useCallback((err: unknown) => {
    setPendingSyncFlag(true);
    setHasPendingSync(true);
    setConnectionStatus('error');
    const msg = sanitizeErrorMessage(err, 'Remote sync failed — saved locally.');
    setStatusMessage(msg);
  }, []);

  const syncWithProvider = useCallback(
    async (task: () => Promise<void>) => {
      if (dbSettings.activeProvider === 'local') return;
      if (!activeProvider.isConfigured()) {
        setPendingSyncFlag(true);
        setHasPendingSync(true);
        setConnectionStatus('disconnected');
        return;
      }
      try {
        await task();
        setConnectionStatus('connected');
      } catch (err) {
        markRemoteFailure(err);
      }
    },
    [activeProvider, dbSettings.activeProvider, markRemoteFailure]
  );

  const gridData = useMemo(() => generateHeatmapGrid(viewRange), [viewRange]);
  const availableYears = useMemo(() => getAvailableYears(trackers), [trackers]);

  const handleSaveTracker = (data: {
    title: string;
    unit: string;
    color: ColorThemeId;
  }) => {
    if (trackerModalState.mode === 'create') {
      const newTracker: Tracker = {
        id: `tracker-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: data.title,
        unit: data.unit,
        color: data.color,
        entries: {},
        createdAt: new Date().toISOString(),
      };
      setTrackers((prev) => [newTracker, ...prev]);
      void syncWithProvider(() => activeProvider.upsertTracker(newTracker));
      setNotice({ type: 'success', message: `Created "${data.title}".` });
    } else if (trackerModalState.target) {
      const targetId = trackerModalState.target.id;
      const updated: Tracker = {
        ...trackerModalState.target,
        title: data.title,
        unit: data.unit,
        color: data.color,
      };
      setTrackers((prev) => prev.map((t) => (t.id === targetId ? updated : t)));
      void syncWithProvider(() => activeProvider.upsertTracker(updated));
      setNotice({ type: 'success', message: `Updated "${data.title}".` });
    }
    setTrackerModalState({ isOpen: false, mode: 'create', target: null });
  };

  const handleUpdateEntry = (trackerId: string, dateKey: string, value: number) => {
    setTrackers((prev) =>
      prev.map((tracker) => {
        if (tracker.id !== trackerId) return tracker;
        const nextEntries = { ...tracker.entries };
        if (value <= 0 || !Number.isFinite(value)) {
          delete nextEntries[dateKey];
        } else {
          nextEntries[dateKey] = value;
        }
        return { ...tracker, entries: nextEntries };
      })
    );
    void syncWithProvider(() => activeProvider.upsertEntry(trackerId, dateKey, value));
  };

  const handleConfirmDelete = (trackerId: string) => {
    const removed = trackers.find((t) => t.id === trackerId);
    setTrackers((prev) => prev.filter((t) => t.id !== trackerId));
    setBindings((prev) => prev.filter((b) => b.trackerId !== trackerId));
    setDeleteTarget(null);
    void syncWithProvider(() => activeProvider.deleteTracker(trackerId));
    if (removed) {
      setNotice({ type: 'success', message: `Deleted "${removed.title}".` });
    }
  };

  // Binding Management Handlers
  const handleSaveBinding = (binding: ActivityBinding, syncTrackerMeta: boolean) => {
    setBindings((prev) => {
      const exists = prev.some((b) => b.id === binding.id);
      return exists
        ? prev.map((b) => (b.id === binding.id ? binding : b))
        : [binding, ...prev];
    });
    void syncWithProvider(() => activeProvider.upsertBinding(binding));

    if (syncTrackerMeta) {
      const target = trackers.find((t) => t.id === binding.trackerId);
      if (target) {
        const updatedTracker: Tracker = {
          ...target,
          unit: binding.unitLabel || target.unit,
          thresholds: binding.colorThresholds,
        };
        setTrackers((prev) =>
          prev.map((t) => (t.id === target.id ? updatedTracker : t))
        );
        void syncWithProvider(() => activeProvider.upsertTracker(updatedTracker));
      }
    }

    setNotice({ type: 'success', message: `Saved binding "${binding.sourceName}".` });
  };

  const handleToggleBinding = (bindingId: string) => {
    const target = bindings.find((b) => b.id === bindingId);
    if (!target) return;
    const updated = { ...target, enabled: !target.enabled };
    setBindings((prev) => prev.map((b) => (b.id === bindingId ? updated : b)));
    void syncWithProvider(() => activeProvider.upsertBinding(updated));
  };

  const handleDeleteBinding = (bindingId: string) => {
    const target = bindings.find((b) => b.id === bindingId);
    setBindings((prev) => prev.filter((b) => b.id !== bindingId));
    void syncWithProvider(() => activeProvider.deleteBinding(bindingId));
    if (target) {
      setNotice({
        type: 'success',
        message: `Unbound "${target.sourceName}". Historical daily entries preserved.`,
      });
    }
  };

  const handleIngestEvent = (params: {
    trackerId: string;
    bindingId?: string;
    dateKey: string;
    amount: number;
    aggregationMode: AggregationMode;
    sourceName?: string;
  }) => {
    const target = trackers.find((t) => t.id === params.trackerId);
    if (!target) return;

    const currentVal = target.entries[params.dateKey] ?? 0;
    const nextVal =
      params.aggregationMode === 'increment_event'
        ? currentVal + 1
        : params.aggregationMode === 'daily_max'
          ? Math.max(currentVal, params.amount)
          : currentVal + params.amount;

    handleUpdateEntry(params.trackerId, params.dateKey, nextVal);

    if (params.bindingId) {
      const nowIso = new Date().toISOString();
      const targetBinding = bindings.find((b) => b.id === params.bindingId);
      if (targetBinding) {
        const updatedBinding = { ...targetBinding, lastEventAt: nowIso };
        setBindings((prev) =>
          prev.map((b) => (b.id === params.bindingId ? updatedBinding : b))
        );
        void syncWithProvider(() => activeProvider.upsertBinding(updatedBinding));
      }
    }

    if (activeProvider.logEvent) {
      void syncWithProvider(() => activeProvider.logEvent!(params));
    }
  };

  // Database Settings Handlers
  const handleSaveDbSettings = async (next: DbSettings) => {
    saveDbSettings(next);
    setDbSettings(next);
    setDbModalOpen(false);
    setNotice({
      type: 'success',
      message: `Switched storage provider to ${PROVIDER_SHORT_LABELS[next.activeProvider]}.`,
    });
  };

  const handleTestDbConnection = async (candidate: DbSettings) => {
    const adapter = createStorageProvider(candidate);
    const result = await adapter.testConnection();
    if (candidate.activeProvider === dbSettings.activeProvider) {
      setConnectionStatus(result.ok ? 'connected' : 'error');
      setStatusMessage(result.message);
    }
    return result;
  };

  const handlePushLocalToRemote = async (candidate: DbSettings) => {
    const adapter = createStorageProvider(candidate);
    await adapter.saveAll({ trackers, bindings });
    setPendingSyncFlag(false);
    setHasPendingSync(false);
    if (candidate.activeProvider === dbSettings.activeProvider) {
      setConnectionStatus('connected');
      setStatusMessage('Synced local data to remote.');
    }
    setNotice({ type: 'success', message: 'Local data pushed to remote database.' });
  };

  const handlePullRemoteToLocal = async (candidate: DbSettings) => {
    const adapter = createStorageProvider(candidate);
    const remote = await adapter.loadAll();
    setTrackers(remote.trackers);
    setBindings(remote.bindings);
    saveLocalSnapshot(remote);
    setPendingSyncFlag(false);
    setHasPendingSync(false);
    if (candidate.activeProvider === dbSettings.activeProvider) {
      setConnectionStatus('connected');
    }
    setNotice({ type: 'success', message: 'Pulled latest data from remote database.' });
  };

  const handleQuickTestActive = async () => {
    setConnectionStatus('connecting');
    const result = await activeProvider.testConnection();
    setConnectionStatus(result.ok ? 'connected' : 'error');
    setStatusMessage(result.message);
    setNotice({
      type: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const handleExportJson = () => {
    const payload: AppExportPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      trackers,
      bindings,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daygrid-backup-${getTodayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNotice({
      type: 'success',
      message: `Exported ${trackers.length} ${trackers.length === 1 ? 'tracker' : 'trackers'} to JSON.`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      // Support either { trackers: [...], bindings?: [...] } wrapper or raw Tracker[] array
      const rawList = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray(parsed.trackers)
          ? parsed.trackers
          : null;

      if (!rawList) {
        setNotice({ type: 'error', message: 'Invalid backup file: expected a list of trackers.' });
        return;
      }

      const imported: Tracker[] = [];
      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const title = typeof obj.title === 'string' ? obj.title.trim() : '';
        if (!title) continue;
        const unit = typeof obj.unit === 'string' ? obj.unit.trim() : '';
        const color: ColorThemeId =
          typeof obj.color === 'string' && obj.color in COLOR_THEMES
            ? (obj.color as ColorThemeId)
            : 'green';
        const entries =
          obj.entries && typeof obj.entries === 'object'
            ? sanitizeEntries(obj.entries as Record<string, unknown>)
            : {};
        const thresholds =
          Array.isArray(obj.thresholds) && obj.thresholds.length === 4
            ? (obj.thresholds.map(Number) as [number, number, number, number])
            : undefined;

        imported.push({
          id:
            typeof obj.id === 'string' && obj.id
              ? obj.id
              : `tracker-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title,
          unit,
          color,
          entries,
          thresholds,
          createdAt:
            typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
        });
      }

      if (imported.length === 0 && rawList.length > 0) {
        setNotice({ type: 'error', message: 'No valid trackers found in the imported file.' });
        return;
      }

      const importedBindings: ActivityBinding[] =
        parsed && typeof parsed === 'object' && Array.isArray(parsed.bindings)
          ? parsed.bindings.filter(isValidBinding)
          : bindings;

      setTrackers(imported);
      setBindings(importedBindings);
      void syncWithProvider(() =>
        activeProvider.saveAll({ trackers: imported, bindings: importedBindings })
      );
      setNotice({
        type: 'success',
        message: `Imported ${imported.length} ${imported.length === 1 ? 'tracker' : 'trackers'}.`,
      });
    } catch {
      setNotice({ type: 'error', message: 'Could not read JSON file. Please check formatting.' });
    }
  };

  const handleRestoreSample = () => {
    const sample = createSampleTrackers();
    setTrackers(sample);
    setViewRange('rolling');
    void syncWithProvider(() => activeProvider.saveAll({ trackers: sample, bindings }));
    setNotice({ type: 'success', message: 'Sample tracker restored.' });
  };

  const renderDbButtonIcon = () => {
    if (dbSettings.activeProvider === 'local') {
      return <HardDrive className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />;
    }
    if (connectionStatus === 'connected') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
    }
    if (connectionStatus === 'connecting') {
      return <RefreshCw className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e] animate-spin" />;
    }
    return <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
  };

  const isExternalDisconnected =
    dbSettings.activeProvider !== 'local' &&
    (connectionStatus === 'disconnected' || connectionStatus === 'error');

  return (
    <div className="min-h-screen bg-[#f6f8fa] dark:bg-[#0d1117] text-[#1f2328] dark:text-[#e6edf3] transition-colors">
      {/* Top Header */}
      <header className="border-b border-[#d0d7de] dark:border-[#21262d] bg-white dark:bg-[#0d1117]">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <svg
              width="22"
              height="22"
              viewBox="0 0 22 22"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="1" y="1" width="5.5" height="5.5" rx="1.5" fill="#161b22" className="fill-[#ebedf0] dark:fill-[#161b22]" />
              <rect x="8.25" y="1" width="5.5" height="5.5" rx="1.5" fill="#0e4429" className="fill-[#9be9a8] dark:fill-[#0e4429]" />
              <rect x="15.5" y="1" width="5.5" height="5.5" rx="1.5" fill="#26a641" className="fill-[#40c463] dark:fill-[#26a641]" />
              <rect x="1" y="8.25" width="5.5" height="5.5" rx="1.5" fill="#006d32" className="fill-[#40c463] dark:fill-[#006d32]" />
              <rect x="8.25" y="8.25" width="5.5" height="5.5" rx="1.5" fill="#39d353" className="fill-[#216e39] dark:fill-[#39d353]" />
              <rect x="15.5" y="8.25" width="5.5" height="5.5" rx="1.5" fill="#0e4429" className="fill-[#9be9a8] dark:fill-[#0e4429]" />
              <rect x="1" y="15.5" width="5.5" height="5.5" rx="1.5" fill="#26a641" className="fill-[#30a14e] dark:fill-[#26a641]" />
              <rect x="8.25" y="15.5" width="5.5" height="5.5" rx="1.5" fill="#161b22" className="fill-[#ebedf0] dark:fill-[#161b22]" />
              <rect x="15.5" y="15.5" width="5.5" height="5.5" rx="1.5" fill="#39d353" className="fill-[#216e39] dark:fill-[#39d353]" />
            </svg>
            <span className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
              DayGrid
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              setTrackerModalState({ isOpen: true, mode: 'create', target: null })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1f883d] dark:bg-[#238636] text-white text-sm font-medium hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Tracker
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Workspace Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          {/* Left: View Range / Year Selector */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] w-fit">
            <button
              type="button"
              onClick={() => setViewRange('rolling')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewRange === 'rolling'
                  ? 'bg-[#f6f8fa] dark:bg-[#0d1117] text-[#1f2328] dark:text-[#e6edf3] shadow-xs border border-[#d0d7de] dark:border-[#30363d]'
                  : 'text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3]'
              }`}
            >
              Last 365 days
            </button>

            {availableYears.slice(0, 4).map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setViewRange(yr)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewRange === yr
                    ? 'bg-[#f6f8fa] dark:bg-[#0d1117] text-[#1f2328] dark:text-[#e6edf3] shadow-xs border border-[#d0d7de] dark:border-[#30363d]'
                    : 'text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3]'
                }`}
              >
                {yr}
              </button>
            ))}

            {availableYears.length > 4 && (
              <select
                aria-label="Select older year"
                value={typeof viewRange === 'number' && !availableYears.slice(0, 4).includes(viewRange) ? viewRange : ''}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (val) setViewRange(val);
                }}
                className="px-2 py-1.5 rounded-md text-xs font-mono bg-transparent text-[#656d76] dark:text-[#8b949e] focus:outline-none"
              >
                <option value="" disabled>
                  More
                </option>
                {availableYears.slice(4).map((yr) => (
                  <option key={yr} value={yr} className="bg-white dark:bg-[#161b22]">
                    {yr}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Right: Log Activity, Bindings, Database Settings, Export/Import JSON, Theme Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {trackers.length > 0 && (
              <button
                type="button"
                onClick={() => setLogModalState({ isOpen: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
                Log Activity
              </button>
            )}

            <button
              type="button"
              onClick={() => setBindingsModalState({ isOpen: true })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
            >
              <Link2 className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
              Bindings{bindings.length > 0 ? ` (${bindings.filter((b) => b.enabled).length})` : ''}
            </button>

            <button
              type="button"
              onClick={() => setDbModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
            >
              {renderDbButtonIcon()}
              <span>{PROVIDER_SHORT_LABELS[dbSettings.activeProvider]}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              disabled={trackers.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
              Export JSON
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={() => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
            >
              {themeMode === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#656d76]" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* External Database Disconnected / Fallback Banner */}
        {isExternalDisconnected && (
          <div className="mb-6 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start sm:items-center gap-2.5 text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-semibold">
                  {PROVIDER_SHORT_LABELS[dbSettings.activeProvider]} is disconnected
                </span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>
                  {statusMessage || 'Configuration incomplete.'} Changes are safely cached locally
                  {hasPendingSync ? ' (pending sync)' : ''}.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleQuickTestActive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-400/60 dark:border-amber-700 bg-white dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-amber-100/50 dark:hover:bg-[#21262d] whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Test Connection
              </button>
              <button
                type="button"
                onClick={() => setDbModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1f2328] dark:bg-[#21262d] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                Database Settings
              </button>
            </div>
          </div>
        )}

        {/* Trackers Stack or Empty State */}
        {trackers.length === 0 ? (
          <div className="rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#0d1117] px-6 py-16 text-center">
            <h1 className="text-lg font-semibold text-[#1f2328] dark:text-[#e6edf3] mb-2">
              No activity trackers yet
            </h1>
            <p className="text-sm text-[#656d76] dark:text-[#8b949e] max-w-md mx-auto mb-6">
              Create your first custom heatmap to track workouts, reading pages, API requests, or any daily metric.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setTrackerModalState({ isOpen: true, mode: 'create', target: null })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1f883d] dark:bg-[#238636] text-white text-sm font-medium hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Create Tracker
              </button>
              <button
                type="button"
                onClick={handleRestoreSample}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#161b22] text-sm font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#eaeef2] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
                Load Sample Data
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {trackers.map((tracker) => {
              const activeBindingsCount = bindings.filter(
                (b) => b.trackerId === tracker.id && b.enabled
              ).length;
              return (
                <HeatmapCard
                  key={tracker.id}
                  tracker={tracker}
                  gridData={gridData}
                  viewRange={viewRange}
                  themeMode={themeMode}
                  activeBindingsCount={activeBindingsCount}
                  onUpdateEntry={handleUpdateEntry}
                  onEditTracker={(target) =>
                    setTrackerModalState({ isOpen: true, mode: 'edit', target })
                  }
                  onDeleteTracker={(target) => setDeleteTarget(target)}
                  onOpenLogModal={(trackerId) =>
                    setLogModalState({ isOpen: true, trackerId })
                  }
                  onOpenBindingsModal={(trackerId) =>
                    setBindingsModalState({ isOpen: true, trackerId })
                  }
                />
              );
            })}
          </div>
        )}
      </main>

      {/* Modals */}
      <TrackerModal
        isOpen={trackerModalState.isOpen}
        mode={trackerModalState.mode}
        initialTracker={trackerModalState.target}
        themeMode={themeMode}
        onSave={handleSaveTracker}
        onClose={() =>
          setTrackerModalState({ isOpen: false, mode: 'create', target: null })
        }
      />

      <LogActivityModal
        isOpen={logModalState.isOpen}
        trackers={trackers}
        initialTrackerId={logModalState.trackerId}
        onLog={handleUpdateEntry}
        onClose={() => setLogModalState({ isOpen: false })}
      />

      <BindingsModal
        isOpen={bindingsModalState.isOpen}
        trackers={trackers}
        bindings={bindings}
        initialTrackerId={bindingsModalState.trackerId}
        onSaveBinding={handleSaveBinding}
        onToggleBinding={handleToggleBinding}
        onDeleteBinding={handleDeleteBinding}
        onIngestEvent={handleIngestEvent}
        onClose={() => setBindingsModalState({ isOpen: false })}
      />

      <DatabaseSettingsModal
        isOpen={dbModalOpen}
        settings={dbSettings}
        connectionStatus={connectionStatus}
        statusMessage={statusMessage}
        hasPendingSync={hasPendingSync}
        onSaveSettings={handleSaveDbSettings}
        onTestConnection={handleTestDbConnection}
        onPushLocalToRemote={handlePushLocalToRemote}
        onPullRemoteToLocal={handlePullRemoteToLocal}
        onClose={() => setDbModalOpen(false)}
      />

      <DeleteConfirmModal
        tracker={deleteTarget}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Feedback Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg border shadow-lg text-xs font-medium ${
            notice.type === 'error'
              ? 'bg-red-50 dark:bg-[#2b1417] border-red-200 dark:border-red-800/70 text-red-800 dark:text-red-200'
              : 'bg-white dark:bg-[#161b22] border-[#d0d7de] dark:border-[#30363d] text-[#1f2328] dark:text-[#e6edf3]'
          }`}
        >
          {notice.message}
        </div>
      )}
    </div>
  );
}
