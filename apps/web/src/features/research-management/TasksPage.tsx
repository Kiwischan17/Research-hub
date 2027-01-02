import { FormEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TaskItem, researchApi } from "../../shared/api/client";
import { deriveResponsibilityProfile } from "../../shared/lib/responsibilities";
import { EditorialEmptyState, PortalMenu, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { ResourcePicker } from "../../shared/ui/ResourcePicker";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { useToast } from "../../shared/ui/ToastProvider";

type M03PrimaryTab = "tasks" | "progress";
type M03TaskView = "table" | "list" | "board" | "timeline";
type ContextMode = "project" | "lead" | "personal" | "supervisor";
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

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDueDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TasksPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const me = useQuery({ queryKey: ["me"], queryFn: () => researchApi.getMe(), retry: false });
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: researchApi.listWorkspaces, retry: false });
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const [projectId, setProjectId] = useState("");
  const [primaryTab, setPrimaryTab] = useState<M03PrimaryTab>(() =>
    new URLSearchParams(window.location.search).get("tab") === "progress" ? "progress" : "tasks"
  );
  const [view, setView] = useState<M03TaskView>("table");
  const [contextMode, setContextMode] = useState<ContextMode>("project");
  const [memberFilter, setMemberFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<"none" | "status" | "milestone">("none");
  const [sortBy, setSortBy] = useState<"due" | "priority">("due");
  const [tlScale, setTlScale] = useState<TimelineScale>("week");
  const [tlGroup, setTlGroup] = useState<"all" | "member">("all");
  const [tlQuickTask, setTlQuickTask] = useState<TaskItem | null>(null);
  const [tlAnchorDate, setTlAnchorDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [drawer, setDrawer] = useState<"task" | "milestone" | null>(null);
  const [newCheckLabel, setNewCheckLabel] = useState("");

  const [title, setTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskAssigneeId, setTaskAssigneeId] = useState<string>("");
  const [taskReviewerId, setTaskReviewerId] = useState<string>("");
  const [inputResourceIds, setInputResourceIds] = useState<string[]>([]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [attachMode, setAttachMode] = useState<"input" | "deliverable" | null>(null);
  const [attachPickIds, setAttachPickIds] = useState<string[]>([]);
  const [deliverableState, setDeliverableState] = useState<"draft" | "submitted">("draft");
  const [taskSteps, setTaskSteps] = useState<string[]>([]);
  const [taskStepDraft, setTaskStepDraft] = useState("");
  const [priority, setPriority] = useState<TaskItem["priority"]>("medium");
  const [size, setSize] = useState<NonNullable<TaskItem["size"]>>("M");
  const [milestoneId, setMilestoneId] = useState<string>("");
  const [dueAt, setDueAt] = useState("");
  const [msTitle, setMsTitle] = useState("");
  const [msDueAt, setMsDueAt] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [openMenuAnchor, setOpenMenuAnchor] = useState<HTMLElement | null>(null);
  const [editingTask, setEditingTask] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editAssigneeId, setEditAssigneeId] = useState("");
  const [editReviewerId, setEditReviewerId] = useState("");
  const [editDueAt, setEditDueAt] = useState("");
  const [editPriority, setEditPriority] = useState<TaskItem["priority"]>("medium");
  const [editMilestoneId, setEditMilestoneId] = useState("");

  useEffect(() => {
    setEditingTask(false);
  }, [selectedTask?.id]);

  function startEditTask(t: TaskItem) {
    setSelectedTask(t);
    setEditTitle(t.title);
    setEditDesc(t.description ?? "");
    setEditAssigneeId(t.assignee_id ?? "");
    setEditReviewerId(t.reviewer_id ?? "");
    setEditDueAt(toLocalDateTimeInput(t.due_at));
    setEditPriority(t.priority);
    setEditMilestoneId(t.milestone_id ?? "");
    setEditingTask(true);
  }

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find((p) => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const includeArchived = statusFilter === "archived" || statusFilter === "cancelled";

  const tasks = useQuery({
    queryKey: ["tasks", projectId, includeArchived],
    queryFn: () => researchApi.listTasks(projectId, { includeArchived }),
    enabled: Boolean(projectId),
    retry: false,
  });
  useEffect(() => {
    const reqTask = new URLSearchParams(location.search).get("task");
    if (reqTask && tasks.isSuccess) {
      const found = (tasks.data ?? []).find((t) => t.id === reqTask);
      if (found) setSelectedTask(found);
      else toast.warning("Không tìm thấy công việc được yêu cầu hoặc bạn không có quyền truy cập.");
    }
  }, [location.search, tasks.isSuccess, tasks.data]);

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
    enabled: Boolean(projectId && (Boolean(selectedTask) || drawer === "task")),
    retry: false,
  });
  const library = useQuery({
    queryKey: ["library", projectId],
    queryFn: () => researchApi.listLibrary(projectId),
    enabled: Boolean(projectId && Boolean(selectedTask)),
    retry: false,
  });

  const createTaskMut = useMutation({
    mutationFn: async (overrideTitle?: string) => {
      const created = await researchApi.createTask(projectId, {
        title: (overrideTitle ?? title).trim(),
        description: taskDesc.trim() || undefined,
        assignee_id: responsibility.canCoordinate ? (taskAssigneeId || null) : (me.data?.id ?? null),
        reviewer_id: taskReviewerId || null,
        priority,
        size,
        milestone_id: milestoneId || null,
        due_at: dueAt ? new Date(dueAt).toISOString() : undefined,
        input_resource_ids: overrideTitle ? [] : inputResourceIds,
      });
      if (!overrideTitle && taskSteps.length > 0) {
        for (const step of taskSteps) {
          await researchApi.createTaskChecklist(projectId, created.id, step);
        }
      }
      return created;
    },
    onSuccess: () => {
      setTitle("");
      setTaskDesc("");
      setTaskAssigneeId("");
      setTaskReviewerId("");
      setInputResourceIds([]);
      setAdvancedOpen(false);
      setTaskSteps([]);
      setTaskStepDraft("");
      setDueAt("");
      setMilestoneId("");
      setDrawer(null);
      toast.success(responsibility.canCoordinate ? "Đã giao nhiệm vụ mới và đồng bộ toàn hệ thống." : "Đã tạo nhiệm vụ mới.");
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateStatusMut = useMutation({
    mutationFn: ({
      taskId,
      ...payload
    }: {
      taskId: string;
      title?: string;
      description?: string | null;
      status?: TaskItem["status"];
      priority?: TaskItem["priority"];
      assignee_id?: string | null;
      reviewer_id?: string | null;
      due_at?: string | null;
      milestone_id?: string | null;
      is_archived?: boolean;
    }) => researchApi.updateTask(projectId, taskId, payload),
    onSuccess: (updated, vars) => {
      if (vars.is_archived) toast.success("Đã lưu trữ nhiệm vụ.");
      else if (vars.status === "cancelled") toast.success("Đã hủy nhiệm vụ và đồng bộ lịch.");
      else if (vars.title !== undefined) toast.success("Đã cập nhật thông tin nhiệm vụ.");
      else toast.success(
        vars.reviewer_id !== undefined
          ? "Đã cập nhật người kiểm tra."
          : vars.assignee_id !== undefined
            ? "Đã cập nhật người phụ trách."
            : "Đã cập nhật trạng thái công việc."
      );
      setEditingTask(false);
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
      if (selectedTask?.id === updated.id) {
        if (updated.is_archived && statusFilter !== "archived") setSelectedTask(null);
        else setSelectedTask(updated);
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMilestoneMut = useMutation({
    mutationFn: (milestoneId: string) => researchApi.deleteMilestone(projectId, milestoneId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["milestones", projectId] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      toast.success("Đã xóa cột mốc.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteChecklistMut = useMutation({
    mutationFn: ({ taskId, itemId }: { taskId: string; itemId: string }) =>
      researchApi.deleteTaskChecklist(projectId, taskId, itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["checklists", projectId, selectedTask?.id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteTaskMut = useMutation({
    mutationFn: (taskId: string) => researchApi.deleteTask(projectId, taskId),
    onSuccess: (_void, taskId) => {
      toast.success("Đã xóa mềm nhiệm vụ (có thể khôi phục từ bộ lọc Đã lưu trữ / Đã xóa).");
      if (selectedTask?.id === taskId) setSelectedTask(null);
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const restoreTaskMut = useMutation({
    mutationFn: (taskId: string) => researchApi.restoreTask(projectId, taskId),
    onSuccess: (restored) => {
      toast.success(`Đã khôi phục nhiệm vụ "${restored.title}".`);
      if (selectedTask?.id === restored.id) setSelectedTask(restored);
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const renderTaskLifecycleMenu = (t: TaskItem, menuKey: string) => {
    if (!responsibility.canCoordinate) return null;
    const isOpen = openMenuId === menuKey;
    const isRetired = Boolean(t.deleted_at || t.is_archived || t.status === "cancelled");
    return (
      <div className="relative inline-flex items-center" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="ros-icon-btn ros-icon-btn--sm"
          aria-label={`Thao tác nhiệm vụ ${t.title}`}
          aria-expanded={isOpen}
          title="Tùy chọn nhiệm vụ"
          onClick={(e) => {
            e.stopPropagation();
            if (isOpen) {
              setOpenMenuId(null);
              setOpenMenuAnchor(null);
            } else {
              setOpenMenuAnchor(e.currentTarget);
              setOpenMenuId(menuKey);
            }
          }}
        >
          <MaterialIcon name="more_horiz" size={16} />
        </button>
        <PortalMenu
          open={isOpen}
          anchorEl={openMenuAnchor}
          onClose={() => {
            setOpenMenuId(null);
            setOpenMenuAnchor(null);
          }}
          minWidth={186}
        >
            {!t.deleted_at && (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[12.5px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)]"
                onClick={() => {
                  setOpenMenuId(null);
                  setOpenMenuAnchor(null);
                  startEditTask(t);
                }}
              >
                <MaterialIcon name="tasks" size={14} />
                <span>Chỉnh sửa thông tin</span>
              </button>
            )}
            {!t.deleted_at && !t.is_archived && t.status !== "cancelled" && (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[12.5px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)]"
                onClick={() => {
                  setOpenMenuId(null);
                  setOpenMenuAnchor(null);
                  updateStatusMut.mutate({ taskId: t.id, status: "cancelled" });
                }}
              >
                <MaterialIcon name="close" size={14} />
                <span>Hủy nhiệm vụ</span>
              </button>
            )}
            {!t.deleted_at && !t.is_archived && (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[12.5px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)]"
                onClick={() => {
                  setOpenMenuId(null);
                  setOpenMenuAnchor(null);
                  updateStatusMut.mutate({ taskId: t.id, is_archived: true });
                }}
              >
                <MaterialIcon name="archive" size={14} />
                <span>Lưu trữ</span>
              </button>
            )}
            {isRetired && (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[12.5px] text-[var(--action-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)]"
                onClick={() => {
                  setOpenMenuId(null);
                  setOpenMenuAnchor(null);
                  restoreTaskMut.mutate(t.id);
                }}
              >
                <MaterialIcon name="check" size={14} />
                <span>Khôi phục nhiệm vụ</span>
              </button>
            )}
            {!t.deleted_at && (
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[12.5px] text-[var(--review-text)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)]"
                onClick={() => {
                  setOpenMenuId(null);
                  setOpenMenuAnchor(null);
                  if (
                    window.confirm(
                      `Xóa nhiệm vụ "${t.title}"?\nNhiệm vụ sẽ được chuyển vào mục đã xóa (có thể khôi phục), lịch & thông báo được đồng bộ, và tài nguyên gốc không bị xóa.`
                    )
                  ) {
                    deleteTaskMut.mutate(t.id);
                  }
                }}
              >
                <MaterialIcon name="close" size={14} />
                <span>Xóa nhiệm vụ</span>
              </button>
            )}
        </PortalMenu>
      </div>
    );
  };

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
      if (statusFilter === "archived") {
        if (!t.is_archived && !t.deleted_at) return false;
      } else {
        if (t.is_archived || t.deleted_at) return false;
        if (statusFilter === "all" && t.status === "cancelled") return false;
        if (statusFilter !== "all" && t.status !== statusFilter) return false;
      }
      if (contextMode === "personal" && me.data?.id && t.assignee_id !== me.data.id) return false;
      if (contextMode === "lead" && !(!t.assignee_id || t.status === "blocked" || t.status === "in_review" || isTaskOverdue(t))) return false;
      if (contextMode === "supervisor" && !(t.status === "in_review" || isTaskOverdue(t))) return false;
      if (memberFilter !== "all" && t.assignee_id !== memberFilter) return false;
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
  const activeProject = projects.data?.find((p) => p.id === projectId) ?? null;
  const responsibility = useMemo(
    () =>
      deriveResponsibilityProfile(
        activeProject ? [activeProject.my_role] : [],
        (workspaces.data ?? []).map((w) => w.my_role)
      ),
    [activeProject, workspaces.data]
  );

  // Responsibility-adaptive scope: remember per project & prevent privilege leakage across projects
  useEffect(() => {
    if (!activeProject) return;
    const saved = localStorage.getItem(`ros-m03-scope-${activeProject.id}`) as ContextMode | null;
    const allowed = (mode: ContextMode | null): mode is ContextMode => {
      if (!mode) return false;
      if (mode === "lead") return responsibility.canCoordinate;
      if (mode === "supervisor") return responsibility.canSupervise;
      if (mode === "personal") return responsibility.hasResearchWork;
      return true;
    };
    if (allowed(saved)) {
      setContextMode(saved);
    } else if (responsibility.hasResearchWork) {
      setContextMode("personal");
    } else if (responsibility.canSupervise) {
      setContextMode("supervisor");
    } else {
      setContextMode("project");
    }
    if (
      new URLSearchParams(window.location.search).get("tab") !== "tasks" &&
      responsibility.canSupervise &&
      !responsibility.hasResearchWork
    ) {
      setPrimaryTab("progress");
    }
  }, [activeProject?.id, responsibility.canCoordinate, responsibility.canSupervise, responsibility.hasResearchWork]);

  function handleScopeChange(next: ContextMode) {
    setContextMode(next);
    if (activeProject) localStorage.setItem(`ros-m03-scope-${activeProject.id}`, next);
  }

  const statusCounts = useMemo(() => {
    const all = filteredTasks;
    return {
      todo: all.filter((t) => t.status === "todo").length,
      in_progress: all.filter((t) => t.status === "in_progress").length,
      in_review: all.filter((t) => t.status === "in_review").length,
      done: all.filter((t) => t.status === "done").length,
    };
  }, [filteredTasks]);

  const upcomingDeadlines = useMemo(
    () =>
      filteredTasks
        .filter((t) => t.due_at && t.status !== "done" && t.status !== "cancelled")
        .sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime())
        .slice(0, 6),
    [filteredTasks]
  );

  const memberOpenCounts = useMemo(
    () =>
      (members.data ?? []).map((m) => ({
        ...m,
        openCount: (tasks.data ?? []).filter((t) => t.assignee_id === m.user_id && t.status !== "done" && t.status !== "cancelled").length,
      })),
    [members.data, tasks.data]
  );

  const formatShortDayMonth = (iso?: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  };

  return (
    <div className="ros-db-page">
      {/* Unified Page Header: Breadcrumb + Title + Single Primary Create Button */}
      <header className="flex flex-wrap items-start justify-between gap-4 pb-1">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <span>Đề tài</span>
            <span>/</span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="bg-transparent border-0 p-0 text-xs font-medium text-[var(--text-secondary)] cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-[var(--action-primary)] focus-visible:outline-offset-2"
              aria-label="Chọn đề tài"
            >
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <h1 className="ros-db-title text-[22px] font-bold tracking-tight text-[var(--text-primary)] m-0">
            {activeProject?.title ? "Công việc" : "Công việc"}
          </h1>
        </div>

        {responsibility.hasResearchWork && (
          <button
            type="button"
            onClick={() => {
              if (!taskAssigneeId && me.data?.id) setTaskAssigneeId(me.data.id);
              setDrawer("task");
            }}
            className={
              responsibility.canCoordinate
                ? "ros-btn-primary"
                : "inline-flex items-center gap-1.5 rounded-lg bg-[var(--selected-bg)] text-[var(--selected-fg)] hover:bg-[var(--action-primary)] hover:text-[var(--action-on-primary)] transition-colors px-3.5 py-2 text-xs font-semibold border-0 cursor-pointer"
            }
          >
            <MaterialIcon name="add" size={15} />
            <span>{responsibility.canCoordinate ? "Giao việc" : "Tạo công việc"}</span>
          </button>
        )}
      </header>

      {/* Primary Level Tabs: Chỉ giữ 2 tab cấp chính (Công việc | Tiến độ) dạng chữ gạch chân nhẹ */}
      <nav className="flex items-center gap-6 border-b border-[var(--border-subtle)]" role="tablist" aria-label="Phân khu công việc">
        {(
          [
            { id: "tasks", label: "Công việc" },
            { id: "progress", label: "Tiến độ" },
          ] as const
        ).map((t) => {
          const active = primaryTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPrimaryTab(t.id)}
              className={`relative pb-2.5 pt-1 text-[13.5px] bg-transparent border-0 cursor-pointer transition-colors ${
                active ? "font-semibold text-[var(--text-primary)]" : "font-normal text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
              {active && <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[var(--action-primary)]" />}
            </button>
          );
        })}
      </nav>

      {/* Compact Toolbar inside Công việc tab: View selector, Scope, Search, Filter, Sort */}
      {primaryTab === "tasks" && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 py-2 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md bg-[var(--surface-panel)] p-0.5 border border-[var(--border-subtle)]" role="group" aria-label="Chế độ xem">
              {(
                [
                  { id: "table", label: "Bảng" },
                  { id: "list", label: "Danh sách" },
                  { id: "board", label: "Kanban" },
                  { id: "timeline", label: "Dòng thời gian" },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={view === v.id}
                  onClick={() => setView(v.id)}
                  className={`px-2.5 py-1 rounded text-xs border-0 cursor-pointer transition-colors ${
                    view === v.id
                      ? "bg-[var(--card-bg)] text-[var(--text-primary)] font-semibold shadow-2xs"
                      : "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <select
              value={contextMode}
              onChange={(e) => handleScopeChange(e.target.value as ContextMode)}
              className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs"
              aria-label="Phạm vi công việc"
            >
              {responsibility.hasResearchWork && <option value="personal">Phạm vi: Việc của tôi</option>}
              <option value="project">Phạm vi: Cả đề tài</option>
              {responsibility.canCoordinate && <option value="lead">Phạm vi: Cần điều phối</option>}
              {responsibility.canSupervise && <option value="supervisor">Phạm vi: Chờ hướng dẫn</option>}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              <option value="cancelled">Đã hủy</option>
              {responsibility.canCoordinate && <option value="archived">Đã lưu trữ / Đã xóa</option>}
            </select>
            {view === "list" && (
              <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)} className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs" aria-label="Nhóm theo">
                <option value="none">Không nhóm</option>
                <option value="status">Theo trạng thái</option>
                <option value="milestone">Theo cột mốc</option>
              </select>
            )}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="ros-input !w-auto !min-h-[30px] !py-1 !px-2 !text-xs" aria-label="Sắp xếp">
              <option value="due">Xếp: Hạn nộp</option>
              <option value="priority">Xếp: Ưu tiên</option>
            </select>
          </div>
        </div>
      )}

      {isLoading && <div className="ros-card p-6 text-xs text-[var(--text-secondary)]">Đang tải dữ liệu nhiệm vụ &amp; cột mốc...</div>}
      {hasError && <div className="ros-card p-6 text-xs text-[var(--review-text)]" role="alert">Không thể tải dữ liệu nhiệm vụ hoặc bạn chưa có quyền truy cập đề tài này.</div>}

      {/* PROGRESS WORKSPACE (Tab 2: Tiến độ) */}
      {!isLoading && !hasError && primaryTab === "progress" && (
        <div className="space-y-4 pt-1">
          {/* Tình hình công việc: 4 cột phẳng với thanh pastel mỏng bên dưới */}
          <section className="space-y-2.5 pb-4 border-b border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">Tình hình công việc</h2>
              <select
                value={contextMode}
                onChange={(e) => handleScopeChange(e.target.value as ContextMode)}
                className="ros-input !w-auto !min-h-[28px] !py-0.5 !px-2 !text-xs"
                aria-label="Phạm vi tiến độ"
              >
                {responsibility.hasResearchWork && <option value="personal">Phạm vi: Việc của tôi</option>}
                <option value="project">Phạm vi: Cả đề tài</option>
                {responsibility.canCoordinate && <option value="lead">Phạm vi: Cần điều phối</option>}
                {responsibility.canSupervise && <option value="supervisor">Phạm vi: Chờ hướng dẫn</option>}
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
              <div>
                <div className="text-xl font-medium text-[var(--pastel-stone-fg)] tabular-nums">{statusCounts.todo}</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">Chưa làm</div>
                <div className="h-[3px] w-full rounded-full bg-[var(--pastel-stone-bg)] mt-2" />
              </div>
              <div>
                <div className="text-xl font-medium text-[var(--pastel-blue-fg)] tabular-nums">{statusCounts.in_progress}</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">Đang làm</div>
                <div className="h-[3px] w-full rounded-full bg-[var(--pastel-blue-bg)] mt-2" />
              </div>
              <div>
                <div className="text-xl font-medium text-[var(--pastel-butter-fg)] tabular-nums">{statusCounts.in_review}</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">Chờ duyệt</div>
                <div className="h-[3px] w-full rounded-full bg-[var(--pastel-butter-bg)] mt-2" />
              </div>
              <div>
                <div className="text-xl font-medium text-[var(--pastel-sage-fg)] tabular-nums">{statusCounts.done}</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">Hoàn thành</div>
                <div className="h-[3px] w-full rounded-full bg-[var(--pastel-sage-bg)] mt-2" />
              </div>
            </div>
          </section>

          {/* Cột mốc sắp tới & Hạn nộp sắp tới cạnh nhau trên màn hình rộng */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pb-4 border-b border-[var(--border-subtle)]">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">Cột mốc sắp tới</h2>
                {responsibility.canCoordinate && (
                  <button
                    type="button"
                    onClick={() => setDrawer("milestone")}
                    className="ros-btn-ghost !min-h-[26px] !py-0.5 !px-2 !text-xs"
                    title="Thêm cột mốc"
                    aria-label="Thêm cột mốc"
                  >
                    <MaterialIcon name="add" size={14} />
                    <span>Cột mốc</span>
                  </button>
                )}
              </div>
              {milestones.data && milestones.data.length > 0 ? (
                <div className="space-y-2.5">
                  {milestones.data.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-4 text-[13px]">
                      <span className="inline-flex items-center gap-2 text-[var(--text-primary)] min-w-0">
                        <MaterialIcon name="calendar" size={15} />
                        <span className="truncate">{m.title}</span>
                      </span>
                      <span className="inline-flex items-center gap-2 shrink-0">
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {m.due_at ? formatShortDayMonth(m.due_at) : m.status}
                        </span>
                        {responsibility.canCoordinate && (
                          <button
                            type="button"
                            aria-label={`Xóa cột mốc ${m.title}`}
                            disabled={deleteMilestoneMut.isPending}
                            onClick={() => {
                              if (!window.confirm(`Xóa cột mốc "${m.title}"? Các công việc liên quan sẽ được gỡ gắn cột mốc.`)) return;
                              deleteMilestoneMut.mutate(m.id);
                            }}
                            className="ros-btn-ghost !p-1 !min-h-0 text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                          >
                            <MaterialIcon name="close" size={14} />
                          </button>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)] m-0">Chưa thiết lập cột mốc cho đề tài này.</p>
              )}
            </section>

            <section className="space-y-2.5">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">Hạn nộp sắp tới</h2>
              {upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] m-0">Không có nhiệm vụ sắp đến hạn.</p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingDeadlines.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t)}
                      className="w-full flex items-center justify-between gap-4 text-left bg-transparent border-0 p-0 cursor-pointer hover:opacity-80 text-[13px]"
                    >
                      <span className="inline-flex items-center gap-2 text-[var(--text-primary)] min-w-0">
                        <span className="truncate">{t.title}</span>
                        {isTaskOverdue(t) && <StatusPill value="urgent" label="Quá hạn" />}
                        {t.status === "blocked" && <StatusPill value="blocked" label="Bị chặn" />}
                      </span>
                      <span className="text-xs font-medium text-[var(--pastel-butter-fg)] tabular-nums shrink-0">
                        {formatShortDayMonth(t.due_at)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Phân công (bấm trực tiếp để lọc công việc của thành viên) */}
          <section className="space-y-2.5 pb-4 border-b border-[var(--border-subtle)]">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">Phân công</h2>
            {memberOpenCounts.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] m-0">Chưa có thành viên trong đề tài.</p>
            ) : (
              <div className="space-y-1.5">
                {memberOpenCounts.map((m) => (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => {
                      handleScopeChange("project");
                      setMemberFilter(m.user_id);
                      setPrimaryTab("tasks");
                    }}
                    className="w-full flex items-center justify-between gap-4 text-left bg-transparent border-0 py-1.5 px-1.5 rounded-md cursor-pointer hover:bg-[var(--surface-muted)] transition-colors text-[13px]"
                    title={`Xem công việc của ${m.full_name}`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--selected-bg)] text-[var(--selected-fg)] text-[11px] font-semibold shrink-0">
                        {initials(m.full_name)}
                      </span>
                      <span className="text-[var(--text-primary)] truncate">{m.full_name}</span>
                    </span>
                    <span className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                      <span>{m.openCount} việc chưa hoàn thành</span>
                      <span aria-hidden="true">›</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Nhiệm vụ cần chú ý */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)] m-0">Nhiệm vụ cần chú ý</h2>
              <span className="text-xs text-[var(--text-muted)]">{attentionTasks.length} nhiệm vụ</span>
            </div>
            {attentionTasks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] m-0">Không có nhiệm vụ nào bị chặn, quá hạn hoặc chờ duyệt.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {attentionTasks.slice(0, 6).map((t) => {
                  const overdue = isTaskOverdue(t);
                  const assigneeName = t.assignee_id ? memberMap.get(t.assignee_id) : null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className="w-full py-2.5 text-left flex items-center justify-between gap-3 bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)] rounded px-1.5 transition-colors"
                      onClick={() => setSelectedTask(t)}
                    >
                      <span className="min-w-0 flex items-center gap-2">
                        {overdue && <StatusPill value="urgent" label="Quá hạn" />}
                        {t.status === "blocked" && <StatusPill value="blocked" label="Bị chặn" />}
                        {t.status === "in_review" && <StatusPill value="in_review" label="Chờ duyệt" />}
                        <span className="text-xs font-medium truncate text-[var(--text-primary)]">{t.title}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0 text-xs text-[var(--text-muted)]">
                        <span className="tabular-nums">{formatShortDayMonth(t.due_at)}</span>
                        <UserAvatar
                          name={assigneeName ?? "Chưa giao"}
                          avatarUrl={t.assignee_id ? (members.data ?? []).find((m) => m.user_id === t.assignee_id)?.avatar_url : null}
                          seed={t.assignee_id || assigneeName || "unassigned"}
                          size={22}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2B — LINEAR LIST VIEW */}
      {!isLoading && !hasError && primaryTab === "tasks" && view === "list" && (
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
                          {t.due_at ? formatDueDateTime(t.due_at) : "—"}
                        </span>
                        <UserAvatar
                          name={assigneeName ?? "Chưa giao"}
                          avatarUrl={t.assignee_id ? (members.data ?? []).find((m) => m.user_id === t.assignee_id)?.avatar_url : null}
                          seed={t.assignee_id || assigneeName || "unassigned"}
                          size={22}
                        />
                        {renderTaskLifecycleMenu(t, `list-${t.id}`)}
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
      {!isLoading && !hasError && primaryTab === "tasks" && view === "board" && (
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
                    <div
                      key={t.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedTask(t)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedTask(t);
                        }
                      }}
                      className="w-full text-left p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2 cursor-pointer hover:border-[var(--action-primary)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-xs leading-snug">{t.title}</div>
                        {renderTaskLifecycleMenu(t, `board-${t.id}`)}
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <StatusPill value={t.priority} />
                        {isTaskOverdue(t) && <StatusPill value="urgent" label="Quá hạn" />}
                        <span className="font-technical text-[10px] text-[var(--text-muted)]">{t.size ?? "—"}</span>
                      </div>
                    </div>
                  ))}
                  {colTasks.length === 0 && <p className="font-technical text-[11px] text-[var(--text-muted)] py-4 text-center m-0">Trống</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 4B — PROFESSIONAL RESEARCH TIMELINE */}
      {!isLoading && !hasError && primaryTab === "tasks" && view === "timeline" && (() => {
        const dayNames = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
        const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const todayMs = startOfDay(new Date()).getTime();
        let gridStart = startOfDay(tlAnchorDate);
        let colCount = 7;
        if (tlScale === "day") {
          gridStart = new Date(gridStart.getTime() - 86400000);
          colCount = 3;
        } else {
          const dow = (gridStart.getDay() + 6) % 7;
          gridStart = new Date(gridStart.getTime() - dow * 86400000);
          colCount = tlScale === "month" ? 14 : 7;
        }
        const tlDays = Array.from({ length: colCount }, (_, i) => {
          const d = new Date(gridStart.getTime() + i * 86400000);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          return {
            date: d,
            key,
            wd: dayNames[d.getDay()],
            num: String(d.getDate()).padStart(2, "0"),
            isToday: d.getTime() === todayMs,
          };
        });
        const gridEnd = tlDays[tlDays.length - 1].date;
        const rangeText = `${formatShortDayMonth(gridStart.toISOString())} – ${formatShortDayMonth(gridEnd.toISOString())}`;
        const toDayKey = (iso?: string | null) => {
          if (!iso) return null;
          const d = new Date(iso);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        };
        const shiftTl = (dir: -1 | 1) => {
          const step = tlScale === "day" ? 3 : tlScale === "week" ? 7 : 14;
          setTlAnchorDate((prev) => new Date(prev.getTime() + dir * step * 86400000));
        };
        const gridCols = `240px repeat(${colCount}, minmax(84px, 1fr))`;

        return (
          <div className="space-y-3 pt-1">
            {/* Compact Timeline Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <strong className="text-[14px] font-semibold text-[var(--text-primary)]">Tiến độ nghiên cứu</strong>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">{rangeText}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1">
                  <button type="button" onClick={() => shiftTl(-1)} className="ros-icon-btn ros-icon-btn--sm" aria-label="Khoảng trước" title="Khoảng trước">‹</button>
                  <button
                    type="button"
                    onClick={() => {
                      const n = new Date();
                      setTlAnchorDate(new Date(n.getFullYear(), n.getMonth(), n.getDate()));
                    }}
                    className="ros-btn-ghost !min-h-[28px] !py-0.5 !px-2.5 !text-xs"
                  >
                    Hôm nay
                  </button>
                  <button type="button" onClick={() => shiftTl(1)} className="ros-icon-btn ros-icon-btn--sm" aria-label="Khoảng sau" title="Khoảng sau">›</button>
                </div>
                <div className="m02-view-switch" role="group" aria-label="Đơn vị thời gian">
                  {(["day", "week", "month"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={tlScale === s} data-active={tlScale === s} onClick={() => setTlScale(s)}>
                      {s === "day" ? "Ngày" : s === "week" ? "Tuần" : "Tháng"}
                    </button>
                  ))}
                </div>
                <select value={tlGroup} onChange={(e) => setTlGroup(e.target.value as typeof tlGroup)} className="ros-input !w-auto !min-h-[28px] !py-0.5 !px-2 !text-xs" aria-label="Nhóm dòng thời gian">
                  <option value="all">Theo công việc</option>
                  <option value="member">Theo người phụ trách</option>
                </select>
              </div>
            </div>

            {/* Flat Two-Column Scrollable Timeline Grid */}
            <div className="m03-gtl-wrap relative">
              <div className="m03-gtl-table" style={{ minWidth: `${240 + colCount * 84}px` }}>
                {/* Header Row */}
                <div className="m03-gtl-row m03-gtl-head-row" style={{ gridTemplateColumns: gridCols }}>
                  <div className="m03-gtl-sticky-cell m03-gtl-head-label">
                    {tlGroup === "member" ? "Người phụ trách" : "Công việc & Cột mốc"}
                  </div>
                  {tlDays.map((d) => (
                    <div key={d.key} className="m03-gtl-day-head" data-today={d.isToday}>
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide">{d.wd}</span>
                      <span className="text-[13px] font-semibold tabular-nums">{d.num}</span>
                    </div>
                  ))}
                </div>

                {/* Milestones Row */}
                {(milestones.data ?? []).length > 0 && (
                  <div className="m03-gtl-row" style={{ gridTemplateColumns: gridCols }}>
                    <div className="m03-gtl-sticky-cell">
                      <span className="text-xs font-semibold text-[var(--review-text)]">Cột mốc nghiên cứu</span>
                    </div>
                    {tlDays.map((d) => {
                      const dayMilestones = (milestones.data ?? []).filter((m) => toDayKey(m.due_at) === d.key);
                      return (
                        <div key={`ms-${d.key}`} className="m03-gtl-cell" data-today={d.isToday}>
                          {d.isToday && <span className="m03-gtl-today-line" aria-hidden="true" />}
                          {dayMilestones.map((m) => (
                            <div key={m.id} className="m03-gtl-ms-chip" title={`${m.title} (${formatShortDayMonth(m.due_at)})`}>
                              <span className="m03-gtl-diamond" aria-hidden="true" />
                              <span className="truncate">{m.title}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Member Lanes Mode (Visitly-inspired: Avatar + Member Name -> Tasks on Date Axis) */}
                {tlGroup === "member" ? (
                  (() => {
                    const memberLanes = [
                      ...(members.data ?? []).map((m) => ({
                        id: m.user_id,
                        name: m.full_name,
                        items: filteredTasks.filter((t) => t.assignee_id === m.user_id),
                      })),
                      ...(filteredTasks.some((t) => !t.assignee_id)
                        ? [{ id: "unassigned", name: "Chưa phân công", items: filteredTasks.filter((t) => !t.assignee_id) }]
                        : []),
                    ];
                    if (memberLanes.length === 0) {
                      return <div className="p-6 text-center text-xs text-[var(--text-secondary)]">Chưa có thành viên trong đề tài.</div>;
                    }
                    return memberLanes.map((lane) => (
                      <div key={lane.id} className="m03-gtl-row" style={{ gridTemplateColumns: gridCols }}>
                        <div className="m03-gtl-sticky-cell">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--selected-bg)] text-[var(--selected-fg)] text-[11px] font-semibold shrink-0">
                              {lane.id === "unassigned" ? "—" : initials(lane.name)}
                            </span>
                            <span className="text-[13px] font-medium text-[var(--text-primary)] truncate" title={lane.name}>
                              {lane.name}
                            </span>
                          </div>
                        </div>

                        {tlDays.map((d) => {
                          const dayItems = lane.items.filter((t) => {
                            const startIso = (t as TaskItem & { start_at?: string | null }).start_at ?? null;
                            const sKey = toDayKey(startIso);
                            const dKey = toDayKey(t.due_at);
                            if (sKey && dKey) return d.key >= sKey && d.key <= dKey;
                            return dKey === d.key;
                          });
                          return (
                            <div
                              key={`${lane.id}-${d.key}`}
                              className={`m03-gtl-cell flex-col !items-stretch gap-1 ${dayItems.length >= 2 ? "bg-[var(--pastel-butter-bg)]/40" : ""}`}
                              data-today={d.isToday}
                              title={dayItems.length >= 2 ? `${dayItems.length} công việc trong ngày này` : undefined}
                            >
                              {d.isToday && <span className="m03-gtl-today-line" aria-hidden="true" />}
                              {dayItems.map((t) => {
                                const overdue = isTaskOverdue(t);
                                const hasSpan = Boolean((t as TaskItem & { start_at?: string | null }).start_at && t.due_at);
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setTlQuickTask(t)}
                                    data-selected={tlQuickTask?.id === t.id}
                                    className={hasSpan ? "m03-gtl-bar" : "m03-gtl-due-marker !w-full"}
                                    data-state={t.status === "done" ? "done" : overdue ? "overdue" : "normal"}
                                    title={`${t.title} · ${STATUS_LABELS[t.status] ?? t.status}`}
                                  >
                                    {!hasSpan && <span className="m03-gtl-due-dot" aria-hidden="true" />}
                                    <span className={hasSpan ? "truncate" : "m03-gtl-due-pill truncate max-w-full"}>
                                      {t.title}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    ));
                  })()
                ) : filteredTasks.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                    Chưa có nhiệm vụ phù hợp bộ lọc hiện tại.
                  </div>
                ) : (
                  filteredTasks.map((t) => {
                    const dueKey = toDayKey(t.due_at);
                    const startIso = (t as TaskItem & { start_at?: string | null }).start_at ?? null;
                    const startKey = toDayKey(startIso);
                    const startIdx = startKey ? tlDays.findIndex((d) => d.key === startKey) : -1;
                    const dueIdx = dueKey ? tlDays.findIndex((d) => d.key === dueKey) : -1;
                    const overdue = isTaskOverdue(t);
                    const subLabel = t.due_at
                      ? `Hạn nộp ${formatShortDayMonth(t.due_at)}`
                      : "Chưa đặt hạn";

                    return (
                      <div key={t.id} className="m03-gtl-row" style={{ gridTemplateColumns: gridCols }}>
                        <button
                          type="button"
                          onClick={() => setTlQuickTask(t)}
                          className="m03-gtl-sticky-cell m03-gtl-task-btn"
                          title={t.title}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="lin-status-icon shrink-0" data-status={t.status} aria-hidden="true" />
                            <span className={`text-[13px] font-medium truncate ${t.status === "done" ? "line-through text-[var(--text-secondary)]" : "text-[var(--text-primary)]"}`}>
                              {t.title}
                            </span>
                          </div>
                          <span className={`text-[11px] truncate pl-5 ${overdue ? "text-[var(--review-text)] font-medium" : "text-[var(--text-secondary)]"}`}>
                            {subLabel}
                          </span>
                        </button>

                        {tlDays.map((d, idx) => {
                          const hasDuration = startIdx >= 0 && dueIdx >= startIdx;
                          const inBar = hasDuration && idx >= startIdx && idx <= dueIdx;
                          const isDueCol = dueIdx === idx;
                          return (
                            <div key={`${t.id}-${d.key}`} className="m03-gtl-cell" data-today={d.isToday}>
                              {d.isToday && <span className="m03-gtl-today-line" aria-hidden="true" />}
                              {hasDuration ? (
                                inBar && (
                                  <button
                                    type="button"
                                    onClick={() => setTlQuickTask(t)}
                                    className="m03-gtl-bar"
                                    data-start={idx === startIdx}
                                    data-end={idx === dueIdx}
                                    title={`${t.title} (${formatShortDayMonth(startIso)} – ${formatShortDayMonth(t.due_at)})`}
                                  >
                                    {idx === startIdx ? (STATUS_LABELS[t.status] ?? t.status) : ""}
                                  </button>
                                )
                              ) : isDueCol ? (
                                <button
                                  type="button"
                                  onClick={() => setTlQuickTask(t)}
                                  className="m03-gtl-due-marker"
                                  data-state={t.status === "done" ? "done" : overdue ? "overdue" : "normal"}
                                  title={`${t.title} · Hạn nộp ${formatShortDayMonth(t.due_at)}`}
                                >
                                  <span className="m03-gtl-due-dot" aria-hidden="true" />
                                  <span className="m03-gtl-due-pill">{t.status === "done" ? "Hoàn thành" : overdue ? "Quá hạn" : "Hạn nộp"}</span>
                                </button>
                              ) : idx === 0 && !t.due_at ? (
                                <span className="text-[11px] text-[var(--text-secondary)] opacity-70 whitespace-nowrap">Chưa đặt hạn</span>
                              ) : idx === 0 && t.due_at && dueIdx === -1 ? (
                                <button
                                  type="button"
                                  onClick={() => setTlQuickTask(t)}
                                  className="text-[11px] text-[var(--text-secondary)] bg-transparent border-0 p-0 cursor-pointer hover:underline whitespace-nowrap"
                                  title={`Hạn nộp ngoài khung đang xem: ${new Date(t.due_at).toLocaleDateString("vi-VN")}`}
                                >
                                  → {formatShortDayMonth(t.due_at)}
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Visitly-inspired Contextual Quick Info Bar (non-blocking, opens full drawer on demand) */}
            {tlQuickTask && (
              <div
                role="region"
                aria-label="Thông tin nhanh công việc"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-4 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <StatusPill value={tlQuickTask.status} label={STATUS_LABELS[tlQuickTask.status] ?? tlQuickTask.status} />
                  <strong className="text-[13px] text-[var(--text-primary)] truncate">{tlQuickTask.title}</strong>
                  <span className="text-[var(--text-secondary)]">
                    Phụ trách: {tlQuickTask.assignee_id ? memberMap.get(tlQuickTask.assignee_id) ?? "—" : "Chưa giao"}
                  </span>
                  <span className="text-[var(--text-secondary)] tabular-nums">
                    Hạn nộp: {tlQuickTask.due_at ? formatShortDayMonth(tlQuickTask.due_at) : "Chưa đặt"}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const target = tlQuickTask;
                      setTlQuickTask(null);
                      setSelectedTask(target);
                    }}
                    className="ros-btn-primary !min-h-[28px] !py-1 !px-3 !text-xs"
                  >
                    Mở chi tiết →
                  </button>
                  <button
                    type="button"
                    onClick={() => setTlQuickTask(null)}
                    className="ros-icon-btn ros-icon-btn--sm"
                    aria-label="Đóng thông tin nhanh"
                    title="Đóng"
                  >
                    <MaterialIcon name="close" size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* Clean Legend */}
            <div className="flex flex-wrap items-center gap-5 text-[11.5px] text-[var(--text-secondary)] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="m03-gtl-due-dot" data-state="normal" aria-hidden="true" />
                <span>Hạn nộp</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="m03-gtl-diamond" aria-hidden="true" />
                <span>Cột mốc</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 h-2.5 rounded-sm bg-[var(--pastel-blue-bg)] border border-[var(--pastel-blue-fg)]/20" aria-hidden="true" />
                <span>Thời gian thực hiện</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-0.5 h-3.5 bg-[var(--action-primary)]" aria-hidden="true" />
                <span>Hôm nay</span>
              </span>
            </div>
          </div>
        );
      })()}

      {/* 2B — HIGH-DENSITY NOTION TABLE VIEW */}
      {!isLoading && !hasError && primaryTab === "tasks" && view === "table" && (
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
                {responsibility.canCoordinate && <th className="w-10"></th>}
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
                        <span className={`truncate ${t.status === "done" ? "line-through text-[var(--text-secondary)]" : ""}`}>{t.title}</span>
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <StatusPill value={t.status} label={STATUS_LABELS[t.status] ?? t.status} />
                    </td>
                    <td>
                      <StatusPill value={t.priority} label={PRIORITY_LABELS[t.priority] ?? t.priority} />
                    </td>
                    <td className="text-xs" onClick={(e) => responsibility.canCoordinate && e.stopPropagation()}>
                      {responsibility.canCoordinate ? (
                        <div className="inline-flex items-center gap-1.5">
                          <UserAvatar
                            name={assigneeName}
                            avatarUrl={t.assignee_id ? (members.data ?? []).find((m) => m.user_id === t.assignee_id)?.avatar_url : null}
                            seed={t.assignee_id || assigneeName || "unassigned"}
                            size={20}
                          />
                          <select
                            aria-label={`Phân công cho ${t.title}`}
                            value={t.assignee_id ?? ""}
                            onChange={(e) => updateStatusMut.mutate({ taskId: t.id, assignee_id: e.target.value || null })}
                            className="bg-transparent border-0 text-xs text-[var(--text-primary)] cursor-pointer py-0.5 pr-1 rounded focus-visible:outline-2 focus-visible:outline-[var(--action-primary)] focus-visible:outline-offset-2"
                          >
                            <option value="">Chưa giao</option>
                            {(members.data ?? [])
                              .filter((m) => m.role === "lead" || m.role === "member")
                              .map((m) => (
                                <option key={m.user_id} value={m.user_id}>
                                  {m.full_name}
                                </option>
                              ))}
                          </select>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <UserAvatar
                            name={assigneeName}
                            avatarUrl={t.assignee_id ? (members.data ?? []).find((m) => m.user_id === t.assignee_id)?.avatar_url : null}
                            seed={t.assignee_id || assigneeName || "unassigned"}
                            size={20}
                          />
                          <span className="text-[var(--text-primary)]">{assigneeName}</span>
                        </span>
                      )}
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">
                      {t.milestone_id ? milestoneMap.get(t.milestone_id) ?? "—" : "—"}
                    </td>
                    <td className="text-xs tabular-nums whitespace-nowrap">
                      {t.due_at ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>{formatDueDateTime(t.due_at)}</span>
                          {overdue && <StatusPill value="urgent" label="Quá hạn" />}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="text-xs text-[var(--text-secondary)] tabular-nums">{t.size ?? "—"}</td>
                    {responsibility.canCoordinate && (
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        {renderTaskLifecycleMenu(t, `table-${t.id}`)}
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredTasks.length === 0 && (
                <tr>
                  <td colSpan={responsibility.canCoordinate ? 8 : 7} className="py-8 text-center text-xs text-[var(--text-secondary)]">
                    Chưa có nhiệm vụ phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* 3A — TASK WORKSPACE DRAWER (Adapted to Responsibility) */}
      <SlideDrawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        eyebrow={responsibility.canSupervise && !responsibility.hasResearchWork ? "Rà soát nhiệm vụ" : "Chi tiết công việc"}
        title={selectedTask?.title ?? ""}
        description={
          responsibility.canSupervise && !responsibility.hasResearchWork
            ? "Thông tin ngữ cảnh nhiệm vụ và tài nguyên đã chia sẻ với GVHD."
            : "Cập nhật trạng thái, các bước thực hiện và tài nguyên liên quan."
        }
      >
        {selectedTask && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap gap-2 items-center">
                  <StatusPill value={selectedTask.status} label={STATUS_LABELS[selectedTask.status] ?? selectedTask.status} />
                  <StatusPill value={selectedTask.priority} label={PRIORITY_LABELS[selectedTask.priority] ?? selectedTask.priority} />
                  {selectedTask.size && <StatusPill value="neutral" label={selectedTask.size} />}
                  {selectedTask.is_archived && <StatusPill value="neutral" label="Đã lưu trữ" />}
                  {selectedTask.deleted_at && <StatusPill value="urgent" label="Đã xóa mềm" />}
                  {isTaskOverdue(selectedTask) && <StatusPill value="urgent" label="Quá hạn" />}
                </div>
                {renderTaskLifecycleMenu(selectedTask, `detail-${selectedTask.id}`)}
              </div>

              {editingTask && responsibility.canCoordinate ? (
                <form
                  className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editTitle.trim()) return;
                    updateStatusMut.mutate({
                      taskId: selectedTask.id,
                      title: editTitle.trim(),
                      description: editDesc.trim() || null,
                      assignee_id: editAssigneeId || null,
                      reviewer_id: editReviewerId || null,
                      due_at: editDueAt ? new Date(editDueAt).toISOString() : null,
                      priority: editPriority,
                      milestone_id: editMilestoneId || null,
                    });
                  }}
                >
                  <label className="block space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Tên nhiệm vụ</span>
                    <input
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="ros-input !py-1.5 !text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[var(--text-secondary)]">Nội dung yêu cầu</span>
                    <textarea
                      rows={3}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="ros-input !text-xs resize-y"
                    />
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--text-secondary)]">Người thực hiện</span>
                      <select
                        value={editAssigneeId}
                        onChange={(e) => setEditAssigneeId(e.target.value)}
                        className="ros-input !py-1 !text-xs"
                      >
                        <option value="">Chưa giao</option>
                        {(members.data ?? [])
                          .filter((m) => m.role === "lead" || m.role === "member")
                          .map((m) => (
                            <option key={m.user_id} value={m.user_id}>
                              {m.full_name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--text-secondary)]">Người kiểm tra</span>
                      <select
                        value={editReviewerId}
                        onChange={(e) => setEditReviewerId(e.target.value)}
                        className="ros-input !py-1 !text-xs"
                      >
                        <option value="">Chưa chọn</option>
                        {(members.data ?? [])
                          .filter((m) => m.role === "lead" || m.role === "member" || m.role === "supervisor")
                          .map((m) => (
                            <option key={m.user_id} value={m.user_id}>
                              {m.full_name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--text-secondary)]">Hạn nộp</span>
                      <input
                        type="datetime-local"
                        value={editDueAt}
                        onChange={(e) => setEditDueAt(e.target.value)}
                        className="ros-input !py-1 !text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--text-secondary)]">Ưu tiên</span>
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as TaskItem["priority"])}
                        className="ros-input !py-1 !text-xs"
                      >
                        <option value="low">Thấp</option>
                        <option value="medium">Trung bình</option>
                        <option value="high">Cao</option>
                        <option value="urgent">Khẩn cấp</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-[var(--text-secondary)]">Cột mốc</span>
                      <select
                        value={editMilestoneId}
                        onChange={(e) => setEditMilestoneId(e.target.value)}
                        className="ros-input !py-1 !text-xs"
                      >
                        <option value="">Không gắn cột mốc</option>
                        {(milestones.data ?? []).map((ms) => (
                          <option key={ms.id} value={ms.id}>
                            {ms.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      className="ros-btn-ghost !min-h-[28px] !py-1 !px-2.5 !text-xs"
                      onClick={() => setEditingTask(false)}
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={updateStatusMut.isPending}
                      className="ros-btn-primary !min-h-[28px] !py-1 !px-3 !text-xs"
                    >
                      {updateStatusMut.isPending ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-[var(--text-secondary)] m-0 leading-relaxed">
                  {selectedTask.description || "Chưa có mô tả chi tiết cho nhiệm vụ này."}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border border-[var(--border-subtle)]">
              <div>
                <span className="text-[var(--text-secondary)] block">Phụ trách</span>
                {responsibility.canCoordinate ? (
                  <select
                    aria-label="Phân công người phụ trách"
                    value={selectedTask.assignee_id ?? ""}
                    onChange={(e) => updateStatusMut.mutate({ taskId: selectedTask.id, assignee_id: e.target.value || null })}
                    className="ros-input !py-1 !text-xs mt-1"
                  >
                    <option value="">Chưa giao</option>
                    {(members.data ?? [])
                      .filter((m) => m.role === "lead" || m.role === "member")
                      .map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.full_name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <strong>{selectedTask.assignee_id ? memberMap.get(selectedTask.assignee_id) ?? "—" : "Chưa giao"}</strong>
                )}
              </div>
              <div>
                <span className="text-[var(--text-secondary)] block">Người kiểm tra</span>
                {responsibility.canCoordinate ? (
                  <select
                    aria-label="Phân công người kiểm tra"
                    value={selectedTask.reviewer_id ?? ""}
                    onChange={(e) => updateStatusMut.mutate({ taskId: selectedTask.id, reviewer_id: e.target.value || null })}
                    className="ros-input !py-1 !text-xs mt-1"
                  >
                    <option value="">Chưa chọn</option>
                    {(members.data ?? [])
                      .filter((m) => m.role === "lead" || m.role === "member" || m.role === "supervisor")
                      .map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.full_name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <strong>{selectedTask.reviewer_id ? memberMap.get(selectedTask.reviewer_id) ?? "—" : "Chưa chọn"}</strong>
                )}
              </div>
              <div><span className="text-[var(--text-secondary)] block">Hạn nộp</span><strong>{formatDueDateTime(selectedTask.due_at)}</strong></div>
              <div><span className="text-[var(--text-secondary)] block">Cột mốc</span><strong>{selectedTask.milestone_id ? milestoneMap.get(selectedTask.milestone_id) ?? "—" : "—"}</strong></div>
              <div>
                <span className="text-[var(--text-secondary)] block">Trạng thái</span>
                {responsibility.hasResearchWork || (me.data?.id && selectedTask.reviewer_id === me.data.id) ? (
                  <select
                    aria-label="Cập nhật trạng thái"
                    value={selectedTask.status}
                    onChange={(e) => updateStatusMut.mutate({ taskId: selectedTask.id, status: e.target.value as TaskItem["status"] })}
                    className="ros-input !py-1 !text-xs mt-1"
                  >
                    {BOARD_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    <option value="blocked">Blocked</option>
                  </select>
                ) : (
                  <div className="mt-1"><StatusPill value={selectedTask.status} /></div>
                )}
              </div>
            </div>

            {responsibility.hasResearchWork ? (
              <>
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <strong className="block">Các bước thực hiện</strong>
                  <div className="space-y-1.5">
                    {(checklists.data ?? []).map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={item.is_done}
                            onChange={(e) => toggleChecklistMut.mutate({ itemId: item.id, is_done: e.target.checked })}
                          />
                          <span className={item.is_done ? "line-through text-[var(--text-muted)] truncate" : "truncate"}>{item.label}</span>
                        </label>
                        <button
                          type="button"
                          aria-label={`Xóa bước ${item.label}`}
                          disabled={deleteChecklistMut.isPending}
                          onClick={() => deleteChecklistMut.mutate({ taskId: selectedTask.id, itemId: item.id })}
                          className="ros-btn-ghost !p-1 !min-h-0 text-[var(--text-muted)] hover:text-[var(--status-danger)] shrink-0"
                        >
                          <MaterialIcon name="close" size={13} />
                        </button>
                      </div>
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

                  <div className="space-y-4">
                    {/* Tài nguyên đầu vào */}
                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-xs text-[var(--text-primary)]">Tài nguyên đầu vào</strong>
                        <button
                          type="button"
                          onClick={() => {
                            setAttachMode(attachMode === "input" ? null : "input");
                            setAttachPickIds([]);
                          }}
                          className="text-[11.5px] font-medium text-[var(--action-primary)] bg-transparent border-0 cursor-pointer p-0 hover:underline"
                        >
                          + Gắn tài nguyên
                        </button>
                      </div>
                      {(selectedTask.input_resources ?? []).length === 0 ? (
                        <p className="text-[11.5px] text-[var(--text-secondary)] m-0">Chưa có tài nguyên đầu vào.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {(selectedTask.input_resources ?? []).map((item) => (
                            <div key={item.link_id} className="flex items-center justify-between gap-2 p-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)]">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTask(null);
                                  navigate(`/workspace?project=${encodeURIComponent(projectId)}&room=files&resource=${encodeURIComponent(item.resource_id)}`);
                                }}
                                className="min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer flex items-center gap-2 text-xs text-[var(--text-primary)] hover:text-[var(--action-primary)]"
                              >
                                <MaterialIcon name="folder" size={14} />
                                <span className="truncate">{item.title}</span>
                              </button>
                              <button
                                type="button"
                                className="ros-icon-btn ros-icon-btn--sm"
                                title="Gỡ liên kết (không xóa tệp gốc)"
                                aria-label={`Gỡ ${item.title}`}
                                onClick={async () => {
                                  try {
                                    const updated = await researchApi.detachTaskResource(projectId, selectedTask.id, item.link_id);
                                    setSelectedTask(updated);
                                    queryClient.invalidateQueries({ queryKey: ["tasks"] });
                                    toast.info("Đã gỡ liên kết khỏi công việc (tệp gốc vẫn được giữ).");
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
                    </div>

                    {/* Kết quả thực hiện */}
                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-xs text-[var(--text-primary)]">Kết quả thực hiện</strong>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setAttachMode(attachMode === "deliverable" ? null : "deliverable");
                              setAttachPickIds([]);
                            }}
                            className="text-[11.5px] font-medium text-[var(--action-primary)] bg-transparent border-0 cursor-pointer p-0 hover:underline"
                          >
                            + Lưu nháp / Nộp kết quả
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const deliverables = selectedTask.deliverable_resources ?? [];
                                const latestDeliv = deliverables[deliverables.length - 1];
                                const rev = await researchApi.createReview(projectId, {
                                  title: `Phản biện: ${selectedTask.title}`,
                                  resource_id: latestDeliv?.resource_id ?? null,
                                  task_id: selectedTask.id,
                                  request_kind: "review",
                                  scope_note: selectedTask.description || "Kiểm tra kết quả thực hiện của nhiệm vụ.",
                                });
                                queryClient.invalidateQueries({ queryKey: ["reviews", projectId] });
                                toast.success("Đã chuyển kết quả sang luồng phản biện.");
                                setSelectedTask(null);
                                navigate(`/workspace?project=${encodeURIComponent(projectId)}&room=guidance&review=${encodeURIComponent(rev.id)}`);
                              } catch (e) {
                                toast.error((e as Error).message);
                              }
                            }}
                            className="text-[11.5px] font-medium text-[var(--text-secondary)] bg-transparent border-0 cursor-pointer p-0 hover:text-[var(--action-primary)] hover:underline"
                          >
                            Gửi phản biện →
                          </button>
                        </div>
                      </div>
                      {(selectedTask.deliverable_resources ?? []).length === 0 ? (
                        <p className="text-[11.5px] text-[var(--text-secondary)] m-0">
                          Chưa có kết quả nào. Tải tệp hoặc gắn kết quả để lưu nháp hoặc nộp duyệt.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {(selectedTask.deliverable_resources ?? []).map((item) => (
                            <div key={item.link_id} className="flex items-center justify-between gap-2 p-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)]">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTask(null);
                                  navigate(`/workspace?project=${encodeURIComponent(projectId)}&room=files&resource=${encodeURIComponent(item.resource_id)}`);
                                }}
                                className="min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer flex items-center gap-2 text-xs text-[var(--text-primary)] hover:text-[var(--action-primary)]"
                              >
                                <MaterialIcon name="workspace" size={14} />
                                <span className="truncate">{item.title}</span>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <StatusPill
                                  value={item.submission_state === "submitted" ? "in_review" : "neutral"}
                                  label={item.submission_state === "submitted" ? "Đã nộp" : "Bản nháp"}
                                />
                                <button
                                  type="button"
                                  className="ros-icon-btn ros-icon-btn--sm"
                                  title="Gỡ liên kết"
                                  aria-label={`Gỡ ${item.title}`}
                                  onClick={async () => {
                                    try {
                                      const updated = await researchApi.detachTaskResource(projectId, selectedTask.id, item.link_id);
                                      setSelectedTask(updated);
                                      queryClient.invalidateQueries({ queryKey: ["tasks"] });
                                    } catch (e) {
                                      toast.error((e as Error).message);
                                    }
                                  }}
                                >
                                  <MaterialIcon name="close" size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {attachMode && (
                      <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
                        <ResourcePicker
                          projectId={projectId}
                          selectedIds={attachPickIds}
                          onChange={setAttachPickIds}
                          relationLabel={attachMode === "deliverable" ? "Chọn hoặc đăng ký kết quả" : "Chọn hoặc đăng ký tài nguyên đầu vào"}
                          defaultKind={attachMode === "deliverable" ? "result" : "resource"}
                          defaultShareScope="restricted"
                        />
                        {attachMode === "deliverable" && (
                          <div className="flex items-center gap-3 text-xs pt-1">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                checked={deliverableState === "draft"}
                                onChange={() => setDeliverableState("draft")}
                              />
                              <span>Lưu nháp</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                checked={deliverableState === "submitted"}
                                onChange={() => setDeliverableState("submitted")}
                              />
                              <span>Nộp kết quả (chia sẻ cho người duyệt)</span>
                            </label>
                          </div>
                        )}
                        <div className="flex justify-end gap-2">
                          <button type="button" className="ros-btn-ghost !min-h-[30px] !py-1 !px-3 !text-xs" onClick={() => setAttachMode(null)}>
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={attachPickIds.length === 0}
                            className="ros-btn-primary !min-h-[30px] !py-1 !px-3 !text-xs"
                            onClick={async () => {
                              try {
                                let latest = selectedTask;
                                for (const rid of attachPickIds) {
                                  latest = await researchApi.attachTaskResource(projectId, selectedTask.id, {
                                    resource_id: rid,
                                    relation: attachMode,
                                    submission_state: attachMode === "deliverable" ? deliverableState : "draft",
                                  });
                                }
                                setSelectedTask(latest);
                                setAttachMode(null);
                                setAttachPickIds([]);
                                queryClient.invalidateQueries({ queryKey: ["tasks"] });
                                toast.success(
                                  attachMode === "deliverable" && deliverableState === "submitted"
                                    ? "Đã nộp kết quả cho công việc."
                                    : "Đã gắn tài nguyên vào công việc."
                                );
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
              </>
            ) : (
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="p-3 rounded-lg bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-1.5">
                  <strong className="block text-[var(--text-primary)]">Ngữ cảnh hướng dẫn chuyên môn</strong>
                  <p className="text-[var(--text-secondary)] m-0 leading-relaxed">
                    Nhiệm vụ này chưa gắn trực tiếp mã yêu cầu hướng dẫn riêng. Để xem câu hỏi khoa học, phương án cân nhắc và gửi ý kiến hướng dẫn, hãy mở mục Hướng dẫn &amp; phản biện của đề tài.
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] m-0">
                    Lưu ý: Gửi ý kiến hướng dẫn không tự động đánh dấu hoàn thành nhiệm vụ của sinh viên.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <strong className="block">Tài nguyên đã chia sẻ với GVHD</strong>
                  <p className="text-[var(--text-secondary)] m-0">
                    {(resources.data ?? []).filter((r) => r.share_scope === "shared_with_supervisor").length} tài nguyên được chia sẻ · {(library.data ?? []).length} tài liệu đề tài.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-3">
                  <button
                    type="button"
                    className="ros-btn-primary !text-xs"
                    onClick={() => {
                      setSelectedTask(null);
                      navigate(`/workspace?project=${encodeURIComponent(projectId)}&room=guidance`);
                    }}
                  >
                    Mở Hướng dẫn &amp; phản biện
                  </button>
                  <button
                    type="button"
                    className="ros-btn-ghost !text-xs"
                    onClick={() => navigate(projectId ? `/library?project=${encodeURIComponent(projectId)}` : "/library")}
                  >
                    Thư viện đề tài
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </SlideDrawer>

      {/* Create / Assign Task Centered Modal (640-720px) */}
      {drawer === "task" && (
        <div className="pm-modal-backdrop" onClick={() => setDrawer(null)}>
          <div
            className="pm-modal !max-w-[700px] max-h-[90dvh] overflow-y-auto"
            role="dialog"
            aria-label={responsibility.canCoordinate ? "Giao công việc" : "Tạo công việc mới"}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pm-modal-head">
              <div>
                <h2>{responsibility.canCoordinate ? "Giao công việc" : "Tạo công việc mới"}</h2>
                {activeProject && (
                  <p className="text-xs text-[var(--text-secondary)] m-0 mt-0.5">Đề tài: {activeProject.title}</p>
                )}
              </div>
              <button type="button" onClick={() => setDrawer(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={onCreateTask} className="space-y-4">
              <label className="block space-y-1.5 text-xs font-semibold">
                <span>Tên công việc</span>
                <input required placeholder="Nhập tên nhiệm vụ..." value={title} onChange={(e) => setTitle(e.target.value)} className="ros-input" />
              </label>

              <label className="block space-y-1.5 text-xs font-semibold">
                <span>Nội dung và yêu cầu</span>
                <textarea
                  rows={3}
                  placeholder="Mô tả yêu cầu, kết quả cần đạt..."
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="ros-input resize-y"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {responsibility.canCoordinate ? (
                  <label className="block space-y-1.5 text-xs font-semibold">
                    <span>Người phụ trách (người làm)</span>
                    <select value={taskAssigneeId} onChange={(e) => setTaskAssigneeId(e.target.value)} className="ros-input">
                      <option value="">Chưa giao</option>
                      {(members.data ?? [])
                        .filter((m) => m.role === "lead" || m.role === "member")
                        .map((m) => (
                          <option key={m.user_id} value={m.user_id}>
                            {m.full_name}
                            {m.user_id === me.data?.id ? " (Tôi)" : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                ) : (
                  <div className="block space-y-1.5 text-xs font-semibold">
                    <span>Người phụ trách (người làm)</span>
                    <div className="ros-input flex items-center text-[var(--text-secondary)]">
                      {me.data?.full_name ?? "Bản thân"}
                    </div>
                  </div>
                )}
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>Người kiểm tra</span>
                  <select value={taskReviewerId} onChange={(e) => setTaskReviewerId(e.target.value)} className="ros-input">
                    <option value="">Chưa chọn</option>
                    {(members.data ?? [])
                      .filter((m) => m.role === "lead" || m.role === "member" || m.role === "supervisor")
                      .map((m) => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.full_name}
                          {m.user_id === me.data?.id ? " (Tôi)" : ""}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block space-y-1.5 text-xs font-semibold">
                  <span>Hạn nộp (ngày &amp; giờ)</span>
                  <input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="ros-input font-technical" />
                </label>
              </div>

              {projectId && (
                <ResourcePicker
                  projectId={projectId}
                  selectedIds={inputResourceIds}
                  onChange={setInputResourceIds}
                  relationLabel="Tài nguyên đầu vào"
                  defaultKind="resource"
                  defaultShareScope="restricted"
                />
              )}

              <div className="border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  aria-expanded={advancedOpen}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-transparent border-0 p-0 cursor-pointer"
                >
                  <span aria-hidden="true">{advancedOpen ? "▾" : "▸"}</span>
                  <span>Thiết lập bổ sung (ưu tiên, cột mốc, quy mô, các bước thực hiện)</span>
                </button>

                {advancedOpen && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="block space-y-1.5 text-xs font-semibold">
                        <span>Mức độ ưu tiên</span>
                        <select value={priority} onChange={(e) => setPriority(e.target.value as TaskItem["priority"])} className="ros-input">
                          <option value="low">Thấp</option>
                          <option value="medium">Trung bình</option>
                          <option value="high">Cao</option>
                          <option value="urgent">Khẩn cấp</option>
                        </select>
                      </label>
                      <label className="block space-y-1.5 text-xs font-semibold">
                        <span>Cột mốc</span>
                        <select value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} className="ros-input">
                          <option value="">— Không gắn cột mốc —</option>
                          {milestones.data?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                        </select>
                      </label>
                      <label className="block space-y-1.5 text-xs font-semibold">
                        <span>Quy mô</span>
                        <select value={size} onChange={(e) => setSize(e.target.value as NonNullable<TaskItem["size"]>)} className="ros-input font-technical">
                          <option value="XS">XS</option>
                          <option value="S">S</option>
                          <option value="M">M</option>
                          <option value="L">L</option>
                          <option value="XL">XL</option>
                        </select>
                      </label>
                    </div>

                    <div className="space-y-2">
                      <span className="block text-xs font-semibold">Các bước thực hiện</span>
                      {taskSteps.length > 0 && (
                        <ul className="space-y-1 m-0 pl-4 text-xs text-[var(--text-primary)]">
                          {taskSteps.map((s, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2">
                              <span>{s}</span>
                              <button
                                type="button"
                                className="text-[11px] text-[var(--text-secondary)] bg-transparent border-0 cursor-pointer"
                                onClick={() => setTaskSteps((prev) => prev.filter((_, i) => i !== idx))}
                              >
                                Xóa
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="flex gap-2">
                        <input
                          value={taskStepDraft}
                          onChange={(e) => setTaskStepDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && taskStepDraft.trim()) {
                              e.preventDefault();
                              setTaskSteps((prev) => [...prev, taskStepDraft.trim()]);
                              setTaskStepDraft("");
                            }
                          }}
                          placeholder="Thêm bước thực hiện..."
                          className="ros-input flex-1 !py-1.5 !text-xs"
                        />
                        <button
                          type="button"
                          className="ros-btn-ghost !py-1 !px-2.5 !text-xs"
                          onClick={() => {
                            if (!taskStepDraft.trim()) return;
                            setTaskSteps((prev) => [...prev, taskStepDraft.trim()]);
                            setTaskStepDraft("");
                          }}
                        >
                          + Thêm
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="pm-modal-foot pt-2 border-t border-[var(--border-subtle)]">
                <button type="button" className="pm-btn-cancel" onClick={() => setDrawer(null)}>
                  Hủy
                </button>
                <button type="submit" disabled={createTaskMut.isPending} className="ros-btn-primary">
                  {createTaskMut.isPending ? "Đang lưu..." : responsibility.canCoordinate ? "Giao việc" : "Tạo công việc"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
