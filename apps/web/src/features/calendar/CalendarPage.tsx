import { FormEvent, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarEventItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type M04Mode = "calendar" | "heatmap" | "meeting" | "flow";
type CalScale = "day" | "week" | "month" | "agenda";

export function CalendarPage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });
  const [projectId, setProjectId] = useState("");
  const [mode, setMode] = useState<M04Mode>("calendar");
  const [scale, setScale] = useState<CalScale>("week");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [drawer, setDrawer] = useState<"event" | "poll" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [evTitle, setEvTitle] = useState("");
  const [evStart, setEvStart] = useState("");
  const [evEnd, setEvEnd] = useState("");
  const [evUrl, setEvUrl] = useState("");
  const [pollTitle, setPollTitle] = useState("");
  const [pollSlots, setPollSlots] = useState("Thứ 5 14:00, Thứ 6 09:30");
  const [agenda, setAgenda] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState("");
  const [decisionsText, setDecisionsText] = useState("");
  const [selectedSlotsByPoll, setSelectedSlotsByPoll] = useState<Record<string, string[]>>({});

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
  const polls = useQuery({
    queryKey: ["polls", projectId],
    queryFn: () => researchApi.listPolls(projectId),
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
  const minutes = useQuery({
    queryKey: ["minutes", projectId, selectedEvent?.id],
    queryFn: () => researchApi.getMinutes(projectId, selectedEvent!.id),
    enabled: Boolean(projectId && selectedEvent),
    retry: false,
  });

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
  }, [minutes.data]);

  const respondPollMut = useMutation({
    mutationFn: ({ pollId, slots }: { pollId: string; slots: string[] }) =>
      researchApi.respondPoll(projectId, pollId, slots),
    onSuccess: () => {
      setNotice("Đã ghi nhận khung giờ rảnh của bạn.");
      queryClient.invalidateQueries({ queryKey: ["polls", projectId] });
    },
    onError: (err: Error) => setNotice(err.message),
  });

  function togglePollSlot(pollId: string, slot: string) {
    setSelectedSlotsByPoll((prev) => {
      const current = prev[pollId] ?? [];
      const exists = current.includes(slot);
      return { ...prev, [pollId]: exists ? current.filter((s) => s !== slot) : [...current, slot] };
    });
  }

  const createEventMut = useMutation({
    mutationFn: () =>
      researchApi.createEvent(projectId, {
        title: evTitle.trim(),
        event_type: "meeting",
        start_at: new Date(evStart).toISOString(),
        end_at: new Date(evEnd).toISOString(),
        meeting_url: evUrl.trim() || undefined,
      }),
    onSuccess: (created) => {
      setEvTitle("");
      setEvStart("");
      setEvEnd("");
      setEvUrl("");
      setDrawer(null);
      setSelectedEvent(created);
      setNotice("Đã lên lịch buổi họp mới.");
      queryClient.invalidateQueries({ queryKey: ["events", projectId] });
    },
  });

  const createPollMut = useMutation({
    mutationFn: () =>
      researchApi.createPoll(projectId, {
        title: pollTitle.trim(),
        candidate_slots: pollSlots.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      setPollTitle("");
      setDrawer(null);
      setNotice("Đã mở khảo sát khung giờ họp.");
      queryClient.invalidateQueries({ queryKey: ["polls", projectId] });
    },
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
      setNotice("Đã lưu biên bản cuộc họp (3 giai đoạn).");
      queryClient.invalidateQueries({ queryKey: ["minutes", projectId, selectedEvent?.id] });
    },
  });

  function onCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (projectId && evTitle.trim() && evStart && evEnd) createEventMut.mutate();
  }

  // Unified chronological items (real durations for events, real end-point markers for deadlines/milestones)
  const orbitItems = useMemo(() => {
    const items: Array<{ id: string; kind: "meeting" | "deadline" | "milestone"; title: string; startIso: string; endIso?: string; eventRef?: CalendarEventItem }> = [];
    (events.data ?? []).forEach((ev) => {
      items.push({ id: ev.id, kind: "meeting", title: ev.title, startIso: ev.start_at, endIso: ev.end_at, eventRef: ev });
    });
    (tasks.data ?? []).forEach((t) => {
      if (t.due_at) items.push({ id: `task-${t.id}`, kind: "deadline", title: t.title, startIso: t.due_at });
    });
    (milestones.data ?? []).forEach((m) => {
      if (m.due_at) items.push({ id: `ms-${m.id}`, kind: "milestone", title: m.title, startIso: m.due_at });
    });
    return items.sort((a, b) => new Date(a.startIso).getTime() - new Date(b.startIso).getTime());
  }, [events.data, tasks.data, milestones.data]);

  const visibleOrbitItems = useMemo(() => {
    if (scale === "day") {
      const today = new Date().toISOString().slice(0, 10);
      return orbitItems.filter((i) => i.startIso.slice(0, 10) === today);
    }
    return orbitItems;
  }, [orbitItems, scale]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M04 · THE ORBIT OF TIME
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Lịch Nghiên cứu &amp; Điều phối Thời gian
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0">
            Phân biệt cuộc họp có thời lượng thật và mốc kết thúc (deadline/milestone) — không tự tạo thời lượng giả.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSelectedEvent(null);
            }}
            className="ros-input !w-auto min-w-[190px]"
            aria-label="Chọn đề tài"
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button type="button" onClick={() => setDrawer("poll")} className="ros-btn-ghost">
            <MaterialIcon name="add" size={15} />
            <span>Khảo sát giờ</span>
          </button>
          <button type="button" onClick={() => setDrawer("event")} className="ros-btn-primary">
            <MaterialIcon name="add" size={15} />
            <span>Đặt lịch họp</span>
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="m02-view-switch" role="tablist" aria-label="Không gian M04">
          {(
            [
              { id: "calendar", label: "1B · Lịch tối giản" },
              { id: "heatmap", label: "2A · Khảo sát rảnh" },
              { id: "meeting", label: "3A · Meeting Workspace" },
              { id: "flow", label: "4B · Time Flow" },
            ] as const
          ).map((tab) => (
            <button key={tab.id} type="button" role="tab" aria-selected={mode === tab.id} data-active={mode === tab.id} onClick={() => setMode(tab.id)}>
              {tab.label}
            </button>
          ))}
        </div>

        {mode === "calendar" && (
          <div className="m02-view-switch" role="group" aria-label="Chế độ lịch">
            {(["day", "week", "month", "agenda"] as const).map((s) => (
              <button key={s} type="button" data-active={scale === s} onClick={() => setScale(s)}>
                {s === "day" ? "Day" : s === "week" ? "Week" : s === "month" ? "Month" : "Agenda"}
              </button>
            ))}
          </div>
        )}
      </div>

      {notice && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[var(--text-muted)] cursor-pointer">
            <MaterialIcon name="close" size={15} />
          </button>
        </div>
      )}

      {/* 1B — MINIMAL GLOBAL CALENDAR */}
      {mode === "calendar" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 ros-card p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <strong className="text-sm">
                {scale === "day" ? "Hôm nay" : scale === "week" ? "Tuần làm việc" : scale === "month" ? "Tổng quan tháng" : "Danh sách sự kiện"}
              </strong>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                {visibleOrbitItems.length} mục thời gian
              </span>
            </div>

            {visibleOrbitItems.length === 0 ? (
              <EditorialEmptyState
                variant="timeline"
                title="Chưa có lịch hoặc mốc thời gian"
                description="Đặt lịch họp với nhóm/GVHD hoặc gắn hạn nộp nhiệm vụ ở M03."
                actionLabel="Tạo buổi họp"
                onAction={() => setDrawer("event")}
              />
            ) : scale === "week" ? (
              (() => {
                const now = new Date();
                const dow = (now.getDay() + 6) % 7; // Mon = 0
                const monday = new Date(now);
                monday.setHours(0, 0, 0, 0);
                monday.setDate(now.getDate() - dow);
                const weekDays = Array.from({ length: 5 }, (_, i) => {
                  const d = new Date(monday);
                  d.setDate(monday.getDate() + i);
                  return {
                    key: d.toISOString().slice(0, 10),
                    label: ["T2", "T3", "T4", "T5", "T6"][i],
                    dayNum: d.getDate(),
                    isToday: d.toDateString() === now.toDateString(),
                  };
                });
                const slots = [
                  { label: "08:00", minH: 0, maxH: 11 },
                  { label: "11:00", minH: 11, maxH: 14 },
                  { label: "14:00", minH: 14, maxH: 17 },
                  { label: "17:00", minH: 17, maxH: 24 },
                ];
                const weekKeySet = new Set(weekDays.map((w) => w.key));
                const weekendItems = visibleOrbitItems.filter((it) => !weekKeySet.has(it.startIso.slice(0, 10)));
                return (
                  <div className="space-y-3">
                    <div className="m04-cal-grid">
                      <div className="m04-cal-head">Giờ</div>
                      {weekDays.map((d) => (
                        <div key={d.key} className="m04-cal-head" data-today={d.isToday}>
                          {d.label} · {d.dayNum}
                        </div>
                      ))}
                      {slots.map((slot) => (
                        <div key={slot.label} className="contents">
                          <div className="m04-cal-gutter">{slot.label}</div>
                          {weekDays.map((d) => {
                            const cellItems = visibleOrbitItems.filter((it) => {
                              if (it.startIso.slice(0, 10) !== d.key) return false;
                              const h = new Date(it.startIso).getHours();
                              return h >= slot.minH && h < slot.maxH;
                            });
                            return (
                              <div key={`${slot.label}-${d.key}`} className="m04-cal-cell">
                                {cellItems.map((it) => (
                                  <button
                                    key={it.id}
                                    type="button"
                                    data-kind={it.kind}
                                    className="m04-cal-ev"
                                    onClick={() => { if (it.eventRef) setSelectedEvent(it.eventRef); }}
                                  >
                                    <span className="font-semibold truncate">{it.title}</span>
                                    <span className="font-technical text-[10px] opacity-80">
                                      {new Date(it.startIso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    {weekendItems.length > 0 && (
                      <div className="ros-hairline-list pt-1">
                        {weekendItems.map((it) => (
                          <div
                            key={it.id}
                            onClick={() => { if (it.eventRef) setSelectedEvent(it.eventRef); }}
                            className={`ros-hairline-row flex items-center justify-between gap-2 text-xs ${it.eventRef ? "cursor-pointer" : ""}`}
                          >
                            <span className="font-medium truncate">{it.title}</span>
                            <span className="font-technical text-[var(--text-secondary)]">
                              {new Date(it.startIso).toLocaleDateString("vi-VN")}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="ros-hairline-list">
                {visibleOrbitItems.map((it) => (
                  <div
                    key={it.id}
                    data-active={selectedEvent?.id === it.eventRef?.id && Boolean(it.eventRef)}
                    onClick={() => { if (it.eventRef) setSelectedEvent(it.eventRef); }}
                    className={`ros-hairline-row flex items-center justify-between gap-3 ${it.eventRef ? "cursor-pointer" : ""}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusPill
                          value={it.kind === "meeting" ? "in_progress" : it.kind === "deadline" ? "urgent" : "done"}
                          label={it.kind === "meeting" ? "Cuộc họp" : it.kind === "deadline" ? "Deadline" : "Milestone"}
                        />
                        <span className="font-semibold text-sm truncate">{it.title}</span>
                      </div>
                      <div className="font-technical text-[11px] text-[var(--text-secondary)] mt-1">
                        {new Date(it.startIso).toLocaleString("vi-VN")}
                        {it.endIso ? ` → ${new Date(it.endIso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : " (Mốc kết thúc)"}
                      </div>
                    </div>
                    {it.eventRef?.meeting_url && (
                      <a
                        href={it.eventRef.meeting_url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="ros-row-actions p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)]"
                        title="Mở phòng họp"
                      >
                        <MaterialIcon name="external" size={14} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="lg:col-span-5 ros-card p-5 space-y-3">
            <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">Chi tiết ngữ cảnh</strong>
            {!selectedEvent ? (
              <p className="text-xs text-[var(--text-secondary)] m-0">
                Chọn một cuộc họp từ danh sách để xem thông tin hoặc chuyển sang <strong>3A · Meeting Workspace</strong> để ghi biên bản.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <strong className="text-base block">{selectedEvent.title}</strong>
                <div className="font-technical text-[var(--text-secondary)]">
                  {new Date(selectedEvent.start_at).toLocaleString("vi-VN")} → {new Date(selectedEvent.end_at).toLocaleString("vi-VN")}
                </div>
                <button type="button" className="ros-btn-primary" onClick={() => setMode("meeting")}>
                  Mở Meeting Workspace (3A)
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* 2A — AVAILABILITY HEATMAP */}
      {mode === "heatmap" && (
        <section className="ros-card p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <strong className="text-base">2A — Khảo sát khung giờ rảnh (Availability Heatmap)</strong>
              <p className="text-xs text-[var(--text-secondary)] m-0">
                Chỉ hiển thị các khung giờ đã được khai báo trong khảo sát; ô chưa khai báo không mặc định là rảnh.
              </p>
            </div>
            <button type="button" className="ros-btn-ghost !text-xs" onClick={() => setDrawer("poll")}>
              + Mở khảo sát mới
            </button>
          </div>
          {polls.data && polls.data.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có khảo sát lịch rảnh nào.</p>
          ) : (
            <div className="space-y-3">
              {polls.data?.map((p) => {
                const chosen = selectedSlotsByPoll[p.id] ?? [];
                return (
                  <div key={p.id} className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm">{p.title}</strong>
                      <StatusPill value={p.status} label={`${p.response_count} phản hồi`} />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {p.candidate_slots.map((slot) => {
                        const picked = chosen.includes(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => togglePollSlot(p.id, slot)}
                            aria-pressed={picked}
                            className={`p-2.5 rounded-md border text-xs font-medium text-center cursor-pointer transition-colors ${
                              picked
                                ? "border-[var(--action-primary)] bg-[var(--task-fill)] text-[var(--task-text)] font-semibold"
                                : "border-[var(--data-line)] bg-[var(--data-fill)] text-[var(--data-text)]"
                            }`}
                          >
                            {picked ? `✓ ${slot}` : slot}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                        Đã chọn {chosen.length}/{p.candidate_slots.length} khung giờ
                      </span>
                      <button
                        type="button"
                        disabled={chosen.length === 0 || respondPollMut.isPending}
                        onClick={() => respondPollMut.mutate({ pollId: p.id, slots: chosen })}
                        className="ros-btn-primary !py-1.5 !px-3 !text-xs"
                      >
                        {respondPollMut.isPending ? "Đang gửi..." : "Gửi lịch rảnh"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3A — MEETING WORKSPACE (BEFORE / DURING / AFTER) */}
      {mode === "meeting" && (
        <section className="ros-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <strong className="text-base">3A — Meeting Workspace (Before · During · After)</strong>
              <p className="text-xs text-[var(--text-secondary)] m-0">
                {selectedEvent ? `Đang mở: ${selectedEvent.title}` : "Chọn một cuộc họp từ danh sách bên dưới để ghi biên bản."}
              </p>
            </div>
            <select
              value={selectedEvent?.id ?? ""}
              onChange={(e) => setSelectedEvent((events.data ?? []).find((x) => x.id === e.target.value) ?? null)}
              className="ros-input !w-auto min-w-[220px]"
              aria-label="Chọn cuộc họp"
            >
              <option value="">— Chọn cuộc họp —</option>
              {(events.data ?? []).map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
          </div>

          {selectedEvent && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMinutesMut.mutate();
              }}
              className="space-y-4"
            >
              <div className="m04-meeting-hero">
                <div>
                  <span className="font-technical text-[10.5px] uppercase tracking-wider text-[#5DEA90]">
                    Phiên họp đang mở
                  </span>
                  <h3 className="font-display text-xl font-semibold m-0 mt-0.5 text-[#F6FBFA]">
                    {selectedEvent.title}
                  </h3>
                  <span className="font-technical text-[11px] opacity-80">
                    {new Date(selectedEvent.start_at).toLocaleString("vi-VN")} → {new Date(selectedEvent.end_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                {selectedEvent.meeting_url && (
                  <a
                    href={selectedEvent.meeting_url}
                    target="_blank"
                    rel="noreferrer"
                    className="ros-btn-primary !bg-[#5DEA90] !text-[#151525]"
                  >
                    <MaterialIcon name="external" size={14} />
                    <span>Vào phòng họp</span>
                  </a>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>Before Meeting · Chương trình họp</span>
                  <textarea rows={5} value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder="1. Mục tiêu phiên họp&#10;2. Tài liệu cần đọc trước" className="ros-input resize-y" />
                </label>
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>During Meeting · Ghi chú &amp; Ý kiến GVHD</span>
                  <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nội dung thảo luận chính..." className="ros-input resize-y" />
                  <textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Ý kiến phản biện của GVHD..." className="ros-input resize-y mt-1" />
                </label>
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>After Meeting · Kết luận &amp; Quyết định (mỗi dòng 1 ý)</span>
                  <textarea rows={5} value={decisionsText} onChange={(e) => setDecisionsText(e.target.value)} placeholder="- Chốt bộ tham số Baseline&#10;- Giao task ablation ở M03" className="ros-input resize-y" />
                </label>
              </div>
              <button type="submit" disabled={saveMinutesMut.isPending} className="ros-btn-primary">
                {saveMinutesMut.isPending ? "Đang lưu biên bản..." : "Lưu biên bản 3 giai đoạn"}
              </button>
            </form>
          )}
        </section>
      )}

      {/* 4B — HORIZONTAL TIME FLOW */}
      {mode === "flow" && (
        <section className="ros-card p-6 space-y-4">
          <div>
            <strong className="text-base">4B — Horizontal Time Flow</strong>
            <p className="text-xs text-[var(--text-secondary)] m-0">
              Dòng thời gian ngang theo mốc thực tế (tự chuyển thành danh sách dọc trên màn hình nhỏ).
            </p>
          </div>
          {orbitItems.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có sự kiện hoặc deadline để hiển thị trên trục ngang.</p>
          ) : (
            <div className="m04-hflow">
              <div className="m04-hflow-track">
                {orbitItems.slice(0, 8).map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className="m04-hflow-card"
                    onClick={() => { if (it.eventRef) { setSelectedEvent(it.eventRef); setMode("meeting"); } }}
                  >
                    <StatusPill value={it.kind === "meeting" ? "in_progress" : it.kind === "deadline" ? "urgent" : "done"} label={it.kind} />
                    <strong className="text-xs block mt-1">{it.title}</strong>
                    <span className="font-technical text-[10.5px] text-[var(--text-secondary)]">
                      {new Date(it.startIso).toLocaleDateString("vi-VN")}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Create Event Drawer */}
      <SlideDrawer open={drawer === "event"} onClose={() => setDrawer(null)} eyebrow="M04 · NEW MEETING" title="Đặt lịch họp nghiên cứu" description="Lịch sẽ tự động đồng bộ vào danh sách hoạt động nhóm.">
        <form onSubmit={onCreateEvent} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tiêu đề buổi họp</span>
            <input required placeholder="Vd: Review dữ liệu định lượng tuần 4" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Bắt đầu</span>
            <input required type="datetime-local" value={evStart} onChange={(e) => setEvStart(e.target.value)} className="ros-input font-technical" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Kết thúc</span>
            <input required type="datetime-local" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="ros-input font-technical" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Link họp trực tuyến (tùy chọn)</span>
            <input type="url" placeholder="https://meet.google.com/..." value={evUrl} onChange={(e) => setEvUrl(e.target.value)} className="ros-input" />
          </label>
          <button type="submit" disabled={createEventMut.isPending} className="ros-btn-primary w-full">
            {createEventMut.isPending ? "Đang lưu..." : "Xác nhận lịch họp"}
          </button>
        </form>
      </SlideDrawer>

      {/* Create Availability Poll Drawer */}
      <SlideDrawer open={drawer === "poll"} onClose={() => setDrawer(null)} eyebrow="M04 · AVAILABILITY POLL" title="Khảo sát khung giờ rảnh" description="Đề xuất các khung giờ để thành viên và GVHD chọn lịch phù hợp.">
        <form onSubmit={(e) => { e.preventDefault(); if (pollTitle.trim()) createPollMut.mutate(); }} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Chủ đề khảo sát</span>
            <input required placeholder="Vd: Chọn lịch báo cáo tiến độ tháng 5" value={pollTitle} onChange={(e) => setPollTitle(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Các khung giờ ứng viên (cách nhau bằng dấu phẩy)</span>
            <input required value={pollSlots} onChange={(e) => setPollSlots(e.target.value)} className="ros-input" />
          </label>
          <button type="submit" disabled={createPollMut.isPending} className="ros-btn-primary w-full">
            {createPollMut.isPending ? "Đang tạo..." : "Mở khảo sát"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}
