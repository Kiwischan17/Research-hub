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

      const s1 = box("s1");
      const s2 = box("s2");
      const s3 = box("s3");
      const s4 = box("s4");

      const next: typeof wires.edges = [];
      const diagCurve = (id: string, x1: number, y1: number, x2: number, y2: number, color: string) => {
        const dx = (x2 - x1) * 0.45;
        const dy = (y2 - y1) * 0.15;
        next.push({ id, d: `M ${x1} ${y1} C ${x1 + dx} ${y1 + dy}, ${x2 - dx} ${y2 - dy}, ${x2} ${y2}`, color, x1, y1, x2, y2 });
      };

      if (s1 && s2) diagCurve("river-1-2", s1.cx, s1.cy, s2.cx, s2.cy, "#2A28AD");
      if (s2 && s3) diagCurve("river-2-3", s2.cx, s2.cy, s3.cx, s3.cy, "#1E7A52");
      if (s3 && s4) diagCurve("river-3-4", s3.cx, s3.cy, s4.cx, s4.cy, "#E23D8B");

      setWires({ w: sr.width, h: sr.height, edges: next });
    };

    computeWires();
    const ro = new ResizeObserver(computeWires);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [activeId, pov, horizon, visibleResources.length, horizonTasks.length, feedbackIssues.length]);

  const hasTaskData = totalTasksCount > 0;
  const sparkData = hasTaskData
    ? [
        Math.max(12, completionPct - 18),
        Math.max(18, completionPct - 8),
        Math.max(15, completionPct - 12),
        Math.max(22, completionPct + 4),
        completionPct,
      ]
    : [];
  const sparkPath = hasTaskData
    ? `M 0 ${38 - sparkData[0] * 0.3} Q 22 ${38 - sparkData[1] * 0.3}, 42 ${38 - sparkData[1] * 0.3} T 84 ${38 - sparkData[2] * 0.3} T 126 ${38 - sparkData[3] * 0.3} T 168 ${38 - sparkData[4] * 0.3}`
    : "";

  return (
    <div className="river-shell">
      {/* Quiet Top Bar: Pinned Selector + Marginalia Module Links + Project Manager */}
      <header className="river-topbar">
        <div className="river-pinned-row" aria-label="Đề tài trọng tâm">
          <span className="river-kicker">Trọng tâm</span>
          {(pinnedProjects.length > 0 ? pinnedProjects : projectList).slice(0, 4).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedProject(p)}
              className="river-project-tab"
              data-active={activeId === p.id}
            >
              {p.title}
            </button>
          ))}
        </div>

        <div className="river-marginalia-nav">
          <Link to={`/library${pq}`} className="river-margin-link">
            Thư viện ({papers.length})
          </Link>
          <span aria-hidden="true">·</span>
          <Link to={`/calendar${pq}`} className="river-margin-link">
            {firstEvent ? firstEvent.title : `Lịch (${eventsToday.length})`}
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/notifications" className="river-margin-link">
            Hộp thư ({unread.length})
          </Link>
          <button type="button" onClick={() => setDrawer("manage")} className="river-manage-pill">
            <MaterialIcon name="folder" size={14} />
            <span>Quản lý dự án</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div className="folio-feedback" role="status">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} aria-label="Đóng thông báo" type="button">
            <MaterialIcon name="close" size={16} />
          </button>
        </div>
      )}

      {/* Open Editorial Canvas: River Monograph Structure + Orbital Astrolabe Art */}
      <section ref={stageRef} className="river-canvas" aria-label="Dòng chảy không gian nghiên cứu">
        {/* Orbital Astrolabe SVG Backdrop (Mathematical Surrealism) */}
        <svg className="river-astrolabe-svg" viewBox="0 0 1200 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <ellipse cx="640" cy="310" rx="460" ry="175" transform="rotate(-14 640 310)" fill="none" stroke="rgba(42,40,173,0.10)" strokeWidth="1" />
          <ellipse cx="640" cy="310" rx="310" ry="118" transform="rotate(-14 640 310)" fill="none" stroke="rgba(93,234,144,0.22)" strokeWidth="1" strokeDasharray="5 6" />
          <circle cx="640" cy="310" r="240" fill="none" stroke="rgba(21,21,37,0.05)" strokeWidth="1" />
          {/* Orbital celestial ticks */}
          <circle cx="218" cy="402" r="3" fill="#E23D8B" fillOpacity="0.55" />
          <circle cx="1062" cy="218" r="3.5" fill="#5DEA90" fillOpacity="0.8" />
        </svg>

        {/* Primary Diagonal Bezier River */}
        <svg key={`${activeId}-${pov}-${horizon}`} className="river-wires-svg" viewBox={`0 0 ${wires.w} ${wires.h}`} aria-hidden="true">
          {wires.edges.map((edge) => (
            <path key={edge.id} d={edge.d} fill="none" stroke={edge.color} strokeWidth="1.75" className="river-wire-anim" />
          ))}
        </svg>

        <div className="river-composition">
          {/* Left Floating Margin: User Character + POV Tabs + Council (No Boxes) */}
          <aside className="river-margin-col">
            <div className="river-user-lockup">
              <svg viewBox="0 0 72 72" className="w-14 h-14 shrink-0" aria-hidden="true">
                <circle cx="36" cy="36" r="32" fill="none" stroke="#2A28AD" strokeWidth="1.2" strokeDasharray="3 4" />
                <ellipse cx="36" cy="36" rx="28" ry="11" transform="rotate(-18 36 36)" fill="none" stroke="#5DEA90" strokeWidth="1.5" />
                <circle cx="36" cy="26" r="8.5" fill="#151525" />
                <path d="M20 55 C20 42, 52 42, 52 55" fill="#E23D8B" />
                <circle cx="58" cy="23" r="3" fill="#FBF09E" stroke="#151525" strokeWidth="1" />
              </svg>
              <div className="min-w-0">
                <span className="river-eyebrow">Nhà nghiên cứu</span>
                <div className="font-display text-2xl font-semibold leading-tight truncate">
                  {profile.data?.full_name ?? "ResearchOS"}
                </div>
              </div>
            </div>

            <div className="river-pov-strip" role="group" aria-label="Góc nhìn vai trò">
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
                  className="river-pov-tab"
                  data-active={pov === tab.id}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="river-pov-note">
              {pov === "lead" && "Điều phối đề tài, tiến độ chung và rà soát phản biện."}
              {pov === "member" && "Tập trung đầu việc cá nhân, tài liệu đọc và hạn nộp."}
              {pov === "supervisor" && "Chỉ xem tài nguyên chia sẻ GVHD và vấn đề chờ góp ý."}
            </p>

            <div className="river-people-strip">
              <div className="river-people-head">
                <span>Hội đồng ({focusMembers.data?.length ?? 0})</span>
                {activeFocusProject?.my_role === "lead" && (
                  <button type="button" onClick={() => setDrawer("member")} className="river-inline-action">
                    + Mời
                  </button>
                )}
              </div>
              <div className="river-avatars-row">
                {(focusMembers.data ?? []).slice(0, 5).map((m, i) => (
                  <span key={m.user_id} className="river-avatar-dot" data-tone={i % 3} title={`${m.full_name} (${roleName(m.role)})`}>
                    {m.full_name.slice(0, 2).toUpperCase()}
                  </span>
                ))}
                {(!focusMembers.data || focusMembers.data.length === 0) && (
                  <span className="text-[11px] text-[var(--text-muted)]">Chưa có thành viên khác</span>
                )}
              </div>
            </div>
          </aside>

          {/* Station 01 (Upper-Left): Compact Project Anchor (Zero Box) */}
          <div className="river-station river-pos-1">
            <span ref={setNodeRef("s1")} className="river-node-orb river-orb-navy">01</span>
            {activeFocusProject ? (
              <div className="river-station-content">
                <div className="river-station-meta">
                  <span>{pinnedIds.includes(activeId) ? "Dự án đã ghim" : "Dự án trọng tâm"}</span>
                  <span>·</span>
                  <span>{roleName(activeFocusProject.my_role)}</span>
                  <button type="button" onClick={() => togglePinProject(activeFocusProject.id)} className="river-inline-action">
                    {pinnedIds.includes(activeId) ? "Bỏ ghim" : "Ghim"}
                  </button>
                </div>
                <h1 className="river-hero-title">{activeFocusProject.title}</h1>
                {activeFocusProject.description && (
                  <p className="river-station-desc">{activeFocusProject.description}</p>
                )}
              </div>
            ) : (
              <div className="river-station-content">
                <span className="river-station-meta">Trang trắng nghiên cứu</span>
                <h1 className="river-hero-title">Một giả thuyết đang chờ khởi tạo.</h1>
                <p className="river-station-desc">Tạo đề tài đầu tiên để kết nối tài liệu, dữ liệu và lộ trình thực nghiệm.</p>
                <button type="button" onClick={() => setDrawer("project")} className="river-cta-pill">
                  <MaterialIcon name="add" size={15} />
                  <span>Khởi tạo đề tài</span>
                </button>
              </div>
            )}
          </div>

          {/* Station 02 (Mid-Left): Connected Resources (Borderless Hairlines) */}
          <div className="river-station river-pos-2">
            <span ref={setNodeRef("s2")} className="river-node-orb river-orb-mint">02</span>
            <div className="river-station-content">
              <div className="river-station-head">
                <h2>Tài nguyên &amp; Tài liệu</h2>
                <Link to={`/workspace${pq}`} className="river-inline-action">Mở kho →</Link>
              </div>
              <div className="river-hairline-rows">
                {visibleResources.slice(0, 3).map((r) => (
                  <Link key={r.id} to={`/workspace${pq}`} className="river-row-link">
                    <span className="truncate">{r.title}</span>
                    <span className="river-row-tag">{r.resource_type}</span>
                  </Link>
                ))}
                {papers.slice(0, Math.max(0, 3 - visibleResources.length)).map((p) => (
                  <Link key={p.id} to={`/library${pq}`} className="river-row-link">
                    <span className="truncate">{p.title}</span>
                    <span className="river-row-tag">{p.published_year ?? "DOI"}</span>
                  </Link>
                ))}
                {visibleResources.length === 0 && papers.length === 0 && (
                  <Link to={`/library${pq}`} className="river-row-link river-row-muted">
                    <span>Chưa có báo, thuyết minh hoặc dữ liệu nào</span>
                    <span className="river-row-tag">+ Thêm</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Station 03 (Mid-Right): Long Slim Horizon Task Bar + Real-Only Sparkline */}
          <div className="river-station river-pos-3">
            <span ref={setNodeRef("s3")} className="river-node-orb river-orb-dark">03</span>
            <div className="river-station-content">
              <div className="river-station-head">
                <h2>Nhiệm vụ</h2>
                <div className="river-horizon-switch">
                  {(
                    [
                      { id: "day", label: "Ngày" },
                      { id: "week", label: "Tuần" },
                      { id: "month", label: "Tháng" },
                    ] as const
                  ).map((h) => (
                    <button key={h.id} type="button" onClick={() => setHorizon(h.id)} data-active={horizon === h.id}>
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              {hasTaskData && (
                <div className="river-progress-strip">
                  <svg viewBox="0 0 168 42" className="w-28 h-8 shrink-0" aria-hidden="true">
                    <path d={sparkPath} fill="none" stroke="#2A28AD" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                  <span className="text-xs font-semibold tabular-nums text-[#2A28AD]">
                    {doneTasksCount}/{totalTasksCount} hoàn thành ({completionPct}%)
                  </span>
                </div>
              )}

              <div className="river-hairline-rows">
                {horizonTasks.slice(0, 3).map((t) => (
                  <Link key={t.id} to={`/tasks${pq}`} className="river-row-link">
                    <span className="truncate">{t.title}</span>
                    <span className="river-row-tag">{t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : t.priority}</span>
                  </Link>
                ))}
                {horizonTasks.length === 0 && (
                  <Link to={`/tasks${pq}`} className="river-row-link river-row-muted">
                    <span>Không có việc đến hạn trong khung {horizon === "day" ? "hôm nay" : horizon === "week" ? "tuần này" : "tháng này"}</span>
                    <span className="river-row-tag">Mở M03</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Station 04 (Lower-Right Terminus): Feedback & Tagged Updates */}
          <div className="river-station river-pos-4">
            <span ref={setNodeRef("s4")} className="river-node-orb river-orb-pink">04</span>
            <div className="river-station-content">
              <div className="river-station-head">
                <h2>Chờ Feedback &amp; Cập nhật</h2>
                <Link to={`/workspace${pq}`} className="river-inline-action">Phản biện →</Link>
              </div>
              <div className="river-hairline-rows">
                {feedbackIssues.slice(0, 2).map((iss) => (
                  <Link key={iss.id} to={`/workspace${pq}`} className="river-row-link">
                    <span className="truncate">{iss.code}: {iss.title}</span>
                    <span className="river-row-tag">{iss.status}</span>
                  </Link>
                ))}
                {recentNotifications.slice(0, 2).map((n) => (
                  <Link key={n.id} to="/notifications" className="river-row-link">
                    <span className="truncate">{n.title}</span>
                    <span className="river-row-tag">{!n.read_at ? "Mới" : "Đã xem"}</span>
                  </Link>
                ))}
                {feedbackIssues.length === 0 && recentNotifications.length === 0 && (
                  <Link to={`/workspace${pq}`} className="river-row-link river-row-muted">
                    <span>Chưa có thảo luận hoặc thông báo chờ phản hồi</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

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
