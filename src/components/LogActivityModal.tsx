import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Tracker } from '../types';
import { getTodayKey } from '../utils/dateGrid';

interface LogActivityModalProps {
  isOpen: boolean;
  trackers: Tracker[];
  initialTrackerId?: string;
  onLog: (trackerId: string, dateKey: string, value: number) => void;
  onClose: () => void;
}

export const LogActivityModal: React.FC<LogActivityModalProps> = ({
  isOpen,
  trackers,
  initialTrackerId,
  onLog,
  onClose,
}) => {
  const [selectedTrackerId, setSelectedTrackerId] = useState<string>('');
  const [dateKey, setDateKey] = useState<string>(getTodayKey());
  const [valueInput, setValueInput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const valueInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultId =
      initialTrackerId && trackers.some((t) => t.id === initialTrackerId)
        ? initialTrackerId
        : trackers[0]?.id ?? '';
    const today = getTodayKey();
    setSelectedTrackerId(defaultId);
    setDateKey(today);
    const tracker = trackers.find((t) => t.id === defaultId);
    const existing = tracker?.entries[today];
    setValueInput(existing && existing > 0 ? String(existing) : '');
    setError(null);
    setTimeout(() => valueInputRef.current?.focus(), 20);
  }, [isOpen, initialTrackerId, trackers]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || trackers.length === 0) return null;

  const activeTracker = trackers.find((t) => t.id === selectedTrackerId) ?? trackers[0];

  const handleTrackerOrDateChange = (nextTrackerId: string, nextDateKey: string) => {
    setSelectedTrackerId(nextTrackerId);
    setDateKey(nextDateKey);
    const target = trackers.find((t) => t.id === nextTrackerId);
    const existing = target?.entries[nextDateKey];
    setValueInput(existing && existing > 0 ? String(existing) : '');
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateKey) {
      setError('Please select a date.');
      return;
    }
    const trimmed = valueInput.trim();
    if (trimmed === '') {
      onLog(activeTracker.id, dateKey, 0);
      onClose();
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Enter a non-negative number.');
      return;
    }
    onLog(activeTracker.id, dateKey, parsed);
    onClose();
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
        aria-labelledby="log-modal-title"
        className="w-full max-w-md rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] shadow-2xl p-6 text-[#1f2328] dark:text-[#e6edf3]"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="log-modal-title" className="text-lg font-semibold tracking-tight">
            Log Activity
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {trackers.length > 1 && (
            <div>
              <label
                htmlFor="log-tracker-select"
                className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
              >
                Tracker
              </label>
              <select
                id="log-tracker-select"
                value={activeTracker.id}
                onChange={(e) => handleTrackerOrDateChange(e.target.value, dateKey)}
                className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm text-[#1f2328] dark:text-[#e6edf3] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
              >
                {trackers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}{t.unit ? ` (${t.unit})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {trackers.length === 1 && (
            <div className="text-sm text-[#656d76] dark:text-[#8b949e]">
              Logging to <span className="font-semibold text-[#1f2328] dark:text-[#e6edf3]">{activeTracker.title}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="log-date-input"
              className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
            >
              Date
            </label>
            <input
              id="log-date-input"
              type="date"
              value={dateKey}
              onChange={(e) => handleTrackerOrDateChange(activeTracker.id, e.target.value)}
              className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono tabular-nums text-[#1f2328] dark:text-[#e6edf3] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="log-value-input"
              className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
            >
              Value {activeTracker.unit ? `(${activeTracker.unit})` : ''}
            </label>
            <input
              ref={valueInputRef}
              id="log-value-input"
              type="number"
              step="any"
              min="0"
              value={valueInput}
              onChange={(e) => {
                setValueInput(e.target.value);
                setError(null);
              }}
              placeholder="Enter numeric value (or leave blank to clear)"
              className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm font-mono tabular-nums text-[#1f2328] dark:text-[#e6edf3] placeholder:font-sans placeholder:text-[#8c959f] dark:placeholder:text-[#6e7681] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[#656d76] dark:text-[#8b949e] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#1f883d] dark:bg-[#238636] text-white hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] transition-colors whitespace-nowrap shrink-0"
            >
              Save Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
