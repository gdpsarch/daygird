import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Tracker } from '../types';

interface DeleteConfirmModalProps {
  tracker: Tracker | null;
  onConfirm: (trackerId: string) => void;
  onClose: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  tracker,
  onConfirm,
  onClose,
}) => {
  useEffect(() => {
    if (!tracker) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [tracker, onClose]);

  if (!tracker) return null;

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
        aria-labelledby="delete-modal-title"
        className="w-full max-w-sm rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] shadow-2xl p-6 text-[#1f2328] dark:text-[#e6edf3]"
      >
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 id="delete-modal-title" className="text-base font-semibold tracking-tight">
            Delete Tracker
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

        <p className="text-sm text-[#656d76] dark:text-[#8b949e] leading-relaxed mb-5">
          Remove <span className="font-semibold text-[#1f2328] dark:text-[#e6edf3]">{tracker.title}</span> and all of its recorded entries? This cannot be undone.
        </p>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-[#656d76] dark:text-[#8b949e] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(tracker.id)}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[#cf222e] dark:bg-[#da3633] text-white hover:bg-[#a40e26] dark:hover:bg-[#f85149] transition-colors whitespace-nowrap shrink-0"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
};
