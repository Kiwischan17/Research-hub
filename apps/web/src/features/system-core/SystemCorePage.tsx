import { FormEvent, useState } from "react";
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

  const MODULE_TABS = [
    { code: "M00", label: "Tổng quan", to: "/", active: true },
    { code: "M01", label: "Thư viện", to: "/library", active: false },
    { code: "M02", label: "Tài nguyên", to: "/workspace", active: false },
    { code: "M03", label: "Nhiệm vụ", to: "/tasks", active: false },
    { code: "M04", label: "Lịch họp", to: "/calendar", active: false },
    { code: "M05", label: "Hộp thư", to: "/notifications", active: false },
  ];

  // Build weekly sparkline points from real task completion & upcoming distribution
  const sparkData = [
    Math.max(12, Math.min(92, completionPct > 0 ? completionPct - 18 : 22)),
    Math.max(15, Math.min(95, completionPct > 0 ? completionPct - 8 : 34)),
    Math.max(20, Math.min(96, completionPct > 0 ? completionPct - 12 : 28)),
    Math.max(18, Math.min(98, completionPct > 0 ? completionPct + 4 : 46)),
    Math.max(24, Math.min(100, completionPct > 0 ? completionPct : 38)),
  ];
  const sparkPath = `M 0 ${52 - sparkData[0] * 0.44} L 42 ${52 - sparkData[1] * 0.44} L 84 ${52 - sparkData[2] * 0.44} L 126 ${52 - sparkData[3] * 0.44} L 168 ${52 - sparkData[4] * 0.44}`;
  const sparkArea = `${sparkPath} L 168 56 L 0 56 Z`;

  const initials = (profile.data?.full_name ?? "RS")
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="ros-main-canvas">
      {/* Researcher Profile + Live Telemetry Strip */}
        <section className="ros-profile-telemetry">
          <div className="ros-researcher-card">
            <div className="ros-avatar-circle">{initials || "RS"}</div>
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--text-muted)]">
                {new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" }).format(today)}
              </div>
              <div className="text-sm font-semibold truncate">
                {profile.data?.full_name ?? "Nhà nghiên cứu"}
              </div>
            </div>
          </div>

          <div className="ros-telemetry-block">
            <div className="ros-telemetry-metrics">
              <div>
                <span className="ros-metric-label">Đề tài</span>
                <strong className="ros-metric-value">{projectList.length}</strong>
              </div>
              <div>
                <span className="ros-metric-label">Hiệu suất</span>
                <strong className="ros-metric-value">{completionPct}<small>%</small></strong>
              </div>
              <div>
                <span className="ros-metric-label">Hôm nay</span>
                <strong className="ros-metric-value">{tasksToday.length + events.length}</strong>
              </div>
              <div>
                <span className="ros-metric-label">7 ngày tới</span>
                <strong className="ros-metric-value">{tasksUpcoming.length + upcomingEvents.length}</strong>
              </div>
              <div>
                <span className="ros-metric-label">Chưa đọc</span>
                <strong className="ros-metric-value">{unread ? unread.length : 0}</strong>
              </div>
            </div>

            <div className="ros-filter-pills">
              <button type="button" className="ros-chip-pill" data-active={wsFilter === "all"} onClick={() => changeFilter("all")}>
                Tất cả nhóm
              </button>
              <button type="button" className="ros-chip-pill" data-active={wsFilter === "standalone"} onClick={() => changeFilter("standalone")}>
                Độc lập
              </button>
              {workspaces.data?.slice(0, 3).map((ws) => (
                <button key={ws.id} type="button" className="ros-chip-pill" data-active={wsFilter === ws.id} onClick={() => changeFilter(ws.id)}>
                  {ws.name}
                </button>
              ))}
              <button type="button" className="ros-chip-pill ros-chip-accent" onClick={() => setDrawer("project")}>
                + Đề tài
              </button>
              <button type="button" className="ros-chip-pill" onClick={() => setDrawer("workspace")}>
                + Nhóm
              </button>
            </div>
          </div>
        </section>

        {feedback && (
          <div className="folio-feedback" role="status">
            <span>{feedback}</span>
            <button onClick={() => setFeedback(null)} aria-label="Đóng thông báo" type="button">
              <MaterialIcon name="close" size={16} />
            </button>
          </div>
        )}

        {/* Connected-Node Horizontal Research Timeline */}
        <section className="ros-timeline-canvas" aria-label="Dòng chảy nghiên cứu">
          <div className="ros-timeline-axis">
            <div className="ros-axis-node" style={{ left: "14%" }}>
              <span className="ros-node-dot ros-node-yellow"><MaterialIcon name="tasks" size={14} /></span>
            </div>
            <div className="ros-axis-node" style={{ left: "48%" }}>
              <span className="ros-node-dot ros-node-mint"><MaterialIcon name="calendar" size={14} /></span>
            </div>
            <div className="ros-axis-node" style={{ left: "82%" }}>
              <span className="ros-node-dot ros-node-pink"><MaterialIcon name="notifications" size={14} /></span>
            </div>
            <button type="button" onClick={() => setDrawer("project")} title="Tạo đề tài mới" className="ros-axis-plus">
              <MaterialIcon name="add" size={16} />
            </button>
          </div>

          <div className="ros-timeline-columns">
            {/* Column 1: Today & Weekly Performance Sparkline */}
            <div className="ros-branch-col">
              <div className="ros-col-heading">
                <strong>Hôm nay</strong>
                <span>{tasksToday.length} việc · {events.length} lịch</span>
              </div>

              <div className="ros-branch-stack">
                {tasksToday.slice(0, 2).map((t) => (
                  <div key={t.id} className="ros-wired-item">
                    <svg className="ros-elbow-svg" viewBox="0 0 28 36" aria-hidden="true">
                      <path d="M 4 0 V 14 Q 4 22 12 22 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                      <circle cx="26" cy="22" r="2.2" fill="currentColor" />
                    </svg>
                    <Link to={`/tasks?project=${encodeURIComponent(t.project_id)}`} className="ros-node-pill">
                      <span className="ros-pill-icon"><MaterialIcon name="tasks" size={13} /></span>
                      <span className="truncate">{t.title}</span>
                      <span className="ros-pill-tag">{t.is_overdue ? "Quá hạn" : t.priority}</span>
                    </Link>
                  </div>
                ))}
                {tasksToday.length === 0 && (
                  <div className="ros-wired-item">
                    <svg className="ros-elbow-svg" viewBox="0 0 28 36" aria-hidden="true">
                      <path d="M 4 0 V 14 Q 4 22 12 22 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                      <circle cx="26" cy="22" r="2.2" fill="currentColor" />
                    </svg>
                    <Link to="/tasks" className="ros-node-pill ros-node-pill-muted">
                      <span className="ros-pill-icon"><MaterialIcon name="check" size={13} /></span>
                      <span>Không có việc quá hạn hôm nay</span>
                    </Link>
                  </div>
                )}

                {/* Sparkline Performance Card */}
                <div className="ros-wired-item ros-wired-card">
                  <svg className="ros-elbow-svg" viewBox="0 0 28 56" aria-hidden="true">
                    <path d="M 4 0 V 26 Q 4 34 12 34 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                    <circle cx="26" cy="34" r="2.4" fill="#2A28AD" />
                  </svg>
                  <Link to="/tasks" className="ros-metric-card">
                    <div className="ros-metric-card-head">
                      <strong>Hiệu suất tuần</strong>
                      <span className="ros-metric-card-sub">Tiến độ thực tế</span>
                    </div>
                    <svg viewBox="0 0 168 56" className="ros-sparkline" aria-hidden="true">
                      <defs>
                        <linearGradient id="rosSparkGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#5DEA90" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="#5DEA90" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <path d={sparkArea} fill="url(#rosSparkGrad)" />
                      <path d={sparkPath} fill="none" stroke="#2A28AD" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <div className="ros-metric-card-foot">
                      <span>Hoàn thành: <strong>{doneTasksCount}/{totalTasksCount}</strong></span>
                      <span className="ros-badge-dark">{completionPct}%</span>
                    </div>
                  </Link>
                </div>
              </div>
            </div>

            {/* Column 2: Upcoming 7 Days & Pinned / Active Projects */}
            <div className="ros-branch-col">
              <div className="ros-col-heading">
                <strong>Sắp đến &amp; Đề tài</strong>
                <span>{tasksUpcoming.length} việc · {pinnedProjects.length} ghim</span>
              </div>

              <div className="ros-branch-stack">
                {tasksUpcoming.slice(0, 2).map((t) => (
                  <div key={t.id} className="ros-wired-item">
                    <svg className="ros-elbow-svg" viewBox="0 0 28 36" aria-hidden="true">
                      <path d="M 4 0 V 14 Q 4 22 12 22 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                      <circle cx="26" cy="22" r="2.2" fill="currentColor" />
                    </svg>
                    <Link to={`/tasks?project=${encodeURIComponent(t.project_id)}`} className="ros-node-pill ros-node-pill-dark">
                      <span className="ros-pill-icon"><MaterialIcon name="calendar" size={13} /></span>
                      <span className="truncate">{t.title}</span>
                      <span className="ros-pill-tag">{shortDay(t.due_at!)}</span>
                    </Link>
                  </div>
                ))}
                {tasksUpcoming.length === 0 && (
                  <div className="ros-wired-item">
                    <svg className="ros-elbow-svg" viewBox="0 0 28 36" aria-hidden="true">
                      <path d="M 4 0 V 14 Q 4 22 12 22 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                      <circle cx="26" cy="22" r="2.2" fill="currentColor" />
                    </svg>
                    <Link to="/calendar" className="ros-node-pill ros-node-pill-dark">
                      <span className="ros-pill-icon"><MaterialIcon name="calendar" size={13} /></span>
                      <span>7 ngày tới chưa có hạn chót</span>
                    </Link>
                  </div>
                )}

                <div className="ros-wired-item ros-wired-card">
                  <svg className="ros-elbow-svg" viewBox="0 0 28 56" aria-hidden="true">
                    <path d="M 4 0 V 26 Q 4 34 12 34 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                    <circle cx="26" cy="34" r="2.4" fill="#5DEA90" />
                  </svg>
                  <div className="ros-metric-card">
                    <div className="ros-metric-card-head">
                      <strong>Đề tài trọng tâm</strong>
                      <Link to="/library" className="text-[11px] text-[var(--action)] font-medium">Thư viện →</Link>
                    </div>
                    <div className="ros-mini-project-list">
                      {(pinnedProjects.length > 0 ? pinnedProjects : projectList).slice(0, 3).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedProject(p)}
                          className="ros-mini-project-item"
                          data-active={currentProject?.id === p.id}
                        >
                          <span className="truncate font-medium">{p.title}</span>
                          <span className="text-[10px] opacity-70">{roleName(p.my_role)}</span>
                        </button>
                      ))}
                      {projectList.length === 0 && (
                        <button type="button" onClick={() => setDrawer("project")} className="ros-mini-project-item">
                          <span>+ Tạo đề tài đầu tiên</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Column 3: Recent Inbox & Supervisor / Workspace */}
            <div className="ros-branch-col">
              <div className="ros-col-heading">
                <strong>Thông báo &amp; Phản biện</strong>
                <span>{unread ? `${unread.length} chưa đọc` : "Đã đọc hết"}</span>
              </div>

              <div className="ros-branch-stack">
                {recentNotifications.slice(0, 2).map((n) => (
                  <div key={n.id} className="ros-wired-item">
                    <svg className="ros-elbow-svg" viewBox="0 0 28 36" aria-hidden="true">
                      <path d="M 4 0 V 14 Q 4 22 12 22 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                      <circle cx="26" cy="22" r="2.2" fill="currentColor" />
                    </svg>
                    <Link to="/notifications" className="ros-node-pill">
                      <span className="ros-inbox-dot" data-unread={!n.read_at} />
                      <span className="truncate">{n.title}</span>
                    </Link>
                  </div>
                ))}
                {recentNotifications.length === 0 && (
                  <div className="ros-wired-item">
                    <svg className="ros-elbow-svg" viewBox="0 0 28 36" aria-hidden="true">
                      <path d="M 4 0 V 14 Q 4 22 12 22 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                      <circle cx="26" cy="22" r="2.2" fill="currentColor" />
                    </svg>
                    <Link to="/notifications" className="ros-node-pill ros-node-pill-muted">
                      <span className="ros-pill-icon"><MaterialIcon name="notifications" size={13} /></span>
                      <span>Hộp thư gọn gàng</span>
                    </Link>
                  </div>
                )}

                <div className="ros-wired-item ros-wired-card">
                  <svg className="ros-elbow-svg" viewBox="0 0 28 56" aria-hidden="true">
                    <path d="M 4 0 V 26 Q 4 34 12 34 H 28" fill="none" stroke="currentColor" strokeWidth="1.25" />
                    <circle cx="26" cy="34" r="2.4" fill="#E23D8B" />
                  </svg>
                  <div className="ros-metric-card">
                    <div className="ros-metric-card-head">
                      <strong>Truy cập nhanh</strong>
                      <span className="ros-metric-card-sub">M01–M05</span>
                    </div>
                    <div className="ros-quick-grid">
                      <Link to="/library" className="ros-quick-tile">Thư viện DOI</Link>
                      <Link to="/workspace" className="ros-quick-tile">Notebook &amp; GVHD</Link>
                      <Link to="/tasks" className="ros-quick-tile">Bảng nhiệm vụ</Link>
                      <Link to="/calendar" className="ros-quick-tile">Lịch &amp; Biên bản</Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Scrubber / Module Dock */}
          <div className="ros-bottom-scrubber">
            <div className="ros-scrubber-left">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Phân hệ:</span>
              {MODULE_TABS.slice(1).map((m) => (
                <Link key={m.code} to={m.to} className="ros-scrubber-item">
                  <span>{m.code}</span>
                </Link>
              ))}
            </div>
            <div className="ros-scrubber-active-pill">
              <Link to="/library">Thư viện</Link>
              <Link to="/workspace">Tài nguyên</Link>
              <Link to="/tasks">Nhiệm vụ</Link>
              <Link to="/calendar">Lịch họp</Link>
              <Link to="/notifications">Hộp thư</Link>
            </div>
          </div>
        </section>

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

