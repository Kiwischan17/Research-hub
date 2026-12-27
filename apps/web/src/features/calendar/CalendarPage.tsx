import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarEventItem, researchApi } from "../../shared/api/client";

export function CalendarPage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);

  const [evTitle, setEvTitle] = useState("");
  const [evStart, setEvStart] = useState("");
  const [evEnd, setEvEnd] = useState("");
  const [evUrl, setEvUrl] = useState("");
  const [pollTitle, setPollTitle] = useState("");
  const [pollSlots, setPollSlots] = useState("Thứ 5 14:00, Thứ 6 09:30");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      setProjectId(projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const events = useQuery({
    queryKey: ["events", projectId],
    queryFn: () => researchApi.listEvents(projectId),
    enabled: Boolean(projectId),
  });
  const polls = useQuery({
    queryKey: ["polls", projectId],
    queryFn: () => researchApi.listPolls(projectId),
    enabled: Boolean(projectId),
  });
  const minutes = useQuery({
    queryKey: ["minutes", projectId, selectedEvent?.id],
    queryFn: () => researchApi.getMinutes(projectId, selectedEvent!.id),
    enabled: Boolean(projectId && selectedEvent),
  });

  useEffect(() => {
    if (minutes.data) {
      setNotes(minutes.data.notes ?? "");
      setFeedback(minutes.data.supervisor_feedback ?? "");
    } else {
      setNotes("");
      setFeedback("");
    }
  }, [minutes.data]);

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
      setSelectedEvent(created);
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
      queryClient.invalidateQueries({ queryKey: ["polls", projectId] });
    },
  });

  const saveMinutesMut = useMutation({
    mutationFn: () =>
      researchApi.saveMinutes(projectId, selectedEvent!.id, {
        notes,
        supervisor_feedback: feedback,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["minutes", projectId, selectedEvent?.id] }),
  });

  function onCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (projectId && evTitle.trim() && evStart && evEnd) createEventMut.mutate();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">M04 · CALENDAR &amp; SCHEDULING</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">Lịch họp, Khảo sát &amp; Biên bản</h1>
        </div>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="ros-input !w-auto min-w-[200px]">
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 ros-card p-6 space-y-4">
          <h2 className="font-display text-2xl font-bold m-0">Lịch họp dự án</h2>
          <div className="space-y-2">
            {events.data?.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setSelectedEvent(ev)}
                className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                  selectedEvent?.id === ev.id
                    ? "border-[var(--action)] bg-[var(--surface)] ring-1 ring-[var(--action)]"
                    : "border-[var(--border-subtle)] hover:border-[var(--border)] bg-transparent"
                }`}
              >
                <div className="font-semibold text-sm">{ev.title}</div>
                <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1">
                  {new Date(ev.start_at).toLocaleString("vi-VN")}
                </div>
              </button>
            ))}
            {events.data?.length === 0 && <p className="text-xs text-[var(--text-muted)]">Chưa có lịch họp nào.</p>}
          </div>

          <form onSubmit={onCreateEvent} className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">+ Tạo cuộc họp</div>
            <input required placeholder="Tiêu đề cuộc họp" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} className="ros-input" />
            <div className="grid grid-cols-2 gap-2">
              <input type="datetime-local" required value={evStart} onChange={(e) => setEvStart(e.target.value)} className="ros-input font-technical !text-xs" />
              <input type="datetime-local" required value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="ros-input font-technical !text-xs" />
            </div>
            <input placeholder="Link họp trực tuyến (Google Meet...)" value={evUrl} onChange={(e) => setEvUrl(e.target.value)} className="ros-input" />
            <button type="submit" className="ros-btn-primary w-full">Tạo lịch họp</button>
          </form>
        </section>

        <div className="lg:col-span-6 space-y-6">
          <section className="ros-card p-6 space-y-3">
            <h2 className="font-display text-2xl font-bold m-0">Biên bản cuộc họp</h2>
            {!selectedEvent ? (
              <p className="text-xs text-[var(--text-muted)]">Chọn một cuộc họp bên trái để ghi biên bản và ý kiến GVHD.</p>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); saveMinutesMut.mutate(); }} className="space-y-3">
                <div className="font-semibold text-sm">{selectedEvent.title}</div>
                <textarea rows={3} placeholder="Nội dung & Kết luận cuộc họp..." value={notes} onChange={(e) => setNotes(e.target.value)} className="ros-input" />
                <textarea rows={2} placeholder="Ý kiến GVHD..." value={feedback} onChange={(e) => setFeedback(e.target.value)} className="ros-input" />
                <button type="submit" className="ros-btn-mint">Lưu biên bản</button>
              </form>
            )}
          </section>

          <section className="ros-card p-6 space-y-3">
            <h2 className="font-display text-2xl font-bold m-0">Khảo sát lịch rảnh</h2>
            <div className="space-y-2">
              {polls.data?.map((p) => (
                <div key={p.id} className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-xs flex justify-between">
                  <strong>{p.title}</strong>
                  <span className="font-technical text-[var(--text-muted)]">{p.response_count} phản hồi</span>
                </div>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (pollTitle.trim()) createPollMut.mutate(); }} className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <input placeholder="Tiêu đề khảo sát họp" value={pollTitle} onChange={(e) => setPollTitle(e.target.value)} className="ros-input" />
              <input placeholder="Các khung giờ đề xuất (cách nhau dấu phẩy)" value={pollSlots} onChange={(e) => setPollSlots(e.target.value)} className="ros-input font-technical" />
              <button type="submit" className="ros-btn-mint w-full">+ Tạo khảo sát</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
