import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarEventItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

export function CalendarPage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [drawer, setDrawer] = useState<"event" | "poll" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find(p => p.id === requested)?.id ?? projects.data[0].id);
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
        candidate_slots: pollSlots
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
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
        notes,
        supervisor_feedback: feedback,
      }),
    onSuccess: () => {
      setNotice("Đã lưu biên bản cuộc họp.");
      queryClient.invalidateQueries({ queryKey: ["minutes", projectId, selectedEvent?.id] });
    },
  });

  function onCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (projectId && evTitle.trim() && evStart && evEnd) createEventMut.mutate();
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M04 · ACADEMIC CALENDAR &amp; MEETING MINUTES
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Lịch họp, Khảo sát &amp; Biên bản
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSelectedEvent(null);
            }}
            className="ros-input !w-auto min-w-[200px]"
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

      {notice && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[var(--text-muted)] cursor-pointer">
            <MaterialIcon name="close" size={15} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-6">
          <section className="ros-card p-6">
            <div className="flex items-baseline justify-between pb-3">
              <h2 className="font-display text-2xl font-bold m-0">Lịch làm việc nhóm</h2>
              <span className="font-technical text-[11px] text-[var(--text-muted)]">
                {events.data?.length ?? 0} phiên
              </span>
            </div>

            {events.data && events.data.length === 0 ? (
              <EditorialEmptyState
                variant="timeline"
                title="Chưa có lịch họp nào"
                description="Đặt lịch họp định kỳ với nhóm hoặc buổi báo cáo tiến độ với Giảng viên hướng dẫn."
                actionLabel="Tạo buổi họp đầu tiên"
                onAction={() => setDrawer("event")}
              />
            ) : (
              <div className="ros-hairline-list">
                {events.data?.map((ev) => (
                  <div
                    key={ev.id}
                    data-active={selectedEvent?.id === ev.id}
                    onClick={() => setSelectedEvent(ev)}
                    className="ros-hairline-row cursor-pointer flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{ev.title}</div>
                      <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1">
                        {new Date(ev.start_at).toLocaleString("vi-VN")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusPill value={ev.event_type} />
                      {ev.meeting_url && (
                        <a
                          href={ev.meeting_url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Vào phòng họp trực tuyến"
                          className="ros-row-actions p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          <MaterialIcon name="external" size={14} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="ros-card p-6">
            <div className="flex items-baseline justify-between pb-3">
              <h2 className="font-display text-xl font-bold m-0">Khảo sát khung giờ rảnh</h2>
              <span className="font-technical text-[11px] text-[var(--text-muted)]">
                {polls.data?.length ?? 0} khảo sát
              </span>
            </div>

            {polls.data && polls.data.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3 m-0">
                Chưa có khảo sát lịch rảnh nào đang mở.
              </p>
            ) : (
              <div className="ros-hairline-list">
                {polls.data?.map((p) => (
                  <div key={p.id} className="ros-hairline-row flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-xs">{p.title}</div>
                      <div className="font-technical text-[11px] text-[var(--text-muted)] mt-0.5">
                        {p.candidate_slots.join(" · ")}
                      </div>
                    </div>
                    <StatusPill value={p.status} label={`${p.response_count} phản hồi`} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Meeting Minutes Editorial Sheet */}
        <section className="lg:col-span-6 ros-card p-6 space-y-4 sticky top-20">
          <div className="border-b border-[var(--border-subtle)] pb-3">
            <p className="font-technical text-[10px] uppercase tracking-widest text-[var(--action)] m-0">
              MEETING RECORD
            </p>
            <h2 className="font-display text-2xl font-bold m-0 mt-0.5">Biên bản &amp; Ý kiến GVHD</h2>
          </div>

          {!selectedEvent ? (
            <p className="text-xs text-[var(--text-muted)] py-8 leading-relaxed m-0">
              Chọn một phiên họp từ danh sách bên trái để lưu nội dung thảo luận, kết luận phương pháp và nhận xét của Giảng viên hướng dẫn.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMinutesMut.mutate();
              }}
              className="space-y-4"
            >
              <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm">{selectedEvent.title}</div>
                  <div className="font-technical text-[11px] text-[var(--text-muted)] mt-0.5">
                    {new Date(selectedEvent.start_at).toLocaleString("vi-VN")}
                  </div>
                </div>
                {selectedEvent.meeting_url && (
                  <a
                    href={selectedEvent.meeting_url}
                    target="_blank"
                    rel="noreferrer"
                    className="ros-btn-ghost no-underline"
                  >
                    <span>Phòng họp</span>
                    <MaterialIcon name="external" size={13} />
                  </a>
                )}
              </div>

              <label className="block space-y-1.5 text-xs font-semibold">
                <span>Nội dung &amp; Kết luận cuộc họp</span>
                <textarea
                  rows={4}
                  placeholder=" Tóm tắt các nội dung đã thống nhất và đầu việc tiếp theo..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="ros-input"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-semibold">
                <span>Nhận xét / Định hướng của GVHD</span>
                <textarea
                  rows={3}
                  placeholder="Ghi nhận góp ý chuyên môn từ Giảng viên hướng dẫn..."
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  className="ros-input"
                />
              </label>

              <button type="submit" disabled={saveMinutesMut.isPending} className="ros-btn-primary w-full">
                {saveMinutesMut.isPending ? "Đang lưu..." : "Lưu biên bản cuộc họp"}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Create Event Drawer */}
      <SlideDrawer
        open={drawer === "event"}
        onClose={() => setDrawer(null)}
        eyebrow="M04 · SCHEDULE MEETING"
        title="Đặt lịch họp nghiên cứu"
        description="Tạo phiên họp nhóm hoặc buổi duyệt tiến độ cùng GVHD."
      >
        <form onSubmit={onCreateEvent} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tiêu đề buổi họp</span>
            <input
              required
              placeholder="Vd: Họp rà soát kết quả hồi quy lần 2"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Thời gian bắt đầu</span>
            <input
              type="datetime-local"
              required
              value={evStart}
              onChange={(e) => setEvStart(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Thời gian kết thúc</span>
            <input
              type="datetime-local"
              required
              value={evEnd}
              onChange={(e) => setEvEnd(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Liên kết phòng họp trực tuyến (tùy chọn)</span>
            <input
              placeholder="https://meet.google.com/..."
              value={evUrl}
              onChange={(e) => setEvUrl(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <button type="submit" disabled={createEventMut.isPending} className="ros-btn-primary w-full">
            {createEventMut.isPending ? "Đang tạo..." : "Xác nhận lịch họp"}
          </button>
        </form>
      </SlideDrawer>

      {/* Create Poll Drawer */}
      <SlideDrawer
        open={drawer === "poll"}
        onClose={() => setDrawer(null)}
        eyebrow="M04 · AVAILABILITY POLL"
        title="Mở khảo sát khung giờ rảnh"
        description="Thu thập nhanh khung giờ phù hợp từ các thành viên và GVHD trước khi chốt lịch."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pollTitle.trim()) createPollMut.mutate();
          }}
          className="space-y-4"
        >
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tiêu đề khảo sát</span>
            <input
              required
              placeholder="Vd: Chọn lịch báo cáo tiến độ tuần 8"
              value={pollTitle}
              onChange={(e) => setPollTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Các khung giờ đề xuất (phân tách bằng dấu phẩy)</span>
            <input
              required
              value={pollSlots}
              onChange={(e) => setPollSlots(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <button type="submit" disabled={createPollMut.isPending} className="ros-btn-primary w-full">
            {createPollMut.isPending ? "Đang mở..." : "Tạo khảo sát"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}

