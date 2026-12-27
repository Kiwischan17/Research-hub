import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ProjectMember, ProjectSummary, researchApi } from "../../shared/api/client";

type WorkspaceFilter = "all" | "standalone" | string;

export function SystemCorePage() {
  const queryClient = useQueryClient();
  const [wsFilter, setWsFilter] = useState<WorkspaceFilter>("all");
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);

  const [wsName, setWsName] = useState("");
  const [wsSlug, setWsSlug] = useState("");
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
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
      setFeedback("Đã tạo nhóm nghiên cứu.");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createProjectMut = useMutation({
    mutationFn: researchApi.createProject,
    onSuccess: (created) => {
      setProjTitle("");
      setProjSlug("");
      setSelectedProject(created);
      setFeedback("Đã tạo dự án nghiên cứu.");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const upsertMemberMut = useMutation({
    mutationFn: ({ projectId, email, role }: { projectId: string; email: string; role: ProjectMember["role"] }) =>
      researchApi.upsertProjectMember(projectId, { email, role }),
    onSuccess: () => {
      setMemberEmail("");
      setFeedback("Đã cập nhật thành viên dự án.");
      queryClient.invalidateQueries({ queryKey: ["project-members", selectedProject?.id] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  function onCreateWorkspace(e: FormEvent) {
    e.preventDefault();
    createWorkspaceMut.mutate({ name: wsName.trim(), slug: wsSlug.trim().toLowerCase() });
  }

  function onCreateProject(e: FormEvent) {
    e.preventDefault();
    createProjectMut.mutate({
      workspace_id: wsFilter !== "all" && wsFilter !== "standalone" ? wsFilter : null,
      title: projTitle.trim(),
      slug: projSlug.trim().toLowerCase(),
    });
  }

  function onAddMember(e: FormEvent) {
    e.preventDefault();
    if (!selectedProject) return;
    upsertMemberMut.mutate({ projectId: selectedProject.id, email: memberEmail.trim(), role: memberRole });
  }

  return (
    <div className="space-y-6">
      {/* Ignite Surreal Tech Hero */}
      <section className="rounded-2xl border border-[#151525] bg-[#2A28AD] text-[#F6FBFA] overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <p className="font-technical text-[11px] tracking-widest uppercase text-[#FBF09E] m-0">
              The Poetry of Logic · Hybrid Workspace–Project
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1.5 mb-2">
              Không gian Nhóm &amp; Đề tài
            </h1>
            <p className="text-xs sm:text-sm text-[#E0E7FF] max-w-2xl leading-relaxed m-0">
              Điều phối nhóm nghiên cứu, đề tài độc lập, tài liệu khoa học và phản biện cùng giảng viên hướng dẫn trong một không gian thống nhất.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWsFilter("all")}
              className={`font-technical text-[11px] px-3.5 py-1.5 rounded-full border cursor-pointer transition ${
                wsFilter === "all"
                  ? "bg-[#5DEA90] text-[#151525] border-[#151525] font-bold"
                  : "border-[#F6FBFA]/40 text-[#F6FBFA] hover:bg-white/10"
              }`}
            >
              Tất cả nhóm
            </button>
            <button
              type="button"
              onClick={() => setWsFilter("standalone")}
              className={`font-technical text-[11px] px-3.5 py-1.5 rounded-full border cursor-pointer transition ${
                wsFilter === "standalone"
                  ? "bg-[#5DEA90] text-[#151525] border-[#151525] font-bold"
                  : "border-[#F6FBFA]/40 text-[#F6FBFA] hover:bg-white/10"
              }`}
            >
              Dự án độc lập
            </button>
            {workspaces.data?.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => setWsFilter(ws.id)}
                className={`font-technical text-[11px] px-3.5 py-1.5 rounded-full border cursor-pointer transition ${
                  wsFilter === ws.id
                    ? "bg-[#5DEA90] text-[#151525] border-[#151525] font-bold"
                    : "border-[#F6FBFA]/40 text-[#F6FBFA] hover:bg-white/10"
                }`}
              >
                {ws.name}
              </button>
            ))}
          </div>
        </div>

        {/* Surreal Tech 2D Geometric Panel */}
        <div className="lg:col-span-4 bg-[#151525] flex items-center justify-center p-4 border-t lg:border-t-0 lg:border-l border-[#151525]">
          <svg viewBox="0 0 300 200" className="w-full h-44" aria-hidden="true">
            <path d="M50 0V200 M110 0V200 M170 0V200 M230 0V200 M0 50H300 M0 100H300 M0 150H300" stroke="#F6FBFA" strokeOpacity="0.08" strokeWidth="1" />
            <path d="M100 200 V95 A50 50 0 0 1 200 95 V200 Z" fill="#2A28AD" stroke="#F6FBFA" strokeWidth="1.75" />
            <circle cx="150" cy="96" r="26" fill="#E23D8B" />
            <rect x="44" y="136" width="32" height="32" fill="#5DEA90" />
            <rect x="76" y="104" width="32" height="32" fill="#FBF09E" />
            <ellipse cx="150" cy="96" rx="92" ry="32" transform="rotate(-16 150 96)" fill="none" stroke="#5DEA90" strokeWidth="2" />
            <rect x="226" y="34" width="18" height="18" transform="rotate(45 235 43)" fill="#F6FBFA" />
          </svg>
        </div>
      </section>

      {feedback && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-xl border border-[#151525] bg-[#FBF09E] text-[#151525] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Projects List & Create (7 cols) */}
        <section className="lg:col-span-7 ros-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold m-0">Dự án nghiên cứu</h2>
            <div className="flex gap-2">
              <Link to="/workspace" className="font-technical text-xs text-[var(--action)] no-underline hover:underline">
                Mở Workspace →
              </Link>
            </div>
          </div>

          {projects.isLoading && <p className="text-xs text-[var(--text-muted)]">Đang tải danh sách dự án...</p>}
          {projects.isError && <p className="text-xs text-[#E23D8B]">{(projects.error as Error).message}</p>}
          {projects.data && projects.data.length === 0 && (
            <div className="p-6 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
              Chưa có dự án nào trong bộ lọc này. Hãy tạo dự án đầu tiên bên dưới!
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {projects.data?.map((proj) => {
              const isSelected = selectedProject?.id === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setSelectedProject(proj)}
                  className={`text-left p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "border-[var(--action)] bg-[var(--surface)] ring-1 ring-[var(--action)]"
                      : "border-[var(--border-subtle)] hover:border-[var(--border)] bg-transparent"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm leading-snug">{proj.title}</span>
                    <span className="font-technical text-[10px] px-2 py-0.5 rounded bg-[#151525] text-[#5DEA90] shrink-0">
                      {proj.my_role}
                    </span>
                  </div>
                  <div className="font-technical text-[11px] text-[var(--text-muted)]">
                    /{proj.slug} · {proj.workspace_id ? "Thuộc nhóm" : "Độc lập"}
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={onCreateProject} className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">+ Tạo dự án mới</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Tên dự án (vd: Rủi ro khí hậu)"
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                className="ros-input"
              />
              <input
                required
                pattern="[a-z0-9-]+"
                placeholder="Slug (vd: bank-climate)"
                value={projSlug}
                onChange={(e) => setProjSlug(e.target.value)}
                className="ros-input font-technical"
              />
            </div>
            <button type="submit" disabled={createProjectMut.isPending} className="ros-btn-primary">
              {createProjectMut.isPending ? "Đang tạo..." : "Tạo dự án"}
            </button>
          </form>
        </section>

        {/* Right: Members & Create Workspace (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <section className="ros-card p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold m-0">Thành viên &amp; GVHD</h2>
            {!selectedProject ? (
              <p className="text-xs text-[var(--text-muted)]">Chọn một dự án bên trái để xem danh sách thành viên và phân quyền GVHD.</p>
            ) : (
              <>
                <div className="font-technical text-xs px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] flex justify-between">
                  <span className="font-semibold">{selectedProject.title}</span>
                  <span className="text-[var(--action)]">{selectedProject.my_role}</span>
                </div>

                <div className="space-y-2">
                  {members.data?.map((m) => (
                    <div key={m.user_id} className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] text-xs">
                      <div>
                        <div className="font-semibold">{m.full_name}</div>
                        <div className="font-technical text-[11px] text-[var(--text-muted)]">{m.email}</div>
                      </div>
                      <span className="font-technical text-[11px] px-2 py-0.5 rounded bg-[#2A28AD]/10 text-[#2A28AD] font-semibold">
                        {m.role}
                      </span>
                    </div>
                  ))}
                </div>

                {selectedProject.my_role === "lead" && (
                  <form onSubmit={onAddMember} className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                    <input
                      type="email"
                      required
                      placeholder="Email thành viên / GVHD"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      className="ros-input"
                    />
                    <div className="flex gap-2">
                      <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])} className="ros-input">
                        <option value="member">member</option>
                        <option value="supervisor">supervisor (GVHD)</option>
                        <option value="lead">lead</option>
                        <option value="viewer">viewer</option>
                      </select>
                      <button type="submit" className="ros-btn-mint shrink-0">
                        Cập nhật
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>

          <section className="ros-card p-6 space-y-3">
            <h2 className="font-display text-2xl font-bold m-0">+ Tạo nhóm nghiên cứu</h2>
            <form onSubmit={onCreateWorkspace} className="space-y-2.5">
              <input
                required
                placeholder="Tên nhóm (vd: Lab Kinh tế lượng)"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="ros-input"
              />
              <input
                required
                pattern="[a-z0-9-]+"
                placeholder="Slug (vd: lab-kinh-te-luong)"
                value={wsSlug}
                onChange={(e) => setWsSlug(e.target.value)}
                className="ros-input font-technical"
              />
              <button type="submit" disabled={createWorkspaceMut.isPending} className="ros-btn-mint w-full">
                {createWorkspaceMut.isPending ? "Đang tạo..." : "Tạo nhóm"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
