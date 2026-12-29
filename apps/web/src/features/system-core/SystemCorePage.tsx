import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { deriveResponsibilityProfile, projectRoleLabel } from "../../shared/lib/responsibilities";
import { buildEntityUrl } from "../../shared/lib/deepLinks";
import { useToast } from "../../shared/ui/ToastProvider";
import { CopyChip, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type WorkspaceFilter = "all" | "standalone" | string;
type ActiveDrawer = "manage" | "project" | "workspace" | "member" | "personal_tools" | null;
type WorkLens = "my" | "all" | "coordinate" | "supervise";
type TimeHorizon = "day" | "week" | "month";

interface InspectorItem {
  kind: string;
  title: string;
  subtitle: string;
  detail: string;
  to: string;
  actionLabel: string;
}

export function SystemCorePage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [wsFilter, setWsFilter] = useState<WorkspaceFilter>("all");
  const [projectScope, setProjectScope] = useState<string>("all");
  const [personalNote, setPersonalNote] = useState<string>(() => {
    try {
      return localStorage.getItem("ros-myspace-notebook-v1") ?? "";
    } catch {
      return "";
    }
  });
  const [pomodoroSec, setPomodoroSec] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroMode, setPomodoroMode] = useState<"focus" | "break">("focus");
  useEffect(() => {
    if (!pomodoroRunning) return;
    const id = window.setInterval(() => {
      setPomodoroSec((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          toast.info(pomodoroMode === "focus" ? "Hết phiên tập trung 25 phút. Hãy nghỉ ngắn 5 phút." : "Hết giờ nghỉ, sẵn sàng cho phiên mới.");
          return pomodoroMode === "focus" ? 5 * 60 : 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomodoroRunning, pomodoroMode, toast]);
  const personalLib = useQuery({
    queryKey: ["library", "personal"],
    queryFn: () => researchApi.listPersonalLibrary(),
    retry: false,
  });
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [workLens, setWorkLens] = useState<WorkLens>("my");
  const [horizon, setHorizon] = useState<TimeHorizon>("week");
  const [viewMode, setViewMode] = useState<"graph" | "list">("graph");
  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [calOpen, setCalOpen] = useState(false);
  const [calMonth, setCalMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [inspected, setInspected] = useState<InspectorItem | null>(null);

  const [wsName, setWsName] = useState("");
  const [wsSlug, setWsSlug] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<ProjectMember["role"]>("member");

  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("ros-pinned-projects");
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  function togglePinProject(id: string) {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem("ros-pinned-projects", JSON.stringify(next));
      return next;
    });
  }

  const profile = useQuery({ queryKey: ["folio-profile"], queryFn: researchApi.getMe, retry: false });
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: researchApi.listWorkspaces, retry: false });
  const projects = useQuery({
    queryKey: ["projects", wsFilter],
    queryFn: () =>
      wsFilter === "all"
        ? researchApi.listProjects()
        : wsFilter === "standalone"
        ? researchApi.listProjects({ standalone: true })
        : researchApi.listProjects({ workspace_id: wsFilter }),
    retry: false,
  });
  const allProjects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });
  const projectList = allProjects.data ?? [];
  const pinnedProjects = projectList.filter((p) => pinnedIds.includes(p.id));
  const scopedProject = projectScope === "all" ? null : projectList.find((p) => p.id === projectScope) ?? null;
  const activeFocusProject = scopedProject ?? selectedProject ?? pinnedProjects[0] ?? projectList[0] ?? null;
  const activeId = activeFocusProject?.id ?? "";
  const pq = activeId ? `?project=${encodeURIComponent(activeId)}` : "";

  const taskQueries = useQueries({
    queries: projectList.map((p) => ({
      queryKey: ["tasks", p.id],
      queryFn: () => researchApi.listTasks(p.id),
      enabled: Boolean(profile.data),
      retry: false,
    })),
  });
  const milestoneQueries = useQueries({
    queries: projectList.map((p) => ({
      queryKey: ["milestones", p.id],
      queryFn: () => researchApi.listMilestones(p.id),
      retry: false,
    })),
  });

  const focusMembers = useQuery({
    queryKey: ["project-members", activeId],
    queryFn: () => researchApi.listProjectMembers(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });
  const focusResources = useQuery({
    queryKey: ["resources", activeId],
    queryFn: () => researchApi.listResources(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });
  const focusLibrary = useQuery({
    queryKey: ["library", activeId],
    queryFn: () => researchApi.listLibrary(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });
  const focusIssues = useQuery({
    queryKey: ["issues", activeId],
    queryFn: () => researchApi.listIssues(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });

  const createWorkspaceMut = useMutation({
    mutationFn: researchApi.createWorkspace,
    onSuccess: () => {
      setWsName("");
      setWsSlug("");
      setWsDesc("");
      setDrawer("manage");
      toast.success("Đã khởi tạo nhóm nghiên cứu mới.");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createProjectMut = useMutation({
    mutationFn: researchApi.createProject,
    onSuccess: (created) => {
      setProjTitle("");
      setProjSlug("");
      setProjDesc("");
      setSelectedProject(created);
      setDrawer("manage");
      toast.success("Đã khởi tạo đề tài nghiên cứu.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const upsertMemberMut = useMutation({
    mutationFn: ({ projectId, email, role }: { projectId: string; email: string; role: ProjectMember["role"] }) =>
      researchApi.upsertProjectMember(projectId, { email, role }),
    onSuccess: () => {
      setMemberEmail("");
      setDrawer("manage");
      toast.success("Đã cập nhật phân quyền thành viên.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ projectId, userId }: { projectId: string; userId: string }) =>
      researchApi.removeProjectMember(projectId, userId),
    onSuccess: () => {
      toast.success("Đã thu hồi quyền thành viên khỏi đề tài.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function onCreateWorkspace(e: FormEvent) {
    e.preventDefault();
    createWorkspaceMut.mutate({
      name: wsName.trim(),
      slug: wsSlug.trim().toLowerCase(),
      description: wsDesc.trim() || undefined,
    });
  }

  function onCreateProject(e: FormEvent) {
    e.preventDefault();
    createProjectMut.mutate({
      workspace_id: wsFilter !== "all" && wsFilter !== "standalone" ? wsFilter : null,
      title: projTitle.trim(),
      slug: projSlug.trim().toLowerCase(),
      description: projDesc.trim() || undefined,
    });
  }

  function onAddMember(e: FormEvent) {
    e.preventDefault();
    if (!activeFocusProject) return;
    upsertMemberMut.mutate({ projectId: activeFocusProject.id, email: memberEmail.trim(), role: memberRole });
  }

  const stepDays = horizon === "day" ? 1 : horizon === "week" ? 7 : 30;
  const rangeStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  const rangeEnd = new Date(rangeStart.getTime() + (stepDays - 1) * 86400000);
  const rangeStartMs = rangeStart.getTime();
  const rangeEndMs = rangeEnd.getTime() + 86400000 - 1;

  const activeIdx = projectList.findIndex((p) => p.id === activeId);
  const responsibility = deriveResponsibilityProfile(
    scopedProject ? [scopedProject.my_role] : projectList.map((p) => p.my_role),
    (workspaces.data ?? []).map((w) => w.my_role)
  );
  const effectiveLens: WorkLens =
    workLens === "coordinate" && !responsibility.canCoordinate
      ? responsibility.hasResearchWork
        ? "my"
        : "all"
      : workLens === "supervise" && !responsibility.canSupervise
        ? "all"
        : workLens === "my" && !responsibility.hasResearchWork
          ? responsibility.canSupervise
            ? "supervise"
            : "all"
          : workLens;

  const projectTasks =
    projectScope === "all"
      ? projectList.flatMap((_, idx) => taskQueries[idx]?.data ?? [])
      : activeIdx >= 0
        ? taskQueries[activeIdx]?.data ?? []
        : [];
  const projectMilestones = activeIdx >= 0 ? milestoneQueries[activeIdx]?.data ?? [] : [];

  const scopedTasks = projectTasks.filter((t) => {
    if (effectiveLens === "my" && profile.data) {
      return t.assignee_id === profile.data.id || t.assignee_id === null;
    }
    if (effectiveLens === "coordinate") {
      const overdue = Boolean(t.due_at && new Date(t.due_at).getTime() < Date.now() && t.status !== "done" && t.status !== "cancelled");
      return !t.assignee_id || t.status === "blocked" || t.status === "in_review" || overdue;
    }
    if (effectiveLens === "supervise") {
      const overdue = Boolean(t.due_at && new Date(t.due_at).getTime() < Date.now() && t.status !== "done" && t.status !== "cancelled");
      return t.status === "in_review" || overdue;
    }
    return true;
  });
  const openTasks = scopedTasks.filter((t) => t.status !== "done" && t.status !== "cancelled");

  const timelineNodes = openTasks
    .filter((t) => !t.due_at || new Date(t.due_at).getTime() <= rangeEndMs)
    .sort((a, b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity))
    .slice(0, 8);

  const allResources = focusResources.data ?? [];
  const visibleResources =
    effectiveLens === "supervise" || (!responsibility.hasResearchWork && responsibility.canSupervise)
      ? allResources.filter((r) => r.share_scope === "shared_with_supervisor")
      : allResources;
  const papers = focusLibrary.data ?? [];
  const allIssues = focusIssues.data ?? [];
  const feedbackIssues =
    effectiveLens === "supervise" || (!responsibility.hasResearchWork && responsibility.canSupervise)
      ? allIssues.filter((i) => i.status === "waiting_supervisor" || i.status === "discussing")
      : allIssues;

  const roleName = projectRoleLabel;
  const shortDay = (date: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(new Date(date));
  const pad2 = (n: number) => String(n).padStart(2, "0");

  const rangeLabel =
    horizon === "day"
      ? `${pad2(rangeStart.getDate())} tháng ${rangeStart.getMonth() + 1}, ${rangeStart.getFullYear()}`
      : rangeStart.getMonth() === rangeEnd.getMonth() && rangeStart.getFullYear() === rangeEnd.getFullYear()
        ? `${pad2(rangeStart.getDate())}–${pad2(rangeEnd.getDate())} tháng ${rangeEnd.getMonth() + 1}, ${rangeEnd.getFullYear()}`
        : `${pad2(rangeStart.getDate())}/${pad2(rangeStart.getMonth() + 1)} – ${pad2(rangeEnd.getDate())}/${pad2(rangeEnd.getMonth() + 1)}/${rangeEnd.getFullYear()}`;

  function shiftRange(dir: -1 | 1) {
    const next = new Date(rangeStart.getTime() + dir * stepDays * 86400000);
    setAnchorDate(next);
    setCalMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  // Mini Calendar grid cells (Monday-first)
  const calYear = calMonth.getFullYear();
  const calMon = calMonth.getMonth();
  const firstWeekday = (new Date(calYear, calMon, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(calYear, calMon + 1, 0).getDate();
  const calCells: Array<Date | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(calYear, calMon, i + 1)),
  ];

  const activeTask = timelineNodes.find((t) => t.id === focusedTaskId) ?? timelineNodes[0] ?? null;

  // Level-1 context branches (real project resources, DOI papers, GVHD feedback)
  const level1Branches = [
    ...visibleResources.slice(0, 2).map((r) => ({
      id: `res-${r.id}`,
      stream: "data" as const,
      lineVar: "var(--data-line)",
      glyph: "workspace" as const,
      title: r.title,
      subtitle: `${r.resource_type} · ${r.share_scope}`,
      to: buildEntityUrl({ entityType: "resource", entityId: r.id, projectId: activeId }),
      actionLabel: "Mở trong Workspace",
    })),
    ...papers.slice(0, 1).map((p) => ({
      id: `pap-${p.id}`,
      stream: "paper" as const,
      lineVar: "var(--paper-line)",
      glyph: "library" as const,
      title: p.title,
      subtitle: p.doi ? `DOI: ${p.doi}` : `${p.published_year ?? "Thư viện DOI"}`,
      to: buildEntityUrl({ entityType: "library_entry", entityId: p.id, projectId: activeId }),
      actionLabel: "Mở bảng tổng quan tài liệu",
    })),
    ...feedbackIssues.slice(0, 1).map((iss) => ({
      id: `iss-${iss.id}`,
      stream: "review" as const,
      lineVar: "var(--review-line)",
      glyph: "notifications" as const,
      title: iss.title,
      subtitle: `${iss.code} · ${iss.status}`,
      to: buildEntityUrl({ entityType: "issue", entityId: iss.id, projectId: activeId }),
      actionLabel: "Mở luồng phản biện",
    })),
  ];

  // Level-2 sub-branches (extra resources or milestones branching from the middle L1 node)
  const level2Branches = [
    ...visibleResources.slice(2, 4).map((r) => ({
      id: `res2-${r.id}`,
      stream: "task" as const,
      lineVar: "var(--task-line)",
      glyph: "workspace" as const,
      title: r.title,
      subtitle: `${r.resource_type} · Phiên bản liên kết`,
      to: buildEntityUrl({ entityType: "resource", entityId: r.id, projectId: activeId }),
      actionLabel: "Mở tài nguyên",
    })),
    ...projectMilestones.slice(0, Math.max(0, 2 - Math.max(0, visibleResources.length - 2))).map((m) => ({
      id: `ms2-${m.id}`,
      stream: "data" as const,
      lineVar: "var(--data-line)",
      glyph: "tasks" as const,
      title: m.title,
      subtitle: m.due_at ? `Cột mốc · ${shortDay(m.due_at)}` : `Cột mốc · ${m.status}`,
      to: buildEntityUrl({ entityType: "milestone", entityId: m.id, projectId: activeId }),
      actionLabel: "Xem cột mốc",
    })),
  ];

  // Dynamic DOM-measured Mathematical Poetry Bezier wires
  const canvasRef = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<{ w: number; h: number; paths: Array<{ d: string; color: string }> }>({
    w: 1100,
    h: 580,
    paths: [],
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || viewMode !== "graph") return;
    const draw = () => {
      const cr = canvas.getBoundingClientRect();
      if (cr.width < 10 || cr.height < 10) return;
      const next: Array<{ d: string; color: string }> = [];

      // 1. Vertical timeline spine connecting date dots
      const dots = Array.from(canvas.querySelectorAll<HTMLElement>("[data-mp-dot]"));
      for (let i = 0; i < dots.length - 1; i++) {
        const a = dots[i].getBoundingClientRect();
        const b = dots[i + 1].getBoundingClientRect();
        const x1 = (a.left + a.width / 2 - cr.left) / zoom;
        const y1 = (a.bottom - cr.top) / zoom;
        const x2 = (b.left + b.width / 2 - cr.left) / zoom;
        const y2 = (b.top - cr.top) / zoom;
        next.push({ d: `M ${x1} ${y1} L ${x2} ${y2}`, color: "var(--border-subtle)" });
      }

      // 2. Curved Bezier wires from focused task card right port -> Level 1 nodes
      const taskPort = canvas.querySelector<HTMLElement>("[data-mp-task-active='true']");
      const l1Nodes = Array.from(canvas.querySelectorAll<HTMLElement>("[data-mp-l1]"));
      if (taskPort && l1Nodes.length > 0) {
        const sr = taskPort.getBoundingClientRect();
        const sx = (sr.right - cr.left) / zoom;
        const sy = (sr.top + sr.height / 2 - cr.top) / zoom;
        l1Nodes.forEach((node) => {
          const tr = node.getBoundingClientRect();
          const ex = (tr.left - cr.left) / zoom;
          const ey = (tr.top + tr.height / 2 - cr.top) / zoom;
          const dx = Math.max(36, (ex - sx) * 0.5);
          const color = node.dataset.mpLine || "var(--task-line)";
          next.push({ d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`, color });
        });
      }

      // 3. Curved Bezier wires from Level-1 anchor -> Level-2 nodes
      const l1Anchor = l1Nodes[Math.min(1, l1Nodes.length - 1)];
      const l2Nodes = Array.from(canvas.querySelectorAll<HTMLElement>("[data-mp-l2]"));
      if (l1Anchor && l2Nodes.length > 0) {
        const sr = l1Anchor.getBoundingClientRect();
        const sx = (sr.right - cr.left) / zoom;
        const sy = (sr.top + sr.height / 2 - cr.top) / zoom;
        l2Nodes.forEach((node) => {
          const tr = node.getBoundingClientRect();
          const ex = (tr.left - cr.left) / zoom;
          const ey = (tr.top + tr.height / 2 - cr.top) / zoom;
          const dx = Math.max(32, (ex - sx) * 0.5);
          const color = node.dataset.mpLine || "var(--task-line)";
          next.push({ d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`, color });
        });
      }

      setWires({ w: cr.width / zoom, h: cr.height / zoom, paths: next });
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [activeId, projectScope, effectiveLens, horizon, viewMode, zoom, activeTask?.id, timelineNodes.length, level1Branches.length, level2Branches.length]);

  return (
    <div className="mp-shell">
      <div className="ros-home-heading"><h1 className="font-display">My Space</h1><span>Công việc và tài nguyên của bạn</span></div>
      {/* Compact Single-Row 3-Group Toolbar */}
      <div className="mp-subbar" role="toolbar" aria-label="Thanh công cụ My Space">
        <div className="mp-subbar-left">
          <div className="mp-pill-select" title="Chọn đề tài nghiên cứu">
            <MaterialIcon name="folder" size={14} />
            <select
              aria-label="Chọn đề tài nghiên cứu"
              value={projectScope}
              onChange={(e) => {
                setProjectScope(e.target.value);
                setFocusedTaskId(null);
              }}
            >
              <option value="all">Tất cả đề tài</option>
              {projectList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-pill-select" title="Phạm vi công việc theo trách nhiệm">
            <select
              aria-label="Chọn phạm vi công việc"
              value={effectiveLens}
              onChange={(e) => setWorkLens(e.target.value as WorkLens)}
            >
              {responsibility.hasResearchWork && <option value="my">Việc của tôi</option>}
              <option value="all">Cả đề tài</option>
              {responsibility.canCoordinate && <option value="coordinate">Cần điều phối</option>}
              {responsibility.canSupervise && <option value="supervise">Chờ hướng dẫn</option>}
            </select>
          </div>
        </div>

        <div className="mp-subbar-center">
          <div className="mp-date-wrap">
            <div className="mp-date-nav">
              <button type="button" onClick={() => shiftRange(-1)} aria-label="Khoảng trước" title="Khoảng trước">
                ‹
              </button>
              <button
                type="button"
                className="mp-date-trigger"
                onClick={() => {
                  setCalMonth(new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1));
                  setCalOpen((o) => !o);
                }}
                aria-expanded={calOpen}
                title="Chọn ngày trên lịch"
              >
                <span>{rangeLabel}</span>
              </button>
              <button type="button" onClick={() => shiftRange(1)} aria-label="Khoảng sau" title="Khoảng sau">
                ›
              </button>
              <button
                type="button"
                className="mp-today-btn"
                title="Quay về hôm nay"
                onClick={() => {
                  const now = new Date();
                  const todayClean = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                  setAnchorDate(todayClean);
                  setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
              >
                Hôm nay
              </button>
            </div>

            {calOpen && (
              <div className="mp-cal-popover" role="dialog" aria-label="Chọn ngày trên lịch">
                <div className="mp-cal-head">
                  <button
                    type="button"
                    onClick={() => setCalMonth(new Date(calYear, calMon - 1, 1))}
                    aria-label="Tháng trước"
                  >
                    ‹
                  </button>
                  <span>
                    Tháng {calMon + 1}, {calYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalMonth(new Date(calYear, calMon + 1, 1))}
                    aria-label="Tháng sau"
                  >
                    ›
                  </button>
                </div>

                <div className="mp-cal-weekdays">
                  {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="mp-cal-grid">
                  {calCells.map((cell, idx) => {
                    if (!cell) return <span key={`e-${idx}`} />;
                    const ms = cell.getTime();
                    const isAnchor = ms === rangeStartMs;
                    const inRange = ms >= rangeStartMs && ms <= rangeEndMs;
                    return (
                      <button
                        key={ms}
                        type="button"
                        className="mp-cal-day"
                        data-anchor={isAnchor}
                        data-range={inRange}
                        onClick={() => {
                          setAnchorDate(cell);
                          setCalOpen(false);
                        }}
                      >
                        {cell.getDate()}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="mp-cal-today"
                  onClick={() => {
                    const now = new Date();
                    const todayClean = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                    setAnchorDate(todayClean);
                    setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                    setCalOpen(false);
                  }}
                >
                  Về hôm nay
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mp-subbar-right">
          <div className="mp-pill-select" title="Khoảng thời gian hiển thị">
            <MaterialIcon name="calendar" size={14} />
            <select aria-label="Khoảng thời gian hiển thị" value={horizon} onChange={(e) => setHorizon(e.target.value as TimeHorizon)}>
              <option value="day">Ngày</option>
              <option value="week">Tuần</option>
              <option value="month">Tháng</option>
            </select>
          </div>

          <div className="mp-view-seg" role="group" aria-label="Hình thức hiển thị">
            <button
              type="button"
              data-active={viewMode === "graph"}
              aria-pressed={viewMode === "graph"}
              onClick={() => setViewMode("graph")}
              title="Hiển thị dạng đồ thị ngữ cảnh"
            >
              Đồ thị
            </button>
            <button
              type="button"
              data-active={viewMode === "list"}
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              title="Hiển thị dạng danh sách"
            >
              Danh sách
            </button>
          </div>

          <button
            type="button"
            className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs"
            onClick={() => setDrawer("personal_tools")}
            title="Tài liệu trọng tâm, Sổ tay cá nhân & Pomodoro"
          >
            <MaterialIcon name="library" size={14} />
            <span>Sổ tay &amp; Tập trung</span>
          </button>
        </div>
      </div>

      {/* Main Dot-Grid Timeline Canvas */}
      <section className="mp-canvas" aria-label="Dòng thời gian nghiên cứu theo ngữ cảnh">
        <div
          ref={canvasRef}
          className="mp-canvas-stage"
          style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
        >
          <svg className="mp-wires-svg" viewBox={`0 0 ${wires.w} ${wires.h}`} aria-hidden="true">
            {wires.paths.map((p, idx) => (
              <path key={idx} d={p.d} fill="none" stroke={p.color} strokeWidth="1.5" />
            ))}
          </svg>

          {projectList.length === 0 ? null : timelineNodes.length === 0 ? (
            <div className="mp-empty">
              <h2>Không có nhiệm vụ trong khoảng thời gian này</h2>
              <p>
                {activeFocusProject ? `Đề tài ${activeFocusProject.title} ` : ""}chưa có đầu việc đến hạn trong khung{" "}
                {horizon === "day" ? "ngày" : horizon === "week" ? "tuần" : "tháng"} đang chọn.
              </p>
              <Link to={`/tasks${pq}`} className="mp-cta-btn no-underline">
                Mở bảng nhiệm vụ
              </Link>
            </div>
          ) : viewMode === "list" ? (
            <div className="mp-list-fallback" role="region" aria-label="Danh sách nhiệm vụ tương đương">
              {timelineNodes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="mp-list-row"
                  onClick={() =>
                    setInspected({
                      kind: "Nhiệm vụ",
                      title: t.title,
                      subtitle: `${t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : "Chưa đặt hạn"} · Ưu tiên ${t.priority}`,
                      detail: t.description || "Mở bảng nhiệm vụ để cập nhật tiến độ và tài nguyên liên quan.",
                      to: buildEntityUrl({ entityType: "task", entityId: t.id, projectId: t.project_id || activeId }),
                      actionLabel: "Mở công việc",
                    })
                  }
                >
                  <span className="mp-date-text">{t.due_at ? shortDay(t.due_at) : "Mở"}</span>
                  <strong className="truncate">{t.title}</strong>
                  <span className="mp-list-meta">{t.is_overdue ? "Quá hạn" : `Ưu tiên ${t.priority}`}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="mp-graph-grid">
              {/* Left Timeline Spine + Compact Label Task Nodes */}
              <div className="mp-timeline-col">
                {timelineNodes.map((t, idx) => {
                  const isFocused = activeTask?.id === t.id;
                  return (
                    <div key={t.id} className="mp-row">
                      <div className="mp-date-cell">
                        <span className="mp-date-text">{t.due_at ? shortDay(t.due_at) : `B.${idx + 1}`}</span>
                        <span className="mp-spine-dot" data-mp-dot={t.id} aria-hidden="true" />
                        <span className="mp-arm-dotted" aria-hidden="true" />
                      </div>

                      <button
                        type="button"
                        title={t.title}
                        data-mp-task-active={isFocused ? "true" : "false"}
                        className="mp-node-pill mp-node-task"
                        aria-pressed={isFocused} data-active={isFocused}
                        onClick={() => {
                          if (isFocused) {
                            setInspected({
                              kind: "Nhiệm vụ",
                              title: t.title,
                              subtitle: `${t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : "Chưa đặt hạn"} · Ưu tiên ${t.priority}`,
                              detail: t.description || "Bấm nút bên dưới để cập nhật tiến độ, checklist và phụ thuộc công việc.",
                              to: buildEntityUrl({ entityType: "task", entityId: t.id, projectId: t.project_id || activeId }),
                              actionLabel: "Mở công việc",
                            });
                          } else {
                            setFocusedTaskId(t.id);
                          }
                        }}
                      >
                        <MaterialIcon name="tasks" size={14} />
                        <span className="mp-node-title">{t.title}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Level-1 Context Nodes */}
              <div className="mp-branch-col">
                {level1Branches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    title={b.title}
                    data-mp-l1={b.id}
                    data-mp-line={b.lineVar}
                    className={`mp-node-pill mp-node-${b.stream}`}
                    onClick={() =>
                      setInspected({
                        kind: "Ngữ cảnh đề tài",
                        title: b.title,
                        subtitle: b.subtitle,
                        detail: "Tài nguyên ngữ cảnh liên kết trực tiếp với nhiệm vụ đang chọn.",
                        to: b.to,
                        actionLabel: b.actionLabel,
                      })
                    }
                  >
                    <MaterialIcon name={b.glyph} size={14} />
                    <span className="mp-node-title">{b.title}</span>
                  </button>
                ))}
              </div>

              {/* Level-2 Sub-branches */}
              {level2Branches.length > 0 && (
                <div className="mp-branch-col mp-branch-l2">
                  {level2Branches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      title={b.title}
                      data-mp-l2={b.id}
                      data-mp-line={b.lineVar}
                      className={`mp-node-pill mp-node-${b.stream}`}
                      onClick={() =>
                        setInspected({
                          kind: "Phiên bản & Cột mốc",
                          title: b.title,
                          subtitle: b.subtitle,
                          detail: "Liên kết mở rộng từ tài nguyên ngữ cảnh cấp 1.",
                          to: b.to,
                          actionLabel: b.actionLabel,
                        })
                      }
                    >
                      <MaterialIcon name={b.glyph} size={14} />
                      <span className="mp-node-title">{b.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right Zoom Pill */}
        <div className="mp-zoom-pill" aria-label="Thu phóng">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)))} aria-label="Thu nhỏ">
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(1.2, +(z + 0.1).toFixed(2)))} aria-label="Phóng to">
            +
          </button>
        </div>
      </section>

      {/* Node Detail SlideDrawer (keeps main canvas clean & airy) */}
      <SlideDrawer
        open={inspected !== null}
        onClose={() => setInspected(null)}
        eyebrow={inspected?.kind ?? "Chi tiết"}
        title={inspected?.title ?? ""}
        description={inspected?.subtitle}
      >
        {inspected && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">{inspected.detail}</p>
            <Link to={inspected.to} className="ros-btn-primary inline-flex no-underline">
              {inspected.actionLabel}
            </Link>
          </div>
        )}
      </SlideDrawer>

      {/* Personal Tools Drawer: Tài liệu trọng tâm, Sổ tay nghiên cứu, Pomodoro */}
      <SlideDrawer
        open={drawer === "personal_tools"}
        onClose={() => setDrawer(null)}
        eyebrow="My Space"
        title="Không gian cá nhân"
        description="Tài liệu trọng tâm, sổ tay riêng tư và bộ đếm tập trung cá nhân."
      >
        <div className="space-y-6 text-xs">
          {/* Pomodoro Focus Timer */}
          <section className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-xs text-[var(--text-primary)]">Chế độ tập trung (Pomodoro)</strong>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                {pomodoroMode === "focus" ? "Tập trung" : "Nghỉ ngắn"}
              </span>
            </div>
            <div className="text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {String(Math.floor(pomodoroSec / 60)).padStart(2, "0")}:{String(pomodoroSec % 60).padStart(2, "0")}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="ros-btn-primary !min-h-[30px] !py-1 !px-3 !text-xs"
                onClick={() => setPomodoroRunning((r) => !r)}
              >
                {pomodoroRunning ? "Tạm dừng" : "Bắt đầu"}
              </button>
              <button
                type="button"
                className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs"
                onClick={() => {
                  setPomodoroRunning(false);
                  const nextMode = pomodoroMode === "focus" ? "break" : "focus";
                  setPomodoroMode(nextMode);
                  setPomodoroSec(nextMode === "focus" ? 25 * 60 : 5 * 60);
                }}
              >
                {pomodoroMode === "focus" ? "Chuyển nghỉ 5p" : "Chuyển 25p"}
              </button>
              <button
                type="button"
                className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs"
                onClick={() => {
                  setPomodoroRunning(false);
                  setPomodoroSec(pomodoroMode === "focus" ? 25 * 60 : 5 * 60);
                }}
              >
                Đặt lại
              </button>
            </div>
          </section>

          {/* Tài liệu trọng tâm */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <strong className="text-xs text-[var(--text-primary)]">Tài liệu trọng tâm</strong>
              <Link to="/library" className="text-[11.5px] text-[var(--action-primary)] no-underline hover:underline">
                Mở thư viện →
              </Link>
            </div>
            {(() => {
              const pinned = (personalLib.data ?? []).filter((e) => e.is_pinned);
              if (pinned.length === 0) {
                return <p className="text-[var(--text-secondary)] m-0">Chưa có tài liệu nào được ghim trong thư viện cá nhân.</p>;
              }
              return (
                <div className="space-y-1.5">
                  {pinned.slice(0, 5).map((entry) => (
                    <Link
                      key={entry.id}
                      to={buildEntityUrl({ entityType: "library_entry", entityId: entry.id })}
                      className="block p-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--text-primary)] no-underline hover:border-[var(--action-primary)]"
                    >
                      <strong className="block truncate">{entry.title}</strong>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {entry.venue || "Thư viện cá nhân"}{entry.published_year ? ` · ${entry.published_year}` : ""}
                      </span>
                    </Link>
                  ))}
                </div>
              );
            })()}
          </section>

          {/* Sổ tay nghiên cứu cá nhân */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <strong className="text-xs text-[var(--text-primary)]">Sổ tay nghiên cứu (Riêng tư)</strong>
              <span className="text-[11px] text-[var(--text-secondary)]">Chỉ lưu cho riêng bạn</span>
            </div>
            <textarea
              rows={6}
              value={personalNote}
              onChange={(e) => {
                setPersonalNote(e.target.value);
                try {
                  localStorage.setItem("ros-myspace-notebook-v1", e.target.value);
                } catch {
                  // ignore
                }
              }}
              placeholder="Ghi chép ý tưởng, giả thuyết, kết quả đọc nhanh..."
              className="ros-input resize-y"
            />
          </section>
        </div>
      </SlideDrawer>

      {/* Dedicated Project Management Drawer */}
      <SlideDrawer
        open={drawer === "manage"}
        onClose={() => setDrawer(null)}
        eyebrow="Quản lý đề tài"
        title="Quản lý Nhóm & Đề tài"
        description="Xem toàn bộ nhóm nghiên cứu, ghim đề tài lên bản đồ chính và phân quyền thành viên."
      >
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setDrawer("project")} className="ros-btn-primary">
              + Đề tài mới
            </button>
            <button type="button" onClick={() => setDrawer("workspace")} className="ros-btn-ghost">
              + Nhóm mới
            </button>
          </div>

          <label className="block space-y-1 text-xs font-semibold">
            <span>Lọc theo nhóm nghiên cứu</span>
            <select value={wsFilter} onChange={(e) => setWsFilter(e.target.value)} className="ros-input">
              <option value="all">Tất cả nhóm &amp; đề tài</option>
              <option value="standalone">Đề tài độc lập</option>
              {workspaces.data?.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.my_role})
                </option>
              ))}
            </select>
          </label>

          <div className="ros-hairline-list">
            {(projects.data ?? []).map((p) => (
              <div key={p.id} data-active={activeId === p.id} className="ros-hairline-row flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProject(p);
                    setInspected(null);
                    setDrawer(null);
                  }}
                  className="text-left min-w-0 flex-1 bg-transparent border-none p-0 cursor-pointer text-[var(--text)]"
                >
                  <div className="text-xs font-semibold truncate">{p.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">/{p.slug} · {roleName(p.my_role)}</div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => togglePinProject(p.id)} className="ros-btn-ghost !py-1 !px-2 !text-[11px]">
                    {pinnedIds.includes(p.id) ? "Bỏ ghim" : "Ghim"}
                  </button>
                  <CopyChip text={p.slug} label="Slug" />
                </div>
              </div>
            ))}
          </div>

          {activeFocusProject && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Thành viên: {activeFocusProject.title}</span>
                {activeFocusProject.my_role === "lead" && (
                  <button type="button" onClick={() => setDrawer("member")} className="linq-inline-link">
                    + Mời
                  </button>
                )}
              </div>
              {(focusMembers.data ?? []).map((m) => (
                <div key={m.user_id} className="flex items-center justify-between text-xs py-1">
                  <span className="truncate">{m.full_name} ({m.email})</span>
                  <div className="flex items-center gap-2">
                    <StatusPill value={m.role} label={roleName(m.role)} />
                    {activeFocusProject.my_role === "lead" && m.role !== "lead" && (
                      <button
                        type="button"
                        onClick={() => removeMemberMut.mutate({ projectId: activeFocusProject.id, userId: m.user_id })}
                        className="text-[11px] text-[#E23D8B] bg-transparent border-none cursor-pointer"
                      >
                        Thu hồi
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </SlideDrawer>

      <SlideDrawer open={drawer === "project"} onClose={() => setDrawer(null)} eyebrow="Đề tài" title="Tạo đề tài">
        <form onSubmit={onCreateProject} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên đề tài</span>
            <input required placeholder="Vd: Rủi ro khí hậu và ổn định ngân hàng" value={projTitle} onChange={(e) => setProjTitle(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Định danh URL (slug)</span>
            <input required pattern="[a-z0-9-]+" placeholder="vd: climate-risk-banking" value={projSlug} onChange={(e) => setProjSlug(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Mô tả tóm tắt (tùy chọn)</span>
            <textarea rows={3} placeholder="Mục tiêu và phạm vi nghiên cứu..." value={projDesc} onChange={(e) => setProjDesc(e.target.value)} className="ros-input" />
          </label>
          <button type="submit" disabled={createProjectMut.isPending} className="ros-btn-primary w-full">
            {createProjectMut.isPending ? "Đang khởi tạo..." : "Tạo đề tài nghiên cứu"}
          </button>
        </form>
      </SlideDrawer>

      <SlideDrawer open={drawer === "workspace"} onClose={() => setDrawer(null)} eyebrow="Nhóm nghiên cứu" title="Tạo nhóm / Phòng thí nghiệm">
        <form onSubmit={onCreateWorkspace} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên nhóm nghiên cứu</span>
            <input required placeholder="Vd: Nhóm Kinh tế lượng Ứng dụng" value={wsName} onChange={(e) => setWsName(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Slug nhóm</span>
            <input required pattern="[a-z0-9-]+" placeholder="vd: applied-econometrics-lab" value={wsSlug} onChange={(e) => setWsSlug(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Giới thiệu nhóm (tùy chọn)</span>
            <textarea rows={3} placeholder="Định hướng chung..." value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} className="ros-input" />
          </label>
          <button type="submit" disabled={createWorkspaceMut.isPending} className="ros-btn-primary w-full">
            {createWorkspaceMut.isPending ? "Đang tạo..." : "Khởi tạo nhóm"}
          </button>
        </form>
      </SlideDrawer>

      <SlideDrawer open={drawer === "member"} onClose={() => setDrawer(null)} eyebrow="Phân quyền" title="Phân quyền thành viên & GVHD">
        <form onSubmit={onAddMember} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Email thành viên</span>
            <input type="email" required placeholder="researcher@university.edu.vn" value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Vai trò</span>
            <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])} className="ros-input">
              <option value="member">member — Thành viên nghiên cứu</option>
              <option value="supervisor">supervisor — Giảng viên hướng dẫn (GVHD)</option>
              <option value="viewer">viewer — Chỉ đọc</option>
              <option value="lead">lead — Đồng chủ nhiệm</option>
            </select>
          </label>
          <button type="submit" disabled={upsertMemberMut.isPending} className="ros-btn-primary w-full">
            {upsertMemberMut.isPending ? "Đang lưu..." : "Cập nhật quyền truy cập"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}
