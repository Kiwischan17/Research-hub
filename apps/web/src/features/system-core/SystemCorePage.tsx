import { FormEvent, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { CopyChip, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type WorkspaceFilter = "all" | "standalone" | string;
type ActiveDrawer = "manage" | "project" | "workspace" | "member" | null;
type RolePov = "lead" | "member" | "supervisor";
type TimeHorizon = "day" | "week" | "month";

export function SystemCorePage() {
  const queryClient = useQueryClient();
  const [wsFilter, setWsFilter] = useState<WorkspaceFilter>("all");
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [pov, setPov] = useState<RolePov>("lead");
  const [horizon, setHorizon] = useState<TimeHorizon>("week");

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
  const projectList = allProjects.data ?? [];
  const pinnedProjects = projectList.filter((p) => pinnedIds.includes(p.id));
  const activeFocusProject = selectedProject ?? pinnedProjects[0] ?? projectList[0] ?? null;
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
  const eventQueries = useQueries({
    queries: projectList.map((p) => ({
      queryKey: ["events", p.id],
      queryFn: () => researchApi.listEvents(p.id),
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
  const inbox = useQuery({ queryKey: ["notifications", "folio"], queryFn: () => researchApi.listNotifications(), retry: false });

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

  const today = new Date();
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const dayEnd = dayStart + 86400000;
  const weekEnd = dayStart + 7 * 86400000;
  const monthEnd = dayStart + 30 * 86400000;

  const projectTasks = activeId
    ? taskQueries[projectList.findIndex((p) => p.id === activeId)]?.data ?? []
    : taskQueries.flatMap((q) => q.data ?? []);
  const scopedTasks =
    pov === "member" && profile.data
      ? projectTasks.filter((t) => t.assignee_id === profile.data?.id || t.assignee_id === null)
      : projectTasks;
  const openTasks = scopedTasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const doneTasksCount = scopedTasks.filter((t) => t.status === "done").length;
  const totalTasksCount = scopedTasks.filter((t) => t.status !== "cancelled").length;
  const completionPct = totalTasksCount > 0 ? Math.round((doneTasksCount / totalTasksCount) * 100) : 0;

  const horizonLimit = horizon === "day" ? dayEnd : horizon === "week" ? weekEnd : monthEnd;
  const horizonTasks = openTasks
    .filter((t) => !t.due_at || new Date(t.due_at).getTime() <= horizonLimit)
    .sort((a, b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity));

  const tasksToday = openTasks.filter((t) => t.due_at && new Date(t.due_at).getTime() < dayEnd);
  const allEvents = eventQueries.flatMap((q) => q.data ?? []);
  const eventsToday = allEvents.filter((v) => new Date(v.start_at).getTime() < dayEnd && new Date(v.end_at).getTime() >= dayStart);
  const firstEvent = eventsToday[0] ?? allEvents[0] ?? null;

  const allResources = focusResources.data ?? [];
  const visibleResources =
    pov === "supervisor" ? allResources.filter((r) => r.share_scope === "shared_with_supervisor") : allResources;
  const papers = focusLibrary.data ?? [];
  const allIssues = focusIssues.data ?? [];
  const feedbackIssues =
    pov === "supervisor"
      ? allIssues.filter((i) => i.status === "waiting_supervisor" || i.status === "discussing")
      : allIssues;

  const unread = inbox.data?.filter((n) => !n.read_at) ?? [];
  const recentNotifications = (inbox.data ?? []).slice(0, 3);

  const roleName = (role: string) => ({ lead: "Chủ nhiệm", member: "Thành viên", supervisor: "GVHD", viewer: "Chỉ đọc" }[role] ?? role);
  const shortDay = (date: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(new Date(date));

  // Dynamic DOM-measured semantic Bezier wires
  const stageRef = useRef<HTMLElement>(null);
  const nodeRefs = useRef<Record<string, HTMLElement | null>>({});
  const setNodeRef = (key: string) => (el: HTMLElement | null) => {
    nodeRefs.current[key] = el;
  };
  const [wires, setWires] = useState<{
    w: number;
    h: number;
    edges: Array<{ id: string; d: string; color: string; label?: string; x1: number; y1: number; x2: number; y2: number }>;
  }>({ w: 960, h: 560, edges: [] });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const computeWires = () => {
      const sr = stage.getBoundingClientRect();
      if (sr.width < 10 || sr.height < 10) return;

      const box = (k: string) => {
        const el = nodeRefs.current[k];
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          l: r.left - sr.left,
          r: r.right - sr.left,
          t: r.top - sr.top,
          b: r.bottom - sr.top,
          cx: (r.left + r.right) / 2 - sr.left,
          cy: (r.top + r.bottom) / 2 - sr.top,
        };
      };

      const anchor = box("anchor");
      const lib = box("lib");
      const cal = box("cal");
      const inboxNode = box("inbox");
      const resourcesNode = box("resources");
      const tasksNode = box("tasks");
      const feedbackNode = box("feedback");

      const next: typeof wires.edges = [];
      const hCurve = (id: string, x1: number, y1: number, x2: number, y2: number, color: string) => {
        const dx = (x2 - x1) * 0.5;
        next.push({ id, d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`, color, x1, y1, x2, y2 });
      };
      const vCurve = (id: string, x1: number, y1: number, x2: number, y2: number, color: string) => {
        const dy = (y2 - y1) * 0.52;
        next.push({ id, d: `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`, color, x1, y1, x2, y2 });
      };

      if (anchor && lib) vCurve("anchor-lib", anchor.cx - 40, anchor.t, lib.cx, lib.b, "rgba(42,40,173,0.45)");
      if (anchor && cal) vCurve("anchor-cal", anchor.cx, anchor.t, cal.cx, cal.b, "rgba(21,21,37,0.28)");
      if (anchor && inboxNode) vCurve("anchor-inbox", anchor.cx + 45, anchor.t, inboxNode.cx, inboxNode.b, "#E23D8B");
      if (anchor && resourcesNode) hCurve("anchor-resources", anchor.l, anchor.cy, resourcesNode.r, resourcesNode.cy, "#2A28AD");
      if (anchor && tasksNode) vCurve("anchor-tasks", anchor.cx - 24, anchor.b, tasksNode.cx, tasksNode.t, "#2A28AD");
      if (anchor && feedbackNode) vCurve("anchor-feedback", anchor.cx + 36, anchor.b, feedbackNode.cx, feedbackNode.t, "#E23D8B");

      setWires({ w: sr.width, h: sr.height, edges: next });
    };

    computeWires();
    const ro = new ResizeObserver(computeWires);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [activeId, pov, horizon, visibleResources.length, horizonTasks.length, feedbackIssues.length]);

  const sparkData = [
    Math.max(14, Math.min(92, completionPct > 0 ? completionPct - 16 : 24)),
    Math.max(18, Math.min(95, completionPct > 0 ? completionPct - 6 : 36)),
    Math.max(22, Math.min(96, completionPct > 0 ? completionPct - 10 : 30)),
    Math.max(20, Math.min(98, completionPct > 0 ? completionPct + 5 : 48)),
    Math.max(26, Math.min(100, completionPct > 0 ? completionPct : 42)),
  ];
  const sparkPath = `M 0 ${44 - sparkData[0] * 0.35} Q 22 ${44 - sparkData[1] * 0.35}, 42 ${44 - sparkData[1] * 0.35} T 84 ${44 - sparkData[2] * 0.35} T 126 ${44 - sparkData[3] * 0.35} T 168 ${44 - sparkData[4] * 0.35}`;
  const sparkArea = `${sparkPath} L 168 48 L 0 48 Z`;

  return (
    <div className="spatial-board">
      {/* Top Bar: Pinned Project Quick-Switch + Role Context + Dedicated Project Manager Button */}
      <div className="spatial-topbar">
        <div className="spatial-pinned-strip" aria-label="Đề tài ghim">
          <span className="spatial-strip-label">Trọng tâm:</span>
          {(pinnedProjects.length > 0 ? pinnedProjects : projectList).slice(0, 4).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedProject(p)}
              className="spatial-pill-btn"
              data-active={activeId === p.id}
            >
              <span>{p.title}</span>
            </button>
          ))}
          {projectList.length === 0 && (
            <span className="text-xs text-[var(--text-muted)]">Chưa có đề tài — mở Quản lý dự án để khởi tạo</span>
          )}
        </div>

        <div className="spatial-top-actions">
          <button type="button" onClick={() => setDrawer("manage")} className="spatial-manage-btn">
            <MaterialIcon name="folder" size={15} />
            <span>Quản lý dự án ({projectList.length})</span>
          </button>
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

      {/* Main Spatial Canvas: Left POV Rail + Connected Spatial Graph */}
      <div className="spatial-workspace">
        <aside className="spatial-left-rail">
          {/* Dark User & Character Focus Card */}
          <div className="spatial-user-card">
            <div className="spatial-user-art" aria-hidden="true">
              {/* Mathematical Surrealism Geometric Researcher Character SVG */}
              <svg viewBox="0 0 88 88" className="w-16 h-16">
                <circle cx="44" cy="44" r="38" fill="none" stroke="#5DEA90" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 3" />
                <ellipse cx="44" cy="44" rx="34" ry="14" transform="rotate(-18 44 44)" fill="none" stroke="#2A28AD" strokeWidth="1.5" />
                <circle cx="44" cy="31" r="11" fill="#FBF09E" />
                <path d="M24 68 C24 52, 64 52, 64 68" fill="#E23D8B" />
                <circle cx="71" cy="28" r="3.5" fill="#5DEA90" />
              </svg>
            </div>
            <div className="min-w-0">
              <span className="spatial-user-eyebrow">Nhà nghiên cứu</span>
              <h1 className="spatial-user-name">{profile.data?.full_name ?? "ResearchOS Member"}</h1>
              <div className="spatial-user-sub">
                {activeFocusProject ? `${activeFocusProject.title} · ${roleName(activeFocusProject.my_role)}` : "Chế độ không gian mở"}
              </div>
            </div>
          </div>

          {/* Role / Point-of-View Selector */}
          <div className="spatial-pov-box" role="group" aria-label="Góc nhìn vai trò">
            <div className="spatial-pov-title">Góc nhìn vai trò</div>
            <div className="spatial-pov-tabs">
              {(
                [
                  { id: "lead", label: "Lead" },
                  { id: "member", label: "Member" },
                  { id: "supervisor", label: "Mentor" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPov(tab.id)}
                  className="spatial-pov-btn"
                  data-active={pov === tab.id}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="spatial-pov-desc">
              {pov === "lead" && "Ưu tiên điều phối tiến độ nhóm, phân quyền và tài nguyên phản biện."}
              {pov === "member" && "Tập trung vào đầu việc được giao, tài liệu cần đọc và hạn nộp."}
              {pov === "supervisor" && "Chỉ hiển thị tài nguyên được chia sẻ GVHD và vấn đề chờ phản hồi."}
            </p>
          </div>

          {/* Council & Members */}
          <div className="spatial-members-list">
            <div className="spatial-rail-head">
              <span>Hội đồng &amp; Thành viên</span>
              {activeFocusProject?.my_role === "lead" && (
                <button type="button" onClick={() => setDrawer("member")} className="spatial-link-btn">
                  + Mời
                </button>
              )}
            </div>
            {(focusMembers.data ?? []).slice(0, 4).map((m, idx) => (
              <div key={m.user_id} className="spatial-member-row">
                <span className="spatial-member-dot" data-tone={idx % 3}>
                  {m.full_name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{m.full_name}</div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">{roleName(m.role)}</div>
                </div>
              </div>
            ))}
            {(!focusMembers.data || focusMembers.data.length === 0) && (
              <p className="text-[11px] text-[var(--text-muted)] m-0 px-1">
                Chọn đề tài ở thanh trên hoặc trong Quản lý dự án để xem thành viên.
              </p>
            )}
          </div>
        </aside>

        {/* Connected Spatial Editorial Graph */}
        <section ref={stageRef} className="spatial-stage" aria-label="Không gian liên kết nghiên cứu">
          {/* Mathematical Surrealism Coordinate Grid & Orbital Backdrop */}
          <svg className="spatial-backdrop-svg" viewBox="0 0 960 560" preserveAspectRatio="none" aria-hidden="true">
            <circle cx="580" cy="280" r="210" fill="none" stroke="rgba(42,40,173,0.08)" strokeWidth="1" strokeDasharray="4 6" />
            <ellipse cx="580" cy="280" rx="340" ry="125" transform="rotate(-11 580 280)" fill="none" stroke="rgba(93,234,144,0.18)" strokeWidth="1.2" />
          </svg>

          {/* Dynamic Semantic S-Curve Connectors */}
          <svg key={`${activeId}-${pov}-${horizon}`} className="spatial-wires-svg" viewBox={`0 0 ${wires.w} ${wires.h}`} aria-hidden="true">
            {wires.edges.map((edge) => (
              <g key={edge.id}>
                <path d={edge.d} fill="none" stroke={edge.color} strokeWidth="1.6" className="spatial-wire-draw" />
                <circle cx={edge.x1} cy={edge.y1} r="3.5" fill={edge.color} />
                <circle cx={edge.x2} cy={edge.y2} r="4" fill="#5DEA90" stroke="#151525" strokeWidth="1.2" />
              </g>
            ))}
          </svg>

          <div className="spatial-grid">
            {/* Top Row (Approved): Library DOI · Calendar · Inbox */}
            <div className="sp-top-1">
              <Link ref={setNodeRef("lib")} to={`/library${pq}`} className="spatial-pill-node">
                <span className="spatial-badge spatial-badge-soft"><MaterialIcon name="library" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">Thư viện DOI</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{papers.length} ấn phẩm</div>
                </div>
                <span className="spatial-code">M01</span>
              </Link>
            </div>

            <div className="sp-top-2">
              <Link ref={setNodeRef("cal")} to={`/calendar${pq}`} className="spatial-pill-node">
                <span className="spatial-badge spatial-badge-soft"><MaterialIcon name="calendar" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {firstEvent ? firstEvent.title : "Lịch họp nhóm"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {firstEvent ? shortDay(firstEvent.start_at) : `${eventsToday.length} hôm nay`}
                  </div>
                </div>
                <span className="spatial-code">M04</span>
              </Link>
            </div>

            <div className="sp-top-3">
              <Link ref={setNodeRef("inbox")} to="/notifications" className="spatial-pill-node">
                <span className="spatial-badge spatial-badge-navy"><MaterialIcon name="notifications" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {recentNotifications[0]?.title ?? "Hộp thư thông báo"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {unread.length > 0 ? `${unread.length} chưa đọc` : "Đã đọc hết"}
                  </div>
                </div>
                <span className="spatial-code">M05</span>
              </Link>
            </div>

            {/* Middle Left: Connected Resource Cluster (Papers, Proposals, Data, Notebooks) */}
            <div className="sp-mid-left">
              <div ref={setNodeRef("resources")} className="spatial-cluster-card">
                <div className="spatial-cluster-head">
                  <strong>Tài nguyên liên kết</strong>
                  <Link to={`/workspace${pq}`} className="spatial-link-btn">Mở kho →</Link>
                </div>
                <div className="spatial-mini-list">
                  {visibleResources.slice(0, 3).map((r) => (
                    <Link key={r.id} to={`/workspace${pq}`} className="spatial-mini-row">
                      <span className="spatial-dot-mint" />
                      <span className="truncate">{r.title}</span>
                      <span className="spatial-row-meta">{r.resource_type}</span>
                    </Link>
                  ))}
                  {papers.slice(0, Math.max(0, 3 - visibleResources.length)).map((p) => (
                    <Link key={p.id} to={`/library${pq}`} className="spatial-mini-row">
                      <span className="spatial-dot-navy" />
                      <span className="truncate">{p.title}</span>
                      <span className="spatial-row-meta">{p.published_year ?? "DOI"}</span>
                    </Link>
                  ))}
                  {visibleResources.length === 0 && papers.length === 0 && (
                    <Link to={`/workspace${pq}`} className="spatial-mini-row">
                      <span>+ Thêm báo, thuyết minh, dữ liệu hoặc notebook</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>

            {/* Middle Right: Focal Pinned Project Anchor */}
            <div className="sp-mid-center">
              <div ref={setNodeRef("anchor")} className="spatial-anchor-card">
                <div className="spatial-anchor-top">
                  <span className="spatial-anchor-tag">
                    {activeFocusProject ? (pinnedIds.includes(activeId) ? "Dự án đã ghim" : "Dự án trọng tâm") : "ResearchOS"}
                  </span>
                  {activeFocusProject && (
                    <button
                      type="button"
                      onClick={() => togglePinProject(activeFocusProject.id)}
                      className="spatial-pin-toggle"
                    >
                      {pinnedIds.includes(activeId) ? "Đã ghim" : "Ghim dự án"}
                    </button>
                  )}
                </div>

                <h2 className="font-display text-3xl font-semibold m-0 leading-tight">
                  {activeFocusProject ? activeFocusProject.title : "Khởi tạo đề tài đầu tiên"}
                </h2>
                <p className="text-xs opacity-85 m-0 leading-relaxed">
                  {activeFocusProject?.description ||
                    "Trung tâm kết nối tài nguyên, nhiệm vụ theo nhịp thời gian và luồng phản hồi của đề tài."}
                </p>

                <div className="spatial-anchor-metrics">
                  <Link to={`/tasks${pq}`} className="spatial-anchor-stat">
                    <strong>{tasksToday.length}</strong>
                    <span>Hôm nay</span>
                  </Link>
                  <Link to={`/tasks${pq}`} className="spatial-anchor-stat">
                    <strong>{completionPct}%</strong>
                    <span>Hiệu suất</span>
                  </Link>
                  <Link to={`/workspace${pq}`} className="spatial-anchor-stat">
                    <strong>{visibleResources.length + papers.length}</strong>
                    <span>Tài nguyên</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Bottom Left: Timeline Tasks + Weekly Sparkline */}
            <div className="sp-bot-left">
              <div ref={setNodeRef("tasks")} className="spatial-cluster-card">
                <div className="spatial-cluster-head">
                  <strong>Nhiệm vụ theo nhịp</strong>
                  <div className="spatial-horizon-tabs">
                    {(
                      [
                        { id: "day", label: "Ngày" },
                        { id: "week", label: "Tuần" },
                        { id: "month", label: "Tháng" },
                      ] as const
                    ).map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setHorizon(h.id)}
                        data-active={horizon === h.id}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                <svg viewBox="0 0 168 48" className="spatial-spark-svg" aria-hidden="true">
                  <defs>
                    <linearGradient id="spatialSpark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5DEA90" stopOpacity="0.42" />
                      <stop offset="100%" stopColor="#5DEA90" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path d={sparkArea} fill="url(#spatialSpark)" />
                  <path d={sparkPath} fill="none" stroke="#2A28AD" strokeWidth="2" strokeLinecap="round" />
                </svg>

                <div className="spatial-mini-list">
                  {horizonTasks.slice(0, 3).map((t) => (
                    <Link key={t.id} to={`/tasks${pq}`} className="spatial-mini-row">
                      <span className={t.is_overdue ? "spatial-dot-pink" : "spatial-dot-navy"} />
                      <span className="truncate">{t.title}</span>
                      <span className="spatial-row-meta">{t.due_at ? shortDay(t.due_at) : t.priority}</span>
                    </Link>
                  ))}
                  {horizonTasks.length === 0 && (
                    <Link to={`/tasks${pq}`} className="spatial-mini-row">
                      <span>Không có đầu việc mở trong khung {horizon === "day" ? "hôm nay" : horizon === "week" ? "tuần này" : "tháng này"}</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Right: Feedback & Tagged Updates */}
            <div className="sp-bot-right">
              <div ref={setNodeRef("feedback")} className="spatial-cluster-card">
                <div className="spatial-cluster-head">
                  <strong>Cập nhật &amp; Chờ Feedback</strong>
                  <Link to={`/workspace${pq}`} className="spatial-link-btn">Phản biện →</Link>
                </div>
                <div className="spatial-mini-list">
                  {feedbackIssues.slice(0, 2).map((iss) => (
                    <Link key={iss.id} to={`/workspace${pq}`} className="spatial-mini-row">
                      <span className="spatial-dot-pink" />
                      <span className="truncate">{iss.code}: {iss.title}</span>
                      <span className="spatial-row-meta">{iss.status}</span>
                    </Link>
                  ))}
                  {recentNotifications.slice(0, 2).map((n) => (
                    <Link key={n.id} to="/notifications" className="spatial-mini-row">
                      <span className={!n.read_at ? "spatial-dot-pink" : "spatial-dot-mint"} />
                      <span className="truncate">{n.title}</span>
                    </Link>
                  ))}
                  {feedbackIssues.length === 0 && recentNotifications.length === 0 && (
                    <Link to={`/workspace${pq}`} className="spatial-mini-row">
                      <span>Chưa có yêu cầu phản hồi mới</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Dedicated Project Management Drawer (Moved off main canvas) */}
      <SlideDrawer
        open={drawer === "manage"}
        onClose={() => setDrawer(null)}
        eyebrow="M00 · PROJECT MANAGEMENT"
        title="Quản lý Nhóm & Đề tài"
        description="Xem toàn bộ nhóm nghiên cứu, lọc theo phạm vi, ghim đề tài lên không gian chính và phân quyền thành viên."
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
                    setDrawer(null);
                  }}
                  className="text-left min-w-0 flex-1 bg-transparent border-none p-0 cursor-pointer text-[var(--text)]"
                >
                  <div className="text-xs font-semibold truncate">{p.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    /{p.slug} · {roleName(p.my_role)}
                  </div>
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
                  <button type="button" onClick={() => setDrawer("member")} className="spatial-link-btn">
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

      <SlideDrawer
        open={drawer === "project"}
        onClose={() => setDrawer(null)}
        eyebrow="M00 · NEW PROJECT"
        title="Khởi tạo đề tài nghiên cứu"
        description="Khởi tạo đề tài mới và gắn vào nhóm nghiên cứu đang lọc hoặc để độc lập."
      >
        <form onSubmit={onCreateProject} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên đề tài</span>
            <input required placeholder="Vd: Rủi ro khí hậu và ổn định ngân hàng" value={projTitle} onChange={(e) => setProjTitle(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Định danh URL (slug)</span>
            <input required pattern="[a-z0-9-]+" placeholder="vd: climate-risk-banking" value={projSlug} onChange={(e) => setProjSlug(e.target.value)} className="ros-input font-technical" />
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

      <SlideDrawer
        open={drawer === "workspace"}
        onClose={() => setDrawer(null)}
        eyebrow="M00 · NEW GROUP"
        title="Tạo nhóm / Phòng thí nghiệm"
        description="Nhóm giúp tập hợp các đề tài cùng hướng mà vẫn giữ cô lập quyền truy cập từng đề tài."
      >
        <form onSubmit={onCreateWorkspace} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên nhóm nghiên cứu</span>
            <input required placeholder="Vd: Nhóm Kinh tế lượng Ứng dụng" value={wsName} onChange={(e) => setWsName(e.target.value)} className="ros-input" />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Slug nhóm</span>
            <input required pattern="[a-z0-9-]+" placeholder="vd: applied-econometrics-lab" value={wsSlug} onChange={(e) => setWsSlug(e.target.value)} className="ros-input font-technical" />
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

      <SlideDrawer
        open={drawer === "member"}
        onClose={() => setDrawer(null)}
        eyebrow="M00 · ACCESS CONTROL"
        title="Phân quyền thành viên & GVHD"
        description="GVHD mặc định chỉ nhìn thấy tài nguyên được chia sẻ rõ ràng."
      >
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
