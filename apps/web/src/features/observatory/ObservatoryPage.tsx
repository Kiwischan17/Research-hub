import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ResearchBriefingItem,
  ResearchIssueItem,
  ReviewRequestItem,
  researchApi,
} from "../../shared/api/client";
import { EditorialEmptyState, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type ObservatoryMode = "portfolio" | "guidance" | "review" | "briefing";

export function ObservatoryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<ObservatoryMode>("portfolio");
  const [projectId, setProjectId] = useState("");
  const [selectedIssue, setSelectedIssue] = useState<ResearchIssueItem | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [selectedReview, setSelectedReview] = useState<ReviewRequestItem | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewTitle, setReviewTitle] = useState("");

  // Decision Archive (DIS.11)
  const [decTitle, setDecTitle] = useState("");
  const [decText, setDecText] = useState("");
  const [decRationale, setDecRationale] = useState("");

  // Scientific Editorial Briefing (SUP.08–09)
  const [briefTitle, setBriefTitle] = useState("");
  const [briefPeriod, setBriefPeriod] = useState("Tuần hiện tại");
  const [workDone, setWorkDone] = useState("");
  const [keyFindings, setKeyFindings] = useState("");
  const [blockers, setBlockers] = useState("");
  const [decisionsSummary, setDecisionsSummary] = useState("");
  const [guidanceQuestions, setGuidanceQuestions] = useState("");
  const [nextPlan, setNextPlan] = useState("");
  const [selectedBriefing, setSelectedBriefing] = useState<ResearchBriefingItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const projects = useQuery({
    queryKey: ["projects", "all"],
    queryFn: () => researchApi.listProjects(),
    retry: false,
  });

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find((p) => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const supervisedProjects = (projects.data ?? []).filter((p) => p.my_role === "supervisor");
  const activeProject = projects.data?.find((p) => p.id === projectId) ?? null;
  const isSupervisor = activeProject?.my_role === "supervisor";
  const canAuthor = activeProject?.my_role === "lead" || activeProject?.my_role === "member";

  const supervisorView = useQuery({
    queryKey: ["supervisor-view", projectId],
    queryFn: () => researchApi.getSupervisorView(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const issues = useQuery({
    queryKey: ["issues", projectId],
    queryFn: () => researchApi.listIssues(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const issueComments = useQuery({
    queryKey: ["comments", projectId, "issue", selectedIssue?.id],
    queryFn: () => researchApi.listComments(projectId, "issue", selectedIssue!.id),
    enabled: Boolean(projectId && selectedIssue),
    retry: false,
  });
  const reviews = useQuery({
    queryKey: ["reviews", projectId],
    queryFn: () => researchApi.listReviews(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const decisions = useQuery({
    queryKey: ["decisions", projectId],
    queryFn: () => researchApi.listDecisions(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });
  const briefings = useQuery({
    queryKey: ["briefings", projectId],
    queryFn: () => researchApi.listBriefings(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const addCommentMut = useMutation({
    mutationFn: () =>
      researchApi.createComment(projectId, "issue", selectedIssue!.id, {
        body: commentBody.trim(),
      }),
    onSuccess: () => {
      setCommentBody("");
      queryClient.invalidateQueries({ queryKey: ["comments", projectId, "issue", selectedIssue?.id] });
    },
  });

  const createReviewMut = useMutation({
    mutationFn: () => researchApi.createReview(projectId, { title: reviewTitle.trim() }),
    onSuccess: (created) => {
      setReviewTitle("");
      setSelectedReview(created);
      setNotice("Đã tạo yêu cầu phản biện phiên bản.");
      queryClient.invalidateQueries({ queryKey: ["reviews", projectId] });
    },
  });

  const updateReviewMut = useMutation({
    mutationFn: (payload: { status: ReviewRequestItem["status"]; conclusion?: string }) =>
      researchApi.updateReview(projectId, selectedReview!.id, payload),
    onSuccess: (updated) => {
      setSelectedReview(updated);
      setNotice("Đã cập nhật kết luận phản biện (không tự động publish kết quả).");
      queryClient.invalidateQueries({ queryKey: ["reviews", projectId] });
    },
  });

  const createDecisionMut = useMutation({
    mutationFn: () =>
      researchApi.createDecision(projectId, {
        title: decTitle.trim(),
        decision: decText.trim(),
        rationale: decRationale.trim() || undefined,
      }),
    onSuccess: () => {
      setDecTitle("");
      setDecText("");
      setDecRationale("");
      setNotice("Đã lưu quyết định.");
      queryClient.invalidateQueries({ queryKey: ["decisions", projectId] });
    },
  });

  const createBriefingMut = useMutation({
    mutationFn: () =>
      researchApi.createBriefing(projectId, {
        title: briefTitle.trim(),
        period_label: briefPeriod.trim(),
        work_done: workDone,
        key_findings: keyFindings,
        blockers,
        decisions_summary: decisionsSummary,
        guidance_questions: guidanceQuestions,
        next_plan: nextPlan,
      }),
    onSuccess: (created) => {
      setBriefTitle("");
      setSelectedBriefing(created);
      setNotice("Đã lưu bản nháp báo cáo. Xác nhận chia sẻ để giảng viên xem.");
      queryClient.invalidateQueries({ queryKey: ["briefings", projectId] });
    },
  });

  const shareBriefingMut = useMutation({
    mutationFn: (id: string) => researchApi.shareBriefing(projectId, id),
    onSuccess: (shared) => {
      setSelectedBriefing(shared);
      setNotice("Đã chia sẻ báo cáo với giảng viên hướng dẫn.");
      queryClient.invalidateQueries({ queryKey: ["briefings", projectId] });
    },
  });

  return (
    <div className="ros-work-page space-y-6">
      <header className="ros-page-header flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold m-0">
            Hướng dẫn nghiên cứu
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0">
            Trao đổi, phản biện và xem báo cáo của đề tài được chia sẻ.
          </p>
        </div>

        <select
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value);
            setSelectedIssue(null);
            setSelectedReview(null);
            setSelectedBriefing(null);
          }}
          className="ros-input !w-auto min-w-[210px]"
          aria-label="Chọn đề tài hướng dẫn"
        >
          {supervisedProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </header>

      {activeProject && !isSupervisor ? (
        <div className="ros-card p-6">
          <EditorialEmptyState
            variant="orbit"
            title="Không có quyền truy cập không gian GVHD"
            description={`Bạn đang tham gia đề tài "${activeProject.title}" với vai trò không phải Giảng viên hướng dẫn. Không gian này chỉ hiển thị cho người được cấp trách nhiệm hướng dẫn.`}
            actionLabel="Quay lại Không gian & Tài nguyên"
            onAction={() => navigate(`/workspace?project=${activeProject.id}`)}
          />
        </div>
      ) : (
        <>

      <div className="m02-view-switch" role="group" aria-label="Không gian Observatory">
        {(
          [
            { id: "portfolio", label: "Đề tài hướng dẫn" },
            { id: "guidance", label: "Hỏi đáp" },
            { id: "review", label: "Duyệt & Quyết định" },
            { id: "briefing", label: "Báo cáo định kỳ" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
                aria-pressed={mode === tab.id}
            data-active={mode === tab.id}
            onClick={() => setMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="ros-icon-btn ros-icon-btn--sm" aria-label="Đóng thông báo" title="Đóng">
            <MaterialIcon name="close" size={15} />
          </button>
        </div>
      )}

      {/* 1B — RESEARCH PORTFOLIO */}
      {mode === "portfolio" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 ros-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <strong className="text-sm">Danh mục Đề tài Hướng dẫn / Điều phối</strong>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                {projects.data?.length ?? 0} đề tài
              </span>
            </div>
            {!projects.data || projects.data.length === 0 ? (
              <EditorialEmptyState
                variant="orbit"
                title="Chưa có đề tài nào được chia sẻ"
                description="Khi nhóm nghiên cứu mời bạn với vai trò GVHD hoặc thành viên, đề tài sẽ xuất hiện tại đây."
              />
            ) : (
              <div className="ros-hairline-list">
                {projects.data.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProjectId(p.id)}
                    data-active={p.id === projectId}
                    className="ros-hairline-row w-full text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <strong className="text-sm block truncate">{p.title}</strong>
                      <p className="text-xs text-[var(--text-secondary)] m-0 truncate">
                        {p.description || `Mã: ${p.slug}`}
                      </p>
                    </div>
                    <StatusPill value={p.status === "archived" ? "neutral" : "in_progress"} label={p.my_role} />
                  </button>
                ))}
              </div>
            )}
          </section>

          <aside className="lg:col-span-5 ros-card p-5 space-y-4">
            <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">
              Tài nguyên &amp; Vấn đề được chia sẻ ({activeProject?.title ?? "—"})
            </strong>
            <div className="space-y-3 text-xs">
              <div>
                <span className="font-technical text-[11px] uppercase text-[var(--text-secondary)] block mb-1">
                  Tài nguyên Shared ({supervisorView.data?.shared_resources.length ?? 0})
                </span>
                {(supervisorView.data?.shared_resources ?? []).length === 0 ? (
                  <p className="text-[var(--text-secondary)] m-0">Chưa có tài nguyên nào mở quyền shared_with_supervisor.</p>
                ) : (
                  <ul className="m-0 pl-4 space-y-1">
                    {supervisorView.data?.shared_resources.map((r) => (
                      <li key={r.id}>
                        <strong>{r.title}</strong> <span className="font-technical text-[10.5px]">({r.resource_type})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
                <button type="button" className="ros-btn-ghost !text-xs" onClick={() => setMode("guidance")}>
                  Xem câu hỏi gửi giảng viên →
                </button>
                <button type="button" className="ros-btn-primary !text-xs" onClick={() => setMode("briefing")}>
                  Xem báo cáo nghiên cứu →
                </button>
                {activeProject && (
                  <button type="button" className="ros-btn-ghost !text-xs" onClick={() => navigate(`/workspace?project=${activeProject.id}`)}>
                    Mở tài nguyên đề tài
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* 2A — GUIDANCE INBOX */}
      {mode === "guidance" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 ros-card p-5 space-y-3">
            <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">
              Yêu cầu Hướng dẫn &amp; Vấn đề Nghiên cứu
            </strong>
            {(issues.data ?? []).length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có vấn đề nghiên cứu nào được ghi nhận.</p>
            ) : (
              <div className="ros-hairline-list">
                {issues.data?.map((iss) => (
                  <button
                    key={iss.id}
                    type="button"
                    onClick={() => setSelectedIssue(iss)}
                    data-active={selectedIssue?.id === iss.id}
                    className="ros-hairline-row w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-technical text-[10.5px] text-[var(--action-primary)] block">{iss.code}</span>
                      <strong className="text-xs block truncate">{iss.title}</strong>
                    </div>
                    <StatusPill value={iss.status} />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-7 ros-card p-5 space-y-4">
            {!selectedIssue ? (
              <p className="text-xs text-[var(--text-secondary)] m-0">Chọn một vấn đề bên trái để xem bối cảnh và trao đổi với nhóm.</p>
            ) : (
              <>
                <div className="border-b border-[var(--border-subtle)] pb-3 space-y-1">
                  <span className="font-technical text-[11px] text-[var(--action-primary)]">{selectedIssue.code}</span>
                  <h2 className="font-display text-2xl font-bold m-0">{selectedIssue.title}</h2>
                  {selectedIssue.research_question && (
                    <p className="text-xs text-[var(--text-secondary)] m-0">Câu hỏi: {selectedIssue.research_question}</p>
                  )}
                </div>

                <div className="space-y-2 max-h-[260px] overflow-y-auto">
                  {(issueComments.data ?? []).map((c) => (
                    <div key={c.id} className="p-3 rounded-lg bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-xs">
                      <div className="flex justify-between font-technical text-[10.5px] text-[var(--text-secondary)] mb-1">
                        <strong>{c.author_name}</strong>
                        <span>{new Date(c.created_at).toLocaleString("vi-VN")}</span>
                      </div>
                      <p className="m-0 leading-relaxed">{c.body}</p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    if (commentBody.trim()) addCommentMut.mutate();
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Ghi góp ý / phản hồi hướng dẫn…"
                    className="ros-input flex-1 text-xs"
                  />
                  <button type="submit" disabled={addCommentMut.isPending} className="ros-btn-primary !text-xs">
                    Gửi phản hồi
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {/* 3A — REVIEW STUDIO & DECISION ARCHIVE (DIS.11) */}
      {mode === "review" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 ros-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <strong className="text-sm">Yêu cầu duyệt bài / phiên bản</strong>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">{reviews.data?.length ?? 0} yêu cầu</span>
            </div>

            {canAuthor && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (reviewTitle.trim()) createReviewMut.mutate();
                }}
                className="flex gap-2"
              >
                <input
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Tạo yêu cầu review phiên bản / bản thảo…"
                  className="ros-input flex-1 text-xs"
                />
                <button type="submit" disabled={createReviewMut.isPending} className="ros-btn-primary !text-xs">
                  + Tạo Review
                </button>
              </form>
            )}

            <div className="ros-hairline-list">
              {(reviews.data ?? []).map((rv) => (
                <button
                  key={rv.id}
                  type="button"
                  onClick={() => {
                    setSelectedReview(rv);
                    setReviewNote(rv.conclusion ?? "");
                  }}
                  data-active={selectedReview?.id === rv.id}
                  className="ros-hairline-row w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <strong className="text-xs truncate">{rv.title}</strong>
                  <StatusPill value={rv.status} />
                </button>
              ))}
            </div>

            {selectedReview && (
              <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-3 text-xs">
                <strong className="block">Kết luận phản biện: {selectedReview.title}</strong>
                <textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Ghi nhận kết luận đánh giá (không tự động publish kết quả)…"
                  className="ros-input resize-y"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="ros-btn-ghost !text-xs"
                    onClick={() => updateReviewMut.mutate({ status: "changes_requested", conclusion: reviewNote })}
                  >
                    Yêu cầu chỉnh sửa
                  </button>
                  <button
                    type="button"
                    className="ros-btn-primary !text-xs"
                    onClick={() => updateReviewMut.mutate({ status: "approved", conclusion: reviewNote })}
                  >
                    Xác nhận đạt yêu cầu
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="lg:col-span-6 ros-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <strong className="text-sm">Quyết định đã lưu</strong>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">{decisions.data?.length ?? 0} quyết định</span>
            </div>

            {canAuthor && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (decTitle.trim() && decText.trim()) createDecisionMut.mutate();
                }}
                className="space-y-2 p-3 rounded-lg bg-[var(--surface-panel)] border border-[var(--border-subtle)]"
              >
                <input
                  required
                  value={decTitle}
                  onChange={(e) => setDecTitle(e.target.value)}
                  placeholder="Tiêu đề quyết định nghiên cứu…"
                  className="ros-input text-xs"
                />
                <input
                  required
                  value={decText}
                  onChange={(e) => setDecText(e.target.value)}
                  placeholder="Nội dung đã chốt (ví dụ: Chốt metric F1-Macro làm chuẩn)…"
                  className="ros-input text-xs"
                />
                <input
                  value={decRationale}
                  onChange={(e) => setDecRationale(e.target.value)}
                  placeholder="Lý do / bằng chứng kèm theo (tùy chọn)…"
                  className="ros-input text-xs"
                />
                <button type="submit" disabled={createDecisionMut.isPending} className="ros-btn-primary !text-xs">
                  Lưu quyết định
                </button>
              </form>
            )}

            <div className="ros-hairline-list">
              {(decisions.data ?? []).map((d) => (
                <div key={d.id} className="ros-hairline-row space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <strong>{d.title}</strong>
                    <span className="font-technical text-[10.5px] text-[var(--text-secondary)]">
                      {new Date(d.decided_at).toLocaleDateString("vi-VN")}
                    </span>
                  </div>
                  <p className="m-0 text-[var(--text-primary)]">{d.decision}</p>
                  {d.rationale && <p className="m-0 text-[var(--text-secondary)] text-[11px]">Lý do: {d.rationale}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 4A — SCIENTIFIC EDITORIAL RESEARCH BRIEFING (SUP.08–09) */}
      {mode === "briefing" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 ros-card p-5 space-y-4">
            <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">
              Lịch sử Báo cáo định kỳ
            </strong>
            <div className="ros-hairline-list">
              {(briefings.data ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">
                  {canAuthor
                    ? "Chưa có báo cáo. Tạo bản nháp rồi xác nhận chia sẻ."
                    : "Chưa có báo cáo nào được nhóm chia sẻ với bạn."}
                </p>
              ) : (
                briefings.data?.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBriefing(b)}
                    data-active={selectedBriefing?.id === b.id}
                    className="ros-hairline-row w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <strong className="text-xs block truncate">{b.title}</strong>
                      <span className="font-technical text-[10.5px] text-[var(--text-secondary)]">{b.period_label}</span>
                    </div>
                    <StatusPill value={b.status === "shared" ? "done" : "neutral"} label={b.status === "shared" ? "Đã chia sẻ" : "Bản nháp"} />
                  </button>
                ))
              )}
            </div>

            {selectedBriefing && (
              <article className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-technical text-[10.5px] uppercase text-[var(--action-primary)]">{selectedBriefing.period_label}</span>
                  <StatusPill value={selectedBriefing.status === "shared" ? "done" : "neutral"} label={selectedBriefing.status} />
                </div>
                <h3 className="font-display text-2xl font-bold m-0">{selectedBriefing.title}</h3>
                {selectedBriefing.work_done && <p className="m-0"><strong>Công việc đã làm:</strong> {selectedBriefing.work_done}</p>}
                {selectedBriefing.key_findings && <p className="m-0"><strong>Phát hiện chính:</strong> {selectedBriefing.key_findings}</p>}
                {selectedBriefing.blockers && <p className="m-0"><strong>Trở ngại:</strong> {selectedBriefing.blockers}</p>}
                {selectedBriefing.guidance_questions && <p className="m-0"><strong>Cần GVHD hướng dẫn:</strong> {selectedBriefing.guidance_questions}</p>}
                {selectedBriefing.next_plan && <p className="m-0"><strong>Kế hoạch tiếp:</strong> {selectedBriefing.next_plan}</p>}
                {canAuthor && selectedBriefing.status === "draft" && (
                  <button
                    type="button"
                    disabled={shareBriefingMut.isPending}
                    onClick={() => shareBriefingMut.mutate(selectedBriefing.id)}
                    className="ros-btn-primary !text-xs mt-2"
                  >
                    Xác nhận chia sẻ cho GVHD
                  </button>
                )}
              </article>
            )}
          </section>

          {canAuthor && (
            <section className="lg:col-span-7 ros-card p-5 space-y-3">
              <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">
                Soạn báo cáo mới
              </strong>
              <p className="text-xs text-[var(--text-secondary)]">Báo cáo do bạn soạn, chỉ gửi khi bạn xác nhận chia sẻ.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (briefTitle.trim()) createBriefingMut.mutate();
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input required value={briefTitle} onChange={(e) => setBriefTitle(e.target.value)} placeholder="Tiêu đề kỳ báo cáo…" className="ros-input" />
                  <input required value={briefPeriod} onChange={(e) => setBriefPeriod(e.target.value)} placeholder="Kỳ báo cáo (VD: Tuần 12)" className="ros-input" />
                </div>
                <textarea rows={2} value={workDone} onChange={(e) => setWorkDone(e.target.value)} placeholder="1. Công việc đã thực hiện…" className="ros-input resize-y" />
                <textarea rows={2} value={keyFindings} onChange={(e) => setKeyFindings(e.target.value)} placeholder="2. Phát hiện & kết quả chính…" className="ros-input resize-y" />
                <textarea rows={2} value={blockers} onChange={(e) => setBlockers(e.target.value)} placeholder="3. Vấn đề & trở ngại…" className="ros-input resize-y" />
                <textarea rows={2} value={decisionsSummary} onChange={(e) => setDecisionsSummary(e.target.value)} placeholder="4. Quyết định nghiên cứu liên quan…" className="ros-input resize-y" />
                <textarea rows={2} value={guidanceQuestions} onChange={(e) => setGuidanceQuestions(e.target.value)} placeholder="5. Nội dung cần GVHD hướng dẫn…" className="ros-input resize-y" />
                <textarea rows={2} value={nextPlan} onChange={(e) => setNextPlan(e.target.value)} placeholder="6. Kế hoạch tiếp theo…" className="ros-input resize-y" />
                <button type="submit" disabled={createBriefingMut.isPending} className="ros-btn-primary">
                  {createBriefingMut.isPending ? "Đang lưu bản nháp…" : "Lưu bản nháp Briefing"}
                </button>
              </form>
            </section>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
