import { useEffect, useRef, useState } from "react";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { useToast } from "../../shared/ui/ToastProvider";

export type TimerMode = "focus" | "short_break" | "long_break";

interface TimerState {
  visible: boolean;
  minimized: boolean;
  mode: TimerMode;
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  soundEnabled: boolean;
  running: boolean;
  remainingSec: number;
  endAtMs: number | null;
  x: number;
  y: number;
}

const MODE_LABELS: Record<TimerMode, string> = {
  focus: "Tập trung",
  short_break: "Nghỉ ngắn",
  long_break: "Nghỉ dài",
};

function defaultState(): TimerState {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  return {
    visible: false,
    minimized: false,
    mode: "focus",
    focusMin: 25,
    shortBreakMin: 5,
    longBreakMin: 15,
    soundEnabled: true,
    running: false,
    remainingSec: 25 * 60,
    endAtMs: null,
    x: Math.max(24, vw - 104),
    y: Math.max(24, vh - 120),
  };
}

function loadTimerState(storageKey: string): TimerState {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<TimerState>;
    const merged: TimerState = { ...base, ...parsed };
    if (merged.running && merged.endAtMs) {
      const left = Math.max(0, Math.round((merged.endAtMs - Date.now()) / 1000));
      merged.remainingSec = left;
      if (left === 0) {
        merged.running = false;
        merged.endAtMs = null;
      }
    }
    return merged;
  } catch {
    return base;
  }
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.08, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.46);
    });
  } catch {
    // Ignore audio context restriction if user hasn't interacted yet.
  }
}

interface FloatingFocusTimerProps {
  userId: string;
  openSignal: number;
}

