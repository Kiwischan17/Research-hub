import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { MaterialIcon, MaterialIconName } from "./MaterialIcon";

export type ToastTone = "success" | "error" | "warning" | "info";

interface ToastEntry {
  id: string;
  tone: ToastTone;
  message: string;
  closing?: boolean;
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_ICON: Record<ToastTone, MaterialIconName> = {
  success: "check",
  error: "close",
  warning: "info",
  info: "info",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const timers = useRef<Map<string, number>>(new Map());
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = regionRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el) return;
    try {
      if (toasts.length > 0) {
        if (el.matches?.(":popover-open")) el.hidePopover?.();
        el.showPopover?.();
      } else if (el.matches?.(":popover-open")) {
        el.hidePopover?.();
      }
    } catch {
      // fallback to z-index when popover API is unavailable
    }
  }, [toasts.length]);

  const dismiss = useCallback((id: string) => {
    const existing = timers.current.get(id);
    if (existing) {
      window.clearTimeout(existing);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 240);
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const text = message.trim();
      if (!text) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const duration = tone === "error" ? 6500 : 3600;
      setToasts((prev) => [...prev.slice(-3), { id, tone, message: text }]);
      const timer = window.setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
    },
    [dismiss]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      notify,
      success: (m: string) => notify(m, "success"),
      error: (m: string) => notify(m, "error"),
      warning: (m: string) => notify(m, "warning"),
      info: (m: string) => notify(m, "info"),
      dismiss,
    }),
    [notify, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div ref={regionRef} popover="manual" className="ros-toast-region" aria-label="Thông báo thao tác">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="ros-toast"
            data-tone={t.tone}
            data-closing={t.closing ? "true" : "false"}
            role={t.tone === "error" ? "alert" : "status"}
            aria-live={t.tone === "error" ? "assertive" : "polite"}
          >
            <span className="ros-toast-icon" aria-hidden="true">
              <MaterialIcon name={TONE_ICON[t.tone]} size={15} />
            </span>
            <span className="ros-toast-msg">{t.message}</span>
            <button
              type="button"
              className="ros-toast-close"
              onClick={() => dismiss(t.id)}
              aria-label="Đóng thông báo"
            >
              <MaterialIcon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      notify: () => {},
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {},
      dismiss: () => {},
    };
  }
  return ctx;
}
