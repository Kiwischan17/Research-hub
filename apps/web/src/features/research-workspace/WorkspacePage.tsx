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
        // ignore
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
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">M02 · RESEARCH WORKSPACE</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">Tài nguyên, Notebook &amp; Phản biện</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSelectedResource(null);
            }}
            className="ros-input !w-auto min-w-[200px]"
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.title} ({p.my_role})</option>
            ))}
          </select>

          {(["resources", "issues", "supervisor"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`font-technical text-[11px] px-3.5 py-2 rounded-lg border cursor-pointer transition ${
                tab === t
                  ? "bg-[var(--action)] text-[var(--on-action)] border-[var(--border)] font-bold"
                  : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text)]"
              }`}
            >
              {t === "resources" ? "Tài nguyên" : t === "issues" ? "Research Issues" : "Góc nhìn GVHD"}
            </button>
          ))}
        </div>
      </header>

      {tab === "resources" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 ros-card p-5 space-y-4">
            <h2 className="font-display text-2xl font-bold m-0">Danh sách tài nguyên</h2>
            <div className="space-y-2">
              {resources.data?.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedResource(r)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    selectedResource?.id === r.id
                      ? "border-[var(--action)] bg-[var(--surface)] ring-1 ring-[var(--action)]"
                      : "border-[var(--border-subtle)] hover:border-[var(--border)] bg-transparent"
                  }`}
                >
                  <div className="font-semibold text-sm">{r.title}</div>
                  <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1">
                    {r.resource_type} · {r.share_scope}
                  </div>
                </button>
              ))}
              {resources.data?.length === 0 && <p className="text-xs text-[var(--text-muted)]">Chưa có tài nguyên nào.</p>}
            </div>

            <form onSubmit={onCreateResource} className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">+ Thêm tài nguyên / Notebook</div>
              <input required placeholder="Tiêu đề tài nguyên" value={resTitle} onChange={(e) => setResTitle(e.target.value)} className="ros-input" />
              <div className="grid grid-cols-2 gap-2">
                <select value={resType} onChange={(e) => setResType(e.target.value)} className="ros-input">
                  <option value="notebook">notebook (.ipynb)</option>
                  <option value="code">code</option>
                  <option value="dataset">dataset</option>
                  <option value="pdf">pdf</option>
                  <option value="link">link</option>
                </select>
                <select value={shareScope} onChange={(e) => setShareScope(e.target.value as ResourceItem["share_scope"])} className="ros-input">
                  <option value="project">Nhóm dự án</option>
                  <option value="shared_with_supervisor">Chia sẻ GVHD</option>
                  <option value="lead_only">Chỉ Lead</option>
                </select>
              </div>
              <input placeholder="Link GitHub / Google Drive / Colab" value={resUrl} onChange={(e) => setResUrl(e.target.value)} className="ros-input" />
              <label className="block text-[11px] text-[var(--text-muted)]">
                Đính kèm file .ipynb để xem trước an toàn:
                <input type="file" accept=".ipynb" onChange={onNotebookFileChange} className="block mt-1 text-xs" />
              </label>
              <button type="submit" disabled={createResourceMut.isPending} className="ros-btn-primary w-full">
                {createResourceMut.isPending ? "Đang lưu..." : "Lưu tài nguyên"}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 ros-card p-6 space-y-4">
            {!selectedResource ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Chọn một tài nguyên bên trái để xem chi tiết, phiên bản và phản biện học thuật.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold m-0">{selectedResource.title}</h2>
                    <span className="font-technical text-[11px] text-[var(--text-muted)]">
                      Phiên bản: <strong className="text-[var(--action)]">{activeVersion?.version_label ?? "v1.0"}</strong> · {selectedResource.share_scope}
                    </span>
                  </div>
                  {selectedResource.external_url && (
                    <a href={selectedResource.external_url} target="_blank" rel="noreferrer" className="ros-btn-mint !py-1.5 !px-3 !text-xs no-underline">
                      Mở nguồn ngoài ↗
                    </a>
                  )}
                </div>

                {activeVersion?.parsed_preview?.cells && (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]">
                    {activeVersion.parsed_preview.cells.map((cell, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                        <div className="font-technical text-[10px] text-[var(--action)] mb-1">
                          In [{idx + 1}] · {cell.cell_type}
                        </div>
                        <pre className="font-technical text-xs m-0 whitespace-pre-wrap leading-relaxed">
                          {Array.isArray(cell.source) ? cell.source.join("") : cell.source}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3 pt-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Thảo luận &amp; Phản biện</div>
                  <div className="space-y-2">
                    {comments.data?.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-xs">
                        <div className="font-semibold">{c.author_name}</div>
                        <p className="mt-1 mb-0 leading-relaxed">{c.body}</p>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (commentBody.trim()) createCommentMut.mutate(commentBody.trim());
                    }}
                    className="flex gap-2"
                  >
                    <input
                      placeholder="Viết nhận xét gắn với phiên bản hiện tại..."
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      className="ros-input"
                    />
                    <button type="submit" className="ros-btn-mint shrink-0">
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
        <section className="ros-card p-6 space-y-4">
          <h2 className="font-display text-2xl font-bold m-0">Research Issues</h2>
          <div className="grid gap-3">
            {issues.data?.map((i) => (
              <div key={i.id} className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]">
                <span className="font-technical text-[11px] px-2 py-0.5 rounded bg-[#2A28AD] text-[#F6FBFA]">{i.code}</span>
                <span className="font-technical text-[11px] ml-2 text-[var(--text-muted)]">{i.status}</span>
                <div className="font-semibold text-sm mt-1.5">{i.title}</div>
                {i.research_question && <p className="text-xs text-[var(--text-muted)] mt-1 mb-0">{i.research_question}</p>}
              </div>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); createIssueMut.mutate(); }} className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <input required placeholder="Mã (RES-01)" value={issueCode} onChange={(e) => setIssueCode(e.target.value)} className="ros-input font-technical !w-32" />
            <input required placeholder="Tiêu đề vấn đề nghiên cứu" value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} className="ros-input flex-1 min-w-[200px]" />
            <input placeholder="Câu hỏi nghiên cứu (tùy chọn)" value={issueQuestion} onChange={(e) => setIssueQuestion(e.target.value)} className="ros-input flex-1 min-w-[200px]" />
            <button type="submit" className="ros-btn-primary">Tạo Issue</button>
          </form>
        </section>
      )}

      {tab === "supervisor" && (
        <section className="ros-card p-6 space-y-3">
          <h2 className="font-display text-2xl font-bold m-0">Không gian Giảng viên Hướng dẫn (GVHD)</h2>
          <p className="text-xs text-[var(--text-muted)] m-0">
            Chỉ hiển thị tài nguyên được chia sẻ rõ ràng (<code className="font-technical">shared_with_supervisor</code>) và vấn đề chờ GVHD.
          </p>
          <div className="grid gap-2.5 pt-2">
            {supervisorView.data?.shared_resources.map((r) => (
              <div key={r.id} className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] text-sm flex justify-between">
                <strong>{r.title}</strong>
                <span className="font-technical text-xs text-[var(--text-muted)]">{r.resource_type}</span>
              </div>
            ))}
            {supervisorView.data?.shared_resources.length === 0 && (
              <p className="text-xs text-[var(--text-muted)]">Chưa có tài nguyên nào được chia sẻ với GVHD.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
