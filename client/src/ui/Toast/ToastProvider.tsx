import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { IoAlertCircle, IoCheckmarkCircle, IoClose, IoInformationCircle, IoWarning } from 'react-icons/io5';
import { cx } from '../cx';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';
import styles from './Toast.module.css';

export type ToastTone = 'info' | 'success' | 'warn' | 'danger';

export type ToastOptions = {
  title: ReactNode;
  description?: ReactNode;
  tone?: ToastTone;
  /** ms before auto-dismiss; `0` keeps it until closed. Default 5000 (errors 8000). */
  duration?: number;
  action?: { label: string; onClick: () => void };
};

type ToastRecord = ToastOptions & { id: number; tone: ToastTone };

type ToastApi = {
  toast: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
  success: (title: ReactNode, description?: ReactNode) => number;
  error: (title: ReactNode, description?: ReactNode) => number;
  /** Compatibility alias: `push({ message, tone })`. */
  push: (input: { message: ReactNode; tone?: ToastTone; description?: ReactNode }) => number;
};

const ToastContext = createContext<ToastApi | null>(null);
const ICONS = { info: IoInformationCircle, success: IoCheckmarkCircle, warn: IoWarning, danger: IoAlertCircle } as const;

/** Mount once near the root (`main.tsx`). Toasts render in a polite live region bottom-right. */
export function ToastProvider({ children, max = 4 }: { children: ReactNode; max?: number }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const counter = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback((options: ToastOptions) => {
    const id = ++counter.current;
    const tone = options.tone ?? 'info';
    const duration = options.duration ?? (tone === 'danger' ? 8000 : 5000);
    setToasts((current) => [...current, { ...options, id, tone }].slice(-max));
    if (duration > 0) {
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
    }
    return id;
  }, [dismiss, max]);

  useEffect(() => {
    const active = timers.current;
    return () => { active.forEach(clearTimeout); active.clear(); };
  }, []);

  const api = useMemo<ToastApi>(() => ({
    toast,
    dismiss,
    success: (title, description) => toast({ title, description, tone: 'success' }),
    error: (title, description) => toast({ title, description, tone: 'danger' }),
    push: ({ message, tone, description }) => toast({ title: message, description, tone }),
  }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.region} role="region" aria-label="Notifications">
        {toasts.map((item) => {
          const Icon = ICONS[item.tone];
          return (
            <div key={item.id} className={cx(styles.toast, styles[item.tone])} role={item.tone === 'danger' ? 'alert' : 'status'}>
              <Icon className={styles.icon} aria-hidden />
              <div className={styles.text}>
                <div className={styles.title}>{item.title}</div>
                {item.description && <div className={styles.description}>{item.description}</div>}
                {item.action && (
                  <div className={styles.action}>
                    <Button size="sm" variant="secondary" onClick={() => { item.action?.onClick(); dismiss(item.id); }}>{item.action.label}</Button>
                  </div>
                )}
              </div>
              <IconButton label="Dismiss" icon={<IoClose />} size="sm" className={styles.close} onClick={() => dismiss(item.id)} />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}
