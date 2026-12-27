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
    <div style={{ display: "grid", gap: 20 }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", margin: 0 }}>M04 · CALENDAR &amp; SCHEDULING</p>
          <h1 className="font-display" style={{ fontSize: 32, margin: "2px 0 0" }}>Lịch họp, Khảo sát &amp; Biên bản</h1>
        </div>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface-elevated)" }}>
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
        {/* Events & Create */}
        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 10 }}>
          <h2 className="font-display" style={{ fontSize: 22, margin: 0 }}>Lịch họp dự án</h2>
          {events.data?.map((ev) => (
            <button key={ev.id} type="button" onClick={() => setSelectedEvent(ev)} style={{ textAlign: "left", padding: "10px 12px", borderRadius: 8, border: `1px solid ${selectedEvent?.id === ev.id ? "var(--action)" : "var(--border-subtle)"}`, background: selectedEvent?.id === ev.id ? "var(--surface)" : "transparent", cursor: "pointer", color: "var(--text)" }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{ev.title}</div>
              <div className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                {new Date(ev.start_at).toLocaleString("vi-VN")}
              </div>
            </button>
          ))}
          {events.data?.length === 0 && <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có lịch họp nào.</p>}

          <form onSubmit={onCreateEvent} style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12, display: "grid", gap: 8 }}>
            <strong style={{ fontSize: 13 }}>+ Tạo cuộc họp</strong>
            <input required placeholder="Tiêu đề cuộc họp" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input type="datetime-local" required value={evStart} onChange={(e) => setEvStart(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 11 }} />
              <input type="datetime-local" required value={evEnd} onChange={(e) => setEvEnd(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 11 }} />
            </div>
            <input placeholder="Link họp trực tuyến (Google Meet...)" value={evUrl} onChange={(e) => setEvUrl(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
            <button type="submit" style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--action)", color: "var(--on-action)", fontWeight: 600, cursor: "pointer" }}>
              Tạo lịch họp
            </button>
          </form>
        </section>

        {/* Polls & Meeting Minutes */}
        <div style={{ display: "grid", gap: 20 }}>
          <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 10 }}>
            <h2 className="font-display" style={{ fontSize: 22, margin: 0 }}>Biên bản cuộc họp</h2>
            {!selectedEvent ? (
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chọn một cuộc họp bên trái để ghi biên bản và phản hồi GVHD.</p>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); saveMinutesMut.mutate(); }} style={{ display: "grid", gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{selectedEvent.title}</div>
                <textarea rows={3} placeholder="Nội dung & Kết luận cuộc họp..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
                <textarea rows={2} placeholder="Ý kiến GVHD..." value={feedback} onChange={(e) => setFeedback(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
                <button type="submit" style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--brand-deep-ink)", color: "var(--brand-digital-mint)", fontWeight: 600, cursor: "pointer" }}>
                  Lưu biên bản
                </button>
              </form>
            )}
          </section>

          <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 10 }}>
            <h2 className="font-display" style={{ fontSize: 22, margin: 0 }}>Khảo sát lịch rảnh</h2>
            {polls.data?.map((p) => (
              <div key={p.id} style={{ padding: 10, borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border-subtle)", fontSize: 12 }}>
                <strong>{p.title}</strong> <span className="font-technical" style={{ color: "var(--text-muted)" }}>({p.response_count} phản hồi)</span>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (pollTitle.trim()) createPollMut.mutate(); }} style={{ display: "grid", gap: 8 }}>
              <input placeholder="Tiêu đề khảo sát họp" value={pollTitle} onChange={(e) => setPollTitle(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
              <input placeholder="Các khung giờ đề xuất (cách nhau dấu phẩy)" value={pollSlots} onChange={(e) => setPollSlots(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 12 }} />
              <button type="submit" style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--brand-digital-mint)", color: "var(--brand-deep-ink)", fontWeight: 600, cursor: "pointer" }}>
                + Tạo khảo sát
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
