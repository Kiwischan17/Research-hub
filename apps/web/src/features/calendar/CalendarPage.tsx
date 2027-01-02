import { FormEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toSafeExternalUrl } from "../../shared/lib/safeUrl";
import { CalendarEventItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { ResourcePicker } from "../../shared/ui/ResourcePicker";
import { useToast } from "../../shared/ui/ToastProvider";
import { buildEntityUrl } from "../../shared/lib/deepLinks";

type CalView = "day" | "week" | "month" | "agenda" | "timeline";
type PollGridMode = "mine" | "group";

const POLL_DAYS = ["T2", "T3", "T4", "T5", "T6"];
const POLL_HOURS = ["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

interface OrbitItem {
  id: string;
  kind: "meeting" | "deadline" | "milestone";
  title: string;
  startIso: string;
  endIso?: string;
  eventRef?: CalendarEventItem;
}

type EventCardVariant = "compact" | "standard" | "expanded";

function CalendarEventCard({
  item,
  variant,
  selected,
  onSelect,
}: {
  item: OrbitItem;
  variant: EventCardVariant;
  selected: boolean;
  onSelect: (it: OrbitItem) => void;
}) {
  const timeLabel = new Date(item.startIso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const endLabel = item.endIso ? new Date(item.endIso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : null;
  const kindLabel = item.kind === "meeting" ? "Cuộc họp" : item.kind === "deadline" ? "Hạn nộp" : "Cột mốc";

  return (
    <button
      type="button"
      className="m04-ev-card"
      data-variant={variant}
      data-kind={item.kind}
      data-selected={selected}
      aria-pressed={selected}
      onClick={() => onSelect(item)}
    >
      {variant === "compact" ? (
        <>
          <span className="m04-ev-dot" aria-hidden="true" />
          <span className="m04-ev-time">{timeLabel}</span>
          <span className="m04-ev-title">{item.title}</span>
        </>
      ) : variant === "standard" ? (
        <>
          <div className="m04-ev-meta">
            <span className="m04-ev-kind">
              <span className="m04-ev-dot" aria-hidden="true" />
              {kindLabel}
            </span>
            <span className="m04-ev-time">{endLabel ? `${timeLabel}–${endLabel}` : timeLabel}</span>
          </div>
          <div className="m04-ev-title">{item.title}</div>
        </>
      ) : (
        <>
          <div className="m04-ev-time-col">
            <span className="m04-ev-time">{timeLabel}</span>
            {endLabel ? <span className="m04-ev-time-end">→ {endLabel}</span> : null}
          </div>
          <div className="m04-ev-body">
            <div className="m04-ev-meta">
              <span className="m04-ev-kind">
                <span className="m04-ev-dot" aria-hidden="true" />
                {kindLabel}
              </span>
            </div>
            <div className="m04-ev-title">{item.title}</div>
          </div>
        </>
      )}
    </button>
  );
}

const WEEKDAYS_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
const HOUR_HEIGHT = 44;

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfWeekMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - dow);
  return copy;
}

function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseSlotToRange(slotLabel: string, baseDate: Date): { start: Date; end: Date } {
  const timeMatch = slotLabel.match(/(\d{1,2})[:h](\d{2})?/i);
  const hour = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 9;
  const min = timeMatch && timeMatch[2] ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;

  const dayMatch = slotLabel.match(/thứ\s*([2-7])|chủ\s*nhật|cn/i);
  const target = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), hour, min);
  if (dayMatch) {
    const desiredDow = /chủ|cn/i.test(dayMatch[0]) ? 0 : Number(dayMatch[1]) - 1; // Sun=0, Mon=1..Sat=6
    const diff = (desiredDow - target.getDay() + 7) % 7;
    target.setDate(target.getDate() + diff);
  }
  const end = new Date(target.getTime() + 60 * 60 * 1000);
  return { start: target, end };
}