export function FloatingFocusTimer({ userId, openSignal }: FloatingFocusTimerProps) {
  const toast = useToast();
  const storageKey = `ros-focus-timer-v1:${userId || "default"}`;
  const [state, setState] = useState<TimerState>(() => loadTimerState(storageKey));
  const [panelOpen, setPanelOpen] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  useEffect(() => {
    setState(loadTimerState(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (openSignal > 0) {
      setState((prev) => ({ ...prev, visible: true, minimized: false }));
      setPanelOpen(true);
    }
  }, [openSignal]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, state]);

  useEffect(() => {
    if (!state.running || !state.endAtMs) return;
    const syncRemaining = () => {
      const left = Math.max(0, Math.round((state.endAtMs! - Date.now()) / 1000));
      if (left <= 0) {
        if (state.soundEnabled) playChime();
        toast.info(
          state.mode === "focus"
            ? "Hoàn thành phiên tập trung. Bạn có thể nghỉ ngắn."
            : "Hết giờ nghỉ, sẵn sàng cho phiên tập trung tiếp theo."
        );
        const nextMode: TimerMode = state.mode === "focus" ? "short_break" : "focus";
        const nextMin = nextMode === "focus" ? state.focusMin : state.shortBreakMin;
        setState((prev) => ({
          ...prev,
          running: false,
          endAtMs: null,
          mode: nextMode,
          remainingSec: nextMin * 60,
        }));
      } else {
        setState((prev) => (prev.remainingSec === left ? prev : { ...prev, remainingSec: left }));
      }
    };
    syncRemaining();
    const id = window.setInterval(syncRemaining, 500);
    return () => window.clearInterval(id);
  }, [state.running, state.endAtMs, state.soundEnabled, state.mode, state.focusMin, state.shortBreakMin, toast]);

  if (!state.visible) return null;

  const totalSec =
    (state.mode === "focus" ? state.focusMin : state.mode === "short_break" ? state.shortBreakMin : state.longBreakMin) * 60;
  const progress = totalSec > 0 ? Math.min(1, Math.max(0, (totalSec - state.remainingSec) / totalSec)) : 0;
  const radius = 29;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const mm = String(Math.floor(state.remainingSec / 60)).padStart(2, "0");
  const ss = String(state.remainingSec % 60).padStart(2, "0");

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: state.x,
      origY: state.y,
      moved: false,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
    const maxX = Math.max(12, window.innerWidth - 84);
    const maxY = Math.max(12, window.innerHeight - 84);
    const nx = Math.min(maxX, Math.max(12, dragRef.current.origX + dx));
    const ny = Math.min(maxY, Math.max(12, dragRef.current.origY + dy));
    setState((prev) => ({ ...prev, x: nx, y: ny }));
  }

  function onPointerUp() {
    if (dragRef.current && !dragRef.current.moved) {
      if (state.minimized) {
        setState((prev) => ({ ...prev, minimized: false }));
      } else {
        setPanelOpen((o) => !o);
      }
    }
    dragRef.current = null;
  }

  function switchMode(nextMode: TimerMode) {
    const mins = nextMode === "focus" ? state.focusMin : nextMode === "short_break" ? state.shortBreakMin : state.longBreakMin;
    setState((prev) => ({
      ...prev,
      mode: nextMode,
      running: false,
      endAtMs: null,
      remainingSec: mins * 60,
    }));
  }

  function toggleRun() {
    if (state.running) {
      setState((prev) => ({ ...prev, running: false, endAtMs: null }));
    } else {
      const sec = state.remainingSec > 0 ? state.remainingSec : totalSec;
      setState((prev) => ({
        ...prev,
        running: true,
        remainingSec: sec,
        endAtMs: Date.now() + sec * 1000,
      }));
    }
  }

  function resetTimer() {
    setState((prev) => ({
      ...prev,
      running: false,
      endAtMs: null,
      remainingSec: totalSec,
    }));
  }

  const panelLeft = state.x > window.innerWidth / 2 ? Math.max(12, state.x - 272) : Math.min(window.innerWidth - 276, state.x + 76);
  const panelTop = Math.min(window.innerHeight - 250, Math.max(12, state.y - 60));

  return (
    <>
      {panelOpen && !state.minimized && (
        <div
          role="dialog"
          aria-label="Điều khiển đồng hồ tập trung"
          style={{ position: "fixed", left: panelLeft, top: panelTop, zIndex: 9990 }}
          className="w-[260px] rounded-xl border border-[var(--border-subtle)] bg-[var(--card-bg)] p-3.5 shadow-lg space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-[13px] font-semibold text-[var(--text-primary)]">{MODE_LABELS[state.mode]}</strong>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm"
                title={state.soundEnabled ? "Tắt âm thanh thông báo" : "Bật âm thanh thông báo"}
                aria-label="Âm thanh hết giờ"
                onClick={() => setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
              >
                <span className="text-[11px] font-medium">{state.soundEnabled ? "🔊" : "🔇"}</span>
              </button>
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm"
                title="Thu gọn thành viên tròn nhỏ"
                aria-label="Thu gọn đồng hồ"
                onClick={() => {
                  setPanelOpen(false);
                  setState((prev) => ({ ...prev, minimized: true }));
                }}
              >
                <span className="text-sm leading-none">−</span>
              </button>
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm"
                title="Ẩn đồng hồ tập trung"
                aria-label="Ẩn đồng hồ"
                onClick={() => {
                  setPanelOpen(false);
                  setState((prev) => ({ ...prev, visible: false }));
                }}
              >
                <MaterialIcon name="close" size={14} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface-panel)] p-1">
            {(["focus", "short_break", "long_break"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`py-1 px-1.5 rounded-md border-0 cursor-pointer text-[11px] font-medium transition-colors ${
                  state.mode === m
                    ? "bg-[var(--selected-bg)] text-[var(--selected-fg)] font-semibold"
                    : "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

          <label className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Thời lượng (phút)</span>
            <input
              type="number"
              min={1}
              max={180}
              value={state.mode === "focus" ? state.focusMin : state.mode === "short_break" ? state.shortBreakMin : state.longBreakMin}
              onChange={(e) => {
                const val = Math.max(1, Math.min(180, Number(e.target.value) || 1));
                setState((prev) => ({
                  ...prev,
                  ...(prev.mode === "focus"
                    ? { focusMin: val }
                    : prev.mode === "short_break"
                      ? { shortBreakMin: val }
                      : { longBreakMin: val }),
                  ...(!prev.running ? { remainingSec: val * 60 } : {}),
                }));
              }}
              className="ros-input !w-20 !py-1 !px-2 !text-xs text-right tabular-nums"
            />
          </label>

          <div className="flex items-center gap-2 pt-0.5">
            <button type="button" onClick={toggleRun} className="ros-btn-primary flex-1 !min-h-[34px] !py-1 !text-xs">
              {state.running ? "Tạm dừng" : state.remainingSec < totalSec ? "Tiếp tục" : "Bắt đầu"}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="ros-btn-ghost !min-h-[34px] !py-1 !px-2.5 !text-xs"
              title="Đặt lại"
              aria-label="Đặt lại đồng hồ"
            >
              ↺
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        aria-label={`Đồng hồ tập trung ${mm}:${ss}, kéo để di chuyển hoặc bấm để điều khiển`}
        title="Kéo để di chuyển · Bấm để mở điều khiển"
        style={{
          position: "fixed",
          left: state.x,
          top: state.y,
          zIndex: 9991,
          touchAction: "none",
        }}
        className={`rounded-full border border-[var(--border-subtle)] bg-[var(--card-bg)] shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing select-none transition-transform hover:scale-[1.03] ${
          state.minimized ? "w-11 h-11" : "w-[68px] h-[68px]"
        }`}
      >
        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 68 68"
          aria-hidden="true"
        >
          <circle cx="34" cy="34" r={radius} fill="none" stroke="var(--border-subtle)" strokeWidth="3.5" />
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke="var(--action-primary)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="relative flex flex-col items-center leading-none">
          <span className={`font-semibold tabular-nums text-[var(--text-primary)] ${state.minimized ? "text-[10.5px]" : "text-[13px]"}`}>
            {mm}:{ss}
          </span>
          {!state.minimized && (
            <span className="text-[9px] text-[var(--text-secondary)] mt-0.5">
              {state.running ? MODE_LABELS[state.mode] : "Tạm dừng"}
            </span>
          )}
        </div>
      </button>
    </>
  );
}
