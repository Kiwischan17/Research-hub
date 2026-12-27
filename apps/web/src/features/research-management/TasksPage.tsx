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
    <div style={{ display: "grid", gap: 20 }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", margin: 0 }}>M03 · RESEARCH MANAGEMENT</p>
          <h1 className="font-display" style={{ fontSize: 32, margin: "2px 0 0" }}>Nhiệm vụ &amp; Cột mốc</h1>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface-elevated)" }}
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          {(["list", "board"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className="font-technical"
              style={{
                padding: "7px 12px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: view === v ? "var(--action)" : "var(--surface-elevated)",
                color: view === v ? "var(--on-action)" : "var(--text)",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {v === "list" ? "List View" : "Board View"}
            </button>
          ))}
        </div>
      </header>

      {/* Quick Create Task */}
      <form
        onSubmit={onCreateTask}
        style={{
          background: "var(--surface-elevated)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: 14,
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <input
          required
          placeholder="Nhiệm vụ mới (vd: Chạy robustness check biến trễ cri_lag1)..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{ flex: 2, minWidth: 220, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
        />
        <select value={priority} onChange={(e) => setPriority(e.target.value as TaskItem["priority"])} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <select value={size} onChange={(e) => setSize(e.target.value as NonNullable<TaskItem["size"]>)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}>
          <option value="XS">XS</option>
          <option value="S">S</option>
          <option value="M">M</option>
          <option value="L">L</option>
          <option value="XL">XL</option>
        </select>
        <input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
        <button
          type="submit"
          disabled={createTaskMut.isPending}
          style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--action)", color: "var(--on-action)", fontWeight: 600, cursor: "pointer" }}
        >
          + Tạo Task
        </button>
      </form>

      {/* List View */}
      {view === "list" && (
        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 8 }}>
          {tasks.data?.map((t) => (
            <div
              key={t.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--surface)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{t.title}</div>
                <div className="font-technical" style={{ fontSize: 11, color: t.is_overdue ? "var(--brand-intense-hot-pink)" : "var(--text-muted)" }}>
                  {t.priority} · {t.size ?? "—"} {t.is_overdue ? "· QUÁ HẠN" : ""}
                </div>
              </div>
              <select
                value={t.status}
                onChange={(e) => updateStatusMut.mutate({ taskId: t.id, status: e.target.value as TaskItem["status"] })}
                className="font-technical"
                style={{ padding: "5px 8px", borderRadius: 6, border: "1px solid var(--border)", fontSize: 11 }}
              >
                {BOARD_STATUSES.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
                <option value="blocked">Blocked</option>
              </select>
            </div>
          ))}
          {tasks.data?.length === 0 && <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có nhiệm vụ nào.</p>}
        </section>
      )}

      {/* Board View */}
      {view === "board" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
          {BOARD_STATUSES.map((col) => (
            <section key={col.key} style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 14, display: "grid", gap: 8, alignContent: "start" }}>
              <div className="font-technical" style={{ fontSize: 11, fontWeight: 700, color: "var(--action)" }}>{col.label}</div>
              {tasks.data?.filter((t) => t.status === col.key).map((t) => (
                <div key={t.id} style={{ padding: 10, borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border-subtle)", fontSize: 12 }}>
                  <div style={{ fontWeight: 600 }}>{t.title}</div>
                  <div className="font-technical" style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>{t.priority} · {t.size ?? "—"}</div>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {/* Milestones */}
      <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 10 }}>
        <h2 className="font-display" style={{ fontSize: 22, margin: 0 }}>Cột mốc nghiên cứu</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {milestones.data?.map((m) => (
            <span key={m.id} className="font-technical" style={{ fontSize: 11, padding: "5px 10px", borderRadius: 999, background: "var(--brand-deep-ink)", color: "var(--brand-digital-mint)" }}>
              {m.title} ({m.status})
            </span>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (msTitle.trim()) createMilestoneMut.mutate();
          }}
          style={{ display: "flex", gap: 8 }}
        >
          <input placeholder="Thêm cột mốc (vd: Nộp đề cương giữa kỳ)" value={msTitle} onChange={(e) => setMsTitle(e.target.value)} style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
          <button type="submit" style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--brand-digital-mint)", color: "var(--brand-deep-ink)", fontWeight: 600, cursor: "pointer" }}>
            + Cột mốc
          </button>
        </form>
      </section>
    </div>
  );
}
