import { CheckCircle2, Info, Undo2, X, XCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { cn } from '../../lib/cn';

export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-[var(--toast-bottom,5.25rem)] lg:bottom-4 left-4 right-4 sm:left-auto sm:w-full sm:max-w-sm z-[60] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'error'
            ? XCircle
            : toast.variant === 'info'
              ? Info
              : CheckCircle2;
        return (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border px-3.5 py-3 shadow-2xl animate-modal bg-[var(--bg-elevated)]',
              toast.variant === 'error'
                ? 'border-[var(--negative-border)]'
                : toast.variant === 'info'
                  ? 'border-[var(--border-strong)]'
                  : 'border-[var(--positive-border)]'
            )}
          >
            <Icon
              className={cn(
                'w-4 h-4 shrink-0 mt-0.5',
                toast.variant === 'error'
                  ? 'text-[var(--negative)]'
                  : toast.variant === 'info'
                    ? 'text-[var(--text-secondary)]'
                    : 'text-[var(--positive)]'
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {toast.title}
              </p>
              {toast.description && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {toast.description}
                </p>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast(toast.id);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--positive)] hover:bg-[var(--positive-soft)] transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  {toast.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 w-7 h-7 -mr-1 -mt-0.5 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
