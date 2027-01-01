import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'error' | 'info';
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Single-slot FIFO toast queue: only 1 toast is visible on screen at a time
 * so notifications never pile up into a tall vertical stack.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState<ToastMessage | null>(null);
  const queueRef = useRef<ToastMessage[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const advanceQueue = useCallback(() => {
    clearTimer();
    const next = queueRef.current.shift() ?? null;
    if (!next) {
      setActive(null);
      return;
    }
    startedAtRef.current = Date.now();
    setActive(next);
    const hasMore = queueRef.current.length > 0;
    const duration =
      next.durationMs ??
      (next.actionLabel ? 5500 : hasMore ? 1200 : 3200);
    timerRef.current = window.setTimeout(() => {
      advanceQueue();
    }, duration);
  }, [clearTimer]);

  const dismissToast = useCallback(
    (id: string) => {
      setActive((current) => {
        if (current && current.id === id) {
          window.setTimeout(() => advanceQueue(), 0);
          return null;
        }
        queueRef.current = queueRef.current.filter((t) => t.id !== id);
        return current;
      });
    },
    [advanceQueue]
  );

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const msg: ToastMessage = { ...toast, id };
      if (queueRef.current.length >= 5) {
        queueRef.current.shift();
      }
      queueRef.current.push(msg);

      setActive((current) => {
        if (!current) {
          window.setTimeout(() => advanceQueue(), 0);
          return current;
        }
        // Shorten current non-action toast so queued notifications flow briskly
        if (!current.actionLabel) {
          const elapsed = Date.now() - startedAtRef.current;
          const remaining = Math.max(180, 900 - elapsed);
          clearTimer();
          timerRef.current = window.setTimeout(() => {
            advanceQueue();
          }, remaining);
        }
        return current;
      });
    },
    [advanceQueue, clearTimer]
  );

  useEffect(() => {
    return () => {
      clearTimer();
      queueRef.current = [];
    };
  }, [clearTimer]);

  const toasts = useMemo(() => (active ? [active] : []), [active]);

  const value = useMemo<ToastContextValue>(
    () => ({ toasts, pushToast, dismissToast }),
    [toasts, pushToast, dismissToast]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
