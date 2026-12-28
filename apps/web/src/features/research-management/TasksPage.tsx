import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TaskItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type M03View = "table" | "list" | "board" | "timeline" | "overview";
type ContextMode = "project" | "lead" | "personal";
type TimelineScale = "day" | "week" | "month";

const BOARD_STATUSES: Array<{ key: TaskItem["status"]; label: string }> = [
  { key: "todo", label: "Cần làm" },
  { key: "in_progress", label: "Đang làm" },
  { key: "in_review", label: "Chờ duyệt" },
  { key: "done", label: "Hoàn thành" },
];

const STATUS_LABELS: Record<string, string> = {
  todo: "Cần làm",
  in_progress: "Đang làm",
  in_review: "Chờ duyệt",
  done: "Hoàn thành",
  blocked: "Bị chặn",
  cancelled: "Đã hủy",
};

const PRIORITY_LABELS: Record<string, string> = {
  urgent: "Khẩn cấp",
  high: "Cao",
  medium: "Trung bình",
  low: "Thấp",
};

const PRIO_ORDER: Record<TaskItem["priority"], number> = { urgent: 0, high: 1, medium: 2, low: 3 };

function initials(name?: string | null) {
  if (!name) return "—";
  return name.split(" ").slice(-2).map((s) => s[0]?.toUpperCase() ?? "").join("");
}

function isTaskOverdue(t: TaskItem) {
  if (t.status === "done" || t.status === "cancelled") return false;
  if (t.is_overdue) return true;
  return Boolean(t.due_at && new Date(t.due_at).getTime() < Date.now());
}

