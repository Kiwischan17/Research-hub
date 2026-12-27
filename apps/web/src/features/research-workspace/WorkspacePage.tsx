import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ResourceItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

const SCOPE_LABELS: Record<ResourceItem["share_scope"], string> = {
  project: "Nội bộ đề tài",
  shared_with_supervisor: "Đã chia sẻ GVHD",
  lead_only: "Chỉ Chủ nhiệm",
};

export function WorkspacePage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState<string>("");
  const [tab, setTab] = useState<"resources" | "issues" | "supervisor">("resources");
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);
  const [drawer, setDrawer] = useState<"resource" | "issue" | null>(null);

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
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find(p => p.id === requested)?.id ?? projects.data[0].id);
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
    mutationFn: (payload: Parameters<typeof researchApi.createResource>[1]) =>
      researchApi.createResource(projectId, payload),
    onSuccess: (created) => {
      setResTitle("");
      setResUrl("");
      setNotebookPreview(undefined);
      setDrawer(null);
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
      setDrawer(null);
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
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M02 · RESEARCH WORKSPACE &amp; PEER REVIEW
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Tài nguyên, Notebook &amp; Phản biện
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSelectedResource(null);
            }}
            className="ros-input !w-auto min-w-[210px]"
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.my_role})
              </option>
            ))}
          </select>

          {tab === "resources" && (
            <button type="button" onClick={() => setDrawer("resource")} className="ros-btn-primary">
              <MaterialIcon name="add" size={16} />
              <span>Thêm tài nguyên</span>
            </button>
          )}
          {tab === "issues" && (
            <button type="button" onClick={() => setDrawer("issue")} className="ros-btn-primary">
              <MaterialIcon name="add" size={16} />
              <span>Mở Research Issue</span>
            </button>
          )}
        </div>
      </header>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { key: "resources", label: "Tài nguyên & Phiên bản" },
            { key: "issues", label: "Research Issues & Quyết định" },
            { key: "supervisor", label: "Góc nhìn GVHD" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`font-technical text-[11px] px-3.5 py-1.5 rounded-full border cursor-pointer transition ${
              tab === t.key
                ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "resources" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-5 ros-card p-5">
            <div className="flex items-baseline justify-between pb-3">
              <h2 className="font-display text-2xl font-bold m-0">Kho tài nguyên</h2>
              <span className="font-technical text-[11px] text-[var(--text-muted)]">
                {resources.data?.length ?? 0} mục
              </span>
            </div>

            {resources.data && resources.data.length === 0 ? (
              <EditorialEmptyState
                variant="manuscript"
                title="Chưa có tài nguyên nghiên cứu"
                description="Lưu trữ Jupyter Notebook (.ipynb), bộ dữ liệu, mã nguồn hoặc bản thảo và kiểm soát phạm vi chia sẻ với GVHD."
                actionLabel="Tải lên / Liên kết tài nguyên"
                onAction={() => setDrawer("resource")}
              />
            ) : (
              <div className="ros-hairline-list">
                {resources.data?.map((r) => (
                  <div
                    key={r.id}
                    data-active={selectedResource?.id === r.id}
                    onClick={() => setSelectedResource(r)}
                    className="ros-hairline-row cursor-pointer flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[var(--text)] truncate">{r.title}</div>
                      <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1 flex items-center gap-2">
                        <span>{r.resource_type}</span>
                        <span>·</span>
                        <span>{SCOPE_LABELS[r.share_scope]}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusPill value={r.share_scope} label={r.resource_type} />
                      {r.external_url && (
                        <a
                          href={r.external_url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Mở liên kết gốc"
                          className="ros-row-actions p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          <MaterialIcon name="external" size={14} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-7 ros-card p-6 space-y-5">
            {!selectedResource ? (
              <div className="py-14 text-center">
                <p className="font-display text-xl font-bold m-0">Chưa chọn tài nguyên</p>
                <p className="text-xs text-[var(--text-muted)] mt-1 mb-0">
                  Chọn một mục bên trái để đọc nội dung Notebook, kiểm tra phiên bản bất biến và trao đổi phản biện.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-2xl font-bold m-0">{selectedResource.title}</h2>
                      <StatusPill
                        value={selectedResource.share_scope}
                        label={SCOPE_LABELS[selectedResource.share_scope]}
                      />
                    </div>
                    <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1">
                      Phiên bản hiện hành:{" "}
                      <strong className="text-[var(--action)]">{activeVersion?.version_label ?? "v1.0"}</strong>
                      {activeVersion?.is_pinned_version && " · Pinned (Bất biến)"}
                    </div>
                  </div>

                  {selectedResource.external_url && (
                    <a
                      href={selectedResource.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="ros-btn-ghost no-underline"
                    >
                      <span>Mở nguồn ngoài</span>
                      <MaterialIcon name="external" size={14} />
                    </a>
                  )}
                </div>

                {activeVersion?.parsed_preview?.cells && (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]">
                    {activeVersion.parsed_preview.cells.map((cell, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
                        <div className="font-technical text-[10px] text-[var(--action)] mb-1.5">
                          In [{idx + 1}] · {cell.cell_type}
                        </div>
                        <pre className="font-technical text-xs m-0 whitespace-pre-wrap leading-relaxed">
                          {Array.isArray(cell.source) ? cell.source.join("") : cell.source}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  <div className="font-technical text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                    Luồng phản biện gắn với phiên bản ({comments.data?.length ?? 0})
                  </div>

                  {comments.data && comments.data.length > 0 && (
                    <div className="ros-hairline-list">
                      {comments.data.map((c) => (
                        <div key={c.id} className="ros-hairline-row text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold">{c.author_name}</span>
                            <span className="font-technical text-[10px] text-[var(--text-muted)]">
                              {new Date(c.created_at).toLocaleString("vi-VN")}
                            </span>
                          </div>
                          <p className="mt-1 mb-0 leading-relaxed text-[var(--text)]">{c.body}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (commentBody.trim()) createCommentMut.mutate(commentBody.trim());
                    }}
                    className="flex gap-2 pt-2"
                  >
                    <input
                      placeholder="Ghi nhận xét học thuật gắn với phiên bản này..."
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      className="ros-input"
                    />
                    <button type="submit" disabled={createCommentMut.isPending} className="ros-btn-primary shrink-0">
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
        <section className="ros-card p-6">
          <div className="flex items-baseline justify-between pb-4">
            <div>
              <h2 className="font-display text-2xl font-bold m-0">Research Issues &amp; Decision Archive</h2>
              <p className="font-technical text-[11px] text-[var(--text-muted)] mt-0.5 mb-0">
                Theo dõi các câu hỏi phương pháp luận và quyết định học thuật
              </p>
            </div>
          </div>

          {issues.data && issues.data.length === 0 ? (
            <EditorialEmptyState
              variant="orbit"
              title="Chưa có vấn đề nghiên cứu nào được mở"
              description="Ghi lại các câu hỏi về nội sinh, chọn biến kiểm soát hoặc phương pháp ước lượng để thảo luận có cấu trúc."
              actionLabel="Mở Research Issue đầu tiên"
              onAction={() => setDrawer("issue")}
            />
          ) : (
            <div className="ros-hairline-list">
              {issues.data?.map((i) => (
                <div key={i.id} className="ros-hairline-row flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-technical text-xs font-semibold text-[var(--action)]">{i.code}</span>
                      <span className="font-semibold text-sm">{i.title}</span>
                    </div>
                    {i.research_question && (
                      <p className="text-xs text-[var(--text-muted)] mt-1 mb-0 leading-relaxed">{i.research_question}</p>
                    )}
                  </div>
                  <StatusPill value={i.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "supervisor" && (
        <section className="ros-card p-6 space-y-4">
          <div className="border-b border-[var(--border-subtle)] pb-3">
            <h2 className="font-display text-2xl font-bold m-0">Không gian Giảng viên Hướng dẫn (GVHD)</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-0">
              Chế độ hiển thị có kiểm soát: chỉ liệt kê các tài nguyên được cấp quyền chia sẻ rõ ràng với GVHD (ghim tài liệu nội bộ không làm lộ tài nguyên).
            </p>
          </div>

          {supervisorView.data?.shared_resources.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center m-0">
              Hiện chưa có tài nguyên nào ở trạng thái chia sẻ với GVHD.
            </p>
          ) : (
            <div className="ros-hairline-list">
              {supervisorView.data?.shared_resources.map((r) => (
                <div key={r.id} className="ros-hairline-row flex items-center justify-between">
                  <span className="font-semibold text-sm">{r.title}</span>
                  <StatusPill value="shared_with_supervisor" label={r.resource_type} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Create Resource Drawer */}
      <SlideDrawer
        open={drawer === "resource"}
        onClose={() => setDrawer(null)}
        eyebrow="M02 · ADD RESOURCE"
        title="Thêm tài nguyên hoặc Notebook"
        description="Hỗ trợ đọc trước cấu trúc cell của tệp .ipynb ngay trên trình duyệt mà không thực thi mã tùy ý."
      >
        <form onSubmit={onCreateResource} className="space-y-4">
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tiêu đề tài nguyên</span>
            <input
              required
              placeholder="Vd: Mô hình hồi quy GMM dữ liệu bảng v1"
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Loại tài nguyên</span>
              <select value={resType} onChange={(e) => setResType(e.target.value)} className="ros-input">
                <option value="notebook">notebook (.ipynb)</option>
                <option value="code">code</option>
                <option value="dataset">dataset</option>
                <option value="pdf">pdf</option>
                <option value="doc">doc</option>
                <option value="link">link</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Phạm vi chia sẻ</span>
              <select
                value={shareScope}
                onChange={(e) => setShareScope(e.target.value as ResourceItem["share_scope"])}
                className="ros-input"
              >
                <option value="project">Nội bộ đề tài</option>
                <option value="shared_with_supervisor">Chia sẻ GVHD</option>
                <option value="lead_only">Chỉ Chủ nhiệm</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Liên kết GitHub / Google Drive / Colab (tùy chọn)</span>
            <input
              placeholder="https://..."
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tệp Jupyter Notebook (.ipynb) để tạo bản xem trước</span>
            <input type="file" accept=".ipynb" onChange={onNotebookFileChange} className="ros-input !py-1.5 text-xs" />
          </label>
          <button type="submit" disabled={createResourceMut.isPending} className="ros-btn-primary w-full">
            {createResourceMut.isPending ? "Đang lưu..." : "Lưu tài nguyên"}
          </button>
        </form>
      </SlideDrawer>

      {/* Create Research Issue Drawer */}
      <SlideDrawer
        open={drawer === "issue"}
        onClose={() => setDrawer(null)}
        eyebrow="M02 · RESEARCH ISSUE"
        title="Mở vấn đề nghiên cứu mới"
        description="Định danh rõ mã vấn đề và câu hỏi nghiên cứu để lưu vết quyết định học thuật."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createIssueMut.mutate();
          }}
          className="space-y-4"
        >
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Mã định danh</span>
            <input
              required
              placeholder="RES-01"
              value={issueCode}
              onChange={(e) => setIssueCode(e.target.value)}
              className="ros-input font-technical"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Tiêu đề vấn đề</span>
            <input
              required
              placeholder="Vd: Kiểm định tính nội sinh của biến rủi ro khí hậu"
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              className="ros-input"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span>Câu hỏi nghiên cứu chi tiết</span>
            <textarea
              rows={3}
              placeholder="Các phương án biến công cụ (IV) đang cân nhắc..."
              value={issueQuestion}
              onChange={(e) => setIssueQuestion(e.target.value)}
              className="ros-input"
            />
          </label>
          <button type="submit" disabled={createIssueMut.isPending} className="ros-btn-primary w-full">
            {createIssueMut.isPending ? "Đang tạo..." : "Lưu Research Issue"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}

