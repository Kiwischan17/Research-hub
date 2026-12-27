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
  const [horizon, setHorizon] = useState<TimeHorizon>("day");
  const [inspected, setInspected] = useState<InspectorItem | null>(null);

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

  const activeIdx = projectList.findIndex((p) => p.id === activeId);
  const projectTasks = activeIdx >= 0 ? taskQueries[activeIdx]?.data ?? [] : [];
  const projectMilestones = activeIdx >= 0 ? milestoneQueries[activeIdx]?.data ?? [] : [];

  const scopedTasks =
    pov === "member" && profile.data
      ? projectTasks.filter((t) => t.assignee_id === profile.data?.id || t.assignee_id === null)
      : projectTasks;
  const openTasks = scopedTasks.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const horizonLimit = horizon === "day" ? dayEnd : horizon === "week" ? weekEnd : monthEnd;

  const timelineNodes = openTasks
    .filter((t) => !t.due_at || new Date(t.due_at).getTime() <= horizonLimit)
    .sort((a, b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity))
    .slice(0, 5);

  const allResources = focusResources.data ?? [];
  const visibleResources =
    pov === "supervisor" ? allResources.filter((r) => r.share_scope === "shared_with_supervisor") : allResources;
  const papers = focusLibrary.data ?? [];
  const allIssues = focusIssues.data ?? [];
  const feedbackIssues =
    pov === "supervisor"
      ? allIssues.filter((i) => i.status === "waiting_supervisor" || i.status === "discussing")
      : allIssues;
  const unreadNotifs = (inbox.data ?? []).filter((n) => !n.read_at);

  const roleName = (role: string) => ({ lead: "Chủ nhiệm", member: "Thành viên", supervisor: "GVHD", viewer: "Chỉ đọc" }[role] ?? role);
  const shortDay = (date: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(new Date(date));

  // Build dynamic context branches for each task row (from real project data)
  const contextBranches = [
    ...visibleResources.slice(0, 2).map((r) => ({
      id: `res-${r.id}`,
      kind: r.resource_type,
      tagClass: "linq-tag-mint",
      title: r.title,
      detail: `Phạm vi: ${r.share_scope}`,
      to: `/workspace${pq}`,
      actionLabel: "Mở trong Workspace",
    })),
    ...papers.slice(0, 1).map((p) => ({
      id: `pap-${p.id}`,
      kind: "Bài báo DOI",
      tagClass: "linq-tag-yellow",
      title: p.title,
      detail: p.doi ? `DOI: ${p.doi}` : `${p.published_year ?? "Thư viện"}`,
      to: `/library${pq}`,
      actionLabel: "Mở Literature Matrix",
    })),
    ...feedbackIssues.slice(0, 1).map((iss) => ({
      id: `iss-${iss.id}`,
      kind: `Issue ${iss.code}`,
      tagClass: "linq-tag-pink",
      title: iss.title,
      detail: `Trạng thái: ${iss.status}`,
      to: `/workspace${pq}`,
      actionLabel: "Mở luồng phản biện",
    })),
  ];

  // Dynamic DOM-measured LINQ Bezier wires
  const canvasRef = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<{ w: number; h: number; paths: Array<{ d: string; color: string }> }>({
    w: 900,
    h: 560,
    paths: [],
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const cr = canvas.getBoundingClientRect();
      if (cr.width < 10 || cr.height < 10) return;
      const next: Array<{ d: string; color: string }> = [];

      const anchors = Array.from(canvas.querySelectorAll<HTMLElement>("[data-linq-node]"));
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i].getBoundingClientRect();
        const b = anchors[i + 1].getBoundingClientRect();
        const x1 = a.left + 16 - cr.left;
        const y1 = a.bottom - cr.top;
        const x2 = b.left + 16 - cr.left;
        const y2 = b.top - cr.top;
        next.push({ d: `M ${x1} ${y1} L ${x2} ${y2}`, color: "#2A28AD" });
      }

      // Connect first active task node to its right-side context nodes
      const firstAnchor = anchors[1] ?? anchors[0];
      if (firstAnchor) {
        const ar = firstAnchor.getBoundingClientRect();
        const sx = ar.right - cr.left;
        const sy = ar.top + ar.height / 2 - cr.top;
        const targets = Array.from(canvas.querySelectorAll<HTMLElement>("[data-linq-branch]"));
        targets.forEach((t, idx) => {
          const tr = t.getBoundingClientRect();
          const ex = tr.left - cr.left;
          const ey = tr.top + tr.height / 2 - cr.top;
          const dx = (ex - sx) * 0.5;
          const color = idx === 0 ? "#5DEA90" : idx === targets.length - 1 ? "#E23D8B" : "#6D6BFF";
          next.push({ d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`, color });
        });
      }

      setWires({ w: cr.width, h: cr.height, paths: next });
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [activeId, pov, horizon, timelineNodes.length, contextBranches.length]);

  const currentInspector: InspectorItem = inspected ?? {
    kind: activeFocusProject ? "Dự án trọng tâm" : "ResearchOS",
    title: activeFocusProject ? activeFocusProject.title : "Chưa có đề tài",
    subtitle: activeFocusProject ? `Vai trò: ${roleName(activeFocusProject.my_role)}` : "Khởi tạo dự án đầu tiên",
    detail:
      activeFocusProject?.description ||
      `${openTasks.length} đầu việc đang mở · ${visibleResources.length} tài nguyên · ${papers.length} ấn phẩm trong thư viện.`,
    to: activeFocusProject ? `/workspace${pq}` : "/",
    actionLabel: activeFocusProject ? "Mở không gian tài nguyên →" : "Mở Quản lý dự án",
  };

  return (
    <div className="linq-shell">
      {/* Slim Top Context Strip */}
      <header className="linq-topbar">
        <div className="linq-project-tabs">
          <span className="linq-kicker">Dự án:</span>
          {(pinnedProjects.length > 0 ? pinnedProjects : projectList).slice(0, 4).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedProject(p);
                setInspected(null);
              }}
              className="linq-tab-btn"
              data-active={activeId === p.id}
            >
              {p.title}
            </button>
          ))}
        </div>

        <div className="linq-top-right">
          <Link to="/notifications" className="linq-inbox-badge">
            <span>Hộp thư</span>
            <strong>{unreadNotifs.length}</strong>
          </Link>
          <button type="button" onClick={() => setDrawer("manage")} className="linq-manage-btn">
            <MaterialIcon name="folder" size={14} />
            <span>Quản lý dự án ({projectList.length})</span>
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

      {/* 3-Zone LINQ Matte Workspace: Left Palette | Center Matte Node Canvas | Right Properties */}
      <div className="linq-workspace">
        {/* Left Floating Matte Palette */}
        <aside className="linq-palette">
          <div className="linq-palette-section">
            <div className="linq-palette-label">Góc nhìn vai trò</div>
            {(
              [
                { id: "lead", label: "Leader", desc: "Điều phối & Duyệt" },
                { id: "member", label: "Member", desc: "Việc được giao" },
                { id: "supervisor", label: "Mentor", desc: "Giám sát GVHD" },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setPov(r.id);
                  setInspected(null);
                }}
                className="linq-palette-item"
                data-active={pov === r.id}
              >
                <strong>{r.label}</strong>
                <span>{r.desc}</span>
              </button>
            ))}
          </div>

          <div className="linq-palette-section">
            <div className="linq-palette-label">Nhịp thời gian</div>
            <div className="linq-horizon-group">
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
                  className="linq-horizon-btn"
                  data-active={horizon === h.id}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div className="linq-palette-section">
            <div className="linq-palette-head">
              <span className="linq-palette-label">Thành viên ({focusMembers.data?.length ?? 0})</span>
              {activeFocusProject?.my_role === "lead" && (
                <button type="button" onClick={() => setDrawer("member")} className="linq-inline-link">
                  + Mời
                </button>
              )}
            </div>
            {(focusMembers.data ?? []).slice(0, 4).map((m) => (
              <div key={m.user_id} className="linq-member-item">
                <span className="linq-member-dot">{m.full_name.slice(0, 2).toUpperCase()}</span>
                <span className="truncate text-xs">{m.full_name}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* Center Flat Matte Node-Graph Canvas */}
        <section className="linq-canvas" aria-label="Bản đồ quy trình nghiên cứu">
          <div ref={canvasRef} className="linq-canvas-stage">
          <svg className="linq-wires-svg" viewBox={`0 0 ${wires.w} ${wires.h}`} aria-hidden="true">
            {wires.paths.map((p, idx) => (
              <path key={idx} d={p.d} fill="none" stroke={p.color} strokeWidth="1.5" />
            ))}
          </svg>

          {!activeFocusProject ? (
            <div className="linq-empty">
              <h2>Một trang trắng đang chờ giả thuyết đầu tiên.</h2>
              <p>Chưa có đề tài nào được khởi tạo. Mở Quản lý dự án để tạo đề tài và bắt đầu nối ngữ cảnh nghiên cứu.</p>
              <button type="button" onClick={() => setDrawer("project")} className="linq-cta-btn">
                + Khởi tạo đề tài
              </button>
            </div>
          ) : (
            <div className="linq-graph-layout">
              {/* Left Pipeline Column: Project Origin + Sequential Tasks */}
              <div className="linq-spine-col">
                <button
                  type="button"
                  data-linq-node="project"
                  onClick={() =>
                    setInspected({
                      kind: "Dự án",
                      title: activeFocusProject.title,
                      subtitle: `Vai trò: ${roleName(activeFocusProject.my_role)}`,
                      detail: activeFocusProject.description || "Dự án nghiên cứu khoa học đang hoạt động.",
                      to: `/workspace${pq}`,
                      actionLabel: "Mở Workspace dự án →",
                    })
                  }
                  className="linq-node-pill linq-node-origin"
                >
                  <span className="linq-hex">00</span>
                  <span className="truncate font-semibold">{activeFocusProject.title}</span>
                  <span className="linq-tag linq-tag-navy">{roleName(activeFocusProject.my_role)}</span>
                </button>

                {timelineNodes.length === 0 ? (
                  <div className="linq-calm-note">
                    <strong>Nhịp độ {horizon === "day" ? "hôm nay" : horizon === "week" ? "tuần này" : "tháng này"} đang thoáng.</strong>
                    <span>Chưa có đầu việc đến hạn trong khung thời gian này.</span>
                  </div>
                ) : (
                  timelineNodes.map((t, idx) => (
                    <button
                      key={t.id}
                      type="button"
                      data-linq-node={t.id}
                      onClick={() =>
                        setInspected({
                          kind: "Nhiệm vụ",
                          title: t.title,
                          subtitle: `${t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : "Chưa đặt hạn"} · Ưu tiên ${t.priority}`,
                          detail: t.description || "Bấm nút bên dưới để cập nhật tiến độ, checklist và phụ thuộc công việc.",
                          to: `/tasks${pq}`,
                          actionLabel: "Mở bảng nhiệm vụ →",
                        })
                      }
                      className="linq-node-pill"
                    >
                      <span className="linq-orb">{String(idx + 1).padStart(2, "0")}</span>
                      <span className="truncate">{t.title}</span>
                      <span className={`linq-tag ${t.is_overdue ? "linq-tag-pink" : "linq-tag-mint"}`}>
                        {t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : t.priority}
                      </span>
                    </button>
                  ))
                )}

                {horizon === "month" &&
                  projectMilestones.slice(0, 2).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      data-linq-node={`ms-${m.id}`}
                      onClick={() =>
                        setInspected({
                          kind: "Cột mốc",
                          title: m.title,
                          subtitle: m.due_at ? `Hạn: ${shortDay(m.due_at)}` : m.status,
                          detail: m.description || "Cột mốc nghiệm thu cấp đề tài.",
                          to: `/tasks${pq}`,
                          actionLabel: "Xem cột mốc →",
                        })
                      }
                      className="linq-node-pill"
                    >
                      <span className="linq-orb linq-orb-yellow">M</span>
                      <span className="truncate">{m.title}</span>
                      <span className="linq-tag linq-tag-yellow">{m.status}</span>
                    </button>
                  ))}
              </div>

              {/* Right Branch Column: Context Nodes (Resources, Papers, Feedback) */}
              <div className="linq-branch-col">
                {contextBranches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    data-linq-branch={b.id}
                    onClick={() =>
                      setInspected({
                        kind: b.kind,
                        title: b.title,
                        subtitle: b.detail,
                        detail: "Tài nguyên ngữ cảnh liên kết trực tiếp với đề tài đang chọn.",
                        to: b.to,
                        actionLabel: `${b.actionLabel} →`,
                      })
                    }
                    className="linq-node-pill linq-branch-pill"
                  >
                    <span className={`linq-tag ${b.tagClass}`}>{b.kind}</span>
                    <span className="truncate">{b.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          </div>
        </section>

        {/* Right Matte Properties Inspector */}
        <aside className="linq-inspector" aria-label="Chi tiết thuộc tính">
          <div className="linq-inspector-head">
            <span>Properties</span>
            <span className="linq-tag linq-tag-navy">{currentInspector.kind}</span>
          </div>

          <div className="linq-inspector-body">
            <h2 className="font-display text-2xl font-semibold m-0 leading-snug">{currentInspector.title}</h2>
            <div className="text-xs text-[var(--action)] font-medium">{currentInspector.subtitle}</div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0">{currentInspector.detail}</p>

            {activeFocusProject && (
              <div className="linq-inspector-meta">
                <div><span>Tài nguyên</span><strong>{visibleResources.length}</strong></div>
                <div><span>Bài báo DOI</span><strong>{papers.length}</strong></div>
                <div><span>Chờ phản hồi</span><strong>{feedbackIssues.length}</strong></div>
              </div>
            )}

            <Link to={currentInspector.to} className="linq-cta-btn text-center no-underline">
              {currentInspector.actionLabel}
            </Link>
          </div>
        </aside>
      </div>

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
