import { useEffect, useId, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import "./personal-tools.css";

export function PersonalToolsMenu() {
  const { openFocusTimer } = useOutletContext<{ openFocusTimer: () => void }>();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div
      className="ros-personal-tools"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="ros-personal-tools-trigger"
        aria-label="Công cụ cá nhân"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((previous) => !previous)}
      >
        <MaterialIcon name="apps" size={20} />
        <span>Công cụ</span>
        <MaterialIcon name="chevronDown" size={16} />
      </button>
      <div id={menuId} className="ros-personal-tools-menu" hidden={!open}>
        <Link to="/toolkit/notebook" onClick={() => setOpen(false)}>
          <MaterialIcon name="library" size={19} />
          <span>Sổ tay nghiên cứu</span>
        </Link>
        <Link to="/toolkit/map" onClick={() => setOpen(false)}>
          <MaterialIcon name="accountTree" size={19} />
          <span>Research Map</span>
        </Link>
        <Link to="/library?nav=pinned" onClick={() => setOpen(false)}>
          <MaterialIcon name="pin" size={19} />
          <span>Tài liệu trọng tâm</span>
        </Link>
        <button type="button" onClick={() => {
          setOpen(false);
          openFocusTimer();
          trigger.current?.focus();
        }}>
          <MaterialIcon name="timer" size={19} />
          <span>Đồng hồ tập trung</span>
        </button>
      </div>
    </div>
  );
}
