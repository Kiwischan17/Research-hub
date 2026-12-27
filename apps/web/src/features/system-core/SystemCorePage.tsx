import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
    <div style={{ display: "grid", gap: 24 }}>
      {/* Editorial Header */}
      <section
        style={{
          background: "var(--brand-electric-navy)",
          color: "var(--brand-vapour)",
          borderRadius: 12,
          border: "1px solid var(--border)",
          padding: "24px 28px",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div>
          <p className="font-technical" style={{ fontSize: 11, color: "var(--brand-electric-yellow)", margin: 0 }}>
            M00 · HYBRID WORKSPACE–PROJECT MODEL
          </p>
          <h1 className="font-display" style={{ fontSize: 34, margin: "4px 0" }}>
            Không gian Nhóm &amp; Đề tài
          </h1>
          <p style={{ fontSize: 13, color: "#E0E7FF", margin: 0 }}>
            Quản lý nhóm nghiên cứu, dự án độc lập và phân quyền thành viên / GVHD.
          </p>
        </div>

        {/* Workspace Filter Pills */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            onClick={() => setWsFilter("all")}
            className="font-technical"
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid var(--brand-vapour)",
              background: wsFilter === "all" ? "var(--brand-digital-mint)" : "transparent",
              color: wsFilter === "all" ? "var(--brand-deep-ink)" : "var(--brand-vapour)",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Tất cả nhóm
          </button>
          <button
            type="button"
            onClick={() => setWsFilter("standalone")}
            className="font-technical"
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid var(--brand-vapour)",
              background: wsFilter === "standalone" ? "var(--brand-digital-mint)" : "transparent",
              color: wsFilter === "standalone" ? "var(--brand-deep-ink)" : "var(--brand-vapour)",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Dự án độc lập
          </button>
          {workspaces.data?.map((ws) => (
            <button
              key={ws.id}
              type="button"
              onClick={() => setWsFilter(ws.id)}
              className="font-technical"
              style={{
                padding: "6px 12px",
                borderRadius: 999,
                border: "1px solid var(--brand-vapour)",
                background: wsFilter === ws.id ? "var(--brand-digital-mint)" : "transparent",
                color: wsFilter === ws.id ? "var(--brand-deep-ink)" : "var(--brand-vapour)",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {ws.name}
            </button>
          ))}
        </div>
      </section>

      {feedback && (
        <div
          className="font-technical"
          style={{
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "var(--brand-electric-yellow)",
            color: "var(--brand-deep-ink)",
            fontSize: 12,
          }}
        >
          {feedback}
        </div>
      )}

      {/* Main Grid: Projects + Member Inspector */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
        {/* Projects List & Create */}
        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
          <h2 className="font-display" style={{ fontSize: 24, margin: "0 0 12px" }}>Dự án của tôi</h2>
          {projects.isLoading && <p style={{ fontSize: 13 }}>Đang tải danh sách dự án...</p>}
          {projects.isError && <p style={{ fontSize: 13, color: "var(--brand-intense-hot-pink)" }}>{(projects.error as Error).message}</p>}
          {projects.data && projects.data.length === 0 && (
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có dự án nào trong bộ lọc hiện tại.</p>
          )}

          <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
            {projects.data?.map((proj) => {
              const isSelected = selectedProject?.id === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setSelectedProject(proj)}
                  style={{
                    textAlign: "left",
                    padding: "12px 14px",
                    borderRadius: 8,
                    border: `1px solid ${isSelected ? "var(--action)" : "var(--border-subtle)"}`,
                    background: isSelected ? "var(--surface)" : "transparent",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    color: "var(--text)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{proj.title}</div>
                    <div className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      /{proj.slug} · {proj.workspace_id ? "Thuộc nhóm" : "Độc lập"}
                    </div>
                  </div>
                  <span
                    className="font-technical"
                    style={{
                      fontSize: 11,
                      padding: "2px 8px",
                      borderRadius: 4,
                      background: "var(--brand-deep-ink)",
                      color: "var(--brand-digital-mint)",
                    }}
                  >
                    {proj.my_role}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={onCreateProject} style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 14, display: "grid", gap: 8 }}>
            <strong style={{ fontSize: 13 }}>+ Tạo dự án mới</strong>
            <input
              required
              placeholder="Tên dự án (vd: Rủi ro khí hậu & Ngân hàng)"
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
            />
            <input
              required
              pattern="[a-z0-9-]+"
              placeholder="Slug (vd: bank-climate-research)"
              value={projSlug}
              onChange={(e) => setProjSlug(e.target.value)}
              className="font-technical"
              style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 12 }}
            />
            <button
              type="submit"
              disabled={createProjectMut.isPending}
              style={{
                padding: "9px 14px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: "var(--action)",
                color: "var(--on-action)",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {createProjectMut.isPending ? "Đang tạo..." : "Tạo dự án"}
            </button>
          </form>
        </section>

        {/* Workspace Creation & Selected Project Members */}
        <div style={{ display: "grid", gap: 20 }}>
          <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
            <h2 className="font-display" style={{ fontSize: 24, margin: "0 0 12px" }}>Thành viên &amp; GVHD</h2>
            {!selectedProject ? (
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chọn một dự án bên trái để xem và phân quyền thành viên.</p>
            ) : (
              <>
                <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", marginTop: 0 }}>
                  {selectedProject.title} ({selectedProject.my_role})
                </p>
                <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
                  {members.data?.map((m) => (
                    <div
                      key={m.user_id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 10px",
                        borderRadius: 6,
                        background: "var(--surface)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: 12,
                      }}
                    >
                      <div>
                        <strong>{m.full_name}</strong>
                        <div className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>{m.email}</div>
                      </div>
                      <span className="font-technical" style={{ fontWeight: 600 }}>{m.role}</span>
                    </div>
                  ))}
                </div>

                {selectedProject.my_role === "lead" && (
                  <form onSubmit={onAddMember} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <input
                      type="email"
                      required
                      placeholder="Email thành viên / GVHD"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      style={{ flex: 1, minWidth: 160, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
                    />
                    <select
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value as ProjectMember["role"])}
                      style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
                    >
                      <option value="member">member</option>
                      <option value="supervisor">supervisor (GVHD)</option>
                      <option value="lead">lead</option>
                      <option value="viewer">viewer</option>
                    </select>
                    <button
                      type="submit"
                      style={{
                        padding: "8px 14px",
                        borderRadius: 6,
                        border: "1px solid var(--border)",
                        background: "var(--brand-deep-ink)",
                        color: "var(--brand-digital-mint)",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Thêm / Đổi vai trò
                    </button>
                  </form>
                )}
              </>
            )}
          </section>

          <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
            <h2 className="font-display" style={{ fontSize: 22, margin: "0 0 10px" }}>+ Tạo nhóm nghiên cứu</h2>
            <form onSubmit={onCreateWorkspace} style={{ display: "grid", gap: 8 }}>
              <input
                required
                placeholder="Tên nhóm (vd: Lab Kinh tế lượng)"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
              />
              <input
                required
                pattern="[a-z0-9-]+"
                placeholder="Slug (vd: lab-kinh-te-luong)"
                value={wsSlug}
                onChange={(e) => setWsSlug(e.target.value)}
                className="font-technical"
                style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 12 }}
              />
              <button
                type="submit"
                disabled={createWorkspaceMut.isPending}
                style={{
                  padding: "9px 14px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--brand-digital-mint)",
                  color: "var(--brand-deep-ink)",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {createWorkspaceMut.isPending ? "Đang tạo..." : "Tạo nhóm"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
