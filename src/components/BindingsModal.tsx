import React, { useEffect, useState } from 'react';
import {
  Activity,
  Link2,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActivityBinding,
  AggregationMode,
  BindingSourceType,
  Tracker,
} from '../types';
import { formatNumericValue, getTodayKey } from '../utils/dateGrid';

interface BindingsModalProps {
  isOpen: boolean;
  trackers: Tracker[];
  bindings: ActivityBinding[];
  initialTrackerId?: string;
  onSaveBinding: (binding: ActivityBinding, syncTrackerMeta: boolean) => void;
  onToggleBinding: (bindingId: string) => void;
  onDeleteBinding: (bindingId: string) => void;
  onIngestEvent: (params: {
    trackerId: string;
    bindingId?: string;
    dateKey: string;
    amount: number;
    aggregationMode: AggregationMode;
    sourceName?: string;
  }) => void;
  onClose: () => void;
}

const SOURCE_TYPE_LABELS: Record<BindingSourceType, string> = {
  api_requests: 'API Requests',
  webhook_events: 'Webhook Events',
  git_commits: 'Git / CI Events',
  custom_source: 'Custom Event Source',
};

const AGGREGATION_LABELS: Record<AggregationMode, string> = {
  increment_event: '+1 per event',
  daily_sum: 'Daily sum',
  daily_max: 'Daily max',
};

