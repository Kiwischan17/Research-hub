import { FormEvent, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { DEMO_EVENTS, DEMO_MEMBERS, DEMO_PROJECTS, DEMO_RESOURCES, DEMO_TASKS, DEMO_WORKSPACES } from "../../shared/api/demoData";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type ProjectTab = "projects" | "members" | "resources" | "meetings";
type ActiveModal = "invite" | "create-project" | "create-workspace" | null;

export function ProjectsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedWsId, setSelectedWsId] = useState<string>("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [expandedWs, setExpandedWs] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<ProjectTab>("projects");
  const [modal, setModal] = useState<ActiveModal>(null);
  const [inviteTab, setInviteTab] = useState<"email" | "link">("email");
  const [demoMode, setDemoMode] = useState(() => localStorage.getItem("ros-demo-mode") === "1");
  const [feedback, setFeedback] = useState<string | null>(null);

  function toggleDemoMode() {
    setDemoMode((prev) => {
      const next = !prev;
      localStorage.setItem("ros-demo-mode", next ? "1" : "0");
      setSelectedWsId("all");
      setSelectedProjectId(null);
      return next;
    });
  }

  // Forms
  const [wsName, setWsName] = useState("");
  const [wsSlug, setWsSlug] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [inviteProjectId, setInviteProjectId] = useState<string>("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<ProjectMember["role"]>("member");

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: researchApi.listWorkspaces, retry: false });
  const projects = useQuery({ queryKey: ["projects"], queryFn: () => researchApi.listProjects(), retry: false });

  const wsList = demoMode ? DEMO_WORKSPACES : workspaces.data ?? [];
  const projectList = demoMode ? DEMO_PROJECTS : projects.data ?? [];

  const activeWsId = selectedWsId === "all" ? (wsList[0]?.id ?? "standalone") : selectedWsId;
  const activeWs = wsList.find((w) => w.id === activeWsId) ?? null;

  const scopedProjects =
    activeWsId === "standalone"
      ? projectList.filter((p) => !p.workspace_id)
      : wsList.length > 0
        ? projectList.filter((p) => p.workspace_id === activeWsId)
        : projectList;

  const activeProject: ProjectSummary | null =
    projectList.find((p) => p.id === selectedProjectId) ?? scopedProjects[0] ?? projectList[0] ?? null;
  const activeId = activeProject?.id ?? "";
  const pq = activeId && !demoMode ? `?project=${activeId}` : "";

  const membersQuery = useQuery({
    queryKey: ["project-members", activeId],
    queryFn: () => researchApi.listProjectMembers(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });

  const resourcesQuery = useQuery({
    queryKey: ["resources", activeId],
    queryFn: () => researchApi.listResources(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });

  const eventsQuery = useQuery({
    queryKey: ["events", activeId],
    queryFn: () => researchApi.listEvents(activeId),
    enabled: Boolean(activeId) && !demoMode,
    retry: false,
  });

  const taskQueries = useQueries({
    queries: scopedProjects.slice(0, 6).map((p) => ({
      queryKey: ["tasks", p.id],
      queryFn: () => researchApi.listTasks(p.id),
      enabled: !demoMode,
      retry: false,
    })),
  });

  const createWsMut = useMutation({
    mutationFn: researchApi.createWorkspace,
    onSuccess: (created) => {
      setWsName("");
      setWsSlug("");
      setWsDesc("");
      setSelectedWsId(created.id);
      setModal(null);
      setFeedback("Đã tạo nhóm nghiên cứu mới.");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createProjMut = useMutation({
    mutationFn: researchApi.createProject,
    onSuccess: (created) => {
      setProjTitle("");
      setProjSlug("");
      setProjDesc("");
      setSelectedProjectId(created.id);
      setModal(null);
      setFeedback("Đã tạo đề tài nghiên cứu mới.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const inviteMut = useMutation({
    mutationFn: ({ projectId, email, role }: { projectId: string; email: string; role: ProjectMember["role"] }) =>
      researchApi.upsertProjectMember(projectId, { email, role }),
    onSuccess: () => {
      setMemberEmail("");
      setModal(null);
      setFeedback("Đã gửi lời mời và cập nhật phân quyền.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ projectId, userId }: { projectId: string; userId: string }) =>
      researchApi.removeProjectMember(projectId, userId),
    onSuccess: () => {
      setFeedback("Đã thu hồi quyền thành viên.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  function handleCreateWs(e: FormEvent) {
    e.preventDefault();
    createWsMut.mutate({ name: wsName.trim(), slug: wsSlug.trim().toLowerCase(), description: wsDesc.trim() || undefined });
  }

  function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    createProjMut.mutate({
      workspace_id: activeWs ? activeWs.id : null,
      title: projTitle.trim(),
      slug: projSlug.trim().toLowerCase(),
      description: projDesc.trim() || undefined,
    });
  }

  function handleInvite(e: FormEvent) {
    e.preventDefault();
    const targetId = inviteProjectId || activeId;
    if (!targetId) return;
    inviteMut.mutate({ projectId: targetId, email: memberEmail.trim(), role: memberRole });
  }

  const members = demoMode ? DEMO_MEMBERS : membersQuery.data ?? [];
  const resources = demoMode ? DEMO_RESOURCES : resourcesQuery.data ?? [];
  const events = demoMode ? DEMO_EVENTS : eventsQuery.data ?? [];
  const pendingTasks = scopedProjects
    .slice(0, 6)
    .flatMap((p, idx) =>
      (demoMode ? (DEMO_TASKS[p.id] ?? []) : (taskQueries[idx]?.data ?? []))
        .filter((t) => t.status !== "done" && t.status !== "cancelled")
        .map((t) => ({ ...t, projectTitle: p.title, projectId: p.id }))
    )
    .slice(0, 6);

  const shortDate = (d?: string | null) =>
    d ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(d)) : "—";
  const roleLabel = (r: string) => ({ lead: "Owner", member: "Member", supervisor: "GVHD", viewer: "Chỉ đọc" }[r] ?? r);
  const avatarColors = ["#C7D2FE", "#BBF7D0", "#FBCFE8", "#FDE68A"];
  const dotColors = ["#5DEA90", "#E23D8B", "#C084FC", "#FBF09E"];

  // Right-side "Liên kết đề tài" Bezier wires
  const graphRef = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<{ w: number; h: number; paths: string[] }>({ w: 320, h: 240, paths: [] });

  useLayoutEffect(() => {
    const el = graphRef.current;
    if (!el) return;
    const draw = () => {
      const r = el.getBoundingClientRect();
      const src = el.querySelector<HTMLElement>("[data-pm-src]");
      const targets = Array.from(el.querySelectorAll<HTMLElement>("[data-pm-dst]"));
      if (!src || targets.length === 0) {
        setWires({ w: r.width, h: r.height, paths: [] });
        return;
      }
      const sr = src.getBoundingClientRect();
      const sx = sr.right - r.left;
      const sy = sr.top + sr.height / 2 - r.top;
      const paths = targets.map((t) => {
        const tr = t.getBoundingClientRect();
        const ex = tr.left - r.left;
        const ey = tr.top + tr.height / 2 - r.top;
        const dx = Math.max(28, (ex - sx) * 0.52);
        return `M ${sx} ${sy} C ${sx + dx} ${sy}, ${ex - dx} ${ey}, ${ex} ${ey}`;
      });
      setWires({ w: r.width, h: r.height, paths });
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeId, activeWs?.name]);

  const standaloneProjects = projectList.filter((p) => !p.workspace_id);

  return (
    <div className="pm-shell">
      {/* Left Workspace/Project Tree Sidebar */}
      <aside className="pm-sidebar" aria-label="Cây nhóm và đề tài">
        <div className="pm-side-head">
          <span>Nhóm của tôi</span>
          <button type="button" onClick={() => setModal("create-workspace")} title="Tạo nhóm mới" aria-label="Tạo nhóm mới">
            +
          </button>
        </div>

        <div className="pm-tree">
          {wsList.map((ws) => {
            const isOpen = expandedWs[ws.id] ?? ws.id === activeWsId;
            const wsProjs = projectList.filter((p) => p.workspace_id === ws.id);
            return (
              <div key={ws.id} className="pm-tree-group">
                <button
                  type="button"
                  className="pm-tree-ws"
                  data-active={ws.id === activeWsId}
                  onClick={() => {
                    setSelectedWsId(ws.id);
                    setExpandedWs((prev) => ({ ...prev, [ws.id]: !isOpen }));
                  }}
                >
                  <span className="pm-caret">{isOpen ? "▾" : "▸"}</span>
                  <span className="truncate">{ws.name}</span>
                </button>

                {isOpen && (
                  <div className="pm-tree-children">
                    {wsProjs.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        className="pm-tree-proj"
                        data-active={p.id === activeId}
                        onClick={() => setSelectedProjectId(p.id)}
                      >
                        <span className="pm-proj-dot" style={{ background: dotColors[idx % dotColors.length] }} />
                        <span className="truncate">{p.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {standaloneProjects.length > 0 && (
            <div className="pm-tree-group">
              <button
                type="button"
                className="pm-tree-ws"
                data-active={activeWsId === "standalone"}
                onClick={() => setSelectedWsId("standalone")}
              >
                <span className="pm-caret">▾</span>
                <span className="truncate">Đề tài độc lập</span>
              </button>
              <div className="pm-tree-children">
                {standaloneProjects.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    className="pm-tree-proj"
                    data-active={p.id === activeId}
                    onClick={() => setSelectedProjectId(p.id)}
                  >
                    <span className="pm-proj-dot" style={{ background: dotColors[idx % dotColors.length] }} />
                    <span className="truncate">{p.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button type="button" className="pm-side-create" onClick={() => setModal("create-workspace")}>
          + Tạo nhóm
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="pm-main">
        {feedback && (
          <div className="folio-feedback mb-4" role="status">
            <span>{feedback}</span>
            <button onClick={() => setFeedback(null)} aria-label="Đóng thông báo" type="button">
              <MaterialIcon name="close" size={16} />
            </button>
          </div>
        )}

        <div className="pm-breadcrumb">
          Nhóm nghiên cứu / <span>{activeWs ? activeWs.name : "Đề tài độc lập"}</span>
        </div>

        <div className="pm-header">
          <div>
            <h1 className="font-display pm-title">{activeWs ? activeWs.name : activeProject?.title ?? "Không gian đề tài"}</h1>
            <p className="pm-subtitle">{activeWs?.description || "Nhóm nghiên cứu"}</p>
          </div>

          <div className="pm-header-actions">
            <button
              type="button"
              className="mp-demo-btn"
              data-active={demoMode}
              onClick={toggleDemoMode}
              title="Bật/tắt dữ liệu minh họa để test giao diện và tương tác"
            >
              {demoMode ? "Đang xem mẫu" : "Xem mẫu"}
            </button>
            {members.length > 0 && (
              <div className="pm-avatar-stack" aria-label="Thành viên">
                {members.slice(0, 3).map((m, idx) => (
                  <span
                    key={m.user_id}
                    className="pm-avatar-chip"
                    style={{ background: avatarColors[idx % avatarColors.length] }}
                    title={m.full_name}
                  >
                    {m.full_name.slice(0, 2).toUpperCase()}
                  </span>
                ))}
                {members.length > 3 && <span className="pm-avatar-more">+{members.length - 3}</span>}
              </div>
            )}
            <button
              type="button"
              className="pm-invite-btn"
              onClick={() => {
                setInviteProjectId(activeId);
                setModal("invite");
              }}
            >
              + Mời thành viên
            </button>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="pm-tabs" role="tablist">
          {(
            [
              { id: "projects", label: "Đề tài" },
              { id: "members", label: "Thành viên" },
              { id: "resources", label: "Tài nguyên" },
              { id: "meetings", label: "Lịch họp" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className="pm-tab"
              data-active={tab === t.id}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body Grid: Left Tables + Right Linked Mini Graph */}
        <div className="pm-body-grid">
          <div className="pm-tables-col">
            {tab === "projects" && (
              <>
                <div className="pm-section-bar">
                  <button type="button" className="pm-inline-create" onClick={() => setModal("create-project")}>
                    + Tạo đề tài
                  </button>
                </div>

                <table className="pm-table">
                  <thead>
                    <tr>
                      <th>Đề tài</th>
                      <th>Trạng thái</th>
                      <th>Vai trò</th>
                      <th>Mã định danh</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {scopedProjects.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="pm-empty-cell">
                          Chưa có đề tài nào trong nhóm này.
                        </td>
                      </tr>
                    ) : (
                      scopedProjects.map((p, idx) => (
                        <tr
                          key={p.id}
                          data-selected={p.id === activeId}
                          onClick={() => setSelectedProjectId(p.id)}
                        >
                          <td>
                            <div className="pm-proj-cell">
                              <span
                                className="pm-proj-badge"
                                style={{ borderColor: dotColors[idx % dotColors.length], color: dotColors[idx % dotColors.length] }}
                              >
                                <MaterialIcon name="workspace" size={14} />
                              </span>
                              <strong>{p.title}</strong>
                            </div>
                          </td>
                          <td>
                            <span className="pm-status-inline">
                              <i style={{ background: dotColors[idx % dotColors.length] }} />
                              {p.status === "archived" ? "Lưu trữ" : "Đang thực hiện"}
                            </span>
                          </td>
                          <td>{roleLabel(p.my_role)}</td>
                          <td className="text-[var(--text-muted)]">{p.slug}</td>
                          <td className="text-right">
                            <button
                              type="button"
                              className="pm-row-arrow"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/workspace?project=${p.id}`);
                              }}
                              aria-label={`Mở ${p.title}`}
                            >
                              →
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <h2 className="font-display pm-sub-heading">Việc cần xử lý</h2>
                <table className="pm-table">
                  <thead>
                    <tr>
                      <th>Nhiệm vụ</th>
                      <th>Đề tài</th>
                      <th>Hạn hoàn thành</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pendingTasks.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="pm-empty-cell">
                          Chưa có nhiệm vụ đang mở.
                        </td>
                      </tr>
                    ) : (
                      pendingTasks.map((t) => (
                        <tr key={t.id} onClick={() => navigate(`/tasks?project=${t.projectId}`)}>
                          <td>
                            <div className="pm-task-name">
                              <span className="pm-checkbox-box" />
                              <span>{t.title}</span>
                            </div>
                          </td>
                          <td className="text-[var(--text-muted)]">{t.projectTitle}</td>
                          <td>{shortDate(t.due_at)}</td>
                          <td className="text-right">
                            <span className="pm-row-arrow">→</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </>
            )}

            {tab === "members" && (
              <>
                <div className="pm-section-bar">
                  <span className="text-sm font-medium">Thành viên ({members.length})</span>
                </div>
                <table className="pm-table">
                  <thead>
                    <tr>
                      <th>Tên</th>
                      <th>Email</th>
                      <th>Vai trò</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {members.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="pm-empty-cell">
                          Chưa có danh sách thành viên.
                        </td>
                      </tr>
                    ) : (
                      members.map((m, idx) => (
                        <tr key={m.user_id}>
                          <td>
                            <div className="pm-proj-cell">
                              <span
                                className="pm-avatar-chip"
                                style={{ background: avatarColors[idx % avatarColors.length] }}
                              >
                                {m.full_name.slice(0, 1).toUpperCase()}
                              </span>
                              <strong>{m.full_name}</strong>
                            </div>
                          </td>
                          <td className="text-[var(--text-muted)]">{m.email}</td>
                          <td>
                            <span className="pm-role-pill" data-role={m.role}>
                              {roleLabel(m.role)}
                            </span>
                          </td>
                          <td className="text-right">
                            {activeProject?.my_role === "lead" && m.role !== "lead" && (
                              <button
                                type="button"
                                className="pm-revoke-btn"
                                onClick={() => removeMemberMut.mutate({ projectId: activeId, userId: m.user_id })}
                              >
                                Thu hồi
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </>
            )}

            {tab === "resources" && (
              <table className="pm-table">
                <thead>
                  <tr>
                    <th>Tài nguyên</th>
                    <th>Loại</th>
                    <th>Phạm vi</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {resources.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="pm-empty-cell">
                        Chưa có tài nguyên nào.
                      </td>
                    </tr>
                  ) : (
                    resources.map((r) => (
                      <tr key={r.id} onClick={() => navigate(`/workspace${pq}`)}>
                        <td><strong>{r.title}</strong></td>
                        <td>{r.resource_type}</td>
                        <td>{r.share_scope}</td>
                        <td className="text-right"><span className="pm-row-arrow">→</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {tab === "meetings" && (
              <table className="pm-table">
                <thead>
                  <tr>
                    <th>Cuộc họp</th>
                    <th>Bắt đầu</th>
                    <th>Địa điểm</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="pm-empty-cell">
                        Chưa có lịch họp nào.
                      </td>
                    </tr>
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.id} onClick={() => navigate(`/calendar${pq}`)}>
                        <td><strong>{ev.title}</strong></td>
                        <td>{shortDate(ev.start_at)}</td>
                        <td>{ev.location || "Trực tuyến"}</td>
                        <td className="text-right"><span className="pm-row-arrow">→</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Right Linked Graph ("Liên kết đề tài") */}
          <aside className="pm-graph-panel" aria-label="Liên kết đề tài">
            <h3 className="pm-graph-title">Liên kết đề tài</h3>
            <div ref={graphRef} className="pm-graph-box">
              <svg className="pm-wires-svg" viewBox={`0 0 ${wires.w} ${wires.h}`} aria-hidden="true">
                {wires.paths.map((d, idx) => (
                  <path key={idx} d={d} fill="none" stroke="#94A3B8" strokeWidth="1.25" />
                ))}
              </svg>

              {activeProject ? (
                <div className="pm-graph-nodes">
                  <div data-pm-src="root" className="pm-g-node pm-g-root">
                    <span className="pm-g-dot" style={{ borderColor: "#5DEA90" }} />
                    <span className="truncate">{activeProject.title}</span>
                  </div>

                  <div className="pm-g-targets">
                    <button type="button" data-pm-dst="ws" className="pm-g-node" onClick={() => setTab("projects")}>
                      <span className="pm-g-dot" style={{ borderColor: "#818CF8" }} />
                      <span className="truncate">Nhóm {activeWs?.name ?? "Độc lập"}</span>
                    </button>
                    <Link to={`/library${pq}`} data-pm-dst="lib" className="pm-g-node no-underline">
                      <span className="pm-g-dot" style={{ borderColor: "#5DEA90" }} />
                      <span>Thư viện</span>
                    </Link>
                    <Link to={`/tasks${pq}`} data-pm-dst="task" className="pm-g-node no-underline">
                      <span className="pm-g-dot" style={{ borderColor: "#E23D8B" }} />
                      <span>Nhiệm vụ</span>
                    </Link>
                    <Link to={`/calendar${pq}`} data-pm-dst="cal" className="pm-g-node no-underline">
                      <span className="pm-g-dot" style={{ borderColor: "#818CF8" }} />
                      <span>Lịch họp</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)] m-auto">Chọn hoặc tạo một đề tài để xem liên kết.</p>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Modal: Mời tham gia (1:1 match to second screenshot) */}
      {modal === "invite" && (
        <div className="pm-modal-backdrop" onClick={() => setModal(null)}>
          <div className="pm-modal" role="dialog" aria-label="Mời tham gia" onClick={(e) => e.stopPropagation()}>
            <div className="pm-modal-head">
              <h2>Mời tham gia</h2>
              <button type="button" onClick={() => setModal(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>

            <div className="pm-modal-tabs">
              <button type="button" data-active={inviteTab === "email"} onClick={() => setInviteTab("email")}>
                Gửi lời mời
              </button>
              <button type="button" data-active={inviteTab === "link"} onClick={() => setInviteTab("link")}>
                Liên kết mời
              </button>
            </div>

            {inviteTab === "email" ? (
              <form onSubmit={handleInvite} className="pm-modal-form">
                <div className="pm-modal-crumb">
                  {activeWs?.name ?? "Độc lập"} / {projectList.find((p) => p.id === (inviteProjectId || activeId))?.title ?? ""}
                </div>

                <label className="pm-field">
                  <span>Phạm vi</span>
                  <select value={inviteProjectId || activeId} onChange={(e) => setInviteProjectId(e.target.value)}>
                    {projectList.map((p) => (
                      <option key={p.id} value={p.id}>
                        Đề tài · {p.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="pm-field">
                  <span>Người nhận</span>
                  <input
                    required
                    type="email"
                    placeholder="Nhập email thành viên…"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                  />
                </label>

                <label className="pm-field">
                  <span>Vai trò</span>
                  <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])}>
                    <option value="member">Member</option>
                    <option value="lead">Owner / Leader</option>
                    <option value="supervisor">GVHD</option>
                    <option value="viewer">Chỉ đọc</option>
                  </select>
                </label>

                <p className="pm-modal-note">Quyền được áp dụng trong phạm vi đã chọn.</p>

                <div className="pm-modal-foot">
                  <button type="button" className="pm-btn-cancel" onClick={() => setModal(null)}>
                    Hủy
                  </button>
                  <button type="submit" className="pm-btn-primary" disabled={inviteMut.isPending}>
                    {inviteMut.isPending ? "Đang gửi…" : "Gửi lời mời"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="pm-modal-form">
                <p className="text-xs text-[var(--text-muted)]">
                  Hệ thống đang bật chế độ nội bộ (invite-only). Hãy thêm email thành viên ở tab <strong>Gửi lời mời</strong> để cấp quyền truy cập đề tài.
                </p>
                <div className="pm-modal-foot">
                  <button type="button" className="pm-btn-cancel" onClick={() => setModal(null)}>
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Tạo đề tài */}
      {modal === "create-project" && (
        <div className="pm-modal-backdrop" onClick={() => setModal(null)}>
          <div className="pm-modal" role="dialog" aria-label="Tạo đề tài mới" onClick={(e) => e.stopPropagation()}>
            <div className="pm-modal-head">
              <h2>Tạo đề tài mới</h2>
              <button type="button" onClick={() => setModal(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="pm-modal-form">
              <label className="pm-field">
                <span>Tên đề tài</span>
                <input required value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="VD: Retail Geography" />
              </label>
              <label className="pm-field">
                <span>Slug định danh</span>
                <input required value={projSlug} onChange={(e) => setProjSlug(e.target.value)} placeholder="retail-geography" />
              </label>
              <label className="pm-field">
                <span>Mô tả ngắn</span>
                <textarea value={projDesc} onChange={(e) => setProjDesc(e.target.value)} rows={2} placeholder="Mục tiêu nghiên cứu…" />
              </label>
              <div className="pm-modal-foot">
                <button type="button" className="pm-btn-cancel" onClick={() => setModal(null)}>
                  Hủy
                </button>
                <button type="submit" className="pm-btn-primary" disabled={createProjMut.isPending}>
                  {createProjMut.isPending ? "Đang tạo…" : "Tạo đề tài"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tạo nhóm */}
      {modal === "create-workspace" && (
        <div className="pm-modal-backdrop" onClick={() => setModal(null)}>
          <div className="pm-modal" role="dialog" aria-label="Tạo nhóm nghiên cứu" onClick={(e) => e.stopPropagation()}>
            <div className="pm-modal-head">
              <h2>Tạo nhóm nghiên cứu</h2>
              <button type="button" onClick={() => setModal(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateWs} className="pm-modal-form">
              <label className="pm-field">
                <span>Tên nhóm</span>
                <input required value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="VD: Retail Lab" />
              </label>
              <label className="pm-field">
                <span>Slug định danh</span>
                <input required value={wsSlug} onChange={(e) => setWsSlug(e.target.value)} placeholder="retail-lab" />
              </label>
              <label className="pm-field">
                <span>Mô tả</span>
                <textarea value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} rows={2} />
              </label>
              <div className="pm-modal-foot">
                <button type="button" className="pm-btn-cancel" onClick={() => setModal(null)}>
                  Hủy
                </button>
                <button type="submit" className="pm-btn-primary" disabled={createWsMut.isPending}>
                  {createWsMut.isPending ? "Đang tạo…" : "Tạo nhóm"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