export function CalendarPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const [projectId, setProjectId] = useState("");
  const [view, setView] = useState<CalView>("week");
  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  });
  const [kindFilter, setKindFilter] = useState<{ meeting: boolean; deadline: boolean; milestone: boolean }>({
    meeting: true,
    deadline: true,
    milestone: true,
  });

  // Toolbar interactive state (2-row Google Calendar-inspired layout)
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [showWeekends, setShowWeekends] = useState(true);

  // Contextual right panel (Event / Meeting Workspace OR Poll History)
  const [selectedItem, setSelectedItem] = useState<OrbitItem | null>(null);
  const [pollHistoryOpen, setPollHistoryOpen] = useState(false);
  // Separate clean Create Meeting popup, Create Event popup & Unified Availability Poll popup
  const [createKind, setCreateKind] = useState<"meeting" | "personal" | null>(null);
  const [pendingConfirmPollId, setPendingConfirmPollId] = useState<string | null>(null);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollGridMode, setPollGridMode] = useState<PollGridMode>("mine");
  const [activePollId, setActivePollId] = useState<string>("");
  const [showPersonalOverlay, setShowPersonalOverlay] = useState(false);
  const [inlineNewPollOpen, setInlineNewPollOpen] = useState(false);
  const [dragPaint, setDragPaint] = useState<{ active: boolean; mode: "add" | "remove" }>({ active: false, mode: "add" });
  const [selectedGroupSlot, setSelectedGroupSlot] = useState<string | null>(null);

  // Create Event form
  const [evTitle, setEvTitle] = useState("");
  const [evStart, setEvStart] = useState("");
  const [evEnd, setEvEnd] = useState("");
  const [evUrl, setEvUrl] = useState("");

  // Create Poll form
  const [pollTitle, setPollTitle] = useState("");
  const [pollSlots, setPollSlots] = useState("Thứ 5 14:00, Thứ 6 09:30, Thứ 7 10:00");
  const [selectedSlotsByPoll, setSelectedSlotsByPoll] = useState<Record<string, string[]>>({});

  // Meeting Workspace (3-stage minutes inside Contextual Event Panel)
  const [agenda, setAgenda] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState("");
  const [decisionsText, setDecisionsText] = useState("");

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find((p) => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const events = useQuery({
    queryKey: ["events", projectId],
    queryFn: () => researchApi.listEvents(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  useEffect(() => {
    const reqEvent = new URLSearchParams(location.search).get("event");
    if (reqEvent && events.isSuccess) {
      const found = (events.data ?? []).find((ev) => ev.id === reqEvent);
      if (found) {
        setSelectedItem({
          id: found.id,
          kind: "meeting",
          title: found.title,
          startIso: found.start_at,
          endIso: found.end_at,
          eventRef: found,
        });
      } else {
        toast.warning("Không tìm thấy cuộc họp/sự kiện được yêu cầu hoặc bạn không có quyền truy cập.");
      }
    }
  }, [location.search, events.isSuccess, events.data]);
  const polls = useQuery({
    queryKey: ["polls", projectId],
    queryFn: () => researchApi.listPolls(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const members = useQuery({
    queryKey: ["project-members", projectId],
    queryFn: () => researchApi.listProjectMembers(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const tasks = useQuery({
    queryKey: ["tasks", projectId],
    queryFn: () => researchApi.listTasks(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const milestones = useQuery({
    queryKey: ["milestones", projectId],
    queryFn: () => researchApi.listMilestones(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const selectedEvent = selectedItem?.eventRef ?? null;
  const minutes = useQuery({
    queryKey: ["minutes", projectId, selectedEvent?.id],
    queryFn: () => researchApi.getMinutes(projectId, selectedEvent!.id),
    enabled: Boolean(projectId && selectedEvent),
    retry: false,
  });

  useEffect(() => {
    if (selectedItem) setPollHistoryOpen(false);
  }, [selectedItem]);

  useEffect(() => {
    if (minutes.data) {
      setAgenda(minutes.data.agenda ?? "");
      setNotes(minutes.data.notes ?? "");
      setFeedback(minutes.data.supervisor_feedback ?? "");
      setDecisionsText((minutes.data.decisions ?? []).join("\n"));
    } else {
      setAgenda("");
      setNotes("");
      setFeedback("");
      setDecisionsText("");
    }
  }, [minutes.data, selectedEvent?.id]);

  const createEventMut = useMutation({
    mutationFn: () =>
      researchApi.createEvent(projectId, {
        title: evTitle.trim(),
        event_type: createKind === "personal" ? "personal" : "meeting",
        start_at: new Date(evStart).toISOString(),
        end_at: new Date(evEnd).toISOString(),
        meeting_url: createKind === "meeting" ? evUrl.trim() || undefined : undefined,
      }),
    onSuccess: (created) => {
      const wasMeeting = createKind === "meeting";
      const pollToClose = wasMeeting ? pendingConfirmPollId : null;
      setEvTitle("");
      setEvStart("");
      setEvEnd("");
      setEvUrl("");
      setCreateKind(null);
      setPendingConfirmPollId(null);
      setSelectedItem({
        id: created.id,
        kind: "meeting",
        title: created.title,
        startIso: created.start_at,
        endIso: created.end_at,
        eventRef: created,
      });
      if (pollToClose) {
        closePollMut.mutate(pollToClose);
        toast.success("Đã chốt lịch họp trên lịch và chuyển khảo sát vào lịch sử.");
      } else {
        toast.success(wasMeeting ? "Đã tạo lịch họp mới." : "Đã tạo sự kiện mới.");
      }
      queryClient.invalidateQueries({ queryKey: ["events", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const closePollMut = useMutation({
    mutationFn: (pollId: string) => researchApi.updatePollStatus(projectId, pollId, "confirmed"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["polls", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createPollMut = useMutation({
    mutationFn: () =>
      researchApi.createPoll(projectId, {
        title: pollTitle.trim(),
        candidate_slots: pollSlots.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      setPollTitle("");
      setInlineNewPollOpen(false);
      toast.success("Đã mở khảo sát thời gian rảnh.");
      queryClient.invalidateQueries({ queryKey: ["polls", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const respondPollMut = useMutation({
    mutationFn: ({ pollId, slots }: { pollId: string; slots: string[] }) =>
      researchApi.respondPoll(projectId, pollId, slots),
    onSuccess: () => {
      toast.success("Đã lưu thời gian rảnh của bạn.");
      queryClient.invalidateQueries({ queryKey: ["polls", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const saveMinutesMut = useMutation({
    mutationFn: () =>
      researchApi.saveMinutes(projectId, selectedEvent!.id, {
        agenda,
        notes,
        supervisor_feedback: feedback,
        decisions: decisionsText.split("\n").map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      toast.success("Đã lưu nội dung và biên bản cuộc họp.");
      queryClient.invalidateQueries({ queryKey: ["minutes", projectId, selectedEvent?.id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function togglePollSlot(pollId: string, slot: string) {
    setSelectedSlotsByPoll((prev) => {
      const current = prev[pollId] ?? [];
      const exists = current.includes(slot);
      return { ...prev, [pollId]: exists ? current.filter((s) => s !== slot) : [...current, slot] };
    });
  }

  function openCreateAt(date: Date, hour = 9, kind: "meeting" | "personal" = "meeting") {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0);
    const end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour + 1, 0);
    setEvStart(toLocalInputValue(start));
    setEvEnd(toLocalInputValue(end));
    setCreateKind(kind);
  }

  function applySlotToEvent(slotLabel: string, pollTitleHint?: string, pollId?: string) {
    const { start, end } = parseSlotToRange(slotLabel, anchorDate);
    setEvStart(toLocalInputValue(start));
    setEvEnd(toLocalInputValue(end));
    if (!evTitle.trim() && pollTitleHint) setEvTitle(pollTitleHint);
    setPendingConfirmPollId(pollId ?? null);
    setPollModalOpen(false);
    setCreateKind("meeting");
    toast.info(`Đã chọn khung giờ "${slotLabel}" vào biểu mẫu tạo lịch họp.`);
  }

  function shiftAnchor(dir: -1 | 1) {
    const d = new Date(anchorDate);
    if (view === "day") d.setDate(d.getDate() + dir);
    else if (view === "week") d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    setAnchorDate(d);
  }

  function onSubmitCreate(e: FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    if (evTitle.trim() && evStart && evEnd) {
      createEventMut.mutate();
    }
  }

  const openPolls = useMemo(() => (polls.data ?? []).filter((p) => p.status === "open"), [polls.data]);
  const closedPolls = useMemo(() => (polls.data ?? []).filter((p) => p.status !== "open"), [polls.data]);
  const totalInvited = members.data?.length ?? 0;

  const activePoll = useMemo(() => {
    const list = polls.data ?? [];
    return list.find((p) => p.id === activePollId) ?? openPolls[0] ?? null;
  }, [polls.data, activePollId, openPolls]);

  function setPollSlotState(pollId: string, slot: string, shouldSelect: boolean) {
    setSelectedSlotsByPoll((prev) => {
      const current = prev[pollId] ?? [];
      const exists = current.includes(slot);
      if (shouldSelect && !exists) return { ...prev, [pollId]: [...current, slot] };
      if (!shouldSelect && exists) return { ...prev, [pollId]: current.filter((s) => s !== slot) };
      return prev;
    });
  }

  // Chronological items from real API data
  const orbitItems = useMemo<OrbitItem[]>(() => {
    const items: OrbitItem[] = [];
    if (kindFilter.meeting) {
      (events.data ?? []).forEach((ev) => {
        items.push({ id: ev.id, kind: "meeting", title: ev.title, startIso: ev.start_at, endIso: ev.end_at, eventRef: ev });
      });
    }
    if (kindFilter.deadline) {
      (tasks.data ?? []).forEach((t) => {
        if (t.due_at && !t.deleted_at && !t.is_archived && t.status !== "cancelled") {
          items.push({ id: `task-${t.id}`, kind: "deadline", title: t.title, startIso: t.due_at });
        }
      });
    }
    if (kindFilter.milestone) {
      (milestones.data ?? []).forEach((m) => {
        if (m.due_at) items.push({ id: `ms-${m.id}`, kind: "milestone", title: m.title, startIso: m.due_at });
      });
    }
    const q = searchQuery.trim().toLowerCase();
    const filtered = q ? items.filter((it) => it.title.toLowerCase().includes(q)) : items;
    return filtered.sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());
  }, [events.data, tasks.data, milestones.data, kindFilter, searchQuery]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, OrbitItem[]>();
    orbitItems.forEach((it) => {
      const k = it.startIso.slice(0, 10);
      map.set(k, [...(map.get(k) ?? []), it]);
    });
    return map;
  }, [orbitItems]);

  const weekDays = useMemo(() => {
    const mon = startOfWeekMonday(anchorDate);
    const todayKey = toDateKey(new Date());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      const key = toDateKey(d);
      return { date: d, key, label: WEEKDAYS_SHORT[i], dayNum: d.getDate(), isToday: key === todayKey };
    });
  }, [anchorDate]);

  const miniMonthDays = useMemo(() => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const startOffset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - startOffset);
    const todayKey = toDateKey(new Date());
    const anchorKey = toDateKey(anchorDate);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = toDateKey(d);
      return {
        date: d,
        key,
        dayNum: d.getDate(),
        inMonth: d.getMonth() === anchorDate.getMonth(),
        isToday: key === todayKey,
        isSelected: key === anchorKey,
      };
    });
  }, [anchorDate]);

  const monthHeading = new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(anchorDate);
  const anchorKey = toDateKey(anchorDate);
  const dayItems = itemsByDay.get(anchorKey) ?? [];
  const isLoading = projects.isLoading || events.isLoading;

  return (
    <div className="m04-unified-shell">
      {/* Fixed 2-Row Google Calendar-inspired Toolbar */}
      <header className="m04-toolbar">
        {/* Row 1: Hôm nay, mũi tên điều hướng, tiêu đề thời gian & bộ chọn chế độ xem */}
        <div className="m04-toolbar-row">
          <div className="m04-toolbar-left">
            <h1 className="font-display text-2xl font-bold m-0 pr-1">Lịch</h1>
            <button
              type="button"
              className="ros-btn-ghost !min-h-[32px] !py-1 !px-3.5 !text-xs !rounded-full"
              onClick={() => {
                const n = new Date();
                setAnchorDate(new Date(n.getFullYear(), n.getMonth(), n.getDate()));
              }}
            >
              Hôm nay
            </button>
            <div className="m04-nav-group">
              <button type="button" className="m04-icon-btn" onClick={() => shiftAnchor(-1)} aria-label="Khoảng trước">
                ‹
              </button>
              <button type="button" className="m04-icon-btn" onClick={() => shiftAnchor(1)} aria-label="Khoảng sau">
                ›
              </button>
            </div>
            <strong className="text-base font-semibold capitalize px-1 text-[var(--text-primary)]">{monthHeading}</strong>
          </div>

          <div className="m04-toolbar-right">
            <div className="m02-view-switch" role="group" aria-label="Chế độ xem lịch">
              {(
                [
                  { id: "day", label: "Ngày" },
                  { id: "week", label: "Tuần" },
                  { id: "month", label: "Tháng" },
                  { id: "agenda", label: "Lịch biểu" },
                  { id: "timeline", label: "Dòng thời gian" },
                ] as const
              ).map((v) => (
                <button key={v.id} type="button" aria-pressed={view === v.id} data-active={view === v.id} onClick={() => setView(v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Nút + Tạo bên trái; Tìm kiếm, Bộ lọc & Cài đặt bên phải */}
        <div className="m04-toolbar-row">
          <div className="m04-toolbar-left relative">
            <button
              type="button"
              className="m04-create-pill"
              aria-expanded={createMenuOpen}
              aria-haspopup="menu"
              onClick={() => {
                setCreateMenuOpen((v) => !v);
                setFilterMenuOpen(false);
                setSettingsMenuOpen(false);
              }}
            >
              <MaterialIcon name="add" size={16} />
              <span>Tạo</span>
              <MaterialIcon name="chevronDown" size={15} />
            </button>

            {createMenuOpen && (
              <div className="m04-popover left-0" role="menu" aria-label="Tạo mới trên lịch">
                <button
                  type="button"
                  role="menuitem"
                  className="m04-popover-item"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    openCreateAt(anchorDate, 9, "meeting");
                  }}
                >
                  <span>Sự kiện</span>
                  <span className="text-[10.5px] text-[var(--text-secondary)]">Cuộc họp</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="m04-popover-item"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    openCreateAt(anchorDate, 9, "personal");
                  }}
                >
                  <span>Sự kiện cá nhân</span>
                  <span className="text-[10.5px] text-[var(--text-secondary)]">Ghi chú</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="m04-popover-item"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setInlineNewPollOpen(true);
                    setPollModalOpen(true);
                  }}
                >
                  <span>Khảo sát giờ họp</span>
                  <span className="text-[10.5px] text-[var(--text-secondary)]">Tìm giờ chung</span>
                </button>
              </div>
            )}
          </div>

          <div className="m04-toolbar-right">
            {searchOpen && (
              <div className="flex items-center gap-1.5">
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm sự kiện, hạn nộp..."
                  className="ros-input !h-8 !py-1 !px-2.5 !text-xs !w-48 sm:!w-56"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="m04-icon-btn !w-7 !h-7"
                    onClick={() => setSearchQuery("")}
                    aria-label="Xóa từ khóa"
                  >
                    <MaterialIcon name="close" size={14} />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              className="m04-icon-btn"
              aria-label="Tìm kiếm trên lịch"
              aria-expanded={searchOpen}
              title="Tìm kiếm"
              onClick={() => {
                setSearchOpen((v) => !v);
                setCreateMenuOpen(false);
                setFilterMenuOpen(false);
                setSettingsMenuOpen(false);
              }}
            >
              <MaterialIcon name="search" size={18} />
            </button>

            <div className="relative">
              <button
                type="button"
                className="m04-icon-btn"
                aria-label="Bộ lọc lịch"
                aria-expanded={filterMenuOpen}
                title="Bộ lọc"
                onClick={() => {
                  setFilterMenuOpen((v) => !v);
                  setCreateMenuOpen(false);
                  setSettingsMenuOpen(false);
                }}
              >
                <MaterialIcon name="filter" size={18} />
                {(!kindFilter.meeting || !kindFilter.deadline || !kindFilter.milestone) && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--brand-intense-hot-pink)]" />
                )}
              </button>

              {filterMenuOpen && (
                <div className="m04-popover right-0 !p-3 space-y-3" role="dialog" aria-label="Bộ lọc lịch">
                  <label className="block space-y-1 text-xs">
                    <span className="text-[10.5px] uppercase font-semibold text-[var(--text-secondary)]">Đề tài</span>
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="ros-input !py-1.5 !text-xs font-semibold"
                    >
                      {(projects.data ?? []).map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </label>
                  <div className="space-y-1.5 text-xs pt-1 border-t border-[var(--border-subtle)]">
                    <span className="text-[10.5px] uppercase font-semibold text-[var(--text-secondary)] block">Loại hiển thị</span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={kindFilter.meeting} onChange={(e) => setKindFilter((f) => ({ ...f, meeting: e.target.checked }))} />
                      <span>Cuộc họp</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={kindFilter.deadline} onChange={(e) => setKindFilter((f) => ({ ...f, deadline: e.target.checked }))} />
                      <span>Hạn nộp công việc</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={kindFilter.milestone} onChange={(e) => setKindFilter((f) => ({ ...f, milestone: e.target.checked }))} />
                      <span>Cột mốc</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                className="m04-icon-btn"
                aria-label="Cài đặt lịch"
                aria-expanded={settingsMenuOpen}
                title="Cài đặt"
                onClick={() => {
                  setSettingsMenuOpen((v) => !v);
                  setCreateMenuOpen(false);
                  setFilterMenuOpen(false);
                }}
              >
                <MaterialIcon name="settings" size={18} />
              </button>

              {settingsMenuOpen && (
                <div className="m04-popover right-0 !p-3 space-y-2.5 text-xs" role="dialog" aria-label="Cài đặt hiển thị lịch">
                  <span className="text-[10.5px] uppercase font-semibold text-[var(--text-secondary)] block">Cài đặt lịch</span>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span>Hiển thị cuối tuần</span>
                    <input type="checkbox" checked={showWeekends} onChange={(e) => setShowWeekends(e.target.checked)} />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span>Đối chiếu lịch cá nhân</span>
                    <input type="checkbox" checked={showPersonalOverlay} onChange={(e) => setShowPersonalOverlay(e.target.checked)} />
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main 3-Zone Workspace (Sample 01 — Notion Calendar) */}
      <div className={`m04-workspace ${selectedItem || pollHistoryOpen ? "has-panel" : ""}`}>
        {/* Left Compact Mini-Calendar & Filters (Google Calendar flat style) */}
        <aside className="m04-left-rail" aria-label="Bộ lọc và lịch tháng nhỏ">
          <div className="px-1 py-1 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="capitalize">{monthHeading}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="m04-mini-nav"
                  onClick={() => setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1))}
                  aria-label="Tháng trước"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="m04-mini-nav"
                  onClick={() => setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1))}
                  aria-label="Tháng sau"
                >
                  ›
                </button>
              </div>
            </div>
            <div className="m04-mini-grid">
              {WEEKDAYS_SHORT.map((w) => (
                <span key={w} className="m04-mini-wd">{w}</span>
              ))}
              {miniMonthDays.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  data-muted={!d.inMonth}
                  data-today={d.isToday}
                  data-selected={d.isSelected}
                  className="m04-mini-day"
                  onClick={() => setAnchorDate(d.date)}
                >
                  {d.dayNum}
                </button>
              ))}
            </div>
          </div>

          <div className="px-1 pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <label className="block space-y-1 text-xs font-semibold">
              <span className="text-[11px] uppercase font-technical text-[var(--text-secondary)]">Đề tài</span>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setSelectedItem(null);
                }}
                className="ros-input !py-1.5 !text-xs"
                aria-label="Chọn đề tài"
              >
                {(!projects.data || projects.data.length === 0) && <option value="">Chưa có đề tài</option>}
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <span className="text-[11px] uppercase font-technical text-[var(--text-secondary)] block">Hiển thị</span>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  style={{ accentColor: "#426582" }}
                  checked={kindFilter.meeting}
                  onChange={(e) => setKindFilter((f) => ({ ...f, meeting: e.target.checked }))}
                />
                <span className="w-2 h-2 rounded-full bg-[#426582]" />
                <span>Cuộc họp</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  style={{ accentColor: "#796124" }}
                  checked={kindFilter.deadline}
                  onChange={(e) => setKindFilter((f) => ({ ...f, deadline: e.target.checked }))}
                />
                <span className="w-2 h-2 rounded-full bg-[#796124]" />
                <span>Hạn nộp công việc</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  style={{ accentColor: "#45654B" }}
                  checked={kindFilter.milestone}
                  onChange={(e) => setKindFilter((f) => ({ ...f, milestone: e.target.checked }))}
                />
                <span className="w-2 h-2 rounded-full bg-[#45654B]" />
                <span>Cột mốc</span>
              </label>
            </div>
          </div>

          {/* Compact widget: Tìm giờ họp chung (flat Google Calendar style) */}
          <div className="px-1 pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase font-technical font-semibold text-[var(--text-secondary)] tracking-wide">
                Tìm giờ họp chung
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedItem(null);
                    setPollHistoryOpen((v) => !v);
                  }}
                  className={`text-[11px] font-medium whitespace-nowrap bg-transparent border-0 cursor-pointer px-1.5 py-0.5 rounded transition-colors ${
                    pollHistoryOpen
                      ? "text-[var(--action-primary)] bg-[var(--surface-muted)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                  title="Xem lịch sử khảo sát"
                >
                  {closedPolls.length > 0 ? `Lịch sử (${closedPolls.length})` : "Lịch sử"}
                </button>
                <button
                  type="button"
                  aria-label="Tạo khảo sát"
                  title="Tạo khảo sát mới"
                  onClick={() => {
                    setInlineNewPollOpen(true);
                    setPollModalOpen(true);
                  }}
                  className="w-6 h-6 rounded-md border-0 bg-transparent hover:bg-[var(--surface-muted)] hover:text-[var(--action-primary)] text-[var(--text-secondary)] grid place-items-center cursor-pointer transition-colors"
                >
                  <MaterialIcon name="add" size={16} />
                </button>
              </div>
            </div>

            {openPolls.length === 0 ? (
              <div className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-[var(--text-secondary)]">Chưa có khảo sát đang mở.</span>
                <button
                  type="button"
                  onClick={() => {
                    setInlineNewPollOpen(true);
                    setPollModalOpen(true);
                  }}
                  className="text-[11px] font-semibold text-[var(--action-primary)] bg-transparent border-0 cursor-pointer p-0 shrink-0"
                >
                  + Tạo khảo sát
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {openPolls.map((p) => {
                  const statusLabel =
                    totalInvited > 0 && p.response_count >= totalInvited
                      ? "Đã đủ phản hồi"
                      : p.response_count === 0
                        ? "Chờ phản hồi"
                        : "Đang mở";
                  const ratioLabel =
                    totalInvited > 0 ? `${p.response_count}/${totalInvited} phản hồi` : `${p.response_count} phản hồi`;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActivePollId(p.id);
                        setInlineNewPollOpen(false);
                        setPollGridMode("mine");
                        setPollModalOpen(true);
                      }}
                      className="w-full text-left py-2 px-1 bg-transparent border-0 hover:bg-[var(--surface-panel)] rounded transition-colors cursor-pointer space-y-0.5 group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-xs font-semibold text-[var(--text-primary)] truncate">{p.title}</strong>
                        <span className="text-[11px] text-[var(--text-secondary)] group-hover:text-[var(--action-primary)] shrink-0">→</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-technical text-[var(--text-secondary)]">
                        <span>{ratioLabel}</span>
                        <span className="text-[var(--action-primary)] font-medium">{statusLabel}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Center Main Calendar Canvas */}
        <section className="m04-center-canvas ros-card overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-xs text-[var(--text-secondary)]">Đang tải dữ liệu lịch...</div>
          ) : view === "week" ? (() => {
            const hasWeekAllDay = weekDays.some((d) =>
              (itemsByDay.get(d.key) ?? []).some((it) => it.kind === "deadline" || it.kind === "milestone")
            );
            const now = new Date();
            const nowTop = ((now.getHours() - 6) + now.getMinutes() / 60) * HOUR_HEIGHT;
            const showNowLine = now.getHours() >= 6 && now.getHours() <= 23;
            return (
              <div className="m04-cal-scroll">
                <div className="m04-gcal-week">
                  {/* Sticky Day Headers + All-day / Deadlines & Milestones Strip */}
                  <div className="m04-gcal-sticky">
                    <div className="m04-gcal-head-row">
                      <div className="m04-gcal-tz">GMT+7</div>
                      {weekDays.map((d) => (
                        <button
                          key={d.key}
                          type="button"
                          className="m04-gcal-dayhead"
                          data-today={d.isToday}
                          onClick={() => openCreateAt(d.date, 9)}
                          title="Bấm để tạo sự kiện"
                        >
                          <span className="m04-gcal-wd">{d.label}</span>
                          <span className="m04-gcal-num" data-today={d.isToday}>{d.dayNum}</span>
                        </button>
                      ))}
                    </div>

                    {hasWeekAllDay && (
                      <div className="m04-gcal-allday-row">
                        <div className="m04-gcal-tz">Mốc</div>
                        {weekDays.map((d) => {
                          const allDayItems = (itemsByDay.get(d.key) ?? []).filter(
                            (it) => it.kind === "deadline" || it.kind === "milestone"
                          );
                          return (
                            <div key={`ad-${d.key}`} className="m04-gcal-allday-cell">
                              {allDayItems.map((it) => (
                                <CalendarEventCard
                                  key={it.id}
                                  item={it}
                                  variant="compact"
                                  selected={selectedItem?.id === it.id}
                                  onSelect={setSelectedItem}
                                />
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Proportional Hourly Time Grid */}
                  <div className="m04-gcal-body" style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}>
                    <div className="m04-gcal-gutter-col">
                      {HOURS.map((hour) => (
                        <div key={hour} className="m04-gcal-gutter-slot" style={{ height: `${HOUR_HEIGHT}px` }}>
                          <span>{String(hour).padStart(2, "0")}:00</span>
                        </div>
                      ))}
                    </div>

                    {weekDays.map((d) => {
                      const timedMeetings = (itemsByDay.get(d.key) ?? []).filter((it) => it.kind === "meeting");
                      return (
                        <div key={`col-${d.key}`} className="m04-gcal-day-col">
                          {HOURS.map((hour) => (
                            <div
                              key={`${hour}-${d.key}`}
                              className="m04-gcal-hour-slot"
                              style={{ height: `${HOUR_HEIGHT}px` }}
                              onClick={() => openCreateAt(d.date, hour)}
                            />
                          ))}

                          {d.isToday && showNowLine && (
                            <div className="m04-gcal-now-line" style={{ top: `${nowTop}px` }} aria-hidden="true">
                              <span className="m04-gcal-now-dot" />
                            </div>
                          )}

                          {timedMeetings.map((it) => {
                            const start = new Date(it.startIso);
                            const end = it.endIso ? new Date(it.endIso) : new Date(start.getTime() + 3600000);
                            const startHours = start.getHours() + start.getMinutes() / 60;
                            const endHours = Math.max(startHours + 0.75, end.getHours() + end.getMinutes() / 60);
                            const clampedStart = Math.max(6, Math.min(23, startHours));
                            const top = (clampedStart - 6) * HOUR_HEIGHT + 1;
                            const height = Math.max(38, (Math.min(24, endHours) - clampedStart) * HOUR_HEIGHT - 2);
                            return (
                              <div
                                key={it.id}
                                className="m04-gcal-ev-pos"
                                style={{ top: `${top}px`, height: `${height}px` }}
                              >
                                <CalendarEventCard
                                  item={it}
                                  variant="standard"
                                  selected={selectedItem?.id === it.id}
                                  onSelect={setSelectedItem}
                                />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })() : view === "day" ? (
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <strong className="text-sm">
                  {new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(anchorDate)}
                </strong>
                <button type="button" className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs" onClick={() => openCreateAt(anchorDate, 9)}>
                  + Thêm vào ngày này
                </button>
              </div>
              {dayItems.length === 0 ? (
                <EditorialEmptyState
                  variant="timeline"
                  title="Không có sự kiện nào trong ngày"
                  description="Tạo buổi họp mới hoặc chọn ngày khác trên lịch tháng bên trái."
                  actionLabel="Tạo sự kiện"
                  onAction={() => openCreateAt(anchorDate, 9)}
                />
              ) : (
                <div className="space-y-2.5 pt-1">
                  {dayItems.map((it) => (
                    <CalendarEventCard
                      key={it.id}
                      item={it}
                      variant="expanded"
                      selected={selectedItem?.id === it.id}
                      onSelect={setSelectedItem}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : view === "month" ? (
            <div className="p-4 space-y-2">
              <div className="m04-month-grid">
                {WEEKDAYS_SHORT.map((w) => (
                  <div key={w} className="m04-cal-head">{w}</div>
                ))}
                {miniMonthDays.map((d) => {
                  const list = itemsByDay.get(d.key) ?? [];
                  return (
                    <div
                      key={d.key}
                      className="m04-month-cell"
                      data-muted={!d.inMonth}
                      data-today={d.isToday}
                      onClick={(e) => {
                        if (e.target === e.currentTarget) openCreateAt(d.date, 9);
                      }}
                    >
                      <span className="m04-month-num" data-today={d.isToday}>{d.dayNum}</span>
                      <div className="space-y-1">
                        {list.slice(0, 3).map((it) => (
                          <CalendarEventCard
                            key={it.id}
                            item={it}
                            variant="compact"
                            selected={selectedItem?.id === it.id}
                            onSelect={setSelectedItem}
                          />
                        ))}
                        {list.length > 3 && (
                          <span className="font-technical text-[10px] text-[var(--text-secondary)]">+{list.length - 3} mục</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : view === "agenda" ? (
            <div className="p-5 space-y-3">
              {orbitItems.length === 0 ? (
                <EditorialEmptyState
                  variant="timeline"
                  title="Chưa có lịch hoặc mốc thời gian"
                  description="Tạo sự kiện mới hoặc gắn hạn nộp cho công việc của bạn."
                  actionLabel="Tạo sự kiện"
                  onAction={() => openCreateAt(anchorDate, 9)}
                />
              ) : (
                <div className="ros-hairline-list">
                  {orbitItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      data-active={selectedItem?.id === it.id}
                      onClick={() => setSelectedItem(it)}
                      className="ros-hairline-row w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusPill
                            value={it.kind === "meeting" ? "in_progress" : it.kind === "deadline" ? "urgent" : "done"}
                            label={it.kind === "meeting" ? "Cuộc họp" : it.kind === "deadline" ? "Hạn nộp" : "Cột mốc"}
                          />
                          <strong className="text-sm truncate">{it.title}</strong>
                        </div>
                        <span className="font-technical text-[11px] text-[var(--text-secondary)] block mt-1">
                          {new Date(it.startIso).toLocaleString("vi-VN")}
                          {it.endIso ? ` → ${new Date(it.endIso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : ""}
                        </span>
                      </div>
                      <span className="font-technical text-xs text-[var(--action-primary)] shrink-0">Chi tiết →</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="p-5 space-y-3">
              <strong className="text-sm block">Dòng thời gian sắp tới</strong>
              {orbitItems.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có sự kiện hoặc mốc thời gian nào.</p>
              ) : (
                <div className="m04-hflow">
                  <div className="m04-hflow-track">
                    {orbitItems.slice(0, 12).map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="m04-hflow-card"
                        onClick={() => setSelectedItem(it)}
                      >
                        <StatusPill
                          value={it.kind === "meeting" ? "in_progress" : it.kind === "deadline" ? "urgent" : "done"}
                          label={it.kind === "meeting" ? "Cuộc họp" : it.kind === "deadline" ? "Hạn nộp" : "Cột mốc"}
                        />
                        <strong className="text-xs block mt-1.5">{it.title}</strong>
                        <span className="font-technical text-[10.5px] text-[var(--text-secondary)]">
                          {new Date(it.startIso).toLocaleDateString("vi-VN")}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Contextual Right Panel: Poll History */}
        {!selectedItem && pollHistoryOpen && (
          <aside className="m04-right-panel ros-card p-5 space-y-4" aria-label="Lịch sử khảo sát">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <span className="text-[11px] uppercase font-technical text-[var(--text-secondary)]">Tìm giờ họp chung</span>
                <h2 className="font-display text-2xl font-bold m-0 mt-1 leading-snug">Lịch sử khảo sát</h2>
              </div>
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm"
                onClick={() => setPollHistoryOpen(false)}
                aria-label="Đóng lịch sử khảo sát"
                title="Đóng"
              >
                <MaterialIcon name="close" size={16} />
              </button>
            </div>

            {closedPolls.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có khảo sát nào kết thúc.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {closedPolls.map((p) => {
                  const ratioLabel =
                    totalInvited > 0 ? `${p.response_count}/${totalInvited} phản hồi` : `${p.response_count} phản hồi`;
                  return (
                    <div key={p.id} className="py-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <strong className="text-xs font-semibold text-[var(--text-primary)]">{p.title}</strong>
                        <StatusPill
                          value={p.status === "confirmed" ? "done" : "neutral"}
                          label={p.status === "confirmed" ? "Đã chốt lịch" : "Đã đóng"}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-technical text-[var(--text-secondary)]">
                        <span>{ratioLabel}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setActivePollId(p.id);
                            setInlineNewPollOpen(false);
                            setPollGridMode("group");
                            setPollModalOpen(true);
                          }}
                          className="text-[11px] font-semibold text-[var(--action-primary)] bg-transparent border-0 cursor-pointer p-0"
                        >
                          Xem kết quả →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        )}

        {/* Contextual Right Panel (Collapsible — Sample 01 & 02) */}
        {selectedItem && (
          <aside className="m04-right-panel ros-card p-5 space-y-4" aria-label="Chi tiết sự kiện và biên bản">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div className="min-w-0">
                <StatusPill
                  value={selectedItem.kind === "meeting" ? "in_progress" : selectedItem.kind === "deadline" ? "urgent" : "done"}
                  label={selectedItem.kind === "meeting" ? "Cuộc họp" : selectedItem.kind === "deadline" ? "Hạn nộp" : "Cột mốc"}
                />
                <h2 className="font-display text-2xl font-bold m-0 mt-1.5 leading-snug">{selectedItem.title}</h2>
                <span className="font-technical text-[11px] text-[var(--text-secondary)] block mt-1">
                  {new Date(selectedItem.startIso).toLocaleString("vi-VN")}
                  {selectedItem.endIso ? ` → ${new Date(selectedItem.endIso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : ""}
                </span>
              </div>
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm"
                onClick={() => setSelectedItem(null)}
                aria-label="Đóng bảng chi tiết"
                title="Đóng"
              >
                <MaterialIcon name="close" size={16} />
              </button>
            </div>

            {selectedEvent ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMinutesMut.mutate();
                }}
                className="space-y-3 text-xs"
              >
                {toSafeExternalUrl(selectedEvent.meeting_url) && (
                  <a
                    href={toSafeExternalUrl(selectedEvent.meeting_url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ros-btn-primary w-full"
                  >
                    <MaterialIcon name="external" size={14} />
                    <span>Vào phòng họp trực tuyến</span>
                  </a>
                )}

                <label className="block space-y-1 font-semibold">
                  <span>Nội dung cuộc họp</span>
                  <textarea rows={3} value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder="Mục tiêu và nội dung cần trao đổi..." className="ros-input resize-y" />
                </label>

                <label className="block space-y-1 font-semibold">
                  <span>Ghi chú trong buổi họp</span>
                  <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ghi nhận thảo luận..." className="ros-input resize-y" />
                </label>

                <label className="block space-y-1 font-semibold">
                  <span>Ý kiến GVHD</span>
                  <textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Phản hồi hướng dẫn..." className="ros-input resize-y" />
                </label>

                <label className="block space-y-1 font-semibold">
                  <span>Quyết định sau họp (mỗi dòng 1 ý)</span>
                  <textarea rows={3} value={decisionsText} onChange={(e) => setDecisionsText(e.target.value)} placeholder="- Chốt phương án thí nghiệm..." className="ros-input resize-y" />
                </label>

                {selectedEvent.project_id && (
                  <MeetingResourcesSection projectId={selectedEvent.project_id} eventId={selectedEvent.id} />
                )}

                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={saveMinutesMut.isPending} className="ros-btn-primary flex-1">
                    {saveMinutesMut.isPending ? "Đang lưu..." : "Lưu biên bản cuộc họp"}
                  </button>
                  <button
                    type="button"
                    className="ros-btn-ghost !text-xs"
                    onClick={async () => {
                      const firstLine = decisionsText
                        .split("\n")
                        .map((s) => s.replace(/^[-*]\s*/, "").trim())
                        .find(Boolean);
                      const taskTitle = firstLine || `Theo dõi sau họp: ${selectedEvent.title}`;
                      try {
                        const created = await researchApi.createTask(selectedEvent.project_id || projectId, {
                          title: taskTitle,
                          description: [agenda, notes, feedback, decisionsText].filter(Boolean).join("\n\n") || undefined,
                          priority: "high",
                        });
                        queryClient.invalidateQueries({ queryKey: ["tasks"] });
                        toast.success(`Đã tạo nhiệm vụ "${created.title}" từ kết luận cuộc họp.`);
                        navigate(buildEntityUrl({ entityType: "task", entityId: created.id, projectId: selectedEvent.project_id || projectId }));
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    Tạo nhiệm vụ từ kết luận →
                  </button>
                  <button
                    type="button"
                    className="ros-btn-ghost !text-xs text-[var(--status-danger)]"
                    onClick={async () => {
                      if (!window.confirm(`Xóa sự kiện "${selectedEvent.title}"?`)) return;
                      try {
                        await researchApi.deleteEvent(selectedEvent.project_id || projectId, selectedEvent.id);
                        setSelectedItem(null);
                        queryClient.invalidateQueries({ queryKey: ["events"] });
                        toast.success("Đã xóa sự kiện.");
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    Xóa sự kiện
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-xs">
                <p className="text-[var(--text-secondary)] m-0">
                  Mốc thời gian này được đồng bộ trực tiếp từ mục Công việc.
                </p>
                <button
                  type="button"
                  className="ros-btn-primary w-full"
                  onClick={() => {
                    const rawId = selectedItem.id.replace(/^(task|ms)-/, "");
                    navigate(
                      buildEntityUrl({
                        entityType: selectedItem.kind === "milestone" ? "milestone" : "task",
                        entityId: rawId,
                        projectId,
                      })
                    );
                  }}
                >
                  {selectedItem.kind === "milestone" ? "Mở tiến độ & cột mốc →" : "Mở chi tiết công việc →"}
                </button>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Unified Create Event Modal */}
      {createKind && (
        <div className="pm-modal-backdrop" onClick={() => setCreateKind(null)}>
          <div
            className="pm-modal m04-create-modal"
            role="dialog"
            aria-label="Tạo sự kiện mới"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pm-modal-head">
              <h2>Tạo sự kiện</h2>
              <button type="button" onClick={() => setCreateKind(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={onSubmitCreate} className="space-y-4 text-xs">
              <div className="m02-view-switch w-fit" role="group" aria-label="Loại sự kiện">
                <button
                  type="button"
                  aria-pressed={createKind === "meeting"}
                  data-active={createKind === "meeting"}
                  onClick={() => setCreateKind("meeting")}
                >
                  Cuộc họp
                </button>
                <button
                  type="button"
                  aria-pressed={createKind === "personal"}
                  data-active={createKind === "personal"}
                  onClick={() => setCreateKind("personal")}
                >
                  Sự kiện cá nhân
                </button>
              </div>

              <label className="block space-y-1.5 font-semibold">
                <span>Tiêu đề sự kiện</span>
                <input
                  required
                  placeholder={createKind === "meeting" ? "Vd: Họp rà soát tiến độ tuần 5" : "Vd: Hạn nộp bản nháp chương 2"}
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  className="ros-input"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 font-semibold">
                  <span>Bắt đầu</span>
                  <input required type="datetime-local" value={evStart} onChange={(e) => setEvStart(e.target.value)} className="ros-input font-technical" />
                </label>
                <label className="block space-y-1 font-semibold">
                  <span>Kết thúc</span>
                  <input required type="datetime-local" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="ros-input font-technical" />
                </label>
              </div>

              {createKind === "meeting" && (
                <label className="block space-y-1.5 font-semibold">
                  <span>Link họp trực tuyến (tùy chọn)</span>
                  <input type="url" placeholder="https://meet.google.com/..." value={evUrl} onChange={(e) => setEvUrl(e.target.value)} className="ros-input" />
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  className="ros-btn-ghost"
                  onClick={() => {
                    setCreateKind(null);
                    setPendingConfirmPollId(null);
                  }}
                >
                  Hủy
                </button>
                <button type="submit" disabled={createEventMut.isPending} className="ros-btn-primary">
                  {createEventMut.isPending ? "Đang lưu..." : "Lưu sự kiện"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unified Availability Poll Modal (When2meet Time Grid) */}
      {pollModalOpen && (
        <div className="pm-modal-backdrop" onClick={() => setPollModalOpen(false)}>
          <div
            className="pm-modal m04-create-modal is-wide"
            role="dialog"
            aria-label="Khảo sát thời gian rảnh"
            onClick={(e) => e.stopPropagation()}
            onPointerUp={() => setDragPaint((d) => ({ ...d, active: false }))}
            onPointerLeave={() => setDragPaint((d) => ({ ...d, active: false }))}
          >
            <div className="pm-modal-head">
              <h2>Tìm giờ họp chung</h2>
              <button type="button" onClick={() => setPollModalOpen(false)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
                {/* Unified Poll Header: Poll Selector + Response Count + + Tạo khảo sát */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    {openPolls.length > 1 || (activePoll && activePoll.status !== "open" && openPolls.length > 0) ? (
                      <select
                        value={activePoll?.id ?? ""}
                        onChange={(e) => {
                          setActivePollId(e.target.value);
                          setSelectedGroupSlot(null);
                        }}
                        className="ros-input !py-1 !text-sm font-semibold !w-auto"
                        aria-label="Chọn khảo sát"
                      >
                        {activePoll && activePoll.status !== "open" && (
                          <option value={activePoll.id}>{activePoll.title} (Đã kết thúc)</option>
                        )}
                        {openPolls.map((p) => (
                          <option key={p.id} value={p.id}>{p.title}</option>
                        ))}
                      </select>
                    ) : (
                      <strong className="text-base block">{activePoll?.title ?? "Tìm giờ họp chung"}</strong>
                    )}
                    <span className="text-[11.5px] text-[var(--text-secondary)] block">
                      {activePoll
                        ? totalInvited > 0
                          ? `${activePoll.response_count}/${totalInvited} thành viên đã phản hồi`
                          : `${activePoll.response_count} thành viên đã phản hồi`
                        : "Chưa có khảo sát đang mở"}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="ros-btn-primary !rounded-full !min-h-[32px] !py-1 !px-3.5"
                    onClick={() => setInlineNewPollOpen((x) => !x)}
                  >
                    {inlineNewPollOpen ? "Đóng biểu mẫu" : "+ Tạo khảo sát"}
                  </button>
                </div>

                {/* Contextual Inline Create Poll Panel (no page navigation) */}
                {inlineNewPollOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (pollTitle.trim()) createPollMut.mutate();
                    }}
                    className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1 font-semibold">
                        <span>Chủ đề khảo sát</span>
                        <input required placeholder="Vd: Lịch họp nhóm nghiên cứu" value={pollTitle} onChange={(e) => setPollTitle(e.target.value)} className="ros-input" />
                      </label>
                      <label className="block space-y-1 font-semibold">
                        <span>Khung giờ ứng viên</span>
                        <input required value={pollSlots} onChange={(e) => setPollSlots(e.target.value)} className="ros-input" />
                      </label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" className="ros-btn-ghost !min-h-[30px] !py-1" onClick={() => setInlineNewPollOpen(false)}>
                        Hủy
                      </button>
                      <button type="submit" disabled={createPollMut.isPending} className="ros-btn-primary !min-h-[30px] !py-1">
                        {createPollMut.isPending ? "Đang tạo..." : "Lưu khảo sát"}
                      </button>
                    </div>
                  </form>
                )}

                {activePoll && (
                  <>
                    {/* Shared Controls: Mode Switcher + Personal Calendar Overlay */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="m02-view-switch" role="tablist" aria-label="Chế độ bảng thời gian">
                        <button type="button" role="tab" aria-selected={pollGridMode === "mine"} data-active={pollGridMode === "mine"} onClick={() => setPollGridMode("mine")}>
                          Giờ rảnh của tôi
                        </button>
                        <button type="button" role="tab" aria-selected={pollGridMode === "group"} data-active={pollGridMode === "group"} onClick={() => setPollGridMode("group")}>
                          Kết quả chung
                        </button>
                      </div>

                      <label className="inline-flex items-center gap-2 cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={showPersonalOverlay}
                          onChange={(e) => setShowPersonalOverlay(e.target.checked)}
                        />
                        <span>Hiển thị lịch cá nhân</span>
                      </label>
                    </div>

                    {/* Unified When2meet Time Grid (shared between Mine & Group) */}
                    {(() => {
                      const chosen = selectedSlotsByPoll[activePoll.id] ?? [];
                      const weekStart = startOfWeekMonday(anchorDate);
                      const busyCells = new Set<string>();
                      if (showPersonalOverlay) {
                        weekDays.slice(0, 5).forEach((wd, idx) => {
                          (itemsByDay.get(wd.key) ?? []).forEach((it) => {
                            const hh = `${String(new Date(it.startIso).getHours()).padStart(2, "0")}:00`;
                            busyCells.add(`${POLL_DAYS[idx]} ${hh}`);
                          });
                        });
                      }
                      const candidateSet = new Set(activePoll.candidate_slots);

                      return (
                        <div className="space-y-3">
                          <div className="m04-w2m-grid select-none">
                            <div />
                            {POLL_DAYS.map((dayLabel, idx) => {
                              const d = new Date(weekStart);
                              d.setDate(weekStart.getDate() + idx);
                              return (
                                <div key={dayLabel} className="m04-w2m-head">
                                  {dayLabel}
                                </div>
                              );
                            })}

                            {POLL_HOURS.map((hr) => (
                              <div key={hr} className="contents">
                                <div className="m04-w2m-hour">{hr}</div>
                                {POLL_DAYS.map((dayLabel) => {
                                  const slotKey = `${dayLabel} ${hr}`;
                                  const isPicked = chosen.includes(slotKey);
                                  const isBusy = busyCells.has(slotKey);
                                  const isCandidate = candidateSet.has(slotKey);
                                  const count = (isCandidate ? activePoll.response_count : 0) + (isPicked ? 1 : 0);

                                  if (pollGridMode === "mine") {
                                    return (
                                      <button
                                        key={slotKey}
                                        type="button"
                                        data-picked={isPicked}
                                        data-busy={isBusy}
                                        className="m04-w2m-cell"
                                        onPointerDown={(e) => {
                                          e.preventDefault();
                                          const mode = isPicked ? "remove" : "add";
                                          setDragPaint({ active: true, mode });
                                          setPollSlotState(activePoll.id, slotKey, mode === "add");
                                        }}
                                        onPointerEnter={() => {
                                          if (dragPaint.active) {
                                            setPollSlotState(activePoll.id, slotKey, dragPaint.mode === "add");
                                          }
                                        }}
                                        aria-pressed={isPicked}
                                        title={isBusy ? `${slotKey} (Có lịch trùng)` : slotKey}
                                      >
                                        {isPicked ? "✓" : isBusy ? "Bận" : ""}
                                      </button>
                                    );
                                  }

                                  const level = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : 3;
                                  return (
                                    <button
                                      key={slotKey}
                                      type="button"
                                      data-level={level}
                                      data-busy={isBusy}
                                      data-selected={selectedGroupSlot === slotKey}
                                      className="m04-w2m-cell is-heatmap"
                                      onClick={() => setSelectedGroupSlot(slotKey)}
                                      title={`Khung giờ ${slotKey}`}
                                    >
                                      <span>{count > 0 ? `${count}` : "0"}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            ))}
                          </div>

                          {/* Custom non-grid candidate slots from existing polls if any */}
                          {activePoll.candidate_slots.some((s) => !POLL_DAYS.some((d) => s.startsWith(d))) && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {activePoll.candidate_slots
                                .filter((s) => !POLL_DAYS.some((d) => s.startsWith(d)))
                                .map((slot) => {
                                  const picked = chosen.includes(slot);
                                  return (
                                    <button
                                      key={slot}
                                      type="button"
                                      onClick={() =>
                                        pollGridMode === "mine"
                                          ? togglePollSlot(activePoll.id, slot)
                                          : setSelectedGroupSlot(slot)
                                      }
                                      className={`px-2.5 py-1 rounded-md border text-xs cursor-pointer ${
                                        (pollGridMode === "mine" ? picked : selectedGroupSlot === slot)
                                          ? "border-[var(--action-primary)] bg-[var(--task-fill)] text-[var(--task-text)] font-semibold"
                                          : "border-[var(--border-subtle)] bg-[var(--card-bg)]"
                                      }`}
                                    >
                                      {picked ? `✓ ${slot}` : slot}
                                    </button>
                                  );
                                })}
                            </div>
                          )}

                          {/* Participation Breakdown (Responded vs Not Responded vs Unavailable vs Required) */}
                          {pollGridMode === "group" && (() => {
                            const responses = activePoll.responses ?? {};
                            const memberList = members.data ?? [];
                            const invitedIds = activePoll.invited_user_ids?.length
                              ? activePoll.invited_user_ids
                              : memberList.map((m) => m.user_id);
                            const requiredSet = new Set(activePoll.required_member_ids ?? []);
                            const memberName = (uid: string) => memberList.find((m) => m.user_id === uid)?.full_name ?? uid;
                            const respondedIds = invitedIds.filter((uid) => Boolean(responses[uid]));
                            const notRespondedIds = invitedIds.filter((uid) => !responses[uid]);
                            const unavailableIds = respondedIds.filter((uid) => responses[uid]?.status === "unavailable" || (responses[uid]?.slots?.length ?? 0) === 0);
                            const availableForSlotIds = selectedGroupSlot
                              ? respondedIds.filter((uid) => (responses[uid]?.slots ?? []).includes(selectedGroupSlot))
                              : respondedIds.filter((uid) => (responses[uid]?.slots?.length ?? 0) > 0);
                            return (
                              <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[11px] space-y-1">
                                <div className="flex flex-wrap gap-x-4 gap-y-1">
                                  <span>
                                    <strong>Có thể tham gia:</strong>{" "}
                                    {availableForSlotIds.length > 0
                                      ? availableForSlotIds.map((id) => `${memberName(id)}${requiredSet.has(id) ? " (Bắt buộc)" : ""}`).join(", ")
                                      : "Chưa có"}
                                  </span>
                                  <span>
                                    <strong>Không thể tham gia:</strong>{" "}
                                    {unavailableIds.length > 0 ? unavailableIds.map(memberName).join(", ") : "Không có"}
                                  </span>
                                </div>
                                <div className="text-[var(--text-secondary)]">
                                  <strong>Chưa phản hồi ({notRespondedIds.length}):</strong>{" "}
                                  {notRespondedIds.length > 0
                                    ? notRespondedIds.map((id) => `${memberName(id)}${requiredSet.has(id) ? " (Bắt buộc)" : ""}`).join(", ")
                                    : "Tất cả đã phản hồi"}
                                </div>
                              </div>
                            );
                          })()}

                          {/* Footer Action Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                            {pollGridMode === "mine" ? (
                              <>
                                <span className="text-[11.5px] text-[var(--text-secondary)]">
                                  Đã chọn <strong>{chosen.length}</strong> khung giờ rảnh (kéo chuột để chọn nhanh).
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={respondPollMut.isPending}
                                    onClick={() => respondPollMut.mutate({ pollId: activePoll.id, slots: [] })}
                                    className="ros-btn-ghost !min-h-[32px] !py-1 !px-3 !text-xs"
                                  >
                                    Không thể tham gia
                                  </button>
                                  <button
                                    type="button"
                                    disabled={chosen.length === 0 || respondPollMut.isPending}
                                    onClick={() => respondPollMut.mutate({ pollId: activePoll.id, slots: chosen })}
                                    className="ros-btn-primary !min-h-[32px] !py-1 !px-3.5"
                                  >
                                    {respondPollMut.isPending ? "Đang gửi..." : "Lưu thời gian rảnh"}
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <span className="text-[11.5px] text-[var(--text-secondary)]">
                                  {selectedGroupSlot
                                    ? `Đang chọn "${selectedGroupSlot}" · ${activePoll.response_count} thành viên đã phản hồi khảo sát.`
                                    : "Màu càng đậm, nhiều thành viên rảnh hơn. Bấm vào một ô để chọn giờ họp."}
                                </span>
                                <button
                                  type="button"
                                  disabled={!selectedGroupSlot || activePoll.status !== "open"}
                                  onClick={() => selectedGroupSlot && applySlotToEvent(selectedGroupSlot, activePoll.title, activePoll.id)}
                                  className="ros-btn-primary !min-h-[32px] !py-1 !px-3.5"
                                >
                                  {activePoll.status !== "open" ? "Khảo sát đã kết thúc" : "Xác nhận giờ họp này →"}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MeetingResourcesSection({ projectId, eventId }: { projectId: string; eventId: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickIds, setPickIds] = useState<string[]>([]);

  const links = useQuery({
    queryKey: ["links", projectId, "calendar_event", eventId],
    queryFn: () => researchApi.listLinks(projectId, { sourceType: "calendar_event", sourceId: eventId }),
    retry: false,
  });

  return (
    <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-xs font-semibold text-[var(--text-primary)]">Tài liệu cuộc họp</strong>
        <button
          type="button"
          onClick={() => {
            setPickerOpen((v) => !v);
            setPickIds([]);
          }}
          className="text-[11.5px] font-medium text-[var(--action-primary)] bg-transparent border-0 cursor-pointer p-0 hover:underline"
        >
          + Gắn tài nguyên
        </button>
      </div>

      {(links.data ?? []).length === 0 ? (
        <p className="text-[11.5px] text-[var(--text-secondary)] m-0">Chưa có tài liệu đính kèm.</p>
      ) : (
        <div className="space-y-1.5">
          {(links.data ?? []).map((lnk) => (
            <div key={lnk.id} className="flex items-center justify-between gap-2 p-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)]">
              <span className="truncate text-xs text-[var(--text-primary)]">
                {lnk.resource?.title ?? "Tài nguyên đính kèm"}
              </span>
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm"
                aria-label="Gỡ tài liệu khỏi cuộc họp"
                title="Gỡ liên kết"
                onClick={async () => {
                  try {
                    await researchApi.deleteLink(projectId, lnk.id);
                    queryClient.invalidateQueries({ queryKey: ["links", projectId, "calendar_event", eventId] });
                    toast.info("Đã gỡ liên kết tài liệu khỏi cuộc họp.");
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                <MaterialIcon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {pickerOpen && (
        <div className="p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2">
          <ResourcePicker
            projectId={projectId}
            selectedIds={pickIds}
            onChange={setPickIds}
            relationLabel="Chọn tài nguyên gắn vào cuộc họp"
          />
          <div className="flex justify-end gap-2">
            <button type="button" className="ros-btn-ghost !min-h-[28px] !py-1 !px-2.5 !text-xs" onClick={() => setPickerOpen(false)}>
              Hủy
            </button>
            <button
              type="button"
              disabled={pickIds.length === 0}
              className="ros-btn-primary !min-h-[28px] !py-1 !px-2.5 !text-xs"
              onClick={async () => {
                try {
                  for (const rid of pickIds) {
                    await researchApi.createLink(projectId, {
                      source_type: "calendar_event",
                      source_id: eventId,
                      target_id: rid,
                      relation: "attachment",
                    });
                  }
                  setPickerOpen(false);
                  setPickIds([]);
                  queryClient.invalidateQueries({ queryKey: ["links", projectId, "calendar_event", eventId] });
                  toast.success("Đã gắn tài liệu vào cuộc họp.");
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Xác nhận
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
