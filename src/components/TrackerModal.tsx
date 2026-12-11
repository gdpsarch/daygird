import React, { useEffect, useRef, useState } from 'react';
import { X, Check } from 'lucide-react';
import { COLOR_THEME_LIST } from '../constants/themes';
import { ColorThemeId, ThemeMode, Tracker } from '../types';

interface TrackerModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialTracker?: Tracker | null;
  themeMode: ThemeMode;
  onSave: (data: { title: string; unit: string; color: ColorThemeId }) => void;
  onClose: () => void;
}

export const TrackerModal: React.FC<TrackerModalProps> = ({
  isOpen,
  mode,
  initialTracker,
  themeMode,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('');
  const [color, setColor] = useState<ColorThemeId>('green');
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && initialTracker) {
        setTitle(initialTracker.title);
        setUnit(initialTracker.unit);
        setColor(initialTracker.color);
      } else {
        setTitle('');
        setUnit('');
        setColor('green');
      }
      setError(null);
      setTimeout(() => titleInputRef.current?.focus(), 20);
    }
  }, [isOpen, mode, initialTracker]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a tracker title.');
      return;
    }
    onSave({
      title: trimmedTitle,
      unit: unit.trim(),
      color,
    });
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
        aria-labelledby="tracker-modal-title"
        className="w-full max-w-md rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] shadow-2xl p-6 text-[#1f2328] dark:text-[#e6edf3]"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="tracker-modal-title" className="text-lg font-semibold tracking-tight">
            {mode === 'create' ? 'New Activity Tracker' : 'Edit Tracker'}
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
          <div>
            <label
              htmlFor="tracker-title-input"
              className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
            >
              Tracker Name
            </label>
            <input
              ref={titleInputRef}
              id="tracker-title-input"
              type="text"
              maxLength={48}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder="e.g., Workouts, Pages Read, Coding Hours"
              className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm text-[#1f2328] dark:text-[#e6edf3] placeholder:text-[#8c959f] dark:placeholder:text-[#6e7681] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="tracker-unit-input"
              className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-1.5"
            >
              Unit Name <span className="font-normal">(optional)</span>
            </label>
            <input
              id="tracker-unit-input"
              type="text"
              maxLength={24}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="e.g., pages, mins, reps, hours"
              className="w-full rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-3 py-2 text-sm text-[#1f2328] dark:text-[#e6edf3] placeholder:text-[#8c959f] dark:placeholder:text-[#6e7681] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#656d76] dark:text-[#8b949e] mb-2">
              Color Theme
            </span>
            <div className="grid grid-cols-1 gap-2">
              {COLOR_THEME_LIST.map((themeOption) => {
                const palette = themeMode === 'dark' ? themeOption.dark : themeOption.light;
                const isSelected = color === themeOption.id;
                return (
                  <button
                    key={themeOption.id}
                    type="button"
                    onClick={() => setColor(themeOption.id)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'border-[#1f883d] dark:border-[#3fb950] bg-[#f6f8fa] dark:bg-[#0d1117]'
                        : 'border-[#d0d7de] dark:border-[#30363d] hover:bg-[#f6f8fa] dark:hover:bg-[#0d1117]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-4 h-4 rounded flex items-center justify-center border border-black/10 dark:border-white/10"
                        style={{ backgroundColor: palette[3] }}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white" strokeWidth={2.5} />}
                      </span>
                      <span className="text-sm font-medium">{themeOption.name}</span>
                    </div>
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {palette.map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-3.5 h-3.5 rounded-[2px] border border-black/5 dark:border-white/5"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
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
              {mode === 'create' ? 'Create Tracker' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
