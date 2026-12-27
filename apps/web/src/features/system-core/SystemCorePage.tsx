import { FormEvent, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { DEMO_ISSUES, DEMO_MILESTONES, DEMO_PAPERS, DEMO_PROJECTS, DEMO_RESOURCES, DEMO_TASKS } from "../../shared/api/demoData";
import { CopyChip, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type WorkspaceFilter = "all" | "standalone" | string;
type ActiveDrawer = "manage" | "project" | "workspace" | "member" | null;
type RolePov = "lead" | "member" | "supervisor";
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
  const [wsFilter, setWsFilter] = useState<WorkspaceFilter>("all");
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [pov, setPov] = useState<RolePov>("lead");
  const [horizon, setHorizon] = useState<TimeHorizon>("week");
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
  const [demoMode, setDemoMode] = useState(() => localStorage.getItem("ros-demo-mode") === "1");
  const [inspected, setInspected] = useState<InspectorItem | null>(null);

  function toggleDemoMode() {
    setDemoMode((prev) => {
      const next = !prev;
      localStorage.setItem("ros-demo-mode", next ? "1" : "0");
      setSelectedProject(null);
      setFocusedTaskId(null);
      return next;
    });
  }

  const [wsName, setWsName] = useState("");
  const [wsSlug, setWsSlug] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<ProjectMember["role"]>("member");
  const [feedback, setFeedback] = useState<string | null>(null);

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
  const projectList = demoMode ? DEMO_PROJECTS : allProjects.data ?? [];
  const pinnedProjects = projectList.filter((p) => pinnedIds.includes(p.id));
  const activeFocusProject = selectedProject ?? pinnedProjects[0] ?? projectList[0] ?? null;
  const activeId = activeFocusProject?.id ?? "";
  const pq = activeId && !demoMode ? `?project=${encodeURIComponent(activeId)}` : "";

  const taskQueries = useQueries({
    queries: projectList.map((p) => ({
      queryKey: ["tasks", p.id],
      queryFn: () => researchApi.listTasks(p.id),
      enabled: Boolean(profile.data) && !demoMode,
      retry: false,
    })),
  });
  const milestoneQueries = useQueries({
    queries: projectList.map((p) => ({
      queryKey: ["milestones", p.id],
      queryFn: () => researchApi.listMilestones(p.id),
      enabled: !demoMode,
      retry: false,
    })),
  });

  const focusMembers = useQuery({
    queryKey: ["project-members", activeId],
    queryFn: () => researchApi.listProjectMembers(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });
  const focusResources = useQuery({
    queryKey: ["resources", activeId],
    queryFn: () => researchApi.listResources(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });
  const focusLibrary = useQuery({
    queryKey: ["library", activeId],
    queryFn: () => researchApi.listLibrary(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });
  const focusIssues = useQuery({
    queryKey: ["issues", activeId],
    queryFn: () => researchApi.listIssues(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });

  const createWorkspaceMut = useMutation({
    mutationFn: researchApi.createWorkspace,
    onSuccess: () => {
      setWsName("");
      setWsSlug("");
      setWsDesc("");
      setDrawer("manage");
      setFeedback("Đã khởi tạo nhóm nghiên cứu mới.");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createProjectMut = useMutation({
    mutationFn: researchApi.createProject,
    onSuccess: (created) => {
      setProjTitle("");
      setProjSlug("");
      setProjDesc("");
      setSelectedProject(created);
      setDrawer("manage");
      setFeedback("Đã khởi tạo đề tài nghiên cứu.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const upsertMemberMut = useMutation({
    mutationFn: ({ projectId, email, role }: { projectId: string; email: string; role: ProjectMember["role"] }) =>
      researchApi.upsertProjectMember(projectId, { email, role }),
    onSuccess: () => {
      setMemberEmail("");
      setDrawer("manage");
      setFeedback("Đã cập nhật phân quyền thành viên.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ projectId, userId }: { projectId: string; userId: string }) =>
      researchApi.removeProjectMember(projectId, userId),
    onSuccess: () => {
      setFeedback("Đã thu hồi quyền thành viên khỏi đề tài.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => setFeedback(err.message),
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
  const projectTasks = demoMode ? (DEMO_TASKS[activeId] ?? []) : activeIdx >= 0 ? taskQueries[activeIdx]?.data ?? [] : [];
  const projectMilestones = demoMode ? DEMO_MILESTONES : activeIdx >= 0 ? milestoneQueries[activeIdx]?.data ?? [] : [];

  const scopedTasks =
    pov === "member" && profile.data && !demoMode
      ? projectTasks.filter((t) => t.assignee_id === profile.data?.id || t.assignee_id === null)
      : projectTasks;
  const openTasks = scopedTasks.filter((t) => t.status !== "done" && t.status !== "cancelled");

  const timelineNodes = openTasks
    .filter((t) => !t.due_at || new Date(t.due_at).getTime() <= rangeEndMs)
    .sort((a, b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity))
    .slice(0, 5);

  const allResources = demoMode ? DEMO_RESOURCES : focusResources.data ?? [];
  const visibleResources =
    pov === "supervisor" ? allResources.filter((r) => r.share_scope === "shared_with_supervisor") : allResources;
  const papers = demoMode ? DEMO_PAPERS : focusLibrary.data ?? [];
  const allIssues = demoMode ? DEMO_ISSUES : focusIssues.data ?? [];
  const feedbackIssues =
    pov === "supervisor"
      ? allIssues.filter((i) => i.status === "waiting_supervisor" || i.status === "discussing")
      : allIssues;

  const roleName = (role: string) => ({ lead: "Leader", member: "Member", supervisor: "Mentor", viewer: "Chỉ đọc" }[role] ?? role);
  const shortDay = (date: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(new Date(date));
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const mathGlyphs = ["f(x)", "∑", "∥|"];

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
    ...visibleResources.slice(0, 2).map((r, idx) => ({
      id: `res-${r.id}`,
      portColor: idx === 0 ? "#5DEA90" : "#C084FC",
      glyph: idx === 0 ? "db" : "nb",
      title: r.title,
      subtitle: `${r.resource_type} · ${r.share_scope}`,
      to: `/workspace${pq}`,
      actionLabel: "Mở trong Workspace",
    })),
    ...papers.slice(0, 1).map((p) => ({
      id: `pap-${p.id}`,
      portColor: "#FBF09E",
      glyph: "doc",
      title: p.title,
      subtitle: p.doi ? `DOI: ${p.doi}` : `${p.published_year ?? "Thư viện DOI"}`,
      to: `/library${pq}`,
      actionLabel: "Mở Literature Matrix",
    })),
    ...feedbackIssues.slice(0, 1).map((iss) => ({
      id: `iss-${iss.id}`,
      portColor: "#E23D8B",
      glyph: "msg",
      title: iss.title,
      subtitle: `${iss.code} · ${iss.status}`,
      to: `/workspace${pq}`,
      actionLabel: "Mở luồng phản biện",
    })),
  ];

  // Level-2 sub-branches (extra resources or milestones branching from the middle L1 node)
  const level2Branches = [
    ...visibleResources.slice(2, 4).map((r) => ({
      id: `res2-${r.id}`,
      portColor: "#C084FC",
      glyph: "nb",
      title: r.title,
      subtitle: `${r.resource_type} · Phiên bản liên kết`,
      to: `/workspace${pq}`,
      actionLabel: "Mở tài nguyên",
    })),
    ...projectMilestones.slice(0, Math.max(0, 2 - Math.max(0, visibleResources.length - 2))).map((m) => ({
      id: `ms2-${m.id}`,
      portColor: "#5DEA90",
      glyph: "ms",
      title: m.title,
      subtitle: m.due_at ? `Cột mốc · ${shortDay(m.due_at)}` : `Cột mốc · ${m.status}`,
      to: `/tasks${pq}`,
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
    if (!canvas) return;
    const draw = () => {
      const cr = canvas.getBoundingClientRect();
      if (cr.width < 10 || cr.height < 10) return;
      const next: Array<{ d: string; color: string }> = [];

      // 1. Vertical lavender timeline spine connecting date dots
      const dots = Array.from(canvas.querySelectorAll<HTMLElement>("[data-mp-dot]"));
      for (let i = 0; i < dots.length - 1; i++) {
        const a = dots[i].getBoundingClientRect();
        const b = dots[i + 1].getBoundingClientRect();
        const x1 = (a.left + a.width / 2 - cr.left) / zoom;
        const y1 = (a.bottom - cr.top) / zoom;
        const x2 = (b.left + b.width / 2 - cr.left) / zoom;
        const y2 = (b.top - cr.top) / zoom;
        next.push({ d: `M ${x1} ${y1} L ${x2} ${y2}`, color: "#A78BFA" });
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
          const dx = Math.max(40, (ex - sx) * 0.5);
          next.push({ d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`, color: "#A78BFA" });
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
          const dx = Math.max(36, (ex - sx) * 0.5);
          next.push({ d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`, color: "#A78BFA" });
        });
      }

      setWires({ w: cr.width / zoom, h: cr.height / zoom, paths: next });
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [activeId, pov, horizon, zoom, activeTask?.id, timelineNodes.length, level1Branches.length, level2Branches.length]);

  return (
    <div className="mp-shell">
      {/* Row 2 Filter Bar (exact match to design) */}
      <div className="mp-subbar">
        <div className="mp-subbar-left">
          <div className="mp-pill-select">
            <MaterialIcon name="folder" size={14} />
            <select
              aria-label="Chọn đề tài nghiên cứu"
              value={activeId ?? ""}
              onChange={(e) => {
                const found = projectList.find((p) => p.id === e.target.value) ?? null;
                setSelectedProject(found);
                setFocusedTaskId(null);
              }}
            >
              {projectList.length === 0 && <option value="">Chưa có đề tài</option>}
              {projectList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-pill-select">
            <MaterialIcon name="workspace" size={14} />
            <select aria-label="Chọn góc nhìn vai trò" value={pov} onChange={(e) => setPov(e.target.value as RolePov)}>
              <option value="lead">Leader</option>
              <option value="member">Member</option>
              <option value="supervisor">Mentor</option>
            </select>
          </div>

          <Link
            to="/projects"
            className="mp-manage-icon-btn"
            title={`Quản lý dự án (${projectList.length})`}
            aria-label={`Quản lý dự án (${projectList.length})`}
          >
            <MaterialIcon name="folder" size={16} />
          </Link>

          <button
            type="button"
            className="mp-demo-btn"
            data-active={demoMode}
            onClick={toggleDemoMode}
            title="Bật/tắt dữ liệu minh họa để test giao diện và tương tác"
          >
            {demoMode ? "Đang xem mẫu" : "Xem mẫu"}
          </button>
        </div>

        <div className="mp-subbar-right">
          <div className="mp-date-wrap">
            <div className="mp-date-nav">
              <button type="button" onClick={() => shiftRange(-1)} aria-label="Khoảng trước">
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
                title="Mở lịch chọn ngày"
              >
                <MaterialIcon name="calendar" size={14} />
                <span>{rangeLabel}</span>
              </button>
              <button type="button" onClick={() => shiftRange(1)} aria-label="Khoảng sau">
                ›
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

          <div className="mp-pill-select">
            <select aria-label="Khung thời gian" value={horizon} onChange={(e) => setHorizon(e.target.value as TimeHorizon)}>
              <option value="day">Ngày</option>
              <option value="week">Tuần</option>
              <option value="month">Tháng</option>
            </select>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="folio-feedback" role="status">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} aria-label="Đóng thông báo" type="button">
            <MaterialIcon name="close" size={16} />
          </button>
        </div>
      )}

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

          {!activeFocusProject ? null : timelineNodes.length === 0 ? (
            <div className="mp-empty">
              <h2>Nhịp độ {horizon === "day" ? "hôm nay" : horizon === "week" ? "tuần này" : "tháng này"} đang thoáng.</h2>
              <p>
                Đề tài <strong>{activeFocusProject.title}</strong> chưa có nhiệm vụ mở trong khung thời gian này.
              </p>
              <Link to={`/tasks${pq}`} className="mp-cta-btn no-underline">
                Mở bảng nhiệm vụ M03
              </Link>
            </div>
          ) : (
            <div className="mp-graph-grid">
              {/* Left Timeline Spine + Task Nodes */}
              <div className="mp-timeline-col">
                {timelineNodes.map((t, idx) => {
                  const isFocused = activeTask?.id === t.id;
                  return (
                    <div key={t.id} className="mp-row">
                      <div className="mp-date-cell">
                        <span className="mp-date-text">{t.due_at ? shortDay(t.due_at) : `B.${idx + 1}`}</span>
                        <span className="mp-date-dash" aria-hidden="true" />
                        <span className="mp-spine-dot" data-mp-dot={t.id} aria-hidden="true" />
                        <span className="mp-arm-dotted" aria-hidden="true" />
                      </div>

                      <button
                        type="button"
                        data-mp-task-active={isFocused ? "true" : "false"}
                        className="mp-task-card"
                        data-active={isFocused}
                        onClick={() => {
                          if (isFocused) {
                            setInspected({
                              kind: "Nhiệm vụ · M03",
                              title: t.title,
                              subtitle: `${t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : "Chưa đặt hạn"} · Ưu tiên ${t.priority}`,
                              detail: t.description || "Bấm nút bên dưới để cập nhật tiến độ, checklist và phụ thuộc công việc.",
                              to: `/tasks${pq}`,
                              actionLabel: "Mở bảng nhiệm vụ M03",
                            });
                          } else {
                            setFocusedTaskId(t.id);
                          }
                        }}
                      >
                        <span className="mp-math-glyph" aria-hidden="true">
                          {mathGlyphs[idx % mathGlyphs.length]}
                        </span>
                        <span className="mp-card-body">
                          <strong>{t.title}</strong>
                          <small>
                            {t.due_at ? shortDay(t.due_at) : "Mở"} · {t.is_overdue ? "Quá hạn" : `Ưu tiên ${t.priority}`}
                          </small>
                        </span>
                        <span className="mp-port-right" aria-hidden="true" />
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
                    data-mp-l1={b.id}
                    className="mp-context-card"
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
                    <span className="mp-port-left" style={{ borderColor: b.portColor }} aria-hidden="true" />
                    <span className="mp-ctx-icon" style={{ color: b.portColor }}>
                      <MaterialIcon
                        name={b.glyph === "doc" ? "library" : b.glyph === "msg" ? "notifications" : "workspace"}
                        size={16}
                      />
                    </span>
                    <span className="mp-card-body">
                      <strong>{b.title}</strong>
                      <small>{b.subtitle}</small>
                    </span>
                    {level2Branches.length > 0 && <span className="mp-port-right" aria-hidden="true" />}
                  </button>
                ))}
              </div>

              {/* Level-2 Sub-branches (linked versions / milestones) */}
              {level2Branches.length > 0 && (
                <div className="mp-branch-col mp-branch-l2">
                  {level2Branches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      data-mp-l2={b.id}
                      className="mp-context-card"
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
                      <span className="mp-port-left" style={{ borderColor: b.portColor }} aria-hidden="true" />
                      <span className="mp-ctx-icon" style={{ color: b.portColor }}>
                        <MaterialIcon name="tasks" size={16} />
                      </span>
                      <span className="mp-card-body">
                        <strong>{b.title}</strong>
                        <small>{b.subtitle}</small>
                      </span>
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
        eyebrow={inspected?.kind ?? "CHI TIẾT NODE"}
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

      {/* Dedicated Project Management Drawer */}
      <SlideDrawer
        open={drawer === "manage"}
        onClose={() => setDrawer(null)}
        eyebrow="M00 · PROJECT MANAGEMENT"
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

      <SlideDrawer open={drawer === "project"} onClose={() => setDrawer(null)} eyebrow="M00 · NEW PROJECT" title="Khởi tạo đề tài nghiên cứu">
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

      <SlideDrawer open={drawer === "workspace"} onClose={() => setDrawer(null)} eyebrow="M00 · NEW GROUP" title="Tạo nhóm / Phòng thí nghiệm">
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

      <SlideDrawer open={drawer === "member"} onClose={() => setDrawer(null)} eyebrow="M00 · ACCESS CONTROL" title="Phân quyền thành viên & GVHD">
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
