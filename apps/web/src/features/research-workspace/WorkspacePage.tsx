import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ResourceItem, researchApi } from "../../shared/api/client";

export function WorkspacePage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState<string>("");
  const [tab, setTab] = useState<"resources" | "issues" | "supervisor">("resources");
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);

  const [resTitle, setResTitle] = useState("");
  const [resType, setResType] = useState("notebook");
  const [resUrl, setResUrl] = useState("");
  const [shareScope, setShareScope] = useState<ResourceItem["share_scope"]>("project");
  const [notebookPreview, setNotebookPreview] = useState<Record<string, unknown> | undefined>(undefined);
  const [commentBody, setCommentBody] = useState("");
  const [issueCode, setIssueCode] = useState("");
  const [issueTitle, setIssueTitle] = useState("");
  const [issueQuestion, setIssueQuestion] = useState("");

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      setProjectId(projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const resources = useQuery({
    queryKey: ["resources", projectId],
    queryFn: () => researchApi.listResources(projectId),
    enabled: Boolean(projectId),
  });
  const versions = useQuery({
    queryKey: ["resource-versions", projectId, selectedResource?.id],
    queryFn: () => researchApi.listResourceVersions(projectId, selectedResource!.id),
    enabled: Boolean(projectId && selectedResource),
  });
  const comments = useQuery({
    queryKey: ["comments", projectId, selectedResource?.id],
    queryFn: () => researchApi.listComments(projectId, "resource", selectedResource!.id),
    enabled: Boolean(projectId && selectedResource),
  });
  const issues = useQuery({
    queryKey: ["issues", projectId],
    queryFn: () => researchApi.listIssues(projectId),
    enabled: Boolean(projectId && tab === "issues"),
  });
  const supervisorView = useQuery({
    queryKey: ["supervisor-view", projectId],
    queryFn: () => researchApi.getSupervisorView(projectId),
    enabled: Boolean(projectId && tab === "supervisor"),
  });

  const createResourceMut = useMutation({
    mutationFn: (payload: Parameters<typeof researchApi.createResource>[1]) => researchApi.createResource(projectId, payload),
    onSuccess: (created) => {
      setResTitle("");
      setResUrl("");
      setNotebookPreview(undefined);
      setSelectedResource(created);
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
    },
  });

  const createCommentMut = useMutation({
    mutationFn: (body: string) =>
      researchApi.createComment(projectId, "resource", selectedResource!.id, {
        body,
        resource_version_id: selectedResource?.current_version_id,
      }),
    onSuccess: () => {
      setCommentBody("");
      queryClient.invalidateQueries({ queryKey: ["comments", projectId, selectedResource?.id] });
    },
  });

  const createIssueMut = useMutation({
    mutationFn: () =>
      researchApi.createIssue(projectId, {
        code: issueCode.trim(),
        title: issueTitle.trim(),
        research_question: issueQuestion.trim() || undefined,
      }),
    onSuccess: () => {
      setIssueCode("");
      setIssueTitle("");
      setIssueQuestion("");
      queryClient.invalidateQueries({ queryKey: ["issues", projectId] });
    },
  });

  function onNotebookFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { cells?: unknown[] };
        if (Array.isArray(parsed.cells)) {
          setNotebookPreview({ cells: parsed.cells.slice(0, 20) });
          if (!resTitle) setResTitle(file.name);
          setResType("notebook");
        }
      } catch {
        // ignore invalid JSON
      }
    };
    reader.readAsText(file);
  }

  function onCreateResource(e: FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    createResourceMut.mutate({
      resource_type: resType,
      title: resTitle.trim(),
      external_url: resUrl.trim() || undefined,
      share_scope: shareScope,
      parsed_preview: notebookPreview,
    });
  }

  const activeVersion = versions.data?.[0];

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", margin: 0 }}>M02 · RESEARCH WORKSPACE</p>
          <h1 className="font-display" style={{ fontSize: 32, margin: "2px 0 0" }}>Tài nguyên, Notebook &amp; Phản biện</h1>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSelectedResource(null);
            }}
            style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface-elevated)" }}
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.my_role})
              </option>
            ))}
          </select>

          {(["resources", "issues", "supervisor"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className="font-technical"
              style={{
                padding: "7px 12px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: tab === t ? "var(--action)" : "var(--surface-elevated)",
                color: tab === t ? "var(--on-action)" : "var(--text)",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t === "resources" ? "Tài nguyên" : t === "issues" ? "Research Issues" : "Góc nhìn GVHD"}
            </button>
          ))}
        </div>
      </header>

      {tab === "resources" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
          {/* Left: Resource List & Create */}
          <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18 }}>
            <h2 className="font-display" style={{ fontSize: 22, margin: "0 0 12px" }}>Danh sách tài nguyên</h2>
            <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
              {resources.data?.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedResource(r)}
                  style={{
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: `1px solid ${selectedResource?.id === r.id ? "var(--action)" : "var(--border-subtle)"}`,
                    background: selectedResource?.id === r.id ? "var(--surface)" : "transparent",
                    cursor: "pointer",
                    color: "var(--text)",
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{r.title}</div>
                  <div className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                    {r.resource_type} · {r.share_scope}
                  </div>
                </button>
              ))}
              {resources.data?.length === 0 && <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có tài nguyên nào.</p>}
            </div>

            <form onSubmit={onCreateResource} style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 14, display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 13 }}>+ Thêm tài nguyên / Notebook</strong>
              <input
                required
                placeholder="Tiêu đề tài nguyên"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <select value={resType} onChange={(e) => setResType(e.target.value)} style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}>
                  <option value="notebook">notebook (.ipynb)</option>
                  <option value="code">code</option>
                  <option value="dataset">dataset</option>
                  <option value="pdf">pdf</option>
                  <option value="link">link</option>
                </select>
                <select value={shareScope} onChange={(e) => setShareScope(e.target.value as ResourceItem["share_scope"])} style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}>
                  <option value="project">Nhóm dự án</option>
                  <option value="shared_with_supervisor">Chia sẻ GVHD</option>
                  <option value="lead_only">Chỉ Lead</option>
                </select>
              </div>
              <input
                placeholder="Link GitHub / Google Drive / Colab (tùy chọn)"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
              />
              <label style={{ fontSize: 11, color: "var(--text-muted)" }}>
                Xem trước .ipynb an toàn (tùy chọn):
                <input type="file" accept=".ipynb" onChange={onNotebookFileChange} style={{ display: "block", marginTop: 4 }} />
              </label>
              <button
                type="submit"
                disabled={createResourceMut.isPending}
                style={{ padding: "9px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--action)", color: "var(--on-action)", fontWeight: 600, cursor: "pointer" }}
              >
                {createResourceMut.isPending ? "Đang lưu..." : "Lưu tài nguyên"}
              </button>
            </form>
          </section>

          {/* Right: Safe Notebook Viewer & Version-Pinned Comments */}
          <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 14 }}>
            {!selectedResource ? (
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chọn một tài nguyên bên trái để xem chi tiết, phiên bản và phản biện.</p>
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div>
                    <h2 className="font-display" style={{ fontSize: 24, margin: 0 }}>{selectedResource.title}</h2>
                    <span className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      Phiên bản: {activeVersion?.version_label ?? "v1.0"} · {selectedResource.share_scope}
                    </span>
                  </div>
                  {selectedResource.external_url && (
                    <a href={selectedResource.external_url} target="_blank" rel="noreferrer" className="font-technical" style={{ fontSize: 11, color: "var(--action)" }}>
                      Mở nguồn ngoài ↗
                    </a>
                  )}
                </div>

                {/* Safe Read-Only Notebook Cells (No raw HTML execution) */}
                {activeVersion?.parsed_preview?.cells && (
                  <div style={{ display: "grid", gap: 8, maxHeight: 280, overflowY: "auto", padding: 10, background: "var(--surface)", borderRadius: 8, border: "1px solid var(--border-subtle)" }}>
                    {activeVersion.parsed_preview.cells.map((cell, idx) => (
                      <div key={idx} style={{ padding: 8, borderRadius: 6, background: "var(--surface-elevated)", border: "1px solid var(--border-subtle)" }}>
                        <div className="font-technical" style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 4 }}>
                          [{idx + 1}] {cell.cell_type}
                        </div>
                        <pre className="font-technical" style={{ margin: 0, fontSize: 11, whiteSpace: "pre-wrap" }}>
                          {Array.isArray(cell.source) ? cell.source.join("") : cell.source}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}

                {/* Comments Thread */}
                <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12, display: "grid", gap: 10 }}>
                  <strong style={{ fontSize: 13 }}>Thảo luận &amp; Phản biện</strong>
                  {comments.data?.map((c) => (
                    <div key={c.id} style={{ padding: 10, borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border-subtle)", fontSize: 12 }}>
                      <div style={{ fontWeight: 600 }}>{c.author_name}</div>
                      <p style={{ margin: "4px 0 0" }}>{c.body}</p>
                    </div>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (commentBody.trim()) createCommentMut.mutate(commentBody.trim());
                    }}
                    style={{ display: "flex", gap: 8 }}
                  >
                    <input
                      placeholder="Viết nhận xét gắn với phiên bản hiện tại..."
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
                    />
                    <button
                      type="submit"
                      style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--brand-deep-ink)", color: "var(--brand-digital-mint)", fontWeight: 600, cursor: "pointer" }}
                    >
                      Gửi
                    </button>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {tab === "issues" && (
        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 20, display: "grid", gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, margin: 0 }}>Research Issues</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {issues.data?.map((i) => (
              <div key={i.id} style={{ padding: 12, borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border-subtle)" }}>
                <div className="font-technical" style={{ fontSize: 11, color: "var(--action)" }}>{i.code} · {i.status}</div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{i.title}</div>
                {i.research_question && <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "4px 0 0" }}>{i.research_question}</p>}
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createIssueMut.mutate();
            }}
            style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
          >
            <input required placeholder="Mã (vd: RES-01)" value={issueCode} onChange={(e) => setIssueCode(e.target.value)} className="font-technical" style={{ width: 120, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
            <input required placeholder="Tiêu đề vấn đề nghiên cứu" value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} style={{ flex: 1, minWidth: 200, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
            <input placeholder="Câu hỏi nghiên cứu (tùy chọn)" value={issueQuestion} onChange={(e) => setIssueQuestion(e.target.value)} style={{ flex: 1, minWidth: 200, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
            <button type="submit" style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--action)", color: "var(--on-action)", fontWeight: 600, cursor: "pointer" }}>
              Tạo Issue
            </button>
          </form>
        </section>
      )}

      {tab === "supervisor" && (
        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 20, display: "grid", gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, margin: 0 }}>Không gian Giảng viên Hướng dẫn (GVHD)</h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
            Chỉ hiển thị tài nguyên được chia sẻ rõ ràng (<code>shared_with_supervisor</code>) và các vấn đề đang chờ GVHD.
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            {supervisorView.data?.shared_resources.map((r) => (
              <div key={r.id} style={{ padding: 10, borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border-subtle)", fontSize: 13 }}>
                <strong>{r.title}</strong> <span className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>({r.resource_type})</span>
              </div>
            ))}
            {supervisorView.data?.shared_resources.length === 0 && (
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có tài nguyên nào được chia sẻ với GVHD.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
