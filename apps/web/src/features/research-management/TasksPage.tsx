import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TaskItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

const BOARD_STATUSES: Array<{ key: TaskItem["status"]; label: string }> = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "in_review", label: "In Review" },
  { key: "done", label: "Done" },
];

export function TasksPage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState("");
  const [view, setView] = useState<"list" | "board">("list");
  const [drawer, setDrawer] = useState<"task" | "milestone" | null>(null);

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskItem["priority"]>("medium");
  const [size, setSize] = useState<NonNullable<TaskItem["size"]>>("M");
  const [milestoneId, setMilestoneId] = useState<string>("");
  const [dueAt, setDueAt] = useState("");
  const [msTitle, setMsTitle] = useState("");
  const [msDueAt, setMsDueAt] = useState("");

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find(p => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const tasks = useQuery({
    queryKey: ["tasks", projectId],
    queryFn: () => researchApi.listTasks(projectId),
    enabled: Boolean(projectId),
  });
  const milestones = useQuery({
    queryKey: ["milestones", projectId],
    queryFn: () => researchApi.listMilestones(projectId),
    enabled: Boolean(projectId),
  });

  const createTaskMut = useMutation({
    mutationFn: () =>
      researchApi.createTask(projectId, {
        title: title.trim(),
        priority,
        size,
        milestone_id: milestoneId || null,
        due_at: dueAt ? new Date(dueAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      setTitle("");
      setDueAt("");
      setMilestoneId("");
      setDrawer(null);
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
    },
  });

  const updateStatusMut = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskItem["status"] }) =>
      researchApi.updateTask(projectId, taskId, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks", projectId] }),
  });

  const createMilestoneMut = useMutation({
    mutationFn: () =>
      researchApi.createMilestone(projectId, {
        title: msTitle.trim(),
        due_at: msDueAt ? new Date(msDueAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      setMsTitle("");
      setMsDueAt("");
      setDrawer(null);
      queryClient.invalidateQueries({ queryKey: ["milestones", projectId] });
    },
  });

  function onCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    createTaskMut.mutate();
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M03 · RESEARCH EXECUTION &amp; MILESTONES
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Nhiệm vụ &amp; Cột mốc Nghiên cứu
          </h1>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="ros-input !w-auto min-w-[200px]"
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button type="button" onClick={() => setDrawer("milestone")} className="ros-btn-ghost">
            <MaterialIcon name="add" size={15} />
            <span>Cột mốc</span>
          </button>
          <button type="button" onClick={() => setDrawer("task")} className="ros-btn-primary">
            <MaterialIcon name="add" size={15} />
            <span>Nhiệm vụ mới</span>
          </button>
        </div>
      </header>

      {/* Milestones Strip + View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-technical text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Cột mốc:
          </span>
          {milestones.data && milestones.data.length > 0 ? (
            milestones.data.map((m) => (
              <StatusPill key={m.id} value={m.status} label={`${m.title} · ${m.status}`} />
            ))
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Chưa thiết lập cột mốc</span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {(["list", "board"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`font-technical text-[11px] px-3 py-1 rounded-full border cursor-pointer transition ${
                view === v
                  ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                  : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {v === "list" ? "Danh sách" : "Bảng tiến độ"}
            </button>
          ))}
        </div>
      </div>

      {view === "list" && (
        <section className="ros-card p-6">
          {tasks.data && tasks.data.length === 0 ? (
            <EditorialEmptyState
              variant="timeline"
              title="Chưa có nhiệm vụ nào trong đề tài"
              description="Chia nhỏ quá trình thu thập dữ liệu, kiểm định mô hình và viết bản thảo thành các đầu việc rõ ràng."
              actionLabel="Tạo nhiệm vụ đầu tiên"
              onAction={() => setDrawer("task")}
            />
          ) : (
            <div className="ros-hairline-list">
              {tasks.data?.map((t) => (
                <div key={t.id} className="ros-hairline-row flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-semibold text-sm ${t.status === "done" ? "line-through text-[var(--text-muted)]" : ""}`}>
                        {t.title}
                      </span>
                      <StatusPill value={t.priority} />
                      {t.size && <StatusPill value="neutral" label={t.size} />}
                      {t.is_overdue && <StatusPill value="urgent" label="Quá hạn" />}
                    </div>
                    {t.due_at && (
                      <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1">
                        Hạn: {new Date(t.due_at).toLocaleDateString("vi-VN")}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <StatusPill value={t.status} />
                    <select
                      aria-label={`Đổi trạng thái ${t.title}`}
                      value={t.status}
                      onChange={(e) =>
                        updateStatusMut.mutate({ taskId: t.id, status: e.target.value as TaskItem["status"] })
                      }
                      className="ros-row-actions ros-input !w-auto font-technical !text-[11px] !py-1 !px-2"
                    >
                      {BOARD_STATUSES.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                      <option value="blocked">Blocked</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {view === "board" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          {BOARD_STATUSES.map((col) => {
            const colTasks = tasks.data?.filter((t) => t.status === col.key) ?? [];
            return (
              <section key={col.key} className="ros-card p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <span className="font-technical text-xs font-semibold uppercase tracking-wider text-[var(--text)]">
                    {col.label}
                  </span>
                  <span className="font-technical text-[11px] text-[var(--text-muted)]">{colTasks.length}</span>
                </div>
                <div className="space-y-2">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2"
                    >
                      <div className="font-semibold text-xs leading-snug">{t.title}</div>
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill value={t.priority} />
                        <span className="font-technical text-[10px] text-[var(--text-muted)]">{t.size ?? "—"}</span>
                      </div>
                    </div>
                  ))}
                  {colTasks.length === 0 && (
                    <p className="font-technical text-[11px] text-[var(--text-muted)] py-4 text-center m-0">Trống</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Create Task Drawer */}
      <SlideDrawer
        open={drawer === "task"}
        onClose={() => setDrawer(null)}
        eyebrow="M03 · NEW TASK"
        title="Giao nhiệm vụ nghiên cứu"
        description="Gắn nhiệm vụ với cột mốc và mức ưu tiên rõ ràng để dễ nghiệm thu."
      >
        <form onSubmit={onCreateTask} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên nhiệm vụ</span>
            <input
              required
              placeholder="Vd: Kiểm định đa cộng tuyến VIF và chạy biến trễ"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Mức độ ưu tiên</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskItem["priority"])}
                className="ros-input"
              >
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
                <option value="urgent">urgent</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Quy mô (Size)</span>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value as NonNullable<TaskItem["size"]>)}
                className="ros-input font-technical"
              >
                <option value="XS">XS</option>
                <option value="S">S</option>
                <option value="M">M</option>
                <option value="L">L</option>
                <option value="XL">XL</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Thuộc cột mốc (tùy chọn)</span>
            <select value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} className="ros-input">
              <option value="">— Không gắn cột mốc —</option>
              {milestones.data?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Hạn hoàn thành (tùy chọn)</span>
            <input
              type="date"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <button type="submit" disabled={createTaskMut.isPending} className="ros-btn-primary w-full">
            {createTaskMut.isPending ? "Đang tạo..." : "Tạo nhiệm vụ"}
          </button>
        </form>
      </SlideDrawer>

      {/* Create Milestone Drawer */}
      <SlideDrawer
        open={drawer === "milestone"}
        onClose={() => setDrawer(null)}
        eyebrow="M03 · NEW MILESTONE"
        title="Thiết lập cột mốc nghiên cứu"
        description="Cột mốc đánh dấu các kỳ nộp đề cương, báo cáo tiến độ hoặc gửi tạp chí."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (msTitle.trim()) createMilestoneMut.mutate();
          }}
          className="space-y-4"
        >
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên cột mốc</span>
            <input
              required
              placeholder="Vd: Báo cáo giữa kỳ cùng GVHD"
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Ngày dự kiến (tùy chọn)</span>
            <input
              type="date"
              value={msDueAt}
              onChange={(e) => setMsDueAt(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <button type="submit" disabled={createMilestoneMut.isPending} className="ros-btn-primary w-full">
            {createMilestoneMut.isPending ? "Đang lưu..." : "Lưu cột mốc"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}

