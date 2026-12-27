import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, TaskItem, researchApi } from "../../shared/api/client";
import { CopyChip, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import "./overview-canvas.css";

type WorkspaceFilter = "all" | "standalone" | string;
type ActiveDrawer = "manage" | "project" | "workspace" | "member" | null;
type OverviewMode = "context" | "team";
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
  const [mode, setMode] = useState<OverviewMode>("team");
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
  const activeFocusProject = projectList.find((p) => p.id === selectedProject?.id) ?? pinnedProjects[0] ?? projectList[0] ?? null;
  const pov = activeFocusProject?.my_role ?? "";
  const teamMode = pov === "lead" && mode === "team";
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
  const startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const plusDays = (days: number) => new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + days);
  const dayStart = startDate.getTime();
  const dayCount = horizon === "day" ? 1 : horizon === "week" ? 7 : 30;
  const horizonLimit = plusDays(dayCount).getTime();
  const activeIdx = projectList.findIndex((p) => p.id === activeId);
  const activeTaskQuery = activeIdx >= 0 ? taskQueries[activeIdx] : undefined;
  const projectTasks = activeTaskQuery?.data ?? [];
  const projectMilestones = activeIdx >= 0 ? milestoneQueries[activeIdx]?.data ?? [] : [];
  const scopedTasks = pov === "member"
    ? projectTasks.filter((t) => t.assignee_id === profile.data?.id)
    : pov === "supervisor" ? projectTasks.filter((t) => t.status === "in_review")
    : projectTasks;
  // Real due dates only. No invented work shifts, duration or task-resource links.
  const timelineNodes = scopedTasks
    .filter(t => t.status !== "cancelled" && (t.status !== "done" || (teamMode && !!t.due_at && new Date(t.due_at).getTime() >= dayStart)))
    .filter(t => !t.due_at || new Date(t.due_at).getTime() < horizonLimit)
    .sort((a,b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity) - (b.due_at ? new Date(b.due_at).getTime() : Infinity));

  const visibleResources = (focusResources.data ?? []).filter(r => pov !== "supervisor" || r.share_scope === "shared_with_supervisor");
  const papers = pov === "supervisor" ? [] : focusLibrary.data ?? [];
  const feedbackIssues = (focusIssues.data ?? []).filter(i => pov !== "supervisor" || i.status === "waiting_supervisor" || i.status === "discussing");
  const unreadNotifs = (inbox.data ?? []).filter(n => !n.read_at);
  const roleName = (role: string) => ({ lead: "Leader", member: "Member", supervisor: "Mentor", viewer: "Chỉ đọc" }[role] ?? role);
  const relativeDate = (date: string) => new Intl.DateTimeFormat("vi-VN", {day:"2-digit",month:"2-digit"}).format(new Date(date));
  const dateLabel = new Intl.DateTimeFormat("vi-VN", {weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(today);
  const statusName = (status: TaskItem["status"]) => ({todo:"Cần làm",in_progress:"Đang làm",in_review:"Chờ duyệt",done:"Hoàn thành",blocked:"Bị chặn",cancelled:"Đã hủy"}[status]);
  const dueLabel = (task: TaskItem) => task.due_at ? (task.is_overdue && task.status !== "done" ? "Quá hạn · " : "Hạn · ") + relativeDate(task.due_at) : "Chưa đặt hạn";

  function openTask(t: TaskItem) {
    setInspected({kind:"Nhiệm vụ",title:t.title,subtitle:`${dueLabel(t)} · ${statusName(t.status)}`,detail:t.description || "Chưa có mô tả.",to:`/tasks${pq}`,actionLabel:"Mở nhiệm vụ"});
  }
  function changeProject(p: ProjectSummary) {
    setSelectedProject(p);
    setInspected(null);
    setMode("team");
  }

  // These are project-level materials, not inferred bindings to individual tasks.
  const contextBranches = [
    ...visibleResources.slice(0, 2).map(r => ({id:`res-${r.id}`,kind:r.resource_type,tagClass:"mint",title:r.title,detail:r.description || `Phạm vi: ${r.share_scope}`,to:`/workspace${pq}`,actionLabel:"Mở tài nguyên"})),
    ...papers.slice(0, 1).map(p => ({id:`pap-${p.id}`,kind:"Bài báo",tagClass:"yellow",title:p.title,detail:p.doi ? `DOI: ${p.doi}` : "Tài liệu thư viện đề tài",to:`/library${pq}`,actionLabel:"Mở thư viện"})),
    ...feedbackIssues.slice(0, 1).map(i => ({id:`iss-${i.id}`,kind:`Phản biện · ${i.code}`,tagClass:"pink",title:i.title,detail:i.research_question || i.context || `Trạng thái: ${i.status}`,to:`/workspace${pq}`,actionLabel:"Mở luồng phản biện"})),
  ];
  function projectInspector() {
    if (!activeFocusProject) return;
    setInspected({kind:"Đề tài",title:activeFocusProject.title,subtitle:roleName(pov),detail:activeFocusProject.description || "Chưa có mô tả đề tài.",to:`/workspace${pq}`,actionLabel:"Mở tài nguyên đề tài"});
  }

  // Geometry follows the actual rendered nodes, including resize and long Vietnamese titles.
  const canvasRef = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<{width:number;height:number;paths:Array<{d:string;kind:string}>}>({width:1,height:1,paths:[]});
  useLayoutEffect(() => {
    const canvas=canvasRef.current;
    if (!canvas || teamMode) return;
    function draw() {
      if (!canvas) return;
      const frame=canvas.getBoundingClientRect();
      const paths:Array<{d:string;kind:string}>=[];
      const ticks=Array.from(canvas.querySelectorAll<HTMLElement>(".overview-time"));
      if(ticks.length>1){
        const a=ticks[0].getBoundingClientRect(),z=ticks[ticks.length-1].getBoundingClientRect();
        const x=a.right+7.5-frame.left;
        paths.push({d:`M ${x} ${a.top+a.height/2-frame.top} V ${z.top+z.height/2-frame.top}`,kind:"axis"});
      }
      const sources=Array.from(canvas.querySelectorAll<HTMLElement>("[data-edge-source]"));
      const targets=Array.from(canvas.querySelectorAll<HTMLElement>("[data-edge-target]"));
      for(const target of targets) {
        const source=sources.find(el => el.dataset.edgeSource === target.dataset.edgeTarget);
        if(!source) continue;
        const a=source.getBoundingClientRect(),b=target.getBoundingClientRect();
        const x=a.right-frame.left,y=a.top+a.height/2-frame.top;
        const ex=b.left-frame.left,ey=b.top+b.height/2-frame.top;
        if(ex<=x) continue;
        const dx=(ex-x)*.54;
        paths.push({d:`M ${x} ${y} C ${x+dx} ${y} ${ex-dx} ${ey} ${ex} ${ey}`,kind:target.dataset.edgeKind || "mint"});
      }
      setGeometry({width:frame.width,height:frame.height,paths});
    }
    draw();
    const observer=new ResizeObserver(draw);
    observer.observe(canvas);
    canvas.querySelectorAll("[data-edge-source], [data-edge-target]").forEach(el=>observer.observe(el));
    return ()=>observer.disconnect();
  },[activeId,teamMode,horizon,pov,timelineNodes.map(t=>t.id+":"+t.title+":"+t.milestone_id+":"+t.source_comment_id).join("|"),contextBranches.map(b=>b.id+":"+b.title).join("|"),Boolean(inspected),projectMilestones.map(m=>m.id+":"+m.title).join("|")]);
  useEffect(()=>{
    const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setInspected(null)};
    window.addEventListener("keydown",close);
    return ()=>window.removeEventListener("keydown",close);
  },[]);

  // Team lanes are due-date buckets, not a Gantt chart: TaskItem has no start/end timestamp.
  const bucketSize = horizon === "month" ? 7 : 1;
  const bucketCount = Math.ceil(dayCount / bucketSize);
  const buckets = [
    {key:"overdue",name:"Trước hôm nay"},
    ...Array.from({length:bucketCount},(_,i)=>({key:String(i),name:horizon==="day"?"Hôm nay": horizon==="week"?relativeDate(plusDays(i).toISOString()):`${relativeDate(plusDays(i*7).toISOString())} – ${relativeDate(plusDays(Math.min(dayCount-1,i*7+6)).toISOString())}`})),
    {key:"undated",name:"Chưa đặt hạn"},
  ];
  function bucketFor(t:TaskItem) {
    if(!t.due_at) return "undated";
    const due=new Date(t.due_at);
    if(due.getTime()<dayStart)return "overdue";
    for(let i=0;i<bucketCount;i++) if(due.getTime()<plusDays(Math.min(dayCount,(i+1)*bucketSize)).getTime())return String(i);
    return "outside";
  }
  const memberRows = (focusMembers.data ?? []).filter(m=>m.role==="lead"||m.role==="member"||timelineNodes.some(t=>t.assignee_id===m.user_id)).map(m=>({id:m.user_id,name:m.full_name}));
  const memberIds = new Set(memberRows.map(m=>m.id));
  const lanes = [...memberRows, ...(timelineNodes.some(t=>!t.assignee_id)?[{id:"unassigned",name:"Chưa giao"}]:[]), ...(timelineNodes.some(t=>t.assignee_id&&!memberIds.has(t.assignee_id))?[{id:"unknown",name:"Người được giao"}]:[])];
  const laneFor=(t:TaskItem)=>!t.assignee_id?"unassigned":memberIds.has(t.assignee_id)?t.assignee_id:"unknown";

  return (
    <div className="overview-open">
      <aside className="overview-rail">
        <div className="overview-user">
          <div className="overview-avatar">{(profile.data?.full_name || "R").slice(0,1).toUpperCase()}</div>
          <div className="overview-user-meta">
            <strong>{profile.data?.full_name || "Không gian của tôi"}</strong>
            <select className="overview-role" aria-label="Vai trò dự án" value={pov} disabled={!activeFocusProject} onChange={e=>{
              const next=projectList.find(p=>p.my_role===e.target.value);
              if(next)changeProject(next);
            }}>
              {!activeFocusProject && <option value="">Chưa có vai trò</option>}
              {[...new Set(projectList.map(p=>p.my_role))].map(role=><option key={role} value={role}>{roleName(role)}</option>)}
            </select>
          </div>
        </div>
        <div className="overview-projects">
          <span className="overview-muted">Dự án</span>
          {projectList.map(p=><button key={p.id} type="button" className="overview-project" aria-pressed={activeId===p.id} onClick={()=>changeProject(p)}><i aria-hidden="true"/><span>{p.title}</span></button>)}
          {allProjects.isPending?<span className="overview-muted">Đang tải…</span>:allProjects.isError?<button className="overview-text-action" onClick={()=>allProjects.refetch()}>Thử tải lại</button>:null}
          <button type="button" className="overview-text-action" onClick={()=>setDrawer("manage")}><MaterialIcon name="folder" size={14}/> Quản lý dự án</button>
        </div>
        {activeFocusProject?.my_role==="lead" && <button type="button" className="overview-text-action" onClick={()=>setDrawer("member")}>+ Mời thành viên</button>}
        <Link to="/notifications" className="overview-text-action">Hộp thư{inbox.isSuccess && unreadNotifs.length>0?` · ${unreadNotifs.length}`:""}</Link>
      </aside>

      <section className="overview-main" aria-label="Dòng thời gian nghiên cứu">
        <header className="overview-heading">
          <div><p className="overview-date">{dateLabel}</p><h1>{pov==="lead"?"Điều phối nghiên cứu":pov==="supervisor"?"Giám sát học thuật":"Công việc của tôi"}</h1></div>
          <div className="overview-horizons" aria-label="Khoảng thời gian">
            {([["day","Ngày"],["week","Tuần"],["month","Tháng"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={horizon===key} onClick={()=>setHorizon(key)}>{label}</button>)}
          </div>
        </header>
        {pov==="lead"&&<nav className="overview-modes" aria-label="Góc nhìn điều phối">{([["team","Điều phối nhóm"],["context","Timeline ngữ cảnh"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={mode===key} onClick={()=>{setMode(key);setInspected(null)}}>{label}</button>)}</nav>}
        {feedback&&<div className="folio-feedback" role="status"><span>{feedback}</span><button type="button" aria-label="Đóng thông báo" onClick={()=>setFeedback(null)}><MaterialIcon name="close" size={16}/></button></div>}
        {!activeFocusProject ? (
          <div className="overview-empty">
            {allProjects.isPending ? <p role="status">Đang tải đề tài…</p>:allProjects.isError?<><h2>Chưa tải được đề tài</h2><button className="overview-text-action" onClick={()=>allProjects.refetch()}>Thử lại</button></>:<><svg viewBox="0 0 120 50" width="120" aria-hidden="true"><path d="M8 25 H52 Q78 25 108 8 M52 25 Q78 25 108 42" fill="none" stroke="var(--text-muted)" strokeDasharray="3 4"/><circle cx="8" cy="25" r="4" fill="var(--action)"/><circle cx="108" cy="8" r="4" fill="#5DEA90"/><circle cx="108" cy="42" r="4" fill="#E23D8B"/></svg><h2>Khởi tạo đề tài đầu tiên</h2><p>Liên kết nhiệm vụ, tài liệu và kết quả nghiên cứu trong một không gian.</p><button type="button" className="ros-btn-primary" onClick={()=>setDrawer("project")}>+ Đề tài mới</button></>}
          </div>
        ) : (
          <>
          <div className="overview-work" data-inspector={Boolean(inspected)}>
            <div className="overview-stage">
              {teamMode ? <>
                <div className="overview-team-note">Theo hạn nộp · {horizon==="day"?"hôm nay":horizon==="week"?"7 ngày tới":"30 ngày tới"} · không biểu diễn thời lượng làm việc</div>
                {activeTaskQuery?.isError?<p role="alert" className="overview-muted">Không tải được nhiệm vụ. <button type="button" className="overview-text-action" onClick={()=>activeTaskQuery.refetch()}>Thử lại</button></p>:activeTaskQuery?.isPending||focusMembers.isPending?<p role="status" className="overview-muted">Đang tải lịch nhóm…</p>:<>
                  {focusMembers.isError && <p role="alert" className="overview-muted">Chưa tải được danh sách thành viên. <button type="button" className="overview-text-action" onClick={()=>focusMembers.refetch()}>Thử lại</button></p>}
                  {lanes.length===0?<p className="overview-muted">Chưa có thành viên hoặc nhiệm vụ trong khoảng thời gian này.</p>:<div className="overview-team"><div className="overview-team-grid" style={{gridTemplateColumns:`minmax(120px, 1.1fr) repeat(${buckets.length}, minmax(115px, 1fr))`}}>
                    <div className="overview-team-label">Thành viên</div>{buckets.map(b=><div key={b.key} className="overview-team-label">{b.name}</div>)}
                    {lanes.map(lane=><TeamLane key={lane.id} name={lane.name} buckets={buckets} tasks={timelineNodes.filter(t=>laneFor(t)===lane.id)} bucketFor={bucketFor} openTask={openTask} statusName={statusName}/>)}
                  </div></div>}
                </>}
              </>:(
                <div className="overview-graph" ref={canvasRef}>
                  <svg className="overview-wires" viewBox={`0 0 ${geometry.width} ${geometry.height}`} aria-hidden="true">{geometry.paths.map((p,i)=><path key={i} className={`overview-wire ${p.kind}`} d={p.d} fill="none"/>)}</svg>
                  <div className="overview-graph-row overview-origin">
                    <div className="overview-time">Đề tài</div>
                    <button type="button" data-edge-source="project" className="overview-task overview-project-node" onClick={projectInspector}><i/><strong>{activeFocusProject.title}</strong><small>{roleName(pov)}</small></button>
                    <div className="overview-context">
                      {contextBranches.length>0?<><span className="overview-context-title">Ngữ cảnh đề tài</span>{contextBranches.map(b=><button type="button" data-edge-target="project" data-edge-kind={b.tagClass} key={b.id} className={`overview-node ${b.tagClass}`} onClick={()=>setInspected({kind:b.kind,title:b.title,subtitle:"Ngữ cảnh đề tài",detail:b.detail,to:b.to,actionLabel:b.actionLabel})}><i/><span><small>{b.kind}</small><strong>{b.title}</strong></span></button>)}</>:<span className="overview-muted">{focusResources.isError||focusIssues.isError||focusLibrary.isError?"Chưa tải được ngữ cảnh đề tài.":focusResources.isPending||focusIssues.isPending||focusLibrary.isPending?"Đang tải ngữ cảnh…":"Chưa có tài nguyên được hiển thị."}</span>}
                    </div>
                  </div>
                  {activeTaskQuery?.isError?<p role="alert" className="overview-muted">Không tải được nhiệm vụ. <button type="button" className="overview-text-action" onClick={()=>activeTaskQuery.refetch()}>Thử lại</button></p>:activeTaskQuery?.isPending?<p role="status" className="overview-muted">Đang tải nhiệm vụ…</p>:timelineNodes.length===0?<p className="overview-muted overview-no-task">Không có nhiệm vụ cần xử lý trong khoảng thời gian này.</p>:timelineNodes.map(t=>{
                    const milestone=projectMilestones.find(m=>m.id===t.milestone_id);
                    return <div key={t.id} className="overview-graph-row">
                      <time className="overview-time">{t.due_at?relativeDate(t.due_at):"Chưa có hạn"}</time>
                      <button type="button" data-edge-source={t.id} className="overview-task" data-status={t.is_overdue?"overdue":t.status} onClick={()=>openTask(t)}><i/><strong>{t.title}</strong><small>{dueLabel(t)} · {statusName(t.status)}</small></button>
                      <div className="overview-context">
                        {milestone&&<button type="button" data-edge-target={t.id} data-edge-kind="yellow" className="overview-node yellow" onClick={()=>setInspected({kind:"Cột mốc",title:milestone.title,subtitle:milestone.due_at?relativeDate(milestone.due_at):milestone.status,detail:milestone.description||"Cột mốc gắn với nhiệm vụ.",to:`/tasks${pq}`,actionLabel:"Mở cột mốc"})}><i/><span><small>Cột mốc</small><strong>{milestone.title}</strong></span></button>}
                        {t.source_comment_id&&<button type="button" data-edge-target={t.id} data-edge-kind="pink" className="overview-node pink" onClick={()=>setInspected({kind:"Phản hồi",title:"Nhận xét nguồn",subtitle:"Đã ghi nhận liên kết với nhiệm vụ",detail:"Mở không gian phản biện để xem nội dung nhận xét.",to:`/workspace${pq}`,actionLabel:"Mở phản biện"})}><i/><span><strong>Nhận xét nguồn</strong></span></button>}
                        {!milestone&&!t.source_comment_id&&<span className="overview-muted">Chưa có ngữ cảnh gắn trực tiếp</span>}
                      </div>
                    </div>
                  })}
                  {horizon==="month"&&projectMilestones.filter(m=>!m.due_at||new Date(m.due_at).getTime()<horizonLimit).map(m=><button type="button" key={m.id} className="overview-text-action overview-milestone" onClick={()=>setInspected({kind:"Cột mốc",title:m.title,subtitle:m.due_at?relativeDate(m.due_at):m.status,detail:m.description||"Cột mốc đề tài.",to:`/tasks${pq}`,actionLabel:"Mở cột mốc"})}>◇ {m.title}</button>)}
                </div>
              )}
            </div>
            {inspected&&<aside className="overview-inspector" aria-label="Chi tiết đã chọn"><div className="overview-inspector-head"><span>{inspected.kind}</span><button type="button" aria-label="Đóng chi tiết" onClick={()=>setInspected(null)}><MaterialIcon name="close" size={18}/></button></div><h2>{inspected.title}</h2><p className="overview-inspector-sub">{inspected.subtitle}</p><p>{inspected.detail}</p><Link className="overview-text-action" to={inspected.to}>{inspected.actionLabel} <MaterialIcon name="arrow" size={15}/></Link></aside>}
          </div>
          </>
        )}
      </section>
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

function TeamLane({name,buckets,tasks,bucketFor,openTask,statusName}:{name:string;buckets:Array<{key:string;name:string}>;tasks:TaskItem[];bucketFor:(t:TaskItem)=>string;openTask:(t:TaskItem)=>void;statusName:(s:TaskItem["status"])=>string}) {
  return <><div className="overview-team-member"><i>{name.slice(0,1).toUpperCase()}</i><span>{name}</span></div>{buckets.map(b=><div key={b.key} className="overview-team-cell">{tasks.filter(t=>bucketFor(t)===b.key).map(t=><button key={t.id} type="button" className="overview-scheduled-task" data-status={t.is_overdue&&t.status!=="done"?"overdue":t.status} onClick={()=>openTask(t)}><strong>{t.title}</strong><small>{statusName(t.status)}</small></button>)}</div>)}</>;
}
