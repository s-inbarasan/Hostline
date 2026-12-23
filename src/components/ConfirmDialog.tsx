import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  detailText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  detailText,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-lg border border-line bg-canvas p-5 shadow-xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                destructive
                  ? 'border-status-err/30 bg-status-err/10 text-status-err'
                  : 'border-line bg-surface text-ink'
              }`}
            >
              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 id="confirm-dialog-title" className="font-display text-base font-semibold text-ink">
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-ink-subtle transition-colors hover:bg-surface hover:text-ink sm:h-7 sm:w-7"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {detailText && (
          <div className="mt-4 rounded-md border border-line bg-surface px-3 py-2.5 font-mono text-xs text-ink break-all">
            {detailText}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[42px] w-full rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[42px] w-full rounded-md px-4 py-2 text-xs font-medium transition-all duration-150 active:scale-[0.99] whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto ${
              destructive
                ? 'bg-status-err text-white hover:opacity-90'
                : 'bg-accent text-canvas hover:bg-accent-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
