import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";
import { CopyChip, EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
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

  return (
    <div className="space-y-8">
      {/* Editorial Header + Single Focal Banner */}
      <section className="ros-card-featured overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="font-technical text-[11px] tracking-widest uppercase text-[var(--action)] m-0">
              M00 · Hybrid Workspace–Project Architecture
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-2 mb-2 leading-[1.12]">
              Không gian Nhóm &amp; Đề tài Nghiên cứu
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl leading-relaxed m-0">
              Quản trị độc lập từng đề tài khoa học, phân tách rõ phạm vi nhóm nghiên cứu và quyền truy cập theo từng tài nguyên của giảng viên hướng dẫn.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWsFilter("all")}
                className={`font-technical text-[11px] px-3 py-1 rounded-full cursor-pointer transition border ${
                  wsFilter === "all"
                    ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                    : "bg-transparent border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                Tất cả đề tài
              </button>
              <button
                type="button"
                onClick={() => setWsFilter("standalone")}
                className={`font-technical text-[11px] px-3 py-1 rounded-full cursor-pointer transition border ${
                  wsFilter === "standalone"
                    ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                    : "bg-transparent border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                Đề tài độc lập
              </button>
              {workspaces.data?.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => setWsFilter(ws.id)}
                  className={`font-technical text-[11px] px-3 py-1 rounded-full cursor-pointer transition border ${
                    wsFilter === ws.id
                      ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                      : "bg-transparent border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {ws.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setDrawer("workspace")} className="ros-btn-ghost">
                <MaterialIcon name="add" size={15} />
                <span>Nhóm mới</span>
              </button>
              <button type="button" onClick={() => setDrawer("project")} className="ros-btn-primary">
                <MaterialIcon name="add" size={15} />
                <span>Đề tài mới</span>
              </button>
            </div>
          </div>
        </div>

        {/* Restrained Surreal Tech Architectural Graphic */}
        <div className="lg:col-span-4 bg-[#151525] flex items-center justify-center p-5 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)]">
          <svg viewBox="0 0 300 190" className="w-full h-40" aria-hidden="true">
            <path d="M50 0V190 M110 0V190 M170 0V190 M230 0V190 M0 48H300 M0 96H300 M0 144H300" stroke="#F6FBFA" strokeOpacity="0.07" strokeWidth="1" />
            <path d="M104 190 V94 A46 46 0 0 1 196 94 V190 Z" fill="#2A28AD" stroke="#F6FBFA" strokeWidth="1.4" />
            <circle cx="150" cy="94" r="22" fill="#E23D8B" />
            <ellipse cx="150" cy="94" rx="86" ry="28" transform="rotate(-15 150 94)" fill="none" stroke="#5DEA90" strokeWidth="1.75" />
            <rect x="48" y="132" width="24" height="24" fill="#5DEA90" />
            <rect x="224" y="34" width="14" height="14" transform="rotate(45 231 41)" fill="#FBF09E" />
          </svg>
        </div>
      </section>

      {feedback && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text)] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
            <MaterialIcon name="close" size={15} />
          </button>
        </div>
      )}

      {/* Main Split: Editorial Hairline Project Index (7 cols) + Selected Project Roster (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 ros-card p-6">
          <div className="flex items-baseline justify-between gap-4 pb-4">
            <div>
              <h2 className="font-display text-2xl font-bold m-0">Danh mục đề tài</h2>
              <p className="font-technical text-[11px] text-[var(--text-muted)] mt-0.5 mb-0">
                {projects.data ? `${projects.data.length} đề tài trong phạm vi lọc` : "Đang đồng bộ..."}
              </p>
            </div>
            <Link to="/workspace" className="ros-btn-ghost no-underline">
              <span>Mở Workspace</span>
              <MaterialIcon name="external" size={14} />
            </Link>
          </div>

          {projects.isError && <p className="text-xs text-[#E23D8B]">{(projects.error as Error).message}</p>}

          {projects.data && projects.data.length === 0 ? (
            <EditorialEmptyState
              variant="orbit"
              title="Chưa có đề tài nghiên cứu"
              description="Khởi tạo đề tài độc lập hoặc gắn vào một nhóm nghiên cứu để bắt đầu quản lý tài liệu, dữ liệu và phản biện."
              actionLabel="Tạo đề tài đầu tiên"
              onAction={() => setDrawer("project")}
            />
          ) : (
            <div className="ros-hairline-list">
              {projects.data?.map((proj, index) => {
                const isSelected = selectedProject?.id === proj.id;
                return (
                  <div
                    key={proj.id}
                    data-active={isSelected}
                    onClick={() => setSelectedProject(proj)}
                    className="ros-hairline-row flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0 flex items-start gap-3">
                      <span className="font-technical text-[11px] text-[var(--text-muted)] pt-0.5">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-[var(--text)]">{proj.title}</span>
                          <StatusPill value={proj.my_role} />
                        </div>
                        <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1 flex items-center gap-2">
                          <span>/{proj.slug}</span>
                          <span>·</span>
                          <span>{proj.workspace_id ? "Thuộc nhóm" : "Độc lập"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="ros-row-actions flex items-center gap-1.5 shrink-0">
                      <CopyChip text={proj.slug} label="Slug" />
                      <Link
                        to="/library"
                        onClick={(e) => e.stopPropagation()}
                        className="ros-btn-ghost !py-1 !px-2 !text-[11px] no-underline"
                      >
                        Thư viện
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Selected Project Roster & Access Scope */}
        <section className="lg:col-span-5 ros-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold m-0">Hội đồng &amp; Thành viên</h2>
              <p className="font-technical text-[11px] text-[var(--text-muted)] mt-0.5 mb-0">
                Phân quyền cô lập theo từng đề tài (Project-level RBAC)
              </p>
            </div>
            {selectedProject?.my_role === "lead" && (
              <button type="button" onClick={() => setDrawer("member")} className="ros-btn-ghost">
                <MaterialIcon name="add" size={14} />
                <span>Mời</span>
              </button>
            )}
          </div>

          {!selectedProject ? (
            <div className="py-8 px-4 text-center border border-dashed border-[var(--border-subtle)] rounded-xl">
              <p className="text-xs text-[var(--text-muted)] m-0 leading-relaxed">
                Chọn một đề tài ở danh sách bên trái để kiểm tra thành viên, vai trò và quyền truy cập của Giảng viên hướng dẫn.
              </p>
            </div>
          ) : (
            <>
              <div className="px-3.5 py-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{selectedProject.title}</div>
                  <div className="font-technical text-[10px] text-[var(--text-muted)]">/{selectedProject.slug}</div>
                </div>
                <StatusPill value={selectedProject.my_role} />
              </div>

              <div className="ros-hairline-list">
                {members.data?.map((m) => (
                  <div key={m.user_id} className="ros-hairline-row flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{m.full_name}</div>
                      <div className="font-technical text-[11px] text-[var(--text-muted)] truncate">{m.email}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusPill value={m.role} label={m.role === "supervisor" ? "GVHD" : m.role} />
                      {selectedProject.my_role === "lead" && m.role !== "lead" && (
                        <button
                          type="button"
                          onClick={() => removeMemberMut.mutate({ projectId: selectedProject.id, userId: m.user_id })}
                          className="ros-row-actions font-technical text-[10px] text-[#E23D8B] hover:underline cursor-pointer bg-transparent border-none"
                        >
                          Thu hồi
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Slide-over Drawers (Hiding forms off the main reading canvas) */}
      <SlideDrawer
        open={drawer === "project"}
        onClose={() => setDrawer(null)}
        eyebrow="M00 · PROJECT CREATION"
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
        eyebrow="M00 · RESEARCH GROUP"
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
        eyebrow="M00 · ACCESS CONTROL"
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
