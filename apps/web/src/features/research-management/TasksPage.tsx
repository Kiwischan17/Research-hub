import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TaskItem, researchApi } from "../../shared/api/client";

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

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskItem["priority"]>("medium");
  const [size, setSize] = useState<NonNullable<TaskItem["size"]>>("M");
  const [dueAt, setDueAt] = useState("");
  const [msTitle, setMsTitle] = useState("");

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      setProjectId(projects.data[0].id);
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
        due_at: dueAt ? new Date(dueAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      setTitle("");
      setDueAt("");
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
    },
  });

  const updateStatusMut = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskItem["status"] }) =>
      researchApi.updateTask(projectId, taskId, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks", projectId] }),
  });

  const createMilestoneMut = useMutation({
    mutationFn: () => researchApi.createMilestone(projectId, { title: msTitle.trim() }),
    onSuccess: () => {
      setMsTitle("");
      queryClient.invalidateQueries({ queryKey: ["milestones", projectId] });
    },
  });

  function onCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    createTaskMut.mutate();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">M03 · RESEARCH MANAGEMENT</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">Nhiệm vụ &amp; Cột mốc</h1>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="ros-input !w-auto min-w-[200px]">
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          {(["list", "board"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`font-technical text-[11px] px-3.5 py-2 rounded-lg border cursor-pointer transition ${
                view === v
                  ? "bg-[var(--action)] text-[var(--on-action)] border-[var(--border)] font-bold"
                  : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text)]"
              }`}
            >
              {v === "list" ? "List View" : "Board View"}
            </button>
          ))}
        </div>
      </header>

      <form onSubmit={onCreateTask} className="ros-card p-4 flex flex-wrap gap-2.5 items-center">
        <input
          required
          placeholder="Nhiệm vụ mới (vd: Chạy robustness check biến trễ cri_lag1)..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="ros-input flex-1 min-w-[220px]"
        />
        <select value={priority} onChange={(e) => setPriority(e.target.value as TaskItem["priority"])} className="ros-input !w-28">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <select value={size} onChange={(e) => setSize(e.target.value as NonNullable<TaskItem["size"]>)} className="ros-input !w-20 font-technical">
          <option value="XS">XS</option>
          <option value="S">S</option>
          <option value="M">M</option>
          <option value="L">L</option>
          <option value="XL">XL</option>
        </select>
        <input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="ros-input !w-36 font-technical" />
        <button type="submit" disabled={createTaskMut.isPending} className="ros-btn-primary shrink-0">
          + Tạo Task
        </button>
      </form>

      {view === "list" && (
        <section className="ros-card p-5 space-y-2.5">
          {tasks.data?.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]">
              <div>
                <div className="font-semibold text-sm">{t.title}</div>
                <div className={`font-technical text-[11px] mt-0.5 ${t.is_overdue ? "text-[#E23D8B] font-semibold" : "text-[var(--text-muted)]"}`}>
                  {t.priority} · {t.size ?? "—"} {t.is_overdue ? "· QUÁ HẠN" : ""}
                </div>
              </div>
              <select
                value={t.status}
                onChange={(e) => updateStatusMut.mutate({ taskId: t.id, status: e.target.value as TaskItem["status"] })}
                className="ros-input !w-auto font-technical !text-xs !py-1.5"
              >
                {BOARD_STATUSES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
                <option value="blocked">Blocked</option>
              </select>
            </div>
          ))}
          {tasks.data?.length === 0 && <p className="text-xs text-[var(--text-muted)] text-center py-6">Chưa có nhiệm vụ nào.</p>}
        </section>
      )}

      {view === "board" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BOARD_STATUSES.map((col) => (
            <section key={col.key} className="ros-card p-4 space-y-3">
              <div className="font-technical text-xs font-bold uppercase tracking-wider text-[var(--action)]">{col.label}</div>
              <div className="space-y-2">
                {tasks.data?.filter((t) => t.status === col.key).map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]">
                    <div className="font-semibold text-xs leading-snug">{t.title}</div>
                    <div className="font-technical text-[10px] text-[var(--text-muted)] mt-1.5">
                      {t.priority} · {t.size ?? "—"}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <section className="ros-card p-5 space-y-3">
        <h2 className="font-display text-2xl font-bold m-0">Cột mốc nghiên cứu</h2>
        <div className="flex flex-wrap gap-2">
          {milestones.data?.map((m) => (
            <span key={m.id} className="font-technical text-xs px-3 py-1 rounded-full bg-[#151525] text-[#5DEA90] border border-[#5DEA90]/30">
              {m.title} ({m.status})
            </span>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (msTitle.trim()) createMilestoneMut.mutate(); }} className="flex gap-2">
          <input placeholder="Thêm cột mốc (vd: Nộp đề cương giữa kỳ)" value={msTitle} onChange={(e) => setMsTitle(e.target.value)} className="ros-input" />
          <button type="submit" className="ros-btn-mint shrink-0">+ Cột mốc</button>
        </form>
      </section>
    </div>
  );
}
