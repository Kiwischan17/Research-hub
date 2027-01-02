import { FormEvent, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ApiError, ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { CenteredDialog, PortalMenu } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { buildEntityUrl } from "../../shared/lib/deepLinks";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { useToast } from "../../shared/ui/ToastProvider";

type ProjectTab = "projects" | "members" | "resources" | "library" | "meetings";
type ActiveModal = "invite" | "create-project" | "create-workspace" | null;

export function ProjectsPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [selectedWsId, setSelectedWsId] = useState<string>("all");
  const [openMenuAnchor, setOpenMenuAnchor] = useState<HTMLElement | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [expandedWs, setExpandedWs] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem("ros-pm-expanded-ws");
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("ros-pm-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [sideCreateOpen, setSideCreateOpen] = useState(false);
  const [sideWsMenuId, setSideWsMenuId] = useState<string | null>(null);
  const [tab, setTab] = useState<ProjectTab>("projects");
  const [treeQuery, setTreeQuery] = useState("");
  const [modal, setModal] = useState<ActiveModal>(null);
  const [inviteTab, setInviteTab] = useState<"email" | "link">("email");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [detailProject, setDetailProject] = useState<ProjectSummary | null>(null);

  // Forms
  const [wsName, setWsName] = useState("");
  const [wsSlug, setWsSlug] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [wsCreatorRole, setWsCreatorRole] = useState<"owner" | "member">("owner");
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projCreatorRole, setProjCreatorRole] = useState<"lead" | "member" | "supervisor">("lead");
  const [inviteProjectId, setInviteProjectId] = useState<string>("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<ProjectMember["role"]>("member");

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: researchApi.listWorkspaces, retry: false });
  const projects = useQuery({ queryKey: ["projects"], queryFn: () => researchApi.listProjects(), retry: false });

  const wsList = workspaces.data ?? [];
  const projectList = projects.data ?? [];

  const activeWsId = selectedWsId === "all" ? (wsList[0]?.id ?? "standalone") : selectedWsId;
  const activeWs = wsList.find((w) => w.id === activeWsId) ?? null;
  const isWsAdmin = activeWs ? activeWs.my_role === "owner" || activeWs.my_role === "admin" : false;

  const scopedProjects =
    activeWsId === "standalone"
      ? projectList.filter((p) => !p.workspace_id)
      : wsList.length > 0
        ? projectList.filter((p) => p.workspace_id === activeWsId)
        : projectList;

  const activeProject: ProjectSummary | null =
    projectList.find((p) => p.id === selectedProjectId) ?? scopedProjects[0] ?? projectList[0] ?? null;
  const activeId = activeProject?.id ?? "";

  const membersQuery = useQuery({
    queryKey: ["project-members", activeId],
    queryFn: () => researchApi.listProjectMembers(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });

  const wsMembersQuery = useQuery({
    queryKey: ["workspace-members", activeWs?.id],
    queryFn: () => researchApi.listWorkspaceMembers(activeWs!.id),
    enabled: Boolean(activeWs?.id),
    retry: false,
  });

  const resourcesQuery = useQuery({
    queryKey: ["resources", activeId],
    queryFn: () => researchApi.listResources(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });

  const eventsQuery = useQuery({
    queryKey: ["events", activeId],
    queryFn: () => researchApi.listEvents(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });

  const workspaceLibraryQuery = useQuery({
    queryKey: ["workspace-library", activeWsId],
    queryFn: () => researchApi.listWorkspaceLibrary(activeWsId),
    enabled: Boolean(activeWsId) && activeWsId !== "standalone",
    retry: false,
  });

  const wsStorageCfg = useQuery({
    queryKey: ["storage-config", "workspace", activeWsId],
    queryFn: () => researchApi.getWorkspaceStorageConfig(activeWsId),
    enabled: Boolean(activeWsId) && activeWsId !== "standalone",
    retry: false,
  });

  const oauthStatus = useQuery({
    queryKey: ["oauth-google-status"],
    queryFn: () => researchApi.getGoogleOAuthStatus(),
    retry: false,
  });

  const taskQueries = useQueries({
    queries: scopedProjects.slice(0, 6).map((p) => ({
      queryKey: ["tasks", p.id],
      queryFn: () => researchApi.listTasks(p.id),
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
      toast.success("Đã tạo nhóm nghiên cứu mới.");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createProjMut = useMutation({
    mutationFn: researchApi.createProject,
    onSuccess: (created) => {
      setProjTitle("");
      setProjSlug("");
      setProjDesc("");
      setSelectedProjectId(created.id);
      setModal(null);
      toast.success("Đã tạo đề tài nghiên cứu mới.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const inviteMut = useMutation({
    mutationFn: async ({ target, email, role }: { target: string; email: string; role: ProjectMember["role"] }) => {
      if (target.startsWith("ws:")) {
        const wsId = target.slice(3);
        const wsRole = role === "lead" ? "owner" : "member";
        return researchApi.addWorkspaceMember(wsId, { email, role: wsRole });
      }
      const projectId = target.startsWith("proj:") ? target.slice(5) : target;
      return researchApi.upsertProjectMember(projectId, { email, role });
    },
    onSuccess: (res) => {
      setMemberEmail("");
      setModal(null);
      toast.success(
        res.status === "pending"
          ? "Đã gửi lời mời. Thành viên sẽ tham gia sau khi chấp nhận trong Hộp thư."
          : "Đã cập nhật phân quyền thành viên."
      );
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
      queryClient.invalidateQueries({ queryKey: ["workspace-members"] });
      queryClient.invalidateQueries({ queryKey: ["project-invitations", activeId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ projectId, userId }: { projectId: string; userId: string }) =>
      researchApi.removeProjectMember(projectId, userId),
    onSuccess: () => {
      toast.success("Đã thu hồi quyền thành viên.");
      queryClient.invalidateQueries({ queryKey: ["project-members", activeId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const removeWsMemberMut = useMutation({
    mutationFn: ({ workspaceId, userId }: { workspaceId: string; userId: string }) =>
      researchApi.removeWorkspaceMember(workspaceId, userId),
    onSuccess: () => {
      toast.success("Đã thu hồi quyền thành viên nhóm.");
      queryClient.invalidateQueries({ queryKey: ["workspace-members", activeWs?.id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateProjStatusMut = useMutation({
    mutationFn: ({ projectId, status }: { projectId: string; status: string }) =>
      researchApi.updateProjectStatus(projectId, status),
    onSuccess: (updated) => {
      const label =
        updated.status === "paused"
          ? "Tạm dừng"
          : updated.status === "completed"
            ? "Hoàn thành"
            : updated.status === "archived"
              ? "Lưu trữ"
              : "Đang thực hiện";
      toast.success(`Đã chuyển đề tài sang trạng thái ${label}.`);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const archiveProjMut = useMutation({
    mutationFn: researchApi.archiveProject,
    onSuccess: () => {
      toast.success("Đã chuyển đề tài sang trạng thái Lưu trữ.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteProjMut = useMutation({
    mutationFn: (projectId: string) => researchApi.deleteProject(projectId),
    onSuccess: (_data, projectId) => {
      if (selectedProjectId === projectId) setSelectedProjectId("");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Đã xóa đề tài.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteWsMut = useMutation({
    mutationFn: ({ workspaceId, force = false }: { workspaceId: string; force?: boolean }) =>
      researchApi.deleteWorkspace(workspaceId, force),
    onSuccess: (_data, vars) => {
      if (selectedWsId === vars.workspaceId) setSelectedWsId("all");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Đã xóa nhóm nghiên cứu.");
    },
    onError: (err: Error, vars) => {
      if (err instanceof ApiError && err.status === 409 && !vars.force) {
        if (window.confirm(err.message)) {
          deleteWsMut.mutate({ workspaceId: vars.workspaceId, force: true });
        }
        return;
      }
      toast.error(err.message);
    },
  });

  function handleCreateWs(e: FormEvent) {
    e.preventDefault();
    createWsMut.mutate({
      name: wsName.trim(),
      slug: wsSlug.trim().toLowerCase(),
      description: wsDesc.trim() || undefined,
      creator_role: wsCreatorRole,
    });
  }

  function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    createProjMut.mutate({
      workspace_id: activeWs ? activeWs.id : null,
      title: projTitle.trim(),
      slug: projSlug.trim().toLowerCase(),
      description: projDesc.trim() || undefined,
      creator_role: projCreatorRole,
    });
  }

  function handleInvite(e: FormEvent) {
    e.preventDefault();
    const target = inviteProjectId || (activeId ? `proj:${activeId}` : activeWs ? `ws:${activeWs.id}` : "");
    if (!target) return;
    inviteMut.mutate({ target, email: memberEmail.trim(), role: memberRole });
  }

  const showingWorkspaceMembers = Boolean(activeWs && !selectedProjectId);
  const members = showingWorkspaceMembers ? (wsMembersQuery.data ?? []) : (membersQuery.data ?? wsMembersQuery.data ?? []);
  const resources = resourcesQuery.data ?? [];
  const events = eventsQuery.data ?? [];
  const workspaceLibrary = workspaceLibraryQuery.data ?? [];
  const pendingTasks = scopedProjects
    .slice(0, 6)
    .flatMap((p, idx) =>
      (taskQueries[idx]?.data ?? [])
        .filter((t) => t.status !== "done" && t.status !== "cancelled")
        .map((t) => ({ ...t, projectTitle: p.title, projectId: p.id }))
    )
    .slice(0, 6);

  const shortDate = (d?: string | null) =>
    d ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(d)) : "—";
  const roleLabel = (r: string) =>
    ({
      lead: "Trưởng đề tài",
      member: "Thành viên",
      supervisor: "Giảng viên hướng dẫn",
      viewer: "Người xem",
    }[r] ?? r);
  const dotColors = ["var(--action-primary)", "var(--data-line)", "var(--review-line)", "var(--paper-line)"];

  const qLower = treeQuery.trim().toLowerCase();
  const standaloneProjects = projectList.filter((p) => !p.workspace_id && (!qLower || p.title.toLowerCase().includes(qLower)));

  function toggleWsExpanded(wsId: string, nextOpen: boolean) {
    setExpandedWs((prev) => {
      const next = { ...prev, [wsId]: nextOpen };
      try {
        localStorage.setItem("ros-pm-expanded-ws", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("ros-pm-sidebar-collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  return (
    <div className="pm-shell" data-collapsed={sidebarCollapsed}>
      {/* Left Workspace/Project Tree Sidebar */}
      <aside className="pm-sidebar" aria-label="Cây nhóm và đề tài" data-mobile-expanded={mobileNavOpen}>
        <button type="button" className="ros-mobile-nav-toggle" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((value) => !value)}><span>Nhóm và đề tài</span><span aria-hidden="true">{mobileNavOpen ? "−" : "+"}</span></button>
        <div className="pm-side-head">
          <span className="truncate">Nhóm và đề tài</span>
          <div className="relative flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              className="pm-side-head-btn"
              onClick={() => setSideCreateOpen((o) => !o)}
              title="Tạo nhóm hoặc đề tài mới"
              aria-label="Tạo nhóm hoặc đề tài mới"
              aria-expanded={sideCreateOpen}
            >
              <MaterialIcon name="add" size={16} />
            </button>
            <button
              type="button"
              className="pm-side-head-btn hidden lg:grid"
              onClick={toggleSidebarCollapsed}
              title="Thu gọn sidebar"
              aria-label="Thu gọn sidebar"
            >
              <span className="text-xs leading-none">«</span>
            </button>
            {sideCreateOpen && (
              <div
                role="menu"
                className="absolute right-0 top-8 z-30 min-w-[168px] rounded-lg border border-[var(--border-subtle)] bg-[var(--card-bg)] py-1 shadow-sm"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
                  onClick={() => {
                    setSideCreateOpen(false);
                    setModal("create-workspace");
                  }}
                >
                  <MaterialIcon name="folder" size={14} />
                  <span>Tạo nhóm mới</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
                  onClick={() => {
                    setSideCreateOpen(false);
                    setModal("create-project");
                  }}
                >
                  <MaterialIcon name="workspace" size={14} />
                  <span>Tạo đề tài mới</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <label className="pm-side-search">
          <MaterialIcon name="search" size={14} />
          <input
            type="search"
            value={treeQuery}
            onChange={(e) => setTreeQuery(e.target.value)}
            placeholder="Tìm nhóm, đề tài…"
            aria-label="Tìm nhóm hoặc đề tài"
          />
        </label>

        <div className="pm-tree">
          {wsList.map((ws) => {
            const isOpen = expandedWs[ws.id] ?? ws.id === activeWsId;
            const wsProjs = projectList.filter(
              (p) => p.workspace_id === ws.id && (!qLower || p.title.toLowerCase().includes(qLower) || ws.name.toLowerCase().includes(qLower))
            );
            if (qLower && !ws.name.toLowerCase().includes(qLower) && wsProjs.length === 0) return null;
            const isWsActive = ws.id === activeWsId && !selectedProjectId;
            return (
              <div key={ws.id} className="pm-tree-group">
                <div className="pm-tree-row" data-active={isWsActive}>
                  <button
                    type="button"
                    className="pm-tree-caret"
                    aria-label={isOpen ? `Thu gọn ${ws.name}` : `Mở rộng ${ws.name}`}
                    onClick={() => toggleWsExpanded(ws.id, !isOpen)}
                  >
                    <span className="text-[10px]">{isOpen ? "▾" : "▸"}</span>
                  </button>
                  <button
                    type="button"
                    className="pm-tree-ws-btn"
                    title={ws.name}
                    aria-pressed={ws.id === activeWsId}
                    onClick={() => {
                      setSelectedWsId(ws.id);
                      setSelectedProjectId(null);
                      toggleWsExpanded(ws.id, true);
                    }}
                  >
                    <MaterialIcon name="folder" size={15} />
                    <span className="truncate flex-1 min-w-0">{ws.name}</span>
                  </button>
                  <button
                    type="button"
                    className="pm-tree-more"
                    aria-label={`Tùy chọn cho ${ws.name}`}
                    aria-expanded={sideWsMenuId === ws.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSideWsMenuId((prev) => (prev === ws.id ? null : ws.id));
                    }}
                  >
                    <MaterialIcon name="more_horiz" size={14} />
                  </button>
                  {sideWsMenuId === ws.id && (
                    <div
                      role="menu"
                      className="absolute right-1 top-8 z-30 min-w-[172px] rounded-lg border border-[var(--border-subtle)] bg-[var(--card-bg)] py-1 shadow-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
                        onClick={() => {
                          setSelectedWsId(ws.id);
                          setSideWsMenuId(null);
                          setModal("create-project");
                        }}
                      >
                        <MaterialIcon name="add" size={14} />
                        <span>Tạo đề tài trong nhóm</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] text-[#303036] hover:bg-[#F0F0F0]"
                        onClick={() => {
                          setSelectedWsId(ws.id);
                          setSideWsMenuId(null);
                          setTab("library");
                        }}
                      >
                        <MaterialIcon name="library" size={14} />
                        <span>Xem Thư viện nhóm</span>
                      </button>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <div className="pm-tree-children">
                    {wsProjs.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="pm-tree-proj"
                        title={`${p.title} (${roleLabel(p.my_role)})`}
                        aria-pressed={p.id === activeId && Boolean(selectedProjectId)}
                        data-active={p.id === activeId && Boolean(selectedProjectId)}
                        onClick={() => {
                          setSelectedWsId(ws.id);
                          setSelectedProjectId(p.id);
                        }}
                      >
                        <MaterialIcon name="workspace" size={14} />
                        <span className="truncate flex-1 min-w-0">{p.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {standaloneProjects.length > 0 && (
            <div className="pm-tree-group pm-tree-section-sep">
              <div className="pm-tree-row" data-active={activeWsId === "standalone" && !selectedProjectId}>
                <button
                  type="button"
                  className="pm-tree-caret"
                  aria-label="Mở rộng Đề tài độc lập"
                  onClick={() => toggleWsExpanded("standalone", !(expandedWs["standalone"] ?? true))}
                >
                  <span className="text-[10px]">{(expandedWs["standalone"] ?? true) ? "▾" : "▸"}</span>
                </button>
                <button
                  type="button"
                  className="pm-tree-ws-btn"
                  title="Đề tài độc lập"
                  aria-pressed={activeWsId === "standalone"}
                  onClick={() => {
                    setSelectedWsId("standalone");
                    setSelectedProjectId(null);
                    toggleWsExpanded("standalone", true);
                  }}
                >
                  <MaterialIcon name="folder" size={15} />
                  <span className="truncate flex-1 min-w-0">Đề tài độc lập</span>
                </button>
              </div>
              {(expandedWs["standalone"] ?? true) && (
                <div className="pm-tree-children">
                  {standaloneProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="pm-tree-proj"
                      title={`${p.title} (${roleLabel(p.my_role)})`}
                      aria-pressed={p.id === activeId && Boolean(selectedProjectId)}
                      data-active={p.id === activeId && Boolean(selectedProjectId)}
                      onClick={() => {
                        setSelectedWsId("standalone");
                        setSelectedProjectId(p.id);
                      }}
                    >
                      <MaterialIcon name="workspace" size={14} />
                      <span className="truncate flex-1 min-w-0">{p.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="pm-main">
        {sidebarCollapsed && (
          <div className="mb-2">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E5E5] bg-[#F7F7F7] px-2.5 py-1 text-xs font-medium text-[#303036] hover:bg-[#F0F0F0] cursor-pointer"
              title="Mở sidebar Nhóm và đề tài"
            >
              <span>»</span>
              <span>Nhóm và đề tài</span>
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
            {members.length > 0 && (
              <div className="pm-avatar-stack" aria-label="Thành viên">
                {members.slice(0, 3).map((m) => (
                  <UserAvatar
                    key={m.user_id}
                    name={m.full_name}
                    avatarUrl={m.avatar_url}
                    seed={m.user_id || m.email || m.full_name}
                    size={26}
                    className="-ml-1.5 first:ml-0 ring-2 ring-[var(--canvas)]"
                  />
                ))}
                {members.length > 3 && <span className="pm-avatar-more">+{members.length - 3}</span>}
              </div>
            )}
            {(activeProject?.my_role === "lead" || isWsAdmin) && (
              <button
                type="button"
                className="pm-invite-ghost"
                onClick={() => {
                  setInviteProjectId(activeId ? `proj:${activeId}` : activeWs ? `ws:${activeWs.id}` : "");
                  setModal("invite");
                }}
              >
                + Mời thành viên
              </button>
            )}
            {(activeWs ? isWsAdmin : true) && (
              <button type="button" className="pm-invite-btn" onClick={() => setModal("create-project")}>
                + Tạo đề tài
              </button>
            )}
            {activeWs && activeWs.my_role === "owner" && (
              <button
                type="button"
                className="pm-invite-ghost text-[var(--status-danger)]"
                disabled={deleteWsMut.isPending}
                onClick={() => {
                  if (!window.confirm(`Xóa nhóm "${activeWs.name}"?`)) return;
                  deleteWsMut.mutate({ workspaceId: activeWs.id });
                }}
              >
                Xóa nhóm
              </button>
            )}
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="pm-tabs-bar">
          <div className="pm-tabs" role="group">
            {(
              [
                { id: "projects", label: "Đề tài" },
                { id: "members", label: "Thành viên" },
                { id: "resources", label: "Tài nguyên" },
                { id: "library", label: "Thư viện" },
                { id: "meetings", label: "Lịch họp" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                className="pm-tab"
                data-active={tab === t.id}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body Grid */}
        <div className="pm-body-grid">
          <div className="pm-tables-col">
            {tab === "projects" && (
              <>
                <table className="pm-table">
                  <thead>
                    <tr>
                      <th>Đề tài</th>
                      <th>Trạng thái</th>
                      <th>Vai trò</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {scopedProjects.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="pm-empty-cell">
                          Chưa có đề tài nào trong nhóm này.
                        </td>
                      </tr>
                    ) : (
                      scopedProjects.map((p, idx) => (
                        <tr
                          key={p.id}
                          data-selected={p.id === activeId}
                          className="cursor-pointer"
                          onClick={() => {
                            setOpenMenuId(null);
                            navigate(`/workspace?project=${p.id}`);
                          }}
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
                              {p.status === "archived"
                                ? "Lưu trữ"
                                : p.status === "paused"
                                  ? "Tạm dừng"
                                  : p.status === "completed"
                                    ? "Hoàn thành"
                                    : "Đang thực hiện"}
                            </span>
                          </td>
                          <td>{roleLabel(p.my_role)}</td>
                          <td className="text-right">
                            <div className="relative inline-flex items-center gap-1">
                              <button
                                type="button"
                                className="ros-icon-btn ros-icon-btn--sm"
                                aria-label={`Tùy chọn cho ${p.title}`}
                                aria-expanded={openMenuId === p.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (openMenuId === p.id) {
                                    setOpenMenuId(null);
                                    setOpenMenuAnchor(null);
                                  } else {
                                    setOpenMenuAnchor(e.currentTarget);
                                    setOpenMenuId(p.id);
                                  }
                                }}
                              >
                                <MaterialIcon name="more_horiz" size={16} />
                              </button>
                              <PortalMenu
                                open={openMenuId === p.id}
                                anchorEl={openMenuAnchor}
                                onClose={() => {
                                  setOpenMenuId(null);
                                  setOpenMenuAnchor(null);
                                }}
                                minWidth={176}
                              >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-muted)]"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setOpenMenuAnchor(null);
                                      setDetailProject(p);
                                    }}
                                  >
                                    <MaterialIcon name="info" size={15} />
                                    <span>Thông tin chi tiết</span>
                                  </button>
                                  {p.my_role === "lead" && p.status !== "archived" && (
                                    <>
                                      {p.status !== "paused" && (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-hover)]"
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setOpenMenuAnchor(null);
                                            updateProjStatusMut.mutate({ projectId: p.id, status: "paused" });
                                          }}
                                        >
                                          <MaterialIcon name="info" size={15} />
                                          <span>Tạm dừng</span>
                                        </button>
                                      )}
                                      {p.status === "paused" && (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-hover)]"
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setOpenMenuAnchor(null);
                                            updateProjStatusMut.mutate({ projectId: p.id, status: "active" });
                                          }}
                                        >
                                          <MaterialIcon name="check" size={15} />
                                          <span>Tiếp tục thực hiện</span>
                                        </button>
                                      )}
                                      {p.status !== "completed" && (
                                        <button
                                          type="button"
                                          role="menuitem"
                                          className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-hover)]"
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setOpenMenuAnchor(null);
                                            updateProjStatusMut.mutate({ projectId: p.id, status: "completed" });
                                          }}
                                        >
                                          <MaterialIcon name="check" size={15} />
                                          <span>Đánh dấu hoàn thành</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        role="menuitem"
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-[var(--text-primary)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-hover)]"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          setOpenMenuAnchor(null);
                                          if (window.confirm(`Lưu trữ đề tài "${p.title}"? Dữ liệu vẫn được giữ nguyên.`)) {
                                            archiveProjMut.mutate(p.id);
                                          }
                                        }}
                                      >
                                        <MaterialIcon name="archive" size={15} />
                                        <span>Lưu trữ</span>
                                      </button>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-[13px] text-[var(--status-danger)] bg-transparent border-0 cursor-pointer hover:bg-[var(--surface-hover)]"
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          setOpenMenuAnchor(null);
                                          if (window.confirm(`Xóa vĩnh viễn đề tài "${p.title}" và toàn bộ công việc/tài nguyên bên trong?`)) {
                                            deleteProjMut.mutate(p.id);
                                          }
                                        }}
                                      >
                                        <MaterialIcon name="close" size={15} />
                                        <span>Xóa đề tài</span>
                                      </button>
                                    </>
                                  )}
                              </PortalMenu>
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
                            </div>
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
                        <tr key={t.id} onClick={() => navigate(buildEntityUrl({ entityType: "task", entityId: t.id, projectId: t.projectId }))}>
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
                  <span className="text-sm font-medium">Thành viên</span>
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
                      members.map((m) => (
                        <tr key={m.user_id}>
                          <td>
                            <div className="pm-proj-cell">
                              <UserAvatar
                                name={m.full_name}
                                avatarUrl={m.avatar_url}
                                seed={m.user_id || m.email || m.full_name}
                                size={28}
                              />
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
                            {showingWorkspaceMembers
                              ? activeWs?.my_role === "owner" && m.role !== "owner" && (
                                  <button
                                    type="button"
                                    className="pm-revoke-btn"
                                    onClick={() => removeWsMemberMut.mutate({ workspaceId: activeWs.id, userId: m.user_id })}
                                  >
                                    Thu hồi
                                  </button>
                                )
                              : activeProject?.my_role === "lead" && m.role !== "lead" && (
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
              <div className="space-y-4">
                {activeWs && (
                  <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="text-sm font-semibold text-[var(--text-primary)] block">
                          Lưu trữ tài nguyên nhóm
                        </strong>
                        <span className="text-[11.5px] text-[var(--text-secondary)]">
                          Chỉ tài nguyên dùng chung mới mặc định lưu vào Drive tập trung. Tài nguyên cá nhân và kết quả công việc tiếp tục dùng Drive cá nhân.
                        </span>
                      </div>
                      <span className={`ros-pill ${wsStorageCfg.data?.connection_status === "connected" ? "ros-pill-mint" : "ros-pill-neutral"}`}>
                        {wsStorageCfg.data?.connection_status === "connected" ? "Đã kết nối Google Drive" : "Chưa cấu hình Google Drive"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-secondary)]">
                      <span>
                        Nguồn hiện tại:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {wsStorageCfg.data?.connection_status === "connected"
                            ? `${wsStorageCfg.data.connected_account_email ?? "Google Drive"}${wsStorageCfg.data.root_folder_name ? ` / ${wsStorageCfg.data.root_folder_name}` : ""}`
                            : "Kho lưu trữ ResearchOS"}
                        </strong>
                        {!oauthStatus.data?.oauth_configured &&
                          " · Để kết nối Google Drive / Shared Drive của nhóm, quản trị viên cần cấu hình Google OAuth (drive.file) trên máy chủ."}
                      </span>
                      {isWsAdmin && oauthStatus.data?.oauth_configured && (
                        <button
                          type="button"
                          className="ros-btn-ghost !min-h-[28px] !py-1 !px-3 !text-xs"
                          onClick={async () => {
                            try {
                              const res = await researchApi.authorizeGoogleDrive("central");
                              if (res.auth_url.startsWith("https://accounts.google.com/")) {
                                window.location.assign(res.auth_url);
                              }
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Không thể khởi tạo kết nối Google Drive.");
                            }
                          }}
                        >
                          Kết nối Google Drive
                        </button>
                      )}
                    </div>
                  </section>
                )}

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
                        <tr key={r.id} onClick={() => navigate(buildEntityUrl({ entityType: "resource", entityId: r.id, projectId: r.project_id }))}>
                          <td><strong>{r.title}</strong></td>
                          <td>{r.resource_type}</td>
                          <td>
                            {({
                              private: "Riêng tư",
                              restricted: "Chia sẻ giới hạn",
                              project: "Dùng chung đề tài",
                              workspace: "Dùng chung nhóm",
                              shared_with_supervisor: "Đã chia sẻ GVHD",
                              lead_only: "Chỉ Trưởng đề tài",
                            } as Record<string, string>)[r.share_scope] ?? r.share_scope}
                          </td>
                          <td className="text-right"><span className="pm-row-arrow">→</span></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "library" && (
              <>
                <div className="pm-section-bar">
                  {activeWsId === "standalone" ? (
                    <span className="text-sm font-medium">Thư viện nhóm</span>
                  ) : (
                    <button
                      type="button"
                      className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--action-primary)] bg-transparent border-0 p-0 cursor-pointer inline-flex items-center gap-1"
                      onClick={() => navigate(`/library?workspace=${activeWsId}`)}
                      title="Mở toàn bộ thư viện nhóm"
                    >
                      <span>Thư viện nhóm</span>
                      <span aria-hidden="true">›</span>
                    </button>
                  )}
                </div>
                {activeWsId === "standalone" ? (
                  <p className="py-6 text-sm text-[var(--text-muted)]">
                    Các đề tài độc lập sử dụng thư viện riêng bên trong không gian đề tài tương ứng.
                  </p>
                ) : (
                  <table className="pm-table">
                    <thead>
                      <tr>
                        <th>Tài liệu</th>
                        <th>Tác giả</th>
                        <th>Năm</th>
                        <th>Trạng thái</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {workspaceLibrary.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="pm-empty-cell">
                            Chưa có tài liệu nào trong thư viện nhóm này.
                          </td>
                        </tr>
                      ) : (
                        workspaceLibrary.map((entry) => (
                          <tr
                            key={entry.id}
                            className="cursor-pointer"
                            onClick={() => navigate(`/library?workspace=${activeWsId}&entry=${encodeURIComponent(entry.id)}`)}
                          >
                            <td>
                              <strong>{entry.title}</strong>
                            </td>
                            <td className="text-[var(--text-muted)]">
                              {entry.authors?.slice(0, 2).join(", ") || "—"}
                            </td>
                            <td>{entry.published_year ?? "—"}</td>
                            <td>
                              {entry.reading_status === "synthesized"
                                ? "Đã tổng hợp"
                                : entry.reading_status === "reading"
                                  ? "Đang đọc"
                                  : "Chưa đọc"}
                            </td>
                            <td className="text-right">
                              <span className="pm-row-arrow">→</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </>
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
                      <tr key={ev.id} onClick={() => navigate(buildEntityUrl({ entityType: "event", entityId: ev.id, projectId: ev.project_id }))}>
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
        </div>
      </div>

      {/* Modal: Mời tham gia */}
      {modal === "invite" && (
        <CenteredDialog onClose={() => setModal(null)} title="Mời tham gia">
            <div className="pm-modal-head">
              <h2>Mời tham gia</h2>
              <button type="button" onClick={() => setModal(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>

            <div className="pm-modal-tabs">
              <button type="button" aria-pressed={inviteTab === "email"} data-active={inviteTab === "email"} onClick={() => setInviteTab("email")}>
                Gửi lời mời
              </button>
              <button type="button" aria-pressed={inviteTab === "link"} data-active={inviteTab === "link"} onClick={() => setInviteTab("link")}>
                Liên kết mời
              </button>
            </div>

            {inviteTab === "email" ? (
              <form onSubmit={handleInvite} className="pm-modal-form">
                <div className="pm-modal-crumb">
                  {activeWs?.name ?? "Độc lập"}
                  {(() => {
                    const sel = inviteProjectId || (activeId ? `proj:${activeId}` : activeWs ? `ws:${activeWs.id}` : "");
                    if (sel.startsWith("ws:")) {
                      const w = wsList.find((x) => x.id === sel.slice(3));
                      return w ? ` / ${w.name}` : "";
                    }
                    const pid = sel.startsWith("proj:") ? sel.slice(5) : sel;
                    const p = projectList.find((x) => x.id === pid);
                    return p ? ` / ${p.title}` : "";
                  })()}
                </div>

                <label className="pm-field">
                  <span>Phạm vi</span>
                  <select
                    value={inviteProjectId || (activeId ? `proj:${activeId}` : activeWs ? `ws:${activeWs.id}` : "")}
                    onChange={(e) => setInviteProjectId(e.target.value)}
                  >
                    {wsList
                      .filter((w) => w.my_role === "owner")
                      .map((w) => (
                        <option key={`ws:${w.id}`} value={`ws:${w.id}`}>
                          Nhóm · {w.name}
                        </option>
                      ))}
                    {projectList.map((p) => (
                      <option key={`proj:${p.id}`} value={`proj:${p.id}`}>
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
                  {(inviteProjectId || (activeId ? `proj:${activeId}` : activeWs ? `ws:${activeWs.id}` : "")).startsWith("ws:") ? (
                    <select value={memberRole === "lead" ? "lead" : "member"} onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])}>
                      <option value="member">Thành viên nhóm</option>
                      <option value="lead">Trưởng nhóm</option>
                    </select>
                  ) : (
                    <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])}>
                      <option value="member">Member</option>
                      <option value="lead">Owner / Leader</option>
                      <option value="supervisor">GVHD</option>
                      <option value="viewer">Chỉ đọc</option>
                    </select>
                  )}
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
        </CenteredDialog>
      )}

      {/* Modal: Tạo đề tài */}
      {modal === "create-project" && (
        <CenteredDialog onClose={() => setModal(null)} title="Tạo đề tài mới">
            <div className="pm-modal-head">
              <h2>Tạo đề tài mới</h2>
              <button type="button" onClick={() => setModal(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="pm-modal-form">
              <label className="pm-field">
                <span>Tên đề tài</span>
                <input required value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="Ví dụ: Vị trí cửa hàng bán lẻ" />
              </label>
              <label className="pm-field">
                <span>Slug định danh</span>
                <input required value={projSlug} onChange={(e) => setProjSlug(e.target.value)} placeholder="retail-geography" />
              </label>
              <label className="pm-field">
                <span>Mô tả ngắn</span>
                <textarea value={projDesc} onChange={(e) => setProjDesc(e.target.value)} rows={2} placeholder="Mục tiêu nghiên cứu…" />
              </label>
              <label className="pm-field">
                <span>Vai trò của bạn trong đề tài</span>
                <select value={projCreatorRole} onChange={(e) => setProjCreatorRole(e.target.value as "lead" | "member" | "supervisor")}>
                  <option value="lead">Trưởng đề tài</option>
                  <option value="member">Thành viên</option>
                  <option value="supervisor">Giảng viên hướng dẫn</option>
                </select>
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
        </CenteredDialog>
      )}

      {/* Modal: Thông tin chi tiết đề tài */}
      {detailProject && (
        <CenteredDialog onClose={() => setDetailProject(null)} title="Thông tin đề tài">
          <div className="pm-modal-head">
            <h2>{detailProject.title}</h2>
            <button type="button" onClick={() => setDetailProject(null)} aria-label="Đóng">
              <MaterialIcon name="close" size={18} />
            </button>
          </div>
          <div className="space-y-3 py-2 text-sm">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Mã định danh</div>
              <div className="font-mono text-[var(--text-primary)]">{detailProject.slug}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Trạng thái</div>
              <div>{detailProject.status === "archived" ? "Lưu trữ" : "Đang thực hiện"}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Vai trò của bạn</div>
              <div>{roleLabel(detailProject.my_role)}</div>
            </div>
            {detailProject.description && (
              <div>
                <div className="text-xs text-[var(--text-muted)]">Mô tả</div>
                <div className="text-[var(--text-primary)]">{detailProject.description}</div>
              </div>
            )}
          </div>
          <div className="pm-modal-foot">
            <button type="button" className="pm-btn-cancel" onClick={() => setDetailProject(null)}>
              Đóng
            </button>
            <button
              type="button"
              className="pm-btn-primary"
              onClick={() => {
                const targetId = detailProject.id;
                setDetailProject(null);
                navigate(`/workspace?project=${targetId}`);
              }}
            >
              Mở không gian đề tài
            </button>
          </div>
        </CenteredDialog>
      )}

      {/* Modal: Tạo nhóm */}
      {modal === "create-workspace" && (
        <CenteredDialog onClose={() => setModal(null)} title="Tạo nhóm nghiên cứu">
            <div className="pm-modal-head">
              <h2>Tạo nhóm nghiên cứu</h2>
              <button type="button" onClick={() => setModal(null)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateWs} className="pm-modal-form">
              <label className="pm-field">
                <span>Tên nhóm</span>
                <input required value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="Ví dụ: Nhóm nghiên cứu bán lẻ" />
              </label>
              <label className="pm-field">
                <span>Slug định danh</span>
                <input required value={wsSlug} onChange={(e) => setWsSlug(e.target.value)} placeholder="retail-lab" />
              </label>
              <label className="pm-field">
                <span>Mô tả</span>
                <textarea value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} rows={2} />
              </label>
              <label className="pm-field">
                <span>Vai trò của bạn trong nhóm</span>
                <select value={wsCreatorRole} onChange={(e) => setWsCreatorRole(e.target.value as "owner" | "member")}>
                  <option value="owner">Trưởng nhóm</option>
                  <option value="member">Thành viên</option>
                </select>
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
        </CenteredDialog>
      )}
    </div>
  );
}
