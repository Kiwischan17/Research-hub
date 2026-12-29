import { ButtonHTMLAttributes, ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MaterialIcon } from "./MaterialIcon";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: "sm" | "md";
  children: ReactNode;
}

export function IconButton({ label, size = "md", className = "", type = "button", children, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={rest.title ?? label}
      className={`ros-icon-btn ${size === "sm" ? "ros-icon-btn--sm" : ""} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

interface SlideDrawerProps {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
}

export function SlideDrawer({ open, onClose, eyebrow, title, description, children }: SlideDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="ros-slide-dialog"
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); closeRef.current(); }}
      onClick={(event) => { if (event.target === event.currentTarget) closeRef.current(); }}
    >
      <div className="ros-slide-content flex flex-col justify-between">
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div>
              {eyebrow && (
                <p className="font-technical text-[10px] uppercase tracking-widest text-[var(--action)] m-0 mb-1">
                  {eyebrow}
                </p>
              )}
              <h2 className="font-display text-2xl font-bold m-0 leading-tight">{title}</h2>
              {description && (
                <p className="text-xs text-[var(--text-muted)] mt-1.5 mb-0 leading-relaxed">{description}</p>
              )}
            </div>
            <IconButton label="Đóng bảng" onClick={onClose} autoFocus>
              <MaterialIcon name="close" size={18} />
            </IconButton>
          </div>

          <div>{children}</div>
        </div>

        <div className="px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface)] flex items-center justify-between font-technical text-[11px] text-[var(--text-muted)]">
          <span>Nhấn Esc để đóng</span>

        </div>
      </div>
    </dialog>
  );
}

/** Native dialog for existing centered forms; preserves form handlers and values. */
export function CenteredDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="ros-centered-dialog" aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="pm-modal">{children}</div>
    </dialog>
  );
}

type PillTone = "navy" | "mint" | "pink" | "amber" | "neutral";

const TONE_BY_VALUE: Record<string, PillTone> = {
  lead: "navy",
  owner: "navy",
  supervisor: "amber",
  shared_with_supervisor: "amber",
  waiting_supervisor: "amber",
  in_review: "amber",
  reading: "amber",
  medium: "neutral",
  member: "neutral",
  viewer: "neutral",
  project: "neutral",
  todo: "neutral",
  unread: "neutral",
  low: "neutral",
  planned: "neutral",
  done: "mint",
  synthesized: "mint",
  approved: "mint",
  achieved: "mint",
  resolved: "mint",
  in_progress: "navy",
  open: "navy",
  discussing: "navy",
  high: "pink",
  urgent: "pink",
  blocked: "pink",
  lead_only: "pink",
  missed: "pink",
};

export function StatusPill({ value, label }: { value: string; label?: string }) {
  const tone = TONE_BY_VALUE[value] ?? "neutral";
  return <span className={`ros-pill ros-pill-${tone}`}>{label ?? value}</span>;
}

export function CopyChip({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      title={`Sao chép ${text}`}
      className="inline-flex items-center gap-1 font-technical text-[11px] px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border)] cursor-pointer transition"
    >
      <MaterialIcon name={copied ? "check" : "copy"} size={12} />
      <span>{copied ? "Đã sao chép" : label ?? text}</span>
    </button>
  );
}

interface EditorialEmptyStateProps {
  variant?: "orbit" | "manuscript" | "timeline";
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EditorialEmptyState({
  variant = "orbit",
  title,
  description,
  actionLabel,
  onAction,
}: EditorialEmptyStateProps) {
  return (
    <div className="py-10 px-6 text-center flex flex-col items-center justify-center border border-dashed border-[var(--border-subtle)] rounded-xl bg-[var(--surface)]/60">
      <svg viewBox="0 0 180 96" className="w-36 h-20 mb-3" aria-hidden="true">
        <line x1="16" y1="48" x2="164" y2="48" stroke="currentColor" strokeOpacity="0.12" strokeDasharray="3 3" />
        {variant === "orbit" && (
          <>
            <ellipse cx="90" cy="48" rx="56" ry="20" transform="rotate(-12 90 48)" fill="none" stroke="#2A28AD" strokeWidth="1.5" strokeOpacity="0.55" />
            <circle cx="90" cy="48" r="14" fill="#2A28AD" fillOpacity="0.14" stroke="#2A28AD" strokeWidth="1.5" />
            <circle cx="90" cy="48" r="4.5" fill="#E23D8B" />
            <circle cx="138" cy="36" r="4" fill="#5DEA90" stroke="#151525" strokeWidth="1" />
          </>
        )}
        {variant === "manuscript" && (
          <>
            <rect x="46" y="18" width="42" height="58" rx="3" fill="#2A28AD" fillOpacity="0.08" stroke="#2A28AD" strokeWidth="1.4" />
            <rect x="92" y="18" width="42" height="58" rx="3" fill="#5DEA90" fillOpacity="0.18" stroke="#151525" strokeWidth="1.4" />
            <line x1="55" y1="32" x2="79" y2="32" stroke="#2A28AD" strokeWidth="1.4" />
            <line x1="55" y1="42" x2="75" y2="42" stroke="#2A28AD" strokeWidth="1.4" strokeOpacity="0.5" />
            <circle cx="113" cy="47" r="8" fill="#E23D8B" fillOpacity="0.85" />
          </>
        )}
        {variant === "timeline" && (
          <>
            <line x1="36" y1="52" x2="144" y2="52" stroke="#2A28AD" strokeWidth="1.5" />
            <circle cx="52" cy="52" r="6" fill="#5DEA90" stroke="#151525" strokeWidth="1.3" />
            <circle cx="90" cy="52" r="7" fill="#2A28AD" />
            <rect x="122" y="45" width="14" height="14" transform="rotate(45 129 52)" fill="#E23D8B" />
          </>
        )}
      </svg>

      <h3 className="font-display text-xl font-bold m-0">{title}</h3>
      <p className="text-xs text-[var(--text-muted)] max-w-sm mt-1 mb-0 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="ros-btn-primary mt-4">
          <MaterialIcon name="add" size={16} />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}

interface PortalMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  align?: "left" | "right";
  minWidth?: number;
  className?: string;
  children: ReactNode;
}

export function PortalMenu({
  open,
  anchorEl,
  onClose,
  align = "right",
  minWidth = 186,
  className = "",
  children,
}: PortalMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchorEl) {
      setPos(null);
      return;
    }
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect();
      const menuRect = menuRef.current?.getBoundingClientRect();
      const menuW = menuRect?.width || minWidth;
      const menuH = menuRect?.height || 180;
      const gap = 6;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let top = rect.bottom + gap;
      if (top + menuH > vh - 12 && rect.top - gap - menuH >= 12) {
        top = rect.top - gap - menuH;
      } else if (top + menuH > vh - 12) {
        top = Math.max(12, vh - 12 - menuH);
      }

      let left = align === "right" ? rect.right - menuW : rect.left;
      if (left + menuW > vw - 12) left = vw - 12 - menuW;
      if (left < 12) left = 12;

      setPos({ top, left });
    };

    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, anchorEl, align, minWidth]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (menuRef.current?.contains(target) || anchorEl?.contains(target)) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [open, anchorEl, onClose]);

  if (!open || !anchorEl || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        minWidth,
        zIndex: 9999,
        visibility: pos ? "visible" : "hidden",
      }}
      className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--card-bg)] py-1 text-left shadow-md ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}