export const BindingsModal: React.FC<BindingsModalProps> = ({
  isOpen,
  trackers,
  bindings,
  initialTrackerId,
  onSaveBinding,
  onToggleBinding,
  onDeleteBinding,
  onIngestEvent,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [trackerId, setTrackerId] = useState<string>('');
  const [sourceName, setSourceName] = useState('');
  const [sourceType, setSourceType] = useState<BindingSourceType>('api_requests');
  const [unitLabel, setUnitLabel] = useState('requests');
  const [aggregationMode, setAggregationMode] = useState<AggregationMode>('daily_sum');
  const [useCustomThresholds, setUseCustomThresholds] = useState(false);
  const [thresholds, setThresholds] = useState<[string, string, string, string]>([
    '1',
    '10',
    '50',
    '100',
  ]);
  const [syncMetaToTracker, setSyncMetaToTracker] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Built-in Test Ingestion Panel state
  const [testTargetBindingId, setTestTargetBindingId] = useState<string>('');
  const [testTrackerId, setTestTrackerId] = useState<string>('');
  const [testDateKey, setTestDateKey] = useState<string>(getTodayKey());
  const [testAmount, setTestAmount] = useState<string>('15');
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultTracker =
      initialTrackerId && trackers.some((t) => t.id === initialTrackerId)
        ? initialTrackerId
        : trackers[0]?.id ?? '';
    setEditingId(null);
    setTrackerId(defaultTracker);
    setSourceName('');
    setSourceType('api_requests');
    setUnitLabel('requests');
    setAggregationMode('daily_sum');
    setUseCustomThresholds(false);
    setThresholds(['1', '10', '50', '100']);
    setSyncMetaToTracker(true);
    setFormError(null);

    const matchingBinding =
      bindings.find((b) => b.trackerId === defaultTracker && b.enabled) ??
      bindings.find((b) => b.enabled) ??
      bindings[0];
    setTestTargetBindingId(matchingBinding?.id ?? '');
    setTestTrackerId(matchingBinding?.trackerId ?? defaultTracker);
    setTestDateKey(getTodayKey());
    setTestAmount('15');
    setTestFeedback(null);
  }, [isOpen, initialTrackerId, trackers, bindings.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredBindings = initialTrackerId
    ? bindings.filter((b) => b.trackerId === initialTrackerId)
    : bindings;

  const startEdit = (binding: ActivityBinding) => {
    setEditingId(binding.id);
    setTrackerId(binding.trackerId);
    setSourceName(binding.sourceName);
    setSourceType(binding.sourceType);
    setUnitLabel(binding.unitLabel);
    setAggregationMode(binding.aggregationMode);
    if (binding.colorThresholds) {
      setUseCustomThresholds(true);
      setThresholds(binding.colorThresholds.map(String) as [string, string, string, string]);
    } else {
      setUseCustomThresholds(false);
    }
    setFormError(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setSourceName('');
    setSourceType('api_requests');
    setUnitLabel('requests');
    setAggregationMode('daily_sum');
    setUseCustomThresholds(false);
    setThresholds(['1', '10', '50', '100']);
    setFormError(null);
  };

  const handleBindingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackerId) {
      setFormError('Select a tracker to bind.');
      return;
    }
    const cleanSource = sourceName.trim();
    if (!cleanSource) {
      setFormError('Enter a source name (e.g., Production API Gateway).');
      return;
    }

    let parsedThresholds: [number, number, number, number] | undefined;
    if (useCustomThresholds) {
      const nums = thresholds.map((v) => Number(v));
      if (
        nums.some((n) => !Number.isFinite(n) || n <= 0) ||
        !(nums[0] <= nums[1] && nums[1] <= nums[2] && nums[2] <= nums[3])
      ) {
        setFormError('Thresholds must be ascending positive numbers (L1 <= L2 <= L3 <= L4).');
        return;
      }
      parsedThresholds = nums as [number, number, number, number];
    }

    const existing = editingId ? bindings.find((b) => b.id === editingId) : undefined;
    const binding: ActivityBinding = {
      id: existing?.id ?? `bind-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      trackerId,
      sourceName: cleanSource,
      sourceType,
      unitLabel: unitLabel.trim(),
      aggregationMode,
      enabled: existing?.enabled ?? true,
      colorThresholds: parsedThresholds,
      lastEventAt: existing?.lastEventAt,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    onSaveBinding(binding, syncMetaToTracker);
    setTestTargetBindingId(binding.id);
    setTestTrackerId(binding.trackerId);
    resetForm();
  };

  // Compute preview for the test ingestion panel
  const selectedBindingForTest = bindings.find((b) => b.id === testTargetBindingId);
  const resolvedTestTrackerId = selectedBindingForTest?.trackerId ?? testTrackerId;
  const resolvedTestTracker = trackers.find((t) => t.id === resolvedTestTrackerId);
  const resolvedMode: AggregationMode =
    selectedBindingForTest?.aggregationMode ?? 'daily_sum';
  const currentDayVal = resolvedTestTracker?.entries[testDateKey] ?? 0;
  const parsedAmount = Math.max(0, Number(testAmount) || 0);
  const projectedVal =
    resolvedMode === 'increment_event'
      ? currentDayVal + 1
      : resolvedMode === 'daily_max'
        ? Math.max(currentDayVal, parsedAmount)
        : currentDayVal + parsedAmount;

  const handleRunTestEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedTestTrackerId || !testDateKey) return;
    const amountToSend = resolvedMode === 'increment_event' ? 1 : parsedAmount;
    if (amountToSend <= 0) return;

    onIngestEvent({
      trackerId: resolvedTestTrackerId,
      bindingId: selectedBindingForTest?.id,
      dateKey: testDateKey,
      amount: amountToSend,
      aggregationMode: resolvedMode,
      sourceName: selectedBindingForTest?.sourceName ?? 'Test Ingestion Panel',
    });

    const unitText =
      selectedBindingForTest?.unitLabel || resolvedTestTracker?.unit || 'events';
    setTestFeedback(
      `Recorded ${formatNumericValue(projectedVal)} ${unitText} total for ${testDateKey} on "${resolvedTestTracker?.title ?? 'Tracker'}".`
    );
  };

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
        aria-labelledby="bindings-modal-title"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] shadow-2xl text-[#1f2328] dark:text-[#e6edf3]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#d0d7de] dark:border-[#30363d]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link2 className="w-4 h-4 text-[#656d76] dark:text-[#8b949e] shrink-0" />
            <h2 id="bindings-modal-title" className="text-base sm:text-lg font-semibold tracking-tight truncate">
              Activity Bindings & Event Ingestion
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bindings manager"
            className="p-1.5 rounded-md text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {trackers.length === 0 ? (
            <div className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] p-6 text-center text-sm text-[#656d76] dark:text-[#8b949e]">
              Create at least one tracker before configuring activity bindings.
            </div>
          ) : (
            <>
              {/* Section 1: Active Bindings List */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-sm font-semibold">
                    Configured Bindings ({filteredBindings.length})
                  </h3>
                  <span className="text-[11px] text-[#656d76] dark:text-[#8b949e]">
                    Unbinding never deletes historical daily entries
                  </span>
                </div>

                {filteredBindings.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#d0d7de] dark:border-[#30363d] p-4 text-xs text-[#656d76] dark:text-[#8b949e]">
                    No event bindings configured yet. Bind a tracker below to track API requests, webhooks, or custom daily events.
                  </div>
                ) : (
                  <div className="divide-y divide-[#d0d7de] dark:divide-[#30363d] rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117]">
                    {filteredBindings.map((b) => {
                      const boundTracker = trackers.find((t) => t.id === b.trackerId);
                      return (
                        <div
                          key={b.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-sm font-semibold truncate ${
                                  b.enabled ? '' : 'opacity-50 line-through'
                                }`}
                              >
                                {b.sourceName}
                              </span>
                              <span className="text-xs text-[#656d76] dark:text-[#8b949e]">
                                → {boundTracker?.title ?? 'Unknown tracker'}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#656d76] dark:text-[#8b949e]">
                              <span>{SOURCE_TYPE_LABELS[b.sourceType]}</span>
                              <span aria-hidden="true">·</span>
                              <span>{AGGREGATION_LABELS[b.aggregationMode]}</span>
                              {b.unitLabel && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>unit: {b.unitLabel}</span>
                                </>
                              )}
                              {b.colorThresholds && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    thresholds: {b.colorThresholds.join('/')}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onToggleBinding(b.id)}
                              className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                                b.enabled
                                  ? 'border-emerald-300 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                  : 'border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] text-[#656d76] dark:text-[#8b949e]'
                              }`}
                            >
                              {b.enabled ? 'Enabled' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(b)}
                              aria-label={`Edit ${b.sourceName}`}
                              className="p-1.5 rounded-md text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3] hover:bg-[#eaeef2] dark:hover:bg-[#21262d]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteBinding(b.id)}
                              aria-label={`Unbind ${b.sourceName}`}
                              title="Unbind source (keeps historical entries)"
                              className="p-1.5 rounded-md text-[#656d76] dark:text-[#8b949e] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Section 2: Add / Edit Binding Form */}
              <form
                onSubmit={handleBindingSubmit}
                className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] p-4 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {editingId ? 'Edit Source Binding' : 'Bind a Source to a Tracker'}
                  </h3>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-[#656d76] dark:text-[#8b949e] hover:underline"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="bind-tracker"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                    >
                      Target Tracker
                    </label>
                    <select
                      id="bind-tracker"
                      value={trackerId}
                      onChange={(e) => setTrackerId(e.target.value)}
                      className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    >
                      {trackers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="bind-source-name"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                    >
                      Source Name
                    </label>
                    <input
                      id="bind-source-name"
                      type="text"
                      value={sourceName}
                      onChange={(e) => {
                        setSourceName(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="e.g., API Gateway Requests"
                      className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bind-source-type"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                    >
                      Event Source Type
                    </label>
                    <select
                      id="bind-source-type"
                      value={sourceType}
                      onChange={(e) => setSourceType(e.target.value as BindingSourceType)}
                      className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    >
                      <option value="api_requests">API Requests</option>
                      <option value="webhook_events">Webhook Events</option>
                      <option value="git_commits">Git / CI Events</option>
                      <option value="custom_source">Custom Event Source</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="bind-unit"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                      >
                        Unit Label
                      </label>
                      <input
                        id="bind-unit"
                        type="text"
                        value={unitLabel}
                        onChange={(e) => setUnitLabel(e.target.value)}
                        placeholder="requests"
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="bind-agg"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                      >
                        Aggregation
                      </label>
                      <select
                        id="bind-agg"
                        value={aggregationMode}
                        onChange={(e) => setAggregationMode(e.target.value as AggregationMode)}
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      >
                        <option value="daily_sum">Daily sum</option>
                        <option value="increment_event">+1 per event</option>
                        <option value="daily_max">Daily max</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Color Intensity Thresholds */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useCustomThresholds}
                        onChange={(e) => setUseCustomThresholds(e.target.checked)}
                        className="rounded border-[#d0d7de] dark:border-[#30363d] text-[#1f883d]"
                      />
                      Use custom color intensity thresholds (instead of dynamic % of max)
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#656d76] dark:text-[#8b949e] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncMetaToTracker}
                        onChange={(e) => setSyncMetaToTracker(e.target.checked)}
                        className="rounded border-[#d0d7de] dark:border-[#30363d] text-[#1f883d]"
                      />
                      Apply unit & thresholds to tracker
                    </label>
                  </div>

                  {useCustomThresholds && (
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {(['Level 1 ≥', 'Level 2 ≥', 'Level 3 ≥', 'Level 4 ≥'] as const).map(
                        (lbl, idx) => (
                          <div key={lbl}>
                            <label className="block text-[11px] text-[#656d76] dark:text-[#8b949e] mb-1">
                              {lbl}
                            </label>
                            <input
                              type="number"
                              min={1}
                              step="any"
                              value={thresholds[idx]}
                              onChange={(e) => {
                                const next = [...thresholds] as [string, string, string, string];
                                next[idx] = e.target.value;
                                setThresholds(next);
                                setFormError(null);
                              }}
                              className="w-full rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-2.5 py-1.5 text-xs font-mono tabular-nums"
                            />
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>

                {formError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1f883d] dark:bg-[#238636] text-white text-xs font-medium hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {editingId ? 'Save Binding' : 'Create Binding'}
                  </button>
                </div>
              </form>

              {/* Section 3: Built-in Test Ingestion Panel */}
              <form
                onSubmit={handleRunTestEvent}
                className="rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#1f883d] dark:text-[#3fb950]" />
                    <h3 className="text-sm font-semibold">
                      Test Ingestion Helper (Log API Requests / Events)
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="test-target"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                    >
                      Binding or Tracker
                    </label>
                    {bindings.length > 0 ? (
                      <select
                        id="test-target"
                        value={testTargetBindingId}
                        onChange={(e) => {
                          setTestTargetBindingId(e.target.value);
                          setTestFeedback(null);
                        }}
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] px-3 py-2 text-xs"
                      >
                        {bindings.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.sourceName} ({AGGREGATION_LABELS[b.aggregationMode]})
                          </option>
                        ))}
                        <option value="">Direct to tracker (daily sum)</option>
                      </select>
                    ) : (
                      <select
                        id="test-target"
                        value={testTrackerId}
                        onChange={(e) => {
                          setTestTrackerId(e.target.value);
                          setTestFeedback(null);
                        }}
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] px-3 py-2 text-xs"
                      >
                        {trackers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {!testTargetBindingId && bindings.length > 0 && (
                    <div>
                      <label
                        htmlFor="test-tracker-fallback"
                        className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                      >
                        Tracker
                      </label>
                      <select
                        id="test-tracker-fallback"
                        value={testTrackerId}
                        onChange={(e) => setTestTrackerId(e.target.value)}
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] px-3 py-2 text-xs"
                      >
                        {trackers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="test-date"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                    >
                      Target Date (YYYY-MM-DD)
                    </label>
                    <input
                      id="test-date"
                      type="date"
                      value={testDateKey}
                      onChange={(e) => {
                        setTestDateKey(e.target.value);
                        setTestFeedback(null);
                      }}
                      className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] px-3 py-2 text-xs font-mono tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="test-amount"
                      className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1"
                    >
                      {resolvedMode === 'increment_event' ? 'Event Increment' : 'Count / Value (N)'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="test-amount"
                        type="number"
                        min={1}
                        step="any"
                        disabled={resolvedMode === 'increment_event'}
                        value={resolvedMode === 'increment_event' ? '1' : testAmount}
                        onChange={(e) => setTestAmount(e.target.value)}
                        className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] px-3 py-2 text-xs font-mono tabular-nums disabled:opacity-60"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#1f883d] dark:bg-[#238636] text-white text-xs font-medium hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        Log Event
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#656d76] dark:text-[#8b949e]">
                  <span className="tabular-nums">
                    Current on {testDateKey}: <strong className="text-[#1f2328] dark:text-[#e6edf3]">{formatNumericValue(currentDayVal)}</strong> → Projected after event: <strong className="text-[#1f2328] dark:text-[#e6edf3]">{formatNumericValue(projectedVal)}</strong>
                  </span>
                  {testFeedback && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                      {testFeedback}
                    </span>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
