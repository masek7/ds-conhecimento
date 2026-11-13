import * as React from 'react';
import { AlertCircle, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastVariant = 'error' | 'success' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}

export interface ToastInput {
  variant?: ToastVariant;
  title: string;
  description?: string;
  durationMs?: number;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  notify: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  error: (title: string, description?: string) => string;
  success: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
}

const ToastContext = React.createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const timersRef = React.useRef<Map<string, number>>(new Map());

  const dismiss = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = React.useCallback(
    ({ variant = 'info', title, description, durationMs }: ToastInput) => {
      const id = `ds-toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, variant, title, description }]);

      const ttl = durationMs ?? (variant === 'error' ? 7000 : 4500);
      if (ttl > 0 && typeof window !== 'undefined') {
        const timer = window.setTimeout(() => {
          dismiss(id);
        }, ttl);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss]
  );

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  React.useEffect(() => {
    if (toasts.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const last = toasts[toasts.length - 1];
        if (last) dismiss(last.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toasts, dismiss]);

  const error = React.useCallback(
    (title: string, description?: string) => notify({ variant: 'error', title, description }),
    [notify]
  );
  const success = React.useCallback(
    (title: string, description?: string) => notify({ variant: 'success', title, description }),
    [notify]
  );
  const warning = React.useCallback(
    (title: string, description?: string) => notify({ variant: 'warning', title, description }),
    [notify]
  );
  const info = React.useCallback(
    (title: string, description?: string) => notify({ variant: 'info', title, description }),
    [notify]
  );

  const value = React.useMemo<ToastContextValue>(
    () => ({ toasts, notify, dismiss, error, success, warning, info }),
    [toasts, notify, dismiss, error, success, warning, info]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

const FALLBACK_TOAST_CONTEXT: ToastContextValue = {
  toasts: [],
  notify: () => '',
  dismiss: () => {},
  error: () => '',
  success: () => '',
  warning: () => '',
  info: () => '',
};

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  return ctx ?? FALLBACK_TOAST_CONTEXT;
}

const variantStyles: Record<
  ToastVariant,
  { container: string; iconWrap: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  error: {
    container: 'border-danger/40 bg-surface-elevated text-ink',
    iconWrap: 'bg-danger-bg text-danger',
    Icon: AlertCircle,
  },
  success: {
    container: 'border-emerald-500/35 bg-surface-elevated text-ink',
    iconWrap: 'bg-success-bg text-success',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'border-amber-500/35 bg-surface-elevated text-ink',
    iconWrap: 'bg-warning-bg text-warning',
    Icon: AlertTriangle,
  },
  info: {
    container: 'border-border-default bg-surface-elevated text-ink',
    iconWrap: 'bg-surface-tertiary text-ink-secondary',
    Icon: Info,
  },
};

export function ToastViewport() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Notificações do DS Conhecimento"
      className="pointer-events-none fixed right-4 bottom-16 z-[70] flex w-full max-w-sm flex-col gap-2 sm:right-6"
    >
      {toasts.map((item) => {
        const style = variantStyles[item.variant];
        const Icon = style.Icon;
        const isError = item.variant === 'error';

        return (
          <div
            key={item.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-xl transition-all animate-in fade-in slide-in-from-bottom-2 duration-150',
              style.container
            )}
          >
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                style.iconWrap
              )}
            >
              <Icon className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold leading-snug text-ink">{item.title}</p>
                <span className="shrink-0 font-display text-[9px] font-semibold uppercase tracking-wider text-ink-muted">
                  DS Conhecimento
                </span>
              </div>
              {item.description ? (
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {item.description}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              aria-label="Fechar notificação"
              onClick={() => dismiss(item.id)}
              className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
