import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

export interface ConfirmDialogDetail {
  label: string;
  value: string;
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: ConfirmDialogDetail[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  tone = 'warning',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const confirmClass =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : tone === 'warning'
      ? 'bg-amber-600 hover:bg-amber-500 text-white'
      : 'bg-emerald-600 hover:bg-emerald-500 text-white';

  return (
    <div
      className="pc-modal-backdrop fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onCancel}
    >
      <div
        className="pc-modal-panel w-full max-w-md bg-white dark:bg-[var(--pc-surface)] border border-slate-200 dark:border-slate-700 rounded-lg p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          {tone !== 'primary' && (
            <div
              className={`p-2 rounded-md shrink-0 ${
                tone === 'danger'
                  ? 'bg-rose-500/12 text-rose-500'
                  : 'bg-amber-500/12 text-amber-500'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          )}
          <div className="space-y-1 min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">{title}</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{description}</p>
          </div>
        </div>

        {details && details.length > 0 && (
          <div className="border-y border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
            {details.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4 py-2">
                <span className="text-slate-500">{row.label}</span>
                <span className="font-mono font-medium tabular-nums text-right text-slate-900 dark:text-slate-100">{row.value}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="pc-press px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`pc-press px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${confirmClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
