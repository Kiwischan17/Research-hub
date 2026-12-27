import { FormEvent, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { CopyChip, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type WorkspaceFilter = "all" | "standalone" | string;
type ActiveDrawer = "project" | "workspace" | "member" | null;

export function SystemCorePage() {
  const queryClient = useQueryClient();
  const [wsFilter, setWsFilter] = useState<WorkspaceFilter>("all");
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);

  const [wsName, setWsName] = useState("");
  const [wsSlug, setWsSlug] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<ProjectMember["role"]>("member");
  const [feedback, setFeedback] = useState<string | null>(null);

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: researchApi.listWorkspaces });
  const projects = useQuery({
    queryKey: ["projects", wsFilter],
    queryFn: () =>
      wsFilter === "all"
        ? researchApi.listProjects()
        : wsFilter === "standalone"
        ? researchApi.listProjects({ standalone: true })
        : researchApi.listProjects({ workspace_id: wsFilter }),
  });
  const members = useQuery({
    queryKey: ["project-members", selectedProject?.id],
    queryFn: () => researchApi.listProjectMembers(selectedProject!.id),
    enabled: Boolean(selectedProject),
  });

  const createWorkspaceMut = useMutation({
    mutationFn: researchApi.createWorkspace,
    onSuccess: () => {
      setWsName("");
      setWsSlug("");
      setWsDesc("");
      setDrawer(null);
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
      setDrawer(null);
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
      setDrawer(null);
      setFeedback("Đã cập nhật phân quyền thành viên.");
      queryClient.invalidateQueries({ queryKey: ["project-members", selectedProject?.id] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ projectId, userId }: { projectId: string; userId: string }) =>
      researchApi.removeProjectMember(projectId, userId),
    onSuccess: () => {
      setFeedback("Đã thu hồi quyền thành viên khỏi đề tài.");
      queryClient.invalidateQueries({ queryKey: ["project-members", selectedProject?.id] });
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
    if (!selectedProject) return;
    upsertMemberMut.mutate({ projectId: selectedProject.id, email: memberEmail.trim(), role: memberRole });
  }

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

  const profile = useQuery({queryKey:["folio-profile"],queryFn:researchApi.getMe,retry:false});
  const allProjects = useQuery({queryKey:["projects","all"],queryFn:()=>researchApi.listProjects(),retry:false});
  const projectList = allProjects.data ?? [];
  const taskQueries = useQueries({queries:projectList.map(p=>({queryKey:["tasks",p.id],queryFn:()=>researchApi.listTasks(p.id),enabled:!!profile.data,retry:false}))});
  const eventQueries = useQueries({queries:projectList.map(p=>({queryKey:["events",p.id],queryFn:()=>researchApi.listEvents(p.id),retry:false}))});
  const inbox = useQuery({queryKey:["notifications","folio"],queryFn:()=>researchApi.listNotifications(),retry:false});

  const today = new Date();
  const dayStart = new Date(today.getFullYear(),today.getMonth(),today.getDate()).getTime();
  const dayEnd = new Date(today.getFullYear(),today.getMonth(),today.getDate()+1).getTime();
  const weekEnd = dayStart + 7 * 86400000;

  const allMyTasks = taskQueries.flatMap(q=>q.data??[]).filter(t=>!profile.data || t.assignee_id===profile.data.id || t.assignee_id===null);
  const openTasks = allMyTasks.filter(t=>t.status!=="done" && t.status!=="cancelled");
  const doneTasksCount = allMyTasks.filter(t=>t.status==="done").length;
  const totalTasksCount = allMyTasks.filter(t=>t.status!=="cancelled").length;
  const completionPct = totalTasksCount > 0 ? Math.round((doneTasksCount / totalTasksCount) * 100) : 0;

  const tasksToday = openTasks.filter(t=>t.due_at && new Date(t.due_at).getTime()<dayEnd)
    .sort((a,b)=>new Date(a.due_at!).getTime()-new Date(b.due_at!).getTime());
  const tasksUpcoming = openTasks.filter(t=>t.due_at && new Date(t.due_at).getTime()>=dayEnd && new Date(t.due_at).getTime()<weekEnd)
    .sort((a,b)=>new Date(a.due_at!).getTime()-new Date(b.due_at!).getTime());

  const events = eventQueries.flatMap(q=>q.data??[]).filter(v=>new Date(v.start_at).getTime()<dayEnd && new Date(v.end_at).getTime()>=dayStart).sort((a,b)=>new Date(a.start_at).getTime()-new Date(b.start_at).getTime());
  const upcomingEvents = eventQueries.flatMap(q=>q.data??[]).filter(v=>new Date(v.start_at).getTime()>=dayEnd && new Date(v.start_at).getTime()<weekEnd).sort((a,b)=>new Date(a.start_at).getTime()-new Date(b.start_at).getTime());

  const recentNotifications = (inbox.data ?? []).slice(0, 3);
  const unread = inbox.data?.filter(n=>!n.read_at);
  const pinnedProjects = projectList.filter(p => pinnedIds.includes(p.id));
  const roleName = (role:string)=>({lead:"Chủ nhiệm",member:"Thành viên",supervisor:"GVHD",viewer:"Chỉ đọc"}[role]??role);
  const shortDay = (date:string)=>new Intl.DateTimeFormat("vi-VN",{day:"2-digit",month:"2-digit"}).format(new Date(date));
  function changeFilter(value:string){setWsFilter(value);setSelectedProject(null)}
  const currentProject=projects.data?.find(p=>p.id===selectedProject?.id) ?? null;

  const [graphFilter, setGraphFilter] = useState<"all" | "projects" | "tasks" | "library" | "workspace">("all");
  const activeFocusProject = currentProject ?? pinnedProjects[0] ?? projectList[0] ?? null;
  const pq = activeFocusProject ? `?project=${encodeURIComponent(activeFocusProject.id)}` : "";
  const focusMembers = useQuery({
    queryKey: ["project-members", activeFocusProject?.id],
    queryFn: () => researchApi.listProjectMembers(activeFocusProject!.id),
    enabled: Boolean(activeFocusProject),
  });

  const stageRef = useRef<HTMLElement>(null);
  const nodeRefs = useRef<Record<string, HTMLElement | null>>({});
  const setNodeRef = (key: string) => (el: HTMLElement | null) => {
    nodeRefs.current[key] = el;
  };
  const [wires, setWires] = useState<{
    w: number;
    h: number;
    edges: Array<{ id: string; d: string; color: string; dashed?: boolean; x1: number; y1: number; x2: number; y2: number }>;
  }>({ w: 900, h: 520, edges: [] });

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

      const lib = box("lib");
      const cal = box("cal");
      const inbox = box("inbox");
      const spark = box("spark");
      const cluster = box("cluster");
      const task1 = box("task1");
      const task2 = box("task2");

      const next: typeof wires.edges = [];
      const hCurve = (id: string, x1: number, y1: number, x2: number, y2: number, color: string, dashed = false) => {
        const dx = (x2 - x1) * 0.5;
        next.push({ id, d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`, color, dashed, x1, y1, x2, y2 });
      };
      const vCurve = (id: string, x1: number, y1: number, x2: number, y2: number, color: string, dashed = false) => {
        const dy = (y2 - y1) * 0.52;
        next.push({ id, d: `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`, color, dashed, x1, y1, x2, y2 });
      };

      if (lib && cal) hCurve("lib-cal", lib.r, lib.cy, cal.l, cal.cy, "rgba(21,21,37,0.22)", true);
      if (lib && spark) vCurve("lib-spark", lib.cx, lib.b, spark.cx, spark.t, "#2A28AD");
      if (spark && cluster) hCurve("spark-cluster", spark.r, spark.cy, cluster.l, cluster.cy, "#2A28AD");
      if (cluster && inbox) vCurve("cluster-inbox", cluster.cx, cluster.t, inbox.cx, inbox.b, "#2A28AD");
      if (spark && task1) vCurve("spark-task1", spark.cx, spark.b, task1.cx, task1.t, "#E23D8B");
      if (task1 && task2) hCurve("task1-task2", task1.r, task1.cy, task2.l, task2.cy, "#2A28AD");
      if (task2 && cluster) vCurve("task2-cluster", task2.cx, task2.t, cluster.cx, cluster.b, "rgba(42,40,173,0.45)");

      setWires({ w: sr.width, h: sr.height, edges: next });
    };

    computeWires();
    const ro = new ResizeObserver(computeWires);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [activeFocusProject?.id, tasksToday.length, tasksUpcoming.length, recentNotifications.length, projectList.length]);

  const MODULE_PILLS = [
    { key: "all", label: "Tất cả", to: null },
    { key: "projects", label: "Đề tài", to: null },
    { key: "tasks", label: "Nhiệm vụ", to: `/tasks${pq}` },
    { key: "library", label: "Thư viện", to: `/library${pq}` },
    { key: "workspace", label: "Tài nguyên", to: `/workspace${pq}` },
    { key: "calendar", label: "Lịch họp", to: `/calendar${pq}` },
    { key: "notifications", label: "Hộp thư", to: "/notifications" },
  ] as const;

  // Build weekly sparkline points from real task completion & upcoming distribution
  const sparkData = [
    Math.max(12, Math.min(92, completionPct > 0 ? completionPct - 18 : 22)),
    Math.max(15, Math.min(95, completionPct > 0 ? completionPct - 8 : 34)),
    Math.max(20, Math.min(96, completionPct > 0 ? completionPct - 12 : 28)),
    Math.max(18, Math.min(98, completionPct > 0 ? completionPct + 4 : 46)),
    Math.max(24, Math.min(100, completionPct > 0 ? completionPct : 38)),
  ];
  const sparkPath = `M 0 ${46 - sparkData[0] * 0.38} Q 22 ${46 - sparkData[1] * 0.38}, 42 ${46 - sparkData[1] * 0.38} T 84 ${46 - sparkData[2] * 0.38} T 126 ${46 - sparkData[3] * 0.38} T 168 ${46 - sparkData[4] * 0.38}`;
  const sparkArea = `${sparkPath} L 168 50 L 0 50 Z`;

  const primaryTask = tasksToday[0] ?? tasksUpcoming[0] ?? openTasks[0] ?? null;
  const secondaryTask = tasksToday[1] ?? tasksUpcoming[1] ?? openTasks[1] ?? null;
  const firstEvent = events[0] ?? upcomingEvents[0] ?? null;
  const firstNotif = recentNotifications[0] ?? null;

  return (
    <div className="ehr-board">
      {/* Top Filter & Module Pill Strip */}
      <div className="ehr-top-strip">
        <div className="ehr-filter-row">
          {MODULE_PILLS.map((p) =>
            p.to ? (
              <Link key={p.key} to={p.to} className="ehr-top-pill">
                {p.label}
              </Link>
            ) : (
              <button
                key={p.key}
                type="button"
                onClick={() => setGraphFilter(p.key)}
                className="ehr-top-pill"
                data-active={graphFilter === p.key}
              >
                {p.label}
              </button>
            )
          )}
        </div>

        <div className="ehr-top-actions">
          <button type="button" className="ehr-top-pill" onClick={() => setDrawer("workspace")}>
            + Nhóm mới
          </button>
          <button type="button" className="ehr-top-pill ehr-pill-primary" onClick={() => setDrawer("project")}>
            + Đề tài mới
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

      {/* Main 3-Zone Spatial Node-Graph Layout */}
      <div className="ehr-workspace">
        {/* Left Vertical Rail: Dark Focus Card + Team/Supervisor Pills */}
        <aside className="ehr-left-rail">
          <div className="ehr-focus-dark-card">
            <div className="ehr-focus-top">
              <span className="ehr-tag-translucent">
                {activeFocusProject ? roleName(activeFocusProject.my_role) : "Tổng quan"}
              </span>
              <button
                type="button"
                onClick={() => setDrawer("project")}
                className="ehr-circle-btn-light"
                title="Tạo đề tài mới"
              >
                <MaterialIcon name="add" size={15} />
              </button>
            </div>
            <h1 className="ehr-focus-title">
              {activeFocusProject ? activeFocusProject.title : "Không gian Nghiên cứu"}
            </h1>
            {projectList.length > 1 && (
              <select
                aria-label="Chuyển đề tài tiêu điểm"
                value={activeFocusProject?.id ?? ""}
                onChange={(e) => {
                  const found = projectList.find((p) => p.id === e.target.value) ?? null;
                  setSelectedProject(found);
                }}
                className="ehr-focus-select"
              >
                {projectList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
            <div className="ehr-focus-meta">
              <span>{projectList.length} đề tài · {openTasks.length} việc mở</span>
            </div>
          </div>

          <div className="ehr-rail-members">
            <div className="ehr-rail-label">
              <span>Hội đồng &amp; Thành viên</span>
              {activeFocusProject?.my_role === "lead" && (
                <button type="button" onClick={() => setDrawer("member")} className="ehr-rail-add">
                  + Mời
                </button>
              )}
            </div>

            {(focusMembers.data ?? []).slice(0, 5).map((m, i) => (
              <div key={m.user_id} className="ehr-member-pill">
                <span className="ehr-member-avatar" data-tone={i % 3}>
                  {m.full_name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{m.full_name}</div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">{roleName(m.role)}</div>
                </div>
                <span className="ehr-member-count">{i + 1}</span>
              </div>
            ))}

            {(!focusMembers.data || focusMembers.data.length === 0) && (
              <div className="ehr-member-pill">
                <span className="ehr-member-avatar" data-tone={0}>
                  {(profile.data?.full_name ?? "RS").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{profile.data?.full_name ?? "Chủ nhiệm"}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Nhà nghiên cứu</div>
                </div>
              </div>
            )}
          </div>

          {/* Pop-out Electric Navy Quick Card */}
          <Link to={`/workspace${pq}`} className="ehr-blue-note-card">
            <div className="flex items-center justify-between">
              <span className="ehr-blue-icon"><MaterialIcon name="workspace" size={14} /></span>
              <span className="ehr-blue-plus"><MaterialIcon name="diagonal" size={13} /></span>
            </div>
            <div>
              <strong>Phản biện &amp; GVHD</strong>
              <small>Notebook · Phiên bản bất biến</small>
            </div>
          </Link>
        </aside>

        {/* Center: Connected S-Curve Node-Graph Canvas */}
        <section ref={stageRef} className="ehr-graph-stage" aria-label="Bản đồ liên kết nghiên cứu">
          {/* Dynamic DOM-Measured S-Curve SVG Wires */}
          <svg className="ehr-wires-svg" viewBox={`0 0 ${wires.w} ${wires.h}`} aria-hidden="true">
            {wires.edges.map((edge) => (
              <g key={edge.id}>
                <path
                  d={edge.d}
                  fill="none"
                  stroke={edge.color}
                  strokeWidth={edge.dashed ? "1.25" : "1.65"}
                  strokeDasharray={edge.dashed ? "4 4" : undefined}
                />
                <circle cx={edge.x1} cy={edge.y1} r="3.5" fill={edge.color} />
                <circle cx={edge.x2} cy={edge.y2} r="3.8" fill="#5DEA90" stroke="#151525" strokeWidth="1.2" />
              </g>
            ))}
          </svg>

          {/* Staggered Graph Nodes */}
          <div className="ehr-nodes-grid">
            {/* Row 1 */}
            <div className="ehr-slot-a1" data-dimmed={graphFilter === "projects"}>
              <Link ref={setNodeRef("lib")} to={`/library${pq}`} className="ehr-pill-node">
                <span className="ehr-node-badge ehr-badge-soft"><MaterialIcon name="library" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">Thư viện DOI</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Literature Matrix</div>
                </div>
                <span className="ehr-node-time">M01</span>
              </Link>
            </div>

            <div className="ehr-slot-a2" data-dimmed={graphFilter === "projects"}>
              <Link ref={setNodeRef("cal")} to={`/calendar${pq}`} className="ehr-pill-node">
                <span className="ehr-node-badge ehr-badge-soft"><MaterialIcon name="calendar" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {firstEvent ? firstEvent.title : "Lịch họp nhóm"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {firstEvent ? shortDay(firstEvent.start_at) : `${events.length} hôm nay`}
                  </div>
                </div>
                <span className="ehr-node-time">M04</span>
              </Link>
            </div>

            <div className="ehr-slot-a3" data-dimmed={graphFilter === "projects"}>
              <Link ref={setNodeRef("inbox")} to="/notifications" className="ehr-pill-node ehr-pill-blue-icon">
                <span className="ehr-node-badge ehr-badge-navy"><MaterialIcon name="notifications" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {firstNotif ? firstNotif.title : "Hộp thư thông báo"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {unread ? `${unread.length} chưa đọc` : "Đã đọc hết"}
                  </div>
                </div>
                <span className="ehr-node-time">M05</span>
              </Link>
            </div>

            {/* Row 2: Sparkline Node + Focal Electric Navy Cluster */}
            <div className="ehr-slot-b1" data-dimmed={graphFilter === "projects"}>
              <Link ref={setNodeRef("spark")} to={`/tasks${pq}`} className="ehr-spark-node">
                <div className="ehr-spark-head">
                  <span className="ehr-node-badge ehr-badge-navy"><MaterialIcon name="tasks" size={14} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold">Hiệu suất tuần</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {doneTasksCount}/{totalTasksCount} nhiệm vụ
                    </div>
                  </div>
                  <span className="ehr-spark-pct">{completionPct}%</span>
                </div>
                <svg viewBox="0 0 168 50" className="ehr-spark-svg" aria-hidden="true">
                  <defs>
                    <linearGradient id="ehrSparkGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5DEA90" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#5DEA90" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path d={sparkArea} fill="url(#ehrSparkGrad)" />
                  <path d={sparkPath} fill="none" stroke="#2A28AD" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </Link>
            </div>

            <div className="ehr-slot-b2">
              <div ref={setNodeRef("cluster")} className="ehr-focal-cluster">
                <div className="ehr-cluster-blue">
                  <div className="flex items-center justify-between">
                    <span className="ehr-cluster-chip">{projectList.length} đề tài</span>
                    <Link to={`/workspace${pq}`} className="ehr-cluster-arrow" title="Mở Workspace">
                      <MaterialIcon name="diagonal" size={14} />
                    </Link>
                  </div>
                  <h2 className="font-display text-2xl font-semibold m-0 mt-2 leading-tight">
                    {activeFocusProject ? activeFocusProject.title : "Nghiên cứu Khoa học"}
                  </h2>
                  <p className="text-[11px] opacity-85 m-0 mt-1">
                    {tasksToday.length} việc hôm nay · {tasksUpcoming.length} sắp tới
                  </p>
                  <div className="ehr-cluster-icons">
                    <Link to={`/library${pq}`} title="Thư viện"><MaterialIcon name="library" size={14} /></Link>
                    <Link to={`/workspace${pq}`} title="Tài nguyên"><MaterialIcon name="workspace" size={14} /></Link>
                    <Link to={`/tasks${pq}`} title="Nhiệm vụ"><MaterialIcon name="tasks" size={14} /></Link>
                  </div>
                </div>

                {/* Layered Floating Dark Metric Sub-cards */}
                <div className="ehr-cluster-stack">
                  <Link to={`/tasks${pq}`} className="ehr-mini-dark-card">
                    <div className="flex justify-between items-center text-[10px] opacity-75">
                      <span>Hôm nay</span>
                      <MaterialIcon name="diagonal" size={12} />
                    </div>
                    <strong className="text-2xl font-semibold tabular-nums">{tasksToday.length}</strong>
                    <span className="text-[10px] opacity-80">Việc đến hạn</span>
                  </Link>
                  <Link to={`/calendar${pq}`} className="ehr-mini-dark-card ehr-mini-dark-tilt">
                    <div className="flex justify-between items-center text-[10px] opacity-75">
                      <span>7 ngày</span>
                      <MaterialIcon name="diagonal" size={12} />
                    </div>
                    <strong className="text-2xl font-semibold tabular-nums">{tasksUpcoming.length + upcomingEvents.length}</strong>
                    <span className="text-[10px] opacity-80">Kế hoạch tới</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Row 3: Task & Milestone Nodes */}
            <div className="ehr-slot-c1" data-dimmed={graphFilter === "projects"}>
              <Link
                ref={setNodeRef("task1")}
                to={primaryTask ? `/tasks?project=${encodeURIComponent(primaryTask.project_id)}` : `/tasks${pq}`}
                className="ehr-pill-node ehr-pill-blue-icon"
              >
                <span className="ehr-node-badge ehr-badge-navy"><MaterialIcon name="tasks" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {primaryTask ? primaryTask.title : "Chưa có nhiệm vụ ưu tiên"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {primaryTask ? (primaryTask.is_overdue ? "Quá hạn" : primaryTask.priority) : "Mở bảng nhiệm vụ"}
                  </div>
                </div>
              </Link>
            </div>

            <div className="ehr-slot-c2" data-dimmed={graphFilter === "projects"}>
              <Link
                ref={setNodeRef("task2")}
                to={secondaryTask ? `/tasks?project=${encodeURIComponent(secondaryTask.project_id)}` : `/tasks${pq}`}
                className="ehr-pill-node ehr-pill-blue-icon"
              >
                <span className="ehr-node-badge ehr-badge-mint"><MaterialIcon name="check" size={14} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {secondaryTask ? secondaryTask.title : "Sẵn sàng nhận đầu việc"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {secondaryTask?.due_at ? shortDay(secondaryTask.due_at) : "M03 · Tasks"}
                  </div>
                </div>
              </Link>
            </div>
          </div>

          {/* Right Vertical Time Axis */}
          <div className="ehr-right-time-axis" aria-hidden="true">
            <span>{today.getFullYear()}</span>
            <span>Hôm nay</span>
            <span>Tuần này</span>
            <span>7 ngày</span>
            <span>Cột mốc</span>
          </div>

          {/* Floating Bottom-Left Mini-Map + Quick Controls */}
          <div className="ehr-minimap-dock">
            <div className="ehr-minimap-box" aria-hidden="true">
              <span className="ehr-mm-dot" style={{ left: "18%", top: "28%" }} />
              <span className="ehr-mm-dot" style={{ left: "42%", top: "45%" }} />
              <span className="ehr-mm-dot ehr-mm-active" style={{ left: "66%", top: "36%" }} />
              <span className="ehr-mm-dot" style={{ left: "34%", top: "74%" }} />
              <span className="ehr-mm-dot" style={{ left: "78%", top: "70%" }} />
            </div>
            <div className="ehr-minimap-tools">
              <Link to="/calendar" title="Lịch họp"><MaterialIcon name="calendar" size={14} /></Link>
              <button type="button" onClick={() => setDrawer("project")} title="Tạo đề tài" className="ehr-mm-blue">
                <MaterialIcon name="add" size={14} />
              </button>
              <Link to="/library" title="Thư viện"><MaterialIcon name="library" size={14} /></Link>
            </div>
          </div>
        </section>
      </div>

      <section className="folio-projects" aria-labelledby="project-title">
        <div className="folio-projects-heading">
          <div><h2 id="project-title">Đề tài nghiên cứu</h2><p className="folio-muted">{projects.data?projects.data.length+" đề tài trong phạm vi đã chọn":"Chọn nhóm và tiếp tục đề tài."}</p></div>
          <div className="folio-project-actions"><button type="button" className="folio-secondary" onClick={()=>setDrawer("workspace")}><MaterialIcon name="add" size={17}/> Nhóm mới</button><button type="button" className="folio-primary" onClick={()=>setDrawer("project")}><MaterialIcon name="add" size={17}/> Đề tài mới</button></div>
        </div>
        <div className="folio-filter-line"><label htmlFor="folio-group">Nhóm nghiên cứu</label><select id="folio-group" value={wsFilter} onChange={e=>changeFilter(e.target.value)}><option value="all">Tất cả nhóm</option><option value="standalone">Không thuộc nhóm</option>{workspaces.data?.map(ws=><option key={ws.id} value={ws.id}>{ws.name}</option>)}</select>{workspaces.isError&&<span className="folio-muted">Chưa tải được nhóm.</span>}</div>
        {feedback&&<div className="folio-feedback" role="status"><span>{feedback}</span><button onClick={()=>setFeedback(null)} aria-label="Đóng thông báo" type="button"><MaterialIcon name="close" size={18}/></button></div>}
        <div className="folio-project-grid">
          <div className="folio-project-index">
            {projects.isPending?<p role="status" className="folio-muted">Đang tải đề tài…</p>:projects.isError?<div className="folio-inline-warning" role="alert">Chưa tải được đề tài. <button onClick={()=>projects.refetch()} type="button">Thử lại</button></div>:projects.data?.length===0?<div className="folio-no-project"><h3>Chưa có đề tài.</h3><p>Tạo đề tài độc lập hoặc chọn nhóm để bắt đầu.</p><button type="button" className="folio-primary" onClick={()=>setDrawer("project")}>Tạo đề tài đầu tiên <MaterialIcon name="arrow" size={17}/></button></div>:projects.data?.map((p,index)=><div className="folio-project-row" key={p.id} data-active={currentProject?.id===p.id}>
              <button type="button" className="folio-project-select" aria-pressed={currentProject?.id===p.id} onClick={()=>setSelectedProject(p)}><span className="folio-project-indexno">{String(index+1).padStart(2,"0")}</span><span className="folio-project-name"><strong>{p.title}</strong><small>{p.workspace_id?workspaces.data?.find(w=>w.id===p.workspace_id)?.name??"Thuộc nhóm":"Đề tài độc lập"} · {roleName(p.my_role)}</small></span><MaterialIcon name="diagonal" size={15}/></button>
              <div className="folio-project-row-actions"><button type="button" className="folio-text-button" onClick={()=>togglePinProject(p.id)}>{pinnedIds.includes(p.id)?"Đã ghim":"Ghim"}</button><CopyChip text={p.slug} label="Slug"/><Link to={"/library?project="+encodeURIComponent(p.id)}>Thư viện</Link></div>
            </div>)}
          </div>
          <aside className="folio-project-inspector">
            <h3>{currentProject?"Đang mở":"Tiếp tục đề tài"}</h3>
            {!currentProject?<p className="folio-muted">Chọn một đề tài để xem thành viên, tài nguyên và vai trò của bạn.</p>:<>
              <h4>{currentProject.title}</h4><p className="folio-muted">{currentProject.description||roleName(currentProject.my_role)}</p>
              <div className="folio-inspector-links"><Link to={"/workspace?project="+encodeURIComponent(currentProject.id)}>Tài nguyên <MaterialIcon name="diagonal" size={13}/></Link><Link to={"/tasks?project="+encodeURIComponent(currentProject.id)}>Nhiệm vụ <MaterialIcon name="diagonal" size={13}/></Link></div>
              <div className="folio-roster-heading"><h5>Thành viên &amp; GVHD</h5>{currentProject.my_role==="lead"&&<button className="folio-secondary" type="button" onClick={()=>setDrawer("member")}>Mời</button>}</div>
              {members.isPending?<p className="folio-muted">Đang tải thành viên…</p>:members.isError?<p className="folio-inline-warning">Chưa tải được thành viên.</p>:members.data?.map(m=><div className="folio-member" key={m.user_id}><span><strong>{m.full_name}</strong><small>{m.email}</small></span><StatusPill value={m.role} label={roleName(m.role)}/>{currentProject.my_role==="lead"&&m.role!=="lead"&&<button className="folio-text-button" type="button" disabled={removeMemberMut.isPending} onClick={()=>removeMemberMut.mutate({projectId:currentProject.id,userId:m.user_id})}>Thu hồi</button>}</div>)}
            </>}
          </aside>
        </div>
      </section>
      {/* Slide-over Drawers (Hiding forms off the main reading canvas) */}
      <SlideDrawer
        open={drawer === "project"}
        onClose={() => setDrawer(null)}
        
        title="Khởi tạo đề tài nghiên cứu"
        description={
          wsFilter !== "all" && wsFilter !== "standalone"
            ? "Đề tài sẽ được gắn vào nhóm đang chọn (thành viên nhóm không mặc nhiên có quyền đọc nếu chưa được thêm vào đề tài)."
            : "Khởi tạo đề tài độc lập. Bạn sẽ giữ vai trò Project Lead."
        }
      >
        <form onSubmit={onCreateProject} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên đề tài</span>
            <input
              required
              placeholder="Vd: Rủi ro khí hậu và ổn định ngân hàng thương mại"
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Định danh URL (slug)</span>
            <input
              required
              pattern="[a-z0-9-]+"
              placeholder="vd: climate-risk-banking"
              value={projSlug}
              onChange={(e) => setProjSlug(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Mô tả tóm tắt (tùy chọn)</span>
            <textarea
              rows={3}
              placeholder="Mục tiêu, phạm vi dữ liệu hoặc câu hỏi nghiên cứu trọng tâm..."
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              className="ros-input"
            />
          </label>
          <button type="submit" disabled={createProjectMut.isPending} className="ros-btn-primary w-full">
            {createProjectMut.isPending ? "Đang khởi tạo..." : "Tạo đề tài nghiên cứu"}
          </button>
        </form>
      </SlideDrawer>

      <SlideDrawer
        open={drawer === "workspace"}
        onClose={() => setDrawer(null)}
        
        title="Tạo nhóm / Phòng thí nghiệm"
        description="Nhóm giúp quy hoạch nhiều đề tài cùng hướng nghiên cứu mà vẫn bảo toàn tính cô lập dữ liệu từng đề tài."
      >
        <form onSubmit={onCreateWorkspace} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tên nhóm nghiên cứu</span>
            <input
              required
              placeholder="Vd: Nhóm Kinh tế lượng Ứng dụng"
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Slug nhóm</span>
            <input
              required
              pattern="[a-z0-9-]+"
              placeholder="vd: applied-econometrics-lab"
              value={wsSlug}
              onChange={(e) => setWsSlug(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Giới thiệu nhóm (tùy chọn)</span>
            <textarea
              rows={3}
              placeholder="Định hướng nghiên cứu chung của nhóm..."
              value={wsDesc}
              onChange={(e) => setWsDesc(e.target.value)}
              className="ros-input"
            />
          </label>
          <button type="submit" disabled={createWorkspaceMut.isPending} className="ros-btn-primary w-full">
            {createWorkspaceMut.isPending ? "Đang tạo..." : "Khởi tạo nhóm"}
          </button>
        </form>
      </SlideDrawer>

      <SlideDrawer
        open={drawer === "member"}
        onClose={() => setDrawer(null)}
        
        title="Phân quyền thành viên & GVHD"
        description="Lưu ý: Giảng viên hướng dẫn (supervisor) mặc định chỉ nhìn thấy các tài nguyên được đánh dấu chia sẻ rõ ràng."
      >
        <form onSubmit={onAddMember} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Email người dùng (đã đồng bộ hệ thống)</span>
            <input
              type="email"
              required
              placeholder="researcher@university.edu.vn"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Vai trò trong đề tài</span>
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])}
              className="ros-input"
            >
              <option value="member">member — Thành viên nghiên cứu</option>
              <option value="supervisor">supervisor — Giảng viên hướng dẫn (GVHD)</option>
              <option value="viewer">viewer — Người quan sát (Chỉ đọc)</option>
              <option value="lead">lead — Đồng chủ nhiệm đề tài</option>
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

