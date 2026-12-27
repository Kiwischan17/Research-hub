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

  const profile = useQuery({queryKey:["folio-profile"],queryFn:researchApi.getMe,retry:false});
  const allProjects = useQuery({queryKey:["projects","all"],queryFn:()=>researchApi.listProjects(),retry:false});
  const projectList = allProjects.data ?? [];
  const taskQueries = useQueries({queries:projectList.map(p=>({queryKey:["tasks",p.id],queryFn:()=>researchApi.listTasks(p.id),enabled:!!profile.data,retry:false}))});
  const eventQueries = useQueries({queries:projectList.map(p=>({queryKey:["events",p.id],queryFn:()=>researchApi.listEvents(p.id),retry:false}))});
  const inbox = useQuery({queryKey:["notifications","folio"],queryFn:()=>researchApi.listNotifications(),retry:false});
  const today = new Date();
  const dayStart = new Date(today.getFullYear(),today.getMonth(),today.getDate()).getTime();
  const dayEnd = new Date(today.getFullYear(),today.getMonth(),today.getDate()+1).getTime();
  const tasks = taskQueries.flatMap(q=>q.data??[]).filter(t=>t.assignee_id===profile.data?.id && t.status!=="done" && t.status!=="cancelled" && t.due_at && new Date(t.due_at).getTime()<dayEnd)
    .sort((a,b)=>new Date(a.due_at!).getTime()-new Date(b.due_at!).getTime());
  const events = eventQueries.flatMap(q=>q.data??[]).filter(v=>new Date(v.start_at).getTime()<dayEnd && new Date(v.end_at).getTime()>=dayStart).sort((a,b)=>new Date(a.start_at).getTime()-new Date(b.start_at).getTime());
  const unread = inbox.data?.filter(n=>!n.read_at);
  const partial = allProjects.isError || profile.isError || taskQueries.some(q=>q.isError)||eventQueries.some(q=>q.isError);
  const loadingDay = allProjects.isPending || profile.isPending || taskQueries.some(q=>q.isFetching)||eventQueries.some(q=>q.isFetching);
  const projectName = (id:string|null) => projectList.find(x=>x.id===id)?.title ?? "";
  const roleName = (role:string)=>({lead:"Chủ nhiệm",member:"Thành viên",supervisor:"GVHD",viewer:"Chỉ đọc"}[role]??role);
  const hour = (date:string)=>new Intl.DateTimeFormat("vi-VN",{hour:"2-digit",minute:"2-digit"}).format(new Date(date));
  function changeFilter(value:string){setWsFilter(value);setSelectedProject(null)}
  const currentProject=projects.data?.find(p=>p.id===selectedProject?.id) ?? null;
  return (
    <div className="folio-space">
      <div className="folio-edition-line"><span>Không gian của bạn</span><time dateTime={today.toISOString()}>{new Intl.DateTimeFormat("vi-VN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(today)}</time></div>
      <div className="folio-spread">
        <section className="folio-lead-story" aria-labelledby="space-title">
          <div className="folio-story-copy">
            <h1 id="space-title">Một ngày<br/> <em>khám phá.</em></h1>
            <p>{profile.data?.full_name ? "Chào "+profile.data.full_name+"." : "Chào bạn."} Tiếp tục câu hỏi đang bỏ ngỏ và dành chỗ cho những ý tưởng mới.</p>
            <Link className="folio-story-link" to="/tasks">Việc cần làm <MaterialIcon name="diagonal" size={15}/></Link>
          </div>
          <div className="folio-story-art"><img src="/art/unfolding-folio.webp" alt="" /><div className="folio-story-art-edge"/></div>
        </section>
        <section className="folio-agenda" aria-labelledby="agenda-title">
          <div className="folio-section-title"><h2 id="agenda-title">Hôm nay</h2><Link to="/calendar" aria-label="Mở lịch">Lịch <MaterialIcon name="diagonal" size={15}/></Link></div>
          <p className="folio-agenda-hint">Việc của bạn và lịch đề tài</p>
          {loadingDay && <p className="folio-muted" role="status">Đang tải lịch hôm nay…</p>}
          {partial && <p className="folio-inline-warning" role="status">Chưa tải đủ lịch và nhiệm vụ. <Link to="/tasks">Mở nhiệm vụ</Link></p>}
          {!loadingDay&&!partial&&tasks.length===0&&events.length===0&&<div className="folio-day-empty"><div className="folio-empty-line"/><h3>Một khoảng trống.</h3><p>Chưa có nhiệm vụ đến hạn hoặc sự kiện trong hôm nay.</p><Link to="/calendar">Xem lịch đầy đủ <MaterialIcon name="diagonal" size={13}/></Link></div>}
          <div className="folio-timeline">
            {tasks.slice(0,3).map(t=><Link to={"/tasks?project="+encodeURIComponent(t.project_id)} key={t.id} className="folio-timeline-row"><span className="folio-time">{t.is_overdue?"Quá hạn":hour(t.due_at!)}</span><span><strong>{t.title}</strong><small>{projectName(t.project_id)}</small></span></Link>)}
            {events.slice(0,3).map(v=><Link to={"/calendar"+(v.project_id?"?project="+encodeURIComponent(v.project_id):"")} key={v.id} className="folio-timeline-row"><span className="folio-time">{hour(v.start_at)}</span><span><strong>{v.title}</strong><small>{projectName(v.project_id)}</small></span></Link>)}
          </div>
          <Link className="folio-inbox-link" to="/notifications"><MaterialIcon name="notifications" size={21}/><span>Hộp thư</span><strong>{inbox.isError?"Mở hộp thư":unread?unread.length+" chưa đọc":"Đang tải…"}</strong><MaterialIcon name="diagonal" size={15}/></Link>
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
              <div className="folio-project-row-actions"><CopyChip text={p.slug} label="Slug"/><Link to={"/library?project="+encodeURIComponent(p.id)}>Thư viện</Link></div>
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

