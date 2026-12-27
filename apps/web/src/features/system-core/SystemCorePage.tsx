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
  const [canvasMode, setCanvasMode] = useState<"build" | "preview">("build");
  const [zoom, setZoom] = useState(1);
  const [showInspector, setShowInspector] = useState(true);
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

      // Spine 1 (Blue vertical pipeline)
      const spine1 = Array.from(canvas.querySelectorAll<HTMLElement>("[data-linq-spine='main']"));
      for (let i = 0; i < spine1.length - 1; i++) {
        const a = spine1[i].getBoundingClientRect();
        const b = spine1[i + 1].getBoundingClientRect();
        const x1 = (a.left + a.width / 2 - cr.left) / zoom;
        const y1 = (a.bottom - cr.top) / zoom;
        const x2 = (b.left + b.width / 2 - cr.left) / zoom;
        const y2 = (b.top - cr.top) / zoom;
        next.push({ d: `M ${x1} ${y1} C ${x1} ${y1 + 16}, ${x2} ${y2 - 16}, ${x2} ${y2}`, color: "#3B82F6" });
      }

      // Spine 2 (Lime vertical context pipeline)
      const spine2 = Array.from(canvas.querySelectorAll<HTMLElement>("[data-linq-spine='context']"));
      for (let i = 0; i < spine2.length - 1; i++) {
        const a = spine2[i].getBoundingClientRect();
        const b = spine2[i + 1].getBoundingClientRect();
        const x1 = (a.left + a.width / 2 - cr.left) / zoom;
        const y1 = (a.bottom - cr.top) / zoom;
        const x2 = (b.left + b.width / 2 - cr.left) / zoom;
        const y2 = (b.top - cr.top) / zoom;
        next.push({ d: `M ${x1} ${y1} C ${x1} ${y1 + 18}, ${x2} ${y2 - 18}, ${x2} ${y2}`, color: "#84CC16" });
      }

      // Cross-connections (Purple, Lime, Amber, Slate Bezier curves like LINQ)
      const anchorMain = spine1[1] ?? spine1[0];
      const anchorSecond = spine1[2] ?? anchorMain;
      const branches = Array.from(canvas.querySelectorAll<HTMLElement>("[data-linq-branch]"));
      const curveColors = ["#A855F7", "#84CC16", "#F59E0B", "#4B5563"];
      branches.forEach((br, idx) => {
        const src = idx % 2 === 0 ? anchorMain : anchorSecond;
        if (!src) return;
        const sr = src.getBoundingClientRect();
        const tr = br.getBoundingClientRect();
        const sx = (sr.right - cr.left) / zoom;
        const sy = (sr.top + sr.height / 2 - cr.top) / zoom;
        const ex = (tr.left - cr.left) / zoom;
        const ey = (tr.top + tr.height / 2 - cr.top) / zoom;
        const dx = Math.max(48, Math.abs(ex - sx) * 0.52);
        next.push({
          d: `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`,
          color: curveColors[idx % curveColors.length],
        });
      });

      setWires({ w: cr.width / zoom, h: cr.height / zoom, paths: next });
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [activeId, pov, horizon, zoom, canvasMode, showInspector, timelineNodes.length, contextBranches.length]);

  const currentInspector: InspectorItem = inspected ?? {
    kind: activeFocusProject ? "PROJECT" : "RESEARCHOS",
    title: activeFocusProject ? activeFocusProject.title : "Chưa có đề tài",
    subtitle: activeFocusProject ? `Vai trò: ${roleName(activeFocusProject.my_role)}` : "Khởi tạo dự án đầu tiên",
    detail:
      activeFocusProject?.description ||
      `${openTasks.length} đầu việc đang mở · ${visibleResources.length} tài nguyên · ${papers.length} ấn phẩm trong thư viện.`,
    to: activeFocusProject ? `/workspace${pq}` : "/",
    actionLabel: activeFocusProject ? "Mở không gian tài nguyên" : "Mở Quản lý dự án",
  };

  return (
    <div className="linq-shell">
      {/* Row 2 Sub-Header Bar (exact LINQ style: Project selector + BUILD/PREVIEW tabs) */}
      <div className="linq-subbar">
        <div className="linq-subbar-left">
          <select
            aria-label="Chọn dự án đang làm việc"
            className="linq-project-select"
            value={activeId ?? ""}
            onChange={(e) => {
              const found = projectList.find((p) => p.id === e.target.value) ?? null;
              setSelectedProject(found);
              setInspected(null);
            }}
          >
            {projectList.length === 0 && <option value="">Chưa có đề tài</option>}
            {projectList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => setDrawer("manage")} className="linq-sub-icon" title="Quản lý Nhóm & Đề tài">
            <MaterialIcon name="folder" size={15} />
          </button>
          <button type="button" onClick={() => setShowInspector((s) => !s)} className="linq-sub-icon" title="Bật/tắt Properties">
            <MaterialIcon name="diagonal" size={15} />
          </button>
        </div>

        <div className="linq-subbar-right">
          <button
            type="button"
            className="linq-mode-tab"
            data-active={canvasMode === "build"}
            onClick={() => setCanvasMode("build")}
          >
            <MaterialIcon name="workspace" size={14} />
            <span>BUILD</span>
          </button>
          <button
            type="button"
            className="linq-mode-tab"
            data-active={canvasMode === "preview"}
            onClick={() => setCanvasMode("preview")}
          >
            <MaterialIcon name="library" size={14} />
            <span>PREVIEW</span>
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

      {/* Main LINQ Workspace: Dot-Grid Canvas + Floating Left Rails + Right Docked Properties */}
      <div className="linq-workspace" data-inspector={showInspector}>
        <section className="linq-canvas" aria-label="Bản đồ quy trình nghiên cứu">
          {/* Floating Far-Left Mini Tool Rail */}
          <div className="linq-mini-rail" aria-label="Công cụ nhanh">
            <button type="button" className="linq-mini-btn" onClick={() => setDrawer("manage")} title="Quản lý dự án">
              <MaterialIcon name="folder" size={14} />
            </button>
            <button type="button" className="linq-mini-btn" onClick={() => setDrawer("project")} title="Tạo đề tài mới">
              <MaterialIcon name="tasks" size={14} />
            </button>
            <button type="button" className="linq-mini-btn" onClick={() => setShowInspector((s) => !s)} title="Thuộc tính">
              <MaterialIcon name="library" size={14} />
            </button>
          </div>

          {/* Floating Bottom-Left Controls */}
          <div className="linq-undo-rail" aria-label="Đặt lại góc nhìn">
            <button type="button" className="linq-mini-btn" onClick={() => setZoom(1)} title="Khôi phục tỷ lệ 100%">
              <MaterialIcon name="arrow" size={14} />
            </button>
          </div>

          {/* Floating Left Palette ("Tasks" style from LINQ screenshot) */}
          <aside className="linq-floating-tasks" aria-label="Góc nhìn và nhịp thời gian">
            <div className="linq-ft-head">Tasks</div>
            <div className="linq-ft-list">
              {(
                [
                  { id: "lead", label: "LEADER VIEW", icon: "workspace" as const },
                  { id: "member", label: "MEMBER VIEW", icon: "tasks" as const },
                  { id: "supervisor", label: "MENTOR VIEW", icon: "library" as const },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="linq-ft-item"
                  data-active={pov === r.id}
                  onClick={() => {
                    setPov(r.id);
                    setInspected(null);
                  }}
                >
                  <MaterialIcon name={r.icon} size={13} />
                  <span>{r.label}</span>
                </button>
              ))}

              <div className="linq-ft-sep" />

              {(
                [
                  { id: "day", label: "HÔM NAY", icon: "calendar" as const },
                  { id: "week", label: "TUẦN NÀY", icon: "calendar" as const },
                  { id: "month", label: "THÁNG NÀY", icon: "calendar" as const },
                ] as const
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className="linq-ft-item"
                  data-active={horizon === h.id}
                  onClick={() => setHorizon(h.id)}
                >
                  <MaterialIcon name={h.icon} size={13} />
                  <span>{h.label}</span>
                </button>
              ))}

              <div className="linq-ft-sep" />

              <button type="button" className="linq-ft-item" onClick={() => setDrawer("manage")}>
                <MaterialIcon name="folder" size={13} />
                <span>QUẢN LÝ DỰ ÁN ({projectList.length})</span>
              </button>
              {activeFocusProject?.my_role === "lead" && (
                <button type="button" className="linq-ft-item" onClick={() => setDrawer("member")}>
                  <MaterialIcon name="notifications" size={13} />
                  <span>+ MỜI THÀNH VIÊN</span>
                </button>
              )}
            </div>
          </aside>

          {/* Zoomable Graph Stage */}
          <div
            ref={canvasRef}
            className="linq-canvas-stage"
            style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
          >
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
                {/* Column 1: Blue Hexagon Origin + White Pill-Tagged Steps */}
                <div className="linq-spine-col">
                  <div className="linq-hex-wrap">
                    <div className="linq-hex-caption">
                      <strong>{activeFocusProject.title}</strong>
                      <span>{roleName(activeFocusProject.my_role)}</span>
                    </div>
                    <button
                      type="button"
                      data-linq-spine="main"
                      onClick={() =>
                        setInspected({
                          kind: "PROJECT",
                          title: activeFocusProject.title,
                          subtitle: `Vai trò: ${roleName(activeFocusProject.my_role)}`,
                          detail: activeFocusProject.description || "Dự án nghiên cứu khoa học đang hoạt động.",
                          to: `/workspace${pq}`,
                          actionLabel: "Mở Workspace dự án",
                        })
                      }
                      className="linq-hex-node linq-hex-blue"
                      aria-label={activeFocusProject.title}
                    >
                      <MaterialIcon name="workspace" size={16} />
                    </button>
                  </div>

                  {timelineNodes.length === 0 ? (
                    <div className="linq-step-row">
                      <div className="linq-step-label">
                        <strong>Nhịp thoáng</strong>
                        <span>{horizon === "day" ? "Hôm nay" : horizon === "week" ? "Tuần này" : "Tháng này"}</span>
                      </div>
                      <div className="linq-step-card" data-linq-spine="main">
                        <span className="linq-pill linq-pill-mint">Chưa có việc đến hạn</span>
                      </div>
                    </div>
                  ) : (
                    timelineNodes.map((t, idx) => (
                      <div key={t.id} className="linq-step-row">
                        <div className="linq-step-label">
                          <strong>{t.title}</strong>
                          <span>{t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : `Bước ${idx + 1}`}</span>
                        </div>
                        <button
                          type="button"
                          data-linq-spine="main"
                          onClick={() =>
                            setInspected({
                              kind: "TASK",
                              title: t.title,
                              subtitle: `${t.is_overdue ? "Quá hạn" : t.due_at ? shortDay(t.due_at) : "Chưa đặt hạn"} · Ưu tiên ${t.priority}`,
                              detail: t.description || "Bấm nút bên dưới để cập nhật tiến độ, checklist và phụ thuộc công việc.",
                              to: `/tasks${pq}`,
                              actionLabel: "Mở bảng nhiệm vụ",
                            })
                          }
                          className="linq-step-card"
                        >
                          <MaterialIcon name="tasks" size={12} />
                          <span className="linq-pill linq-pill-purple">M03</span>
                          <span className={`linq-pill ${t.is_overdue ? "linq-pill-pink" : "linq-pill-blue"}`}>
                            {t.is_overdue ? "Quá hạn" : t.priority}
                          </span>
                          <span className="linq-port-dot" aria-hidden="true" />
                        </button>
                      </div>
                    ))
                  )}

                  {/* Dark Slate Summary Timer Block (bottom of spine like LINQ) */}
                  <div className="linq-timer-block" data-linq-spine="main">
                    <div className="linq-timer-head">NHỊP NGHIÊN CỨU</div>
                    <div className="linq-timer-row">
                      <span>Việc mở</span>
                      <strong>{openTasks.length}</strong>
                    </div>
                    <div className="linq-timer-row">
                      <span>Cột mốc</span>
                      <strong>{projectMilestones.length}</strong>
                    </div>
                  </div>
                </div>

                {/* Column 2: Lime Hexagon Origin + Context Branches */}
                <div className="linq-branch-col">
                  <div className="linq-hex-wrap">
                    <div className="linq-hex-caption">
                      <strong>Ngữ cảnh</strong>
                      <span>M01 · M02 · M05</span>
                    </div>
                    <button
                      type="button"
                      data-linq-spine="context"
                      onClick={() =>
                        setInspected({
                          kind: "CONTEXT",
                          title: "Kho ngữ cảnh đề tài",
                          subtitle: `${visibleResources.length} tài nguyên · ${papers.length} DOI`,
                          detail: "Tài liệu phương pháp, dữ liệu thực nghiệm và phản hồi GVHD gắn với luồng công việc.",
                          to: `/library${pq}`,
                          actionLabel: "Mở Thư viện DOI",
                        })
                      }
                      className="linq-hex-node linq-hex-lime"
                      aria-label="Ngữ cảnh tài nguyên"
                    >
                      <MaterialIcon name="library" size={16} />
                    </button>
                  </div>

                  {contextBranches.map((b) => (
                    <div key={b.id} className="linq-step-row">
                      <div className="linq-step-label">
                        <strong>{b.kind}</strong>
                        <span>{b.detail}</span>
                      </div>
                      <button
                        type="button"
                        data-linq-branch={b.id}
                        data-linq-spine="context"
                        onClick={() =>
                          setInspected({
                            kind: b.kind.toUpperCase(),
                            title: b.title,
                            subtitle: b.detail,
                            detail: "Tài nguyên ngữ cảnh liên kết trực tiếp với đề tài đang chọn.",
                            to: b.to,
                            actionLabel: b.actionLabel,
                          })
                        }
                        className="linq-step-card"
                      >
                        <MaterialIcon name="workspace" size={12} />
                        <span className="linq-pill linq-pill-lime">{b.kind}</span>
                        <span className="linq-pill linq-pill-amber truncate max-w-[130px]">{b.title}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Floating Bottom-Right Zoom Controls */}
          <div className="linq-zoom-rail" aria-label="Phóng to thu nhỏ">
            <button type="button" onClick={() => setZoom((z) => Math.min(1.2, +(z + 0.08).toFixed(2)))} title="Phóng to">+</button>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.08).toFixed(2)))} title="Thu nhỏ">−</button>
            <button type="button" onClick={() => setZoom(1)} title="Vừa khung">[ ]</button>
          </div>
        </section>

        {/* Right Docked Properties Inspector (exact LINQ style) */}
        {showInspector && (
          <aside className="linq-inspector" aria-label="Chi tiết thuộc tính">
            <div className="linq-inspector-head">
              <h2>Properties</h2>
              <button type="button" onClick={() => setShowInspector(false)} className="linq-sub-icon" aria-label="Đóng Properties">
                <MaterialIcon name="close" size={15} />
              </button>
            </div>

            <div className="linq-prop-badges">
              <MaterialIcon name="workspace" size={15} />
              <span className="linq-prop-pill">{currentInspector.kind}</span>
              <span className="linq-prop-color" aria-hidden="true" />
            </div>

            <div className="linq-prop-field">
              <label>MODULE / NGỮ CẢNH</label>
              <div className="linq-prop-box">{activeFocusProject ? activeFocusProject.slug : "researchos-core"}</div>
            </div>

            <div className="linq-prop-field">
              <div className="linq-prop-label-row">
                <label>NAME</label>
                <span>{currentInspector.title.length}/60</span>
              </div>
              <div className="linq-prop-box">{currentInspector.title}</div>
            </div>

            <div className="linq-prop-section">Settings</div>

            <div className="linq-prop-field">
              <label>VAI TRÒ / TRẠNG THÁI</label>
              <div className="linq-prop-box">{currentInspector.subtitle}</div>
            </div>

            <div className="linq-prop-field">
              <label>TÀI NGUYÊN &amp; PHẢN HỒI</label>
              <div className="linq-prop-stats">
                <div><span>Tài nguyên</span><strong>{visibleResources.length}</strong></div>
                <div><span>DOI</span><strong>{papers.length}</strong></div>
                <div><span>Issue</span><strong>{feedbackIssues.length}</strong></div>
              </div>
            </div>

            <div className="linq-prop-section">Comments</div>
            <div className="linq-prop-textarea">{currentInspector.detail}</div>

            <Link to={currentInspector.to} className="linq-cta-btn text-center no-underline">
              {currentInspector.actionLabel}
            </Link>
          </aside>
        )}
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