export function TasksPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: () => researchApi.getMe(), retry: false });
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const [projectId, setProjectId] = useState("");
  const [view, setView] = useState<M03View>("table");
  const [contextMode, setContextMode] = useState<ContextMode>("project");
  const [inlineTitle, setInlineTitle] = useState("");
  const [memberFilter, setMemberFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<"none" | "status" | "milestone">("none");
  const [sortBy, setSortBy] = useState<"due" | "priority">("due");
  const [tlScale, setTlScale] = useState<TimelineScale>("week");
  const [tlGroup, setTlGroup] = useState<"all" | "member" | "milestone">("all");
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [drawer, setDrawer] = useState<"task" | "milestone" | null>(null);
  const [newCheckLabel, setNewCheckLabel] = useState("");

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
      setProjectId(projects.data.find((p) => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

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
  const members = useQuery({
    queryKey: ["project-members", projectId],
    queryFn: () => researchApi.listProjectMembers(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const resources = useQuery({
    queryKey: ["resources", projectId],
    queryFn: () => researchApi.listResources(projectId),
    enabled: Boolean(projectId && Boolean(selectedTask)),
    retry: false,
  });
  const library = useQuery({
    queryKey: ["library", projectId],
    queryFn: () => researchApi.listLibrary(projectId),
    enabled: Boolean(projectId && Boolean(selectedTask)),
    retry: false,
  });

  const createTaskMut = useMutation({
    mutationFn: (overrideTitle?: string) =>
      researchApi.createTask(projectId, {
        title: (overrideTitle ?? title).trim(),
        priority,
        size,
        milestone_id: milestoneId || null,
        due_at: dueAt ? new Date(dueAt).toISOString() : undefined,
      }),
    onSuccess: () => {
      setTitle("");
      setInlineTitle("");
      setDueAt("");
      setMilestoneId("");
      setDrawer(null);
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
    },
  });

  const updateStatusMut = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskItem["status"] }) =>
      researchApi.updateTask(projectId, taskId, { status }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      if (selectedTask?.id === updated.id) setSelectedTask(updated);
    },
  });

  const checklists = useQuery({
    queryKey: ["task-checklists", projectId, selectedTask?.id],
    queryFn: () => researchApi.listTaskChecklists(projectId, selectedTask!.id),
    enabled: Boolean(projectId && selectedTask),
    retry: false,
  });

  const addChecklistMut = useMutation({
    mutationFn: () => researchApi.createTaskChecklist(projectId, selectedTask!.id, newCheckLabel.trim()),
    onSuccess: () => {
      setNewCheckLabel("");
      queryClient.invalidateQueries({ queryKey: ["task-checklists", projectId, selectedTask?.id] });
    },
  });

  const toggleChecklistMut = useMutation({
    mutationFn: ({ itemId, is_done }: { itemId: string; is_done: boolean }) =>
      researchApi.toggleTaskChecklist(projectId, selectedTask!.id, itemId, is_done),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-checklists", projectId, selectedTask?.id] });
    },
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

  const memberMap = useMemo(() => {
    const map = new Map<string, string>();
    (members.data ?? []).forEach((m) => map.set(m.user_id, m.full_name));
    return map;
  }, [members.data]);

  const milestoneMap = useMemo(() => {
    const map = new Map<string, string>();
    (milestones.data ?? []).forEach((ms) => map.set(ms.id, ms.title));
    return map;
  }, [milestones.data]);

  const filteredTasks = useMemo(() => {
    const list = (tasks.data ?? []).filter((t) => {
      if (contextMode === "personal" && me.data?.id && t.assignee_id !== me.data.id) return false;
      if (memberFilter !== "all" && t.assignee_id !== memberFilter) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (searchTerm.trim() && !t.title.toLowerCase().includes(searchTerm.trim().toLowerCase())) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === "priority") return PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority];
      const da = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
      return da - db;
    });
  }, [tasks.data, contextMode, me.data?.id, memberFilter, statusFilter, searchTerm, sortBy]);

  const attentionTasks = useMemo(
    () =>
      filteredTasks.filter(
        (t) => isTaskOverdue(t) || t.status === "blocked" || t.status === "in_review" || (t.due_at && t.status !== "done")
      ),
    [filteredTasks]
  );

  // Deadline Landscape: real concentration by due date (next 5 distinct due dates) and member
  const landscapeDates = useMemo(() => {
    const dates = new Set<string>();
    filteredTasks.forEach((t) => {
      if (t.due_at) dates.add(t.due_at.slice(0, 10));
    });
    return Array.from(dates).sort().slice(0, 5);
  }, [filteredTasks]);

  const timelineSpan = useMemo(() => {
    const points: number[] = [Date.now()];
    filteredTasks.forEach((t) => { if (t.due_at) points.push(new Date(t.due_at).getTime()); });
    (milestones.data ?? []).forEach((m) => { if (m.due_at) points.push(new Date(m.due_at).getTime()); });
    const min = Math.min(...points) - 86400000 * (tlScale === "day" ? 1 : tlScale === "week" ? 3 : 7);
    const max = Math.max(...points) + 86400000 * (tlScale === "day" ? 2 : tlScale === "week" ? 5 : 14);
    return { min, max: Math.max(max, min + 86400000) };
  }, [filteredTasks, milestones.data, tlScale]);

  const toPct = (iso?: string | null) => {
    if (!iso) return null;
    const ms = new Date(iso).getTime();
    return Math.min(96, Math.max(4, ((ms - timelineSpan.min) / (timelineSpan.max - timelineSpan.min)) * 100));
  };

  function onCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    createTaskMut.mutate();
  }

  const groupedList = useMemo(() => {
    if (groupBy === "none") return [{ key: "all", label: "Tất cả nhiệm vụ", items: filteredTasks }];
    if (groupBy === "status") {
      return [...BOARD_STATUSES, { key: "blocked" as const, label: "Blocked" }].map((g) => ({
        key: g.key,
        label: g.label,
        items: filteredTasks.filter((t) => t.status === g.key),
      }));
    }
    const groups = (milestones.data ?? []).map((ms) => ({
      key: ms.id,
      label: ms.title,
      items: filteredTasks.filter((t) => t.milestone_id === ms.id),
    }));
    const unlinked = filteredTasks.filter((t) => !t.milestone_id);
    if (unlinked.length > 0) groups.push({ key: "none", label: "Chưa gắn cột mốc", items: unlinked });
    return groups;
  }, [groupBy, filteredTasks, milestones.data]);

  const isLoading = projects.isLoading || tasks.isLoading;
  const hasError = projects.isError || tasks.isError;

  return (
    <div className="ros-db-page">
      {/* Notion-inspired Clean Page Header */}
      <header className="ros-db-header">
        <div className="ros-db-title-group">
          <span className="ros-db-title-icon" aria-hidden="true">
            <MaterialIcon name="tasks" size={18} />
          </span>
          <h1 className="ros-db-title">Công việc</h1>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="ros-input !w-auto !min-h-[30px] !py-1 !px-2.5 !text-xs font-medium ml-1"
            aria-label="Chọn đề tài"
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="m02-view-switch" role="group" aria-label="Phạm vi xem">
            {(["project", "lead", "personal"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={contextMode === c} data-active={contextMode === c} onClick={() => setContextMode(c)}>
                {c === "project" ? "Đề tài" : c === "lead" ? "Điều phối" : "Việc của tôi"}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setDrawer("milestone")} className="ros-btn-ghost !min-h-[32px] !py-1 !px-3 !text-xs">
            <MaterialIcon name="add" size={14} />
            <span>Cột mốc</span>
          </button>
        </div>
      </header>

      {/* Unified Notion Database Toolbar: Tabs on Left, Inline Controls & + Mới on Right */}
      <div className="ros-db-toolbar">
        <nav className="ros-db-tabs" role="tablist" aria-label="Cách hiển thị công việc">
          {(
            [
              { id: "table", label: "Bảng" },
              { id: "list", label: "Danh sách" },
              { id: "board", label: "Kanban" },
              { id: "timeline", label: "Lịch trình" },
              { id: "overview", label: "Tổng quan" },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              data-active={view === v.id}
              className="ros-db-tab"
              onClick={() => setView(v.id)}
            >
              {v.label}
            </button>
          ))}
        </nav>

        <div className="ros-db-actions">
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm nhiệm vụ..."
            className="ros-input !w-[160px] !min-h-[30px] !py-1 !px-2.5 !text-xs"
            aria-label="Tìm nhiệm vụ"
          />
          <select
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs"
            aria-label="Lọc thành viên"
          >
            <option value="all">Mọi thành viên</option>
            {members.data?.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.full_name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs"
            aria-label="Lọc trạng thái"
          >
            <option value="all">Mọi trạng thái</option>
            {BOARD_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
            <option value="blocked">Bị chặn</option>
          </select>
          {view === "list" && (
            <>
              <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)} className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs" aria-label="Nhóm theo">
                <option value="none">Không nhóm</option>
                <option value="status">Theo trạng thái</option>
                <option value="milestone">Theo cột mốc</option>
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs" aria-label="Sắp xếp">
                <option value="due">Xếp: Hạn nộp</option>
                <option value="priority">Xếp: Ưu tiên</option>
              </select>
            </>
          )}
          <button type="button" onClick={() => setDrawer("task")} className="ros-btn-primary !min-h-[30px] !py-1 !px-3 !text-xs">
            <MaterialIcon name="add" size={14} />
            <span>Nhiệm vụ mới</span>
          </button>
        </div>
      </div>

      {isLoading && <div className="ros-card p-6 text-xs text-[var(--text-secondary)]">Đang tải dữ liệu nhiệm vụ &amp; cột mốc...</div>}
      {hasError && <div className="ros-card p-6 text-xs text-[var(--review-text)]" role="alert">Không thể tải dữ liệu nhiệm vụ hoặc bạn chưa có quyền truy cập đề tài này.</div>}

      {/* 1A — SPATIAL EDITORIAL MANAGEMENT OVERVIEW */}
      {!isLoading && !hasError && view === "overview" && (
        <div className="space-y-6">
          <form onSubmit={onCreateTask} className="m03-quick-bar">
            <input
              required
              placeholder="Tạo nhanh nhiệm vụ nghiên cứu mới..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="ros-input flex-1 min-w-[200px]"
            />
            <select value={priority} onChange={(e) => setPriority(e.target.value as TaskItem["priority"])} className="ros-input !w-auto">
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="urgent">Urgent</option>
            </select>
            <input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="ros-input !w-auto font-technical" aria-label="Hạn nộp" />
            <button type="submit" disabled={createTaskMut.isPending} className="ros-btn-primary">
              {createTaskMut.isPending ? "Đang tạo..." : "+ Tạo nhanh"}
            </button>
          </form>

          <div className="m03-overview-grid">
            <div className="space-y-6">
              {/* Current Research Milestones */}
              <section className="ros-card p-5">
                <div className="m03-sec-head">
                  <span>Cột mốc nghiên cứu</span>
                  <span className="font-technical">{milestones.data?.length ?? 0} cột mốc</span>
                </div>
                {milestones.data && milestones.data.length > 0 ? (
                  <div className="m03-ms-track">
                    {milestones.data.map((m) => (
                      <div key={m.id} className="m03-ms-node">
                        <span className="m03-ms-dot" />
                        <strong className="text-xs">{m.title}</strong>
                        <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                          {m.due_at ? new Date(m.due_at).toLocaleDateString("vi-VN") : m.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)] m-0">Chưa thiết lập cột mốc cho đề tài này.</p>
                )}
              </section>

              {/* Tasks Requiring Attention */}
              <section className="ros-card p-5">
                <div className="m03-sec-head">
                  <span>Nhiệm vụ cần chú ý (Quá hạn · Chờ duyệt · Blocked)</span>
                  <span className="font-technical">{attentionTasks.length} mục</span>
                </div>
                {attentionTasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] m-0">Không có nhiệm vụ nào bị chặn, quá hạn hoặc chờ duyệt.</p>
                ) : (
                  <div className="ros-hairline-list">
                    {attentionTasks.slice(0, 8).map((t) => {
                      const overdue = isTaskOverdue(t);
                      const assigneeName = t.assignee_id ? memberMap.get(t.assignee_id) : null;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className="ros-hairline-row w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                          onClick={() => setSelectedTask(t)}
                        >
                          <span className="min-w-0 flex items-center gap-2">
                            {overdue && <StatusPill value="urgent" label="Quá hạn" />}
                            {t.status === "blocked" && <StatusPill value="blocked" label="Blocked" />}
                            {t.status === "in_review" && <StatusPill value="in_review" label="Chờ duyệt" />}
                            <strong className="text-xs truncate">{t.title}</strong>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                              {t.due_at ? new Date(t.due_at).toLocaleDateString("vi-VN") : "—"}
                            </span>
                            <span className="m03-avatar" title={assigneeName ?? "Chưa giao"}>{initials(assigneeName)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            <div className="space-y-5">
              {/* Deadline Landscape */}
              <section className="ros-card p-5 space-y-3">
                <div className="m03-sec-head">
                  <span>Mật độ hạn nộp</span>
                  <span className="font-technical">{landscapeDates.length} mốc ngày</span>
                </div>
                {landscapeDates.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có nhiệm vụ gắn hạn nộp (`due_at`) để dựng ma trận.</p>
                ) : (
                  <div className="m03-dl-matrix" style={{ gridTemplateColumns: `110px repeat(${landscapeDates.length}, 1fr)` }}>
                    <span />
                    {landscapeDates.map((d) => (
                      <span key={d} className="font-technical text-[10.5px] text-center text-[var(--text-secondary)]">
                        {d.slice(5)}
                      </span>
                    ))}
                    {(members.data ?? []).slice(0, 5).map((m) => (
                      <div key={m.user_id} className="contents">
                        <span className="text-xs font-medium truncate">{m.full_name}</span>
                        {landscapeDates.map((d) => {
                          const cnt = filteredTasks.filter((t) => t.assignee_id === m.user_id && t.due_at?.slice(0, 10) === d).length;
                          return (
                            <span key={d} className="m03-dl-cell" data-count={Math.min(cnt, 3)}>
                              {cnt || "·"}
                            </span>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-[var(--text-secondary)] m-0">
                  Chỉ thể hiện số đầu việc có hạn nộp thật theo ngày — không đánh giá năng suất cá nhân.
                </p>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* 2B — LINEAR LIST VIEW */}
      {!isLoading && !hasError && view === "list" && (
        <section className="ros-card overflow-hidden p-0">
          {filteredTasks.length === 0 ? (
            <div className="p-5">
              <EditorialEmptyState
                variant="timeline"
                title="Chưa có nhiệm vụ phù hợp"
                description="Thử xóa bộ lọc hoặc tạo nhiệm vụ nghiên cứu mới."
                actionLabel="Tạo nhiệm vụ"
                onAction={() => setDrawer("task")}
              />
            </div>
          ) : (
            groupedList.map((grp) => (
              <div key={grp.key}>
                {groupBy !== "none" && (
                  <div className="lin-group-head">
                    <span>{grp.label}</span>
                    <span className="font-technical text-[11px] text-[var(--text-secondary)]">{grp.items.length}</span>
                  </div>
                )}
                <div>
                  {grp.items.map((t, idx) => {
                    const assigneeName = t.assignee_id ? memberMap.get(t.assignee_id) : null;
                    return (
                      <div key={t.id} className="lin-row">
                        <span className="lin-status-icon" data-status={t.status} title={t.status} />
                        <span className="font-technical text-[11px] text-[var(--text-secondary)]">ROS-{idx + 1}</span>
                        <button
                          type="button"
                          className="min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer flex items-center gap-2"
                          onClick={() => setSelectedTask(t)}
                        >
                          <span className={`text-[13px] font-medium truncate ${t.status === "done" ? "line-through text-[var(--text-muted)]" : ""}`}>
                            {t.title}
                          </span>
                          {isTaskOverdue(t) && <StatusPill value="urgent" label="Quá hạn" />}
                          {t.status === "blocked" && <StatusPill value="blocked" label="Blocked" />}
                        </button>
                        <StatusPill value={t.priority} />
                        <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                          {t.due_at ? new Date(t.due_at).toLocaleDateString("vi-VN") : "—"}
                        </span>
                        <span className="m03-avatar" title={assigneeName ?? "Chưa giao"}>{initials(assigneeName)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* 2B — BOARD VIEW */}
      {!isLoading && !hasError && view === "board" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          {BOARD_STATUSES.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.key);
            return (
              <section key={col.key} className="ros-card p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <span className="font-technical text-xs font-semibold uppercase tracking-wider">{col.label}</span>
                  <span className="font-technical text-[11px] text-[var(--text-muted)]">{colTasks.length}</span>
                </div>
                <div className="space-y-2">
                  {colTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t)}
                      className="w-full text-left p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2 cursor-pointer hover:border-[var(--action-primary)]"
                    >
                      <div className="font-semibold text-xs leading-snug">{t.title}</div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <StatusPill value={t.priority} />
                        {isTaskOverdue(t) && <StatusPill value="urgent" label="Quá hạn" />}
                        <span className="font-technical text-[10px] text-[var(--text-muted)]">{t.size ?? "—"}</span>
                      </div>
                    </button>
                  ))}
                  {colTasks.length === 0 && <p className="font-technical text-[11px] text-[var(--text-muted)] py-4 text-center m-0">Trống</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 4B — ARCHITECTURAL TIMELINE */}
      {!isLoading && !hasError && view === "timeline" && (
        <section className="ros-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <strong className="text-sm">Tiến độ theo thời gian</strong>
              <p className="text-[11.5px] text-[var(--text-secondary)] m-0">
                Hiển thị mốc hạn nộp thực tế (`due_at`) và cột mốc nghiên cứu (không tự suy diễn ngày bắt đầu hay phụ thuộc giả).
              </p>
            </div>
            <div className="flex gap-2">
              <div className="m02-view-switch">
                {(["day", "week", "month"] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={tlScale === s} data-active={tlScale === s} onClick={() => setTlScale(s)}>
                    {s === "day" ? "Ngày" : s === "week" ? "Tuần" : "Tháng"}
                  </button>
                ))}
              </div>
              <select value={tlGroup} onChange={(e) => setTlGroup(e.target.value as typeof tlGroup)} className="ros-input !w-auto !py-1 !text-xs">
                <option value="all">Tất cả</option>
                <option value="member">Theo thành viên</option>
                <option value="milestone">Theo cột mốc</option>
              </select>
            </div>
          </div>

          <div className="m03-tl-canvas">
            <div className="m03-tl-today" style={{ left: `${toPct(new Date().toISOString())}%` }} title="Hôm nay" />
            {(milestones.data ?? []).map((m) => {
              const pct = toPct(m.due_at);
              return pct !== null ? (
                <div key={m.id} className="m03-tl-ms-line" style={{ left: `${pct}%` }} title={`Cột mốc: ${m.title}`}>
                  <span>{m.title}</span>
                </div>
              ) : null;
            })}

            <div className="space-y-2 relative z-[2]">
              {filteredTasks.map((t) => {
                const pct = toPct(t.due_at);
                const subLabel =
                  tlGroup === "member"
                    ? memberMap.get(t.assignee_id ?? "") ?? "Chưa giao"
                    : tlGroup === "milestone"
                      ? milestoneMap.get(t.milestone_id ?? "") ?? "—"
                      : t.due_at
                        ? new Date(t.due_at).toLocaleDateString("vi-VN")
                        : "Chưa có hạn";
                return (
                  <div key={t.id} className="m03-tl-row">
                    <button type="button" className="m03-tl-label" onClick={() => setSelectedTask(t)}>
                      <span className="truncate font-medium">{t.title}</span>
                      <small className="font-technical text-[10px] text-[var(--text-secondary)]">{subLabel}</small>
                    </button>
                    <div className="m03-tl-track">
                      {pct !== null ? (
                        <button
                          type="button"
                          className="m03-tl-diamond"
                          data-overdue={isTaskOverdue(t)}
                          style={{ left: `${pct}%` }}
                          title={`${t.title} · Hạn ${new Date(t.due_at!).toLocaleDateString("vi-VN")}`}
                          onClick={() => setSelectedTask(t)}
                        />
                      ) : (
                        <span className="text-[10.5px] text-[var(--text-secondary)] px-2">Chưa đặt hạn</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 2B — HIGH-DENSITY NOTION TABLE VIEW */}
      {!isLoading && !hasError && view === "table" && (
        <section className="ros-db-table-wrap">
          <table className="ros-db-table">
            <thead>
              <tr>
                <th>Nhiệm vụ</th>
                <th>Trạng thái</th>
                <th>Ưu tiên</th>
                <th>Phụ trách</th>
                <th>Cột mốc</th>
                <th>Hạn nộp</th>
                <th>Mức</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.map((t) => {
                const assigneeName = t.assignee_id ? memberMap.get(t.assignee_id) ?? "—" : "Chưa giao";
                const overdue = isTaskOverdue(t);
                return (
                  <tr key={t.id} onClick={() => setSelectedTask(t)} className="cursor-pointer">
                    <td className="font-medium max-w-[360px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="lin-status-icon shrink-0" data-status={t.status} aria-hidden="true" />
                        <span className={`truncate ${t.status === "done" ? "line-through text-[var(--text-secondary)]" : ""}`}>{t.title}</span>
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <StatusPill value={t.status} label={STATUS_LABELS[t.status] ?? t.status} />
                    </td>
                    <td>
                      <StatusPill value={t.priority} label={PRIORITY_LABELS[t.priority] ?? t.priority} />
                    </td>
                    <td className="text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="m03-avatar !w-5 !h-5 !text-[9.5px]">{initials(assigneeName === "Chưa giao" ? null : assigneeName)}</span>
                        <span className="text-[var(--text-primary)]">{assigneeName}</span>
                      </span>
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">
                      {t.milestone_id ? milestoneMap.get(t.milestone_id) ?? "—" : "—"}
                    </td>
                    <td className="text-xs tabular-nums whitespace-nowrap">
                      {t.due_at ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>{new Date(t.due_at).toLocaleDateString("vi-VN")}</span>
                          {overdue && <StatusPill value="urgent" label="Quá hạn" />}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="text-xs text-[var(--text-secondary)] tabular-nums">{t.size ?? "—"}</td>
                  </tr>
                );
              })}
              {filteredTasks.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-[var(--text-secondary)]">
                    Chưa có nhiệm vụ phù hợp. Tạo nhiệm vụ mới ngay bên dưới.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (inlineTitle.trim() && projectId) createTaskMut.mutate(inlineTitle);
            }}
            className="ros-db-inline-add"
          >
            <MaterialIcon name="add" size={15} />
            <input
              type="text"
              value={inlineTitle}
              onChange={(e) => setInlineTitle(e.target.value)}
              placeholder="Thêm nhiệm vụ mới... (Nhấn Enter để lưu)"
              className="ros-db-inline-input"
              aria-label="Thêm nhiệm vụ mới"
            />
            {inlineTitle.trim() && (
              <button type="submit" disabled={createTaskMut.isPending} className="ros-btn-primary !min-h-[26px] !py-0.5 !px-2.5 !text-[11px]">
                {createTaskMut.isPending ? "Đang lưu..." : "Lưu"}
              </button>
            )}
          </form>
        </section>
      )}

      {/* 3A — TASK WORKSPACE DRAWER */}
      <SlideDrawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        eyebrow="Chi tiết công việc"
        title={selectedTask?.title ?? ""}
        description="Cập nhật trạng thái, các bước thực hiện và tài nguyên liên quan."
      >
        {selectedTask && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2">
              <div className="flex flex-wrap gap-2 items-center">
                <StatusPill value={selectedTask.status} />
                <StatusPill value={selectedTask.priority} />
                {selectedTask.size && <StatusPill value="neutral" label={selectedTask.size} />}
                {isTaskOverdue(selectedTask) && <StatusPill value="urgent" label="Quá hạn" />}
              </div>
              <p className="text-[var(--text-secondary)] m-0 leading-relaxed">
                {selectedTask.description || "Chưa có mô tả chi tiết cho nhiệm vụ này."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border border-[var(--border-subtle)]">
              <div><span className="text-[var(--text-secondary)] block">Phụ trách</span><strong>{selectedTask.assignee_id ? memberMap.get(selectedTask.assignee_id) ?? "—" : "Chưa giao"}</strong></div>
              <div><span className="text-[var(--text-secondary)] block">Hạn nộp</span><strong>{selectedTask.due_at ? new Date(selectedTask.due_at).toLocaleDateString("vi-VN") : "—"}</strong></div>
              <div><span className="text-[var(--text-secondary)] block">Cột mốc</span><strong>{selectedTask.milestone_id ? milestoneMap.get(selectedTask.milestone_id) ?? "—" : "—"}</strong></div>
              <div>
                <span className="text-[var(--text-secondary)] block">Cập nhật trạng thái</span>
                <select
                  value={selectedTask.status}
                  onChange={(e) => updateStatusMut.mutate({ taskId: selectedTask.id, status: e.target.value as TaskItem["status"] })}
                  className="ros-input !py-1 !text-xs mt-1"
                >
                  {BOARD_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  <option value="blocked">Blocked</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <strong className="block">Các bước thực hiện</strong>
              <div className="space-y-1.5">
                {(checklists.data ?? []).map((item) => (
                  <label key={item.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.is_done}
                      onChange={(e) => toggleChecklistMut.mutate({ itemId: item.id, is_done: e.target.checked })}
                    />
                    <span className={item.is_done ? "line-through text-[var(--text-muted)]" : ""}>{item.label}</span>
                  </label>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newCheckLabel.trim()) addChecklistMut.mutate();
                }}
                className="flex gap-2 pt-1"
              >
                <input
                  value={newCheckLabel}
                  onChange={(e) => setNewCheckLabel(e.target.value)}
                  placeholder="Thêm bước kiểm tra…"
                  className="ros-input flex-1 !py-1 !text-xs"
                />
                <button type="submit" disabled={addChecklistMut.isPending} className="ros-btn-ghost !py-1 !px-2.5 !text-xs">
                  + Thêm
                </button>
              </form>
            </div>

            <div className="space-y-1.5">
              <strong className="block">Tài nguyên của đề tài</strong>
              <p className="text-[var(--text-secondary)] m-0">
                M01: {(library.data ?? []).length} bài báo · M02: {(resources.data ?? []).length} tài nguyên được phép truy cập.
              </p>
              <div className="flex gap-2 pt-1">
                <button type="button" className="ros-btn-ghost !text-xs" onClick={() => navigate("/library")}>Mở thư viện</button>
                <button type="button" className="ros-btn-ghost !text-xs" onClick={() => navigate(`/workspace?project=${projectId}`)}>Mở tài nguyên</button>
              </div>
            </div>
          </div>
        )}
      </SlideDrawer>

      {/* Create Task Drawer */}
      <SlideDrawer
        open={drawer === "task"}
        onClose={() => setDrawer(null)}
        eyebrow="Công việc"
        title="Giao nhiệm vụ nghiên cứu"
        description="Chọn người thực hiện, hạn nộp và cột mốc (nếu có)."
      >
        <form onSubmit={onCreateTask} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên nhiệm vụ</span>
            <input required placeholder="Vd: Kiểm định đa cộng tuyến VIF và chạy biến trễ" value={title} onChange={(e) => setTitle(e.target.value)} className="ros-input" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Mức độ ưu tiên</span>
              <select value={priority} onChange={(e) => setPriority(e.target.value as TaskItem["priority"])} className="ros-input">
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
                <option value="urgent">urgent</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Quy mô (Size)</span>
              <select value={size} onChange={(e) => setSize(e.target.value as NonNullable<TaskItem["size"]>)} className="ros-input font-technical">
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
              {milestones.data?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Hạn hoàn thành (tùy chọn)</span>
            <input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="ros-input font-technical" />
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
        eyebrow="Cột mốc"
        title="Thiết lập cột mốc nghiên cứu"
        description="Cột mốc đánh dấu các kỳ nộp đề cương, báo cáo tiến độ hoặc gửi tạp chí."
      >
        <form onSubmit={(e) => { e.preventDefault(); if (msTitle.trim()) createMilestoneMut.mutate(); }} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên cột mốc</span>
            <input required placeholder="Vd: Báo cáo giữa kỳ cùng GVHD" value={msTitle} onChange={(e) => setMsTitle(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Ngày dự kiến (tùy chọn)</span>
            <input type="date" value={msDueAt} onChange={(e) => setMsDueAt(e.target.value)} className="ros-input font-technical" />
          </label>
          <button type="submit" disabled={createMilestoneMut.isPending} className="ros-btn-primary w-full">
            {createMilestoneMut.isPending ? "Đang lưu..." : "Lưu cột mốc"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}
