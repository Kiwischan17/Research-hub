import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ResearchIssueItem,
  ResourceItem,
  ReviewRequestItem,
  researchApi,
} from "../../shared/api/client";
import { SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

const SCOPE_LABELS: Record<ResourceItem["share_scope"], string> = {
  project: "Nội bộ đề tài",
  shared_with_supervisor: "Đã chia sẻ GVHD",
  lead_only: "Chỉ Chủ nhiệm",
};

const ROLE_COLORS = [
  { bg: "var(--task-fill)", fg: "var(--task-text)", suit: "#2A28AD" },
  { bg: "var(--data-fill)", fg: "var(--data-text)", suit: "#5DEA90" },
  { bg: "var(--review-fill)", fg: "var(--review-text)", suit: "#E23D8B" },
  { bg: "var(--paper-fill)", fg: "var(--paper-text)", suit: "#45214D" },
];

const DESK_SPOTS: Array<{ x: string; y: string }> = [
  { x: "33.5%", y: "53.0%" },
  { x: "40.5%", y: "46.8%" },
  { x: "41.8%", y: "61.0%" },
  { x: "49.0%", y: "54.5%" },
  { x: "56.5%", y: "49.0%" },
  { x: "62.5%", y: "51.5%" },
];

type RoomView = "overview" | "guidance" | "studio" | "files" | "issues";
type InspTab = "inspector" | "output" | "thread";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function WorkspacePage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const [projectId, setProjectId] = useState<string>("");
  const [room, setRoom] = useState<RoomView>("studio");
  const [inspTab, setInspTab] = useState<InspTab>("inspector");
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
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

  const [selectedIssue, setSelectedIssue] = useState<ResearchIssueItem | null>(null);
  const [selectedReview, setSelectedReview] = useState<ReviewRequestItem | null>(null);
  const [guidanceTab, setGuidanceTab] = useState<"request" | "resources" | "history">("request");
  const [guidanceOutcome, setGuidanceOutcome] = useState<"guided" | "needs_info" | "discuss">("guided");
  const [reviewNote, setReviewNote] = useState("");
  const [guidanceComment, setGuidanceComment] = useState("");
  const [guidanceNotice, setGuidanceNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!projects.data || projects.data.length === 0) return;
    const requested = new URLSearchParams(location.search).get("project");
    if (requested) {
      const match = projects.data.find((p) => p.id === requested);
      if (match && match.id !== projectId) setProjectId(match.id);
    } else if (!projectId) {
      setProjectId(projects.data[0].id);
    }
  }, [projects.data, projectId, location.search]);

  const activeProject = (projects.data ?? []).find((p) => p.id === projectId) ?? null;
  const isSupervisorInProject = activeProject?.my_role === "supervisor";
  const canAuthorInProject = activeProject?.my_role === "lead" || activeProject?.my_role === "member";

  useEffect(() => {
    if (!activeProject) return;
    const sp = new URLSearchParams(location.search);
    const reqRoom = sp.get("room");
    const reqIssue = sp.get("issue");
    const reqReview = sp.get("review");
    const reqResource = sp.get("resource");
    setGuidanceNotice(null);
    if (reqRoom === "guidance" || reqIssue || reqReview) {
      setRoom("guidance");
    } else if (reqRoom === "files" || reqResource) {
      setRoom("files");
    } else if (reqRoom === "issues") {
      setRoom("issues");
    } else if (reqRoom === "studio") {
      setRoom("studio");
    } else if (activeProject.my_role === "supervisor") {
      setRoom("overview");
    } else {
      setRoom("studio");
    }
  }, [activeProject?.id, activeProject?.my_role, location.search]);

  const members = useQuery({
    queryKey: ["project-members", projectId],
    queryFn: () => researchApi.listProjectMembers(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const resources = useQuery({
    queryKey: ["resources", projectId],
    queryFn: () => researchApi.listResources(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const versions = useQuery({
    queryKey: ["resource-versions", projectId, selectedResource?.id],
    queryFn: () => researchApi.listResourceVersions(projectId, selectedResource!.id),
    enabled: Boolean(projectId && selectedResource),
    retry: false,
  });

  const comments = useQuery({
    queryKey: ["comments", projectId, selectedResource?.id],
    queryFn: () => researchApi.listComments(projectId, "resource", selectedResource!.id),
    enabled: Boolean(projectId && selectedResource),
    retry: false,
  });

  const issues = useQuery({
    queryKey: ["issues", projectId],
    queryFn: () => researchApi.listIssues(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const tasksQuery = useQuery({
    queryKey: ["tasks", projectId],
    queryFn: () => researchApi.listTasks(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const workspaces = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => researchApi.listWorkspaces(),
    enabled: Boolean(projectId),
    retry: false,
  });

  const milestones = useQuery({
    queryKey: ["milestones", projectId],
    queryFn: () => researchApi.listMilestones(projectId),
    enabled: Boolean(projectId && isSupervisorInProject),
    retry: false,
  });

  const events = useQuery({
    queryKey: ["events", projectId],
    queryFn: () => researchApi.listEvents(projectId),
    enabled: Boolean(projectId && isSupervisorInProject),
    retry: false,
  });

  const reviews = useQuery({
    queryKey: ["reviews", projectId],
    queryFn: () => researchApi.listReviews(projectId),
    enabled: Boolean(projectId && (isSupervisorInProject || room === "guidance")),
    retry: false,
  });

  const decisions = useQuery({
    queryKey: ["decisions", projectId],
    queryFn: () => researchApi.listDecisions(projectId),
    enabled: Boolean(projectId && room === "guidance"),
    retry: false,
  });

  const issueComments = useQuery({
    queryKey: ["comments", projectId, "issue", selectedIssue?.id],
    queryFn: () => researchApi.listComments(projectId, "issue", selectedIssue!.id),
    enabled: Boolean(projectId && selectedIssue),
    retry: false,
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
      setInspTab("inspector");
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

  const updateReviewMut = useMutation({
    mutationFn: (payload: { status: ReviewRequestItem["status"]; conclusion?: string }) =>
      researchApi.updateReview(projectId, selectedReview!.id, payload),
    onSuccess: (updated) => {
      setSelectedReview(updated);
      setReviewNote("");
      setGuidanceNotice("Đã cập nhật kết quả phản biện.");
      queryClient.invalidateQueries({ queryKey: ["reviews", projectId] });
      queryClient.invalidateQueries({ queryKey: ["supervisor-view", projectId] });
    },
  });

  const addIssueCommentMut = useMutation({
    mutationFn: () => {
      const outcomeLabel = {
        guided: "[Đã đưa ra hướng dẫn]",
        needs_info: "[Cần bổ sung thông tin]",
        discuss: "[Cần trao đổi thêm]",
      }[guidanceOutcome];
      return researchApi.createComment(projectId, "issue", selectedIssue!.id, {
        body: `${outcomeLabel} ${guidanceComment.trim()}`,
      });
    },
    onSuccess: () => {
      setGuidanceComment("");
      setGuidanceNotice("Đã gửi ý kiến hướng dẫn chuyên môn (nhiệm vụ sinh viên không tự động đánh dấu hoàn thành).");
      queryClient.invalidateQueries({ queryKey: ["comments", projectId, "issue", selectedIssue?.id] });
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

  const memberList = members.data ?? [];
  const activeMember = memberList.find((m) => m.user_id === selectedMemberId) ?? null;

  const rawResources = resources.data ?? [];
  const authorizedResources =
    activeProject?.my_role === "supervisor"
      ? rawResources.filter((r) => r.share_scope === "shared_with_supervisor")
      : activeProject?.my_role !== "lead"
        ? rawResources.filter((r) => r.share_scope !== "lead_only")
        : rawResources;

  const outputResources = authorizedResources.filter((r) => r.kind === "result" || r.is_pinned);
  const issueList = issues.data ?? [];
  const reviewList = reviews.data ?? [];

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const reqIssue = sp.get("issue");
    const reqReview = sp.get("review");
    const reqResource = sp.get("resource");
    if (reqIssue && issueList.length > 0) {
      const found = issueList.find((i) => i.id === reqIssue);
      if (found) {
        setSelectedReview(null);
        setSelectedIssue(found);
      }
    }
    if (reqReview && reviewList.length > 0) {
      const found = reviewList.find((r) => r.id === reqReview);
      if (found) {
        setSelectedIssue(null);
        setSelectedReview(found);
      }
    }
    if (reqResource && authorizedResources.length > 0) {
      const found = authorizedResources.find((r) => r.id === reqResource);
      if (found) {
        setSelectedResource(found);
        setPanelOpen(true);
        setInspTab("inspector");
      }
    }
  }, [location.search, issueList, reviewList, authorizedResources]);
  const pendingReviews = reviewList.filter((r) => r.status === "pending" || r.status === "in_review");
  const waitingIssues = issueList.filter((i) => i.status === "waiting_supervisor");
  const pendingFeedbackCount = pendingReviews.length + waitingIssues.length;
  const activeWorkspace = (workspaces.data ?? []).find((w) => w.id === activeProject?.workspace_id) ?? null;
  const upcomingMilestones = (milestones.data ?? []).slice(0, 4);
  const upcomingMeetings = (events.data ?? []).slice(0, 4);
  const currentResource = selectedResource ?? authorizedResources[0] ?? null;
  const currentVersion = versions.data?.find((v) => v.id === currentResource?.current_version_id) ?? versions.data?.[0];

  const roleLabel = (r: string) => ({ lead: "Leader", member: "Member", supervisor: "GVHD", viewer: "Chỉ đọc" }[r] ?? r);

  return (
    <div className="m02-shell" data-panel-open={panelOpen}>
      {/* Left Sidebar adapted to user responsibility */}
      <aside className="m02-sidebar" aria-label="Điều hướng không gian tài nguyên" data-mobile-expanded={mobileNavOpen}>
        <button type="button" className="ros-mobile-nav-toggle" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((value) => !value)}><span>Chọn đề tài và khu vực</span><span aria-hidden="true">{mobileNavOpen ? "−" : "+"}</span></button>
        <div className="m02-side-group">
          <div className="m02-side-label">Đề tài</div>
          <div className="mp-pill-select w-full">
            <MaterialIcon name="folder" size={14} />
            <select
              aria-label="Chọn đề tài"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setSelectedResource(null);
                setSelectedMemberId(null);
                setPanelOpen(false);
              }}
              className="w-full"
            >
              {projects.data?.length === 0 && <option value="">Chưa có đề tài</option>}
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isSupervisorInProject ? (
          <nav className="m02-side-group" aria-label="Không gian giảng viên hướng dẫn">
            {(
              [
                { id: "overview", label: "Tổng quan", icon: "home" },
                { id: "guidance", label: "Hướng dẫn & phản biện", icon: "info", count: pendingFeedbackCount },
                { id: "files", label: "Tài nguyên", icon: "folder" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                className="m02-sup-nav-btn"
                aria-pressed={room === item.id}
                data-active={room === item.id}
                onClick={() => setRoom(item.id)}
              >
                <MaterialIcon name={item.icon} size={16} />
                <span className="flex-1 truncate">{item.label}</span>
                {"count" in item && typeof item.count === "number" && item.count > 0 && (
                  <span className="m02-sup-nav-badge">{item.count}</span>
                )}
              </button>
            ))}

            <button
              type="button"
              className="m02-sup-nav-btn"
              onClick={() => navigate(projectId ? `/tasks?project=${projectId}&tab=progress` : "/tasks")}
            >
              <MaterialIcon name="tasks" size={16} />
              <span className="flex-1 truncate">Tiến độ</span>
            </button>
            <button
              type="button"
              className="m02-sup-nav-btn"
              onClick={() => navigate(projectId ? `/library?project=${projectId}` : "/library")}
            >
              <MaterialIcon name="library" size={16} />
              <span className="flex-1 truncate">Thư viện</span>
            </button>
            <button
              type="button"
              className="m02-sup-nav-btn"
              onClick={() => navigate(projectId ? `/calendar?project=${projectId}` : "/calendar")}
            >
              <MaterialIcon name="calendar" size={16} />
              <span className="flex-1 truncate">Lịch họp</span>
            </button>

            <div className="pt-2 mt-1 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                className="m02-sup-nav-btn"
                aria-pressed={room === "studio"}
                data-active={room === "studio"}
                onClick={() => setRoom("studio")}
              >
                <MaterialIcon name="workspace" size={16} />
                <span className="flex-1 truncate">Research Studio</span>
              </button>
            </div>
          </nav>
        ) : (
          <div className="m02-side-group">
            <div className="m02-side-label">Không gian</div>
            {(
              [
                { id: "studio", label: "Research Studio", sub: `${memberList.length} thành viên`, dot: "#2A28AD" },
                { id: "files", label: "Tệp & Thư mục", sub: `${authorizedResources.length} tài nguyên`, dot: "#5DEA90" },
                { id: "issues", label: "Vấn đề phản biện", sub: `${issueList.length} luồng thảo luận`, dot: "#E23D8B" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                className="m02-room-btn"
                aria-pressed={room === item.id}
                data-active={room === item.id}
                onClick={() => setRoom(item.id)}
              >
                <span className="m02-room-dot" style={{ background: item.dot }} />
                <span className="min-w-0">
                  <strong className="block text-[13px] font-semibold truncate">{item.label}</strong>
                  <small className="block text-[11px] text-[var(--text-secondary)] truncate">{item.sub}</small>
                </span>
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* Center Stage */}
      <section className="m02-stage" aria-label="Không gian nghiên cứu M02">
        {room !== "overview" && (
          <header className="m02-stage-head">
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold m-0 text-[var(--text-primary)] truncate">
                {activeProject ? activeProject.title : "Research Studio"}
              </h1>
            </div>

            {canAuthorInProject && (
              <div className="flex items-center gap-2">
                <button type="button" className="pm-invite-ghost" onClick={() => setDrawer("issue")}>
                  + Nêu vấn đề
                </button>
                <button type="button" className="pm-invite-btn" onClick={() => setDrawer("resource")}>
                  + Thêm tài nguyên
                </button>
              </div>
            )}
          </header>
        )}

        {room === "overview" && isSupervisorInProject && (
          <div className="m02-stage-scroll">
            <div className="m02-sup-overview">
              <header className="m02-sup-header">
                <div className="m02-sup-crumb">
                  {activeWorkspace?.name || "Nhóm nghiên cứu"} / Đề tài
                </div>
                <h1 className="m02-sup-title">{activeProject?.title ?? "Đề tài nghiên cứu"}</h1>
                <p className="m02-sup-role">Giảng viên hướng dẫn</p>
              </header>

              <section className="m02-sup-section" aria-label="Cần phản hồi">
                <div className="m02-sup-section-head">
                  <h2>Cần phản hồi</h2>
                  <button type="button" className="m02-sup-link" onClick={() => setRoom("guidance")}>
                    Xem tất cả
                  </button>
                </div>
                {pendingFeedbackCount === 0 ? (
                  <p className="m02-sup-empty">Không có yêu cầu phản biện hay câu hỏi chờ góp ý.</p>
                ) : (
                  <div className="m02-sup-list">
                    {pendingReviews.map((rev) => (
                      <button
                        key={rev.id}
                        type="button"
                        className="m02-sup-row"
                        onClick={() => {
                          setSelectedIssue(null);
                          setSelectedReview(rev);
                          setRoom("guidance");
                        }}
                      >
                        <span className="m02-sup-row-icon" data-tone="butter">
                          <MaterialIcon name="tasks" size={16} />
                        </span>
                        <span className="m02-sup-row-body">
                          <strong>{rev.title}</strong>
                          <small>Yêu cầu phản biện · {formatShortDate(rev.created_at)}</small>
                        </span>
                        <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                      </button>
                    ))}
                    {waitingIssues.map((iss) => (
                      <button
                        key={iss.id}
                        type="button"
                        className="m02-sup-row"
                        onClick={() => {
                          setSelectedReview(null);
                          setSelectedIssue(iss);
                          setRoom("guidance");
                        }}
                      >
                        <span className="m02-sup-row-icon" data-tone="lavender">
                          <MaterialIcon name="info" size={16} />
                        </span>
                        <span className="m02-sup-row-body">
                          <strong>{iss.title}</strong>
                          <small>{iss.code} · Vấn đề chờ hướng dẫn</small>
                        </span>
                        <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="m02-sup-section" aria-label="Kết quả mới được chia sẻ">
                <div className="m02-sup-section-head">
                  <h2>Kết quả mới được chia sẻ</h2>
                </div>
                {authorizedResources.length === 0 ? (
                  <p className="m02-sup-empty">Chưa có tài nguyên nào được chia sẻ với GVHD.</p>
                ) : (
                  <div className="m02-sup-list">
                    {authorizedResources.slice(0, 5).map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        className="m02-sup-row"
                        onClick={() => {
                          setSelectedResource(res);
                          setPanelOpen(true);
                          setInspTab("inspector");
                        }}
                      >
                        <span className="m02-sup-row-icon" data-tone="sage">
                          <MaterialIcon name="folder" size={16} />
                        </span>
                        <span className="m02-sup-row-body">
                          <strong>{res.title}</strong>
                          <small>
                            {res.resource_type} · {SCOPE_LABELS[res.share_scope]}
                          </small>
                        </span>
                        <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="m02-sup-section" aria-label="Cột mốc sắp tới">
                <div className="m02-sup-section-head">
                  <h2>Cột mốc sắp tới</h2>
                  <button
                    type="button"
                    className="m02-sup-link"
                    onClick={() => navigate(projectId ? `/tasks?project=${projectId}&tab=progress` : "/tasks")}
                  >
                    Xem tiến độ
                  </button>
                </div>
                {upcomingMilestones.length === 0 ? (
                  <p className="m02-sup-empty">Chưa có cột mốc nào được thiết lập.</p>
                ) : (
                  <div className="m02-sup-list">
                    {upcomingMilestones.map((ms) => (
                      <button
                        key={ms.id}
                        type="button"
                        className="m02-sup-row"
                        onClick={() => navigate(projectId ? `/tasks?project=${projectId}&tab=progress` : "/tasks")}
                      >
                        <MaterialIcon name="tasks" size={15} />
                        <span className="m02-sup-row-body">
                          <strong>{ms.title}</strong>
                        </span>
                        <span className="m02-sup-row-date">{formatShortDate(ms.due_at)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="m02-sup-section" aria-label="Lịch hướng dẫn">
                <div className="m02-sup-section-head">
                  <h2>Lịch hướng dẫn</h2>
                  <button
                    type="button"
                    className="m02-sup-link"
                    onClick={() => navigate(projectId ? `/calendar?project=${projectId}` : "/calendar")}
                  >
                    Mở lịch
                  </button>
                </div>
                {upcomingMeetings.length === 0 ? (
                  <p className="m02-sup-empty">Chưa có lịch họp hướng dẫn sắp tới.</p>
                ) : (
                  <div className="m02-sup-list">
                    {upcomingMeetings.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        className="m02-sup-row"
                        onClick={() => navigate(projectId ? `/calendar?project=${projectId}` : "/calendar")}
                      >
                        <MaterialIcon name="calendar" size={15} />
                        <span className="m02-sup-row-body">
                          <strong>{ev.title}</strong>
                        </span>
                        <span className="m02-sup-row-date">
                          {formatShortTime(ev.start_at)} · {formatShortDate(ev.start_at)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {room === "studio" && (
          <div className="m02-office-canvas">
            <div className="m02-office-stage">
              <img
                src="/studio/research-studio-25d.jpg"
                alt="Không gian văn phòng nghiên cứu 2.5D Research Studio"
                loading="lazy"
                className="m02-office-bg"
              />

              {/* Interactive Office Hotspots */}
              <button
                type="button"
                className="m02-office-hotspot"
                style={{ left: "44.5%", top: "27.5%" }}
                onClick={() => navigate(projectId ? `/library?project=${projectId}` : "/library")}
                title="Mở thư viện tài liệu đề tài"
              >
                <span className="m02-hotspot-dot" style={{ background: "#2A28AD" }} />
                <span>Tủ sách</span>
              </button>

              <button
                type="button"
                className="m02-office-hotspot"
                style={{ left: "57.5%", top: "30.0%" }}
                onClick={() => setRoom("issues")}
                title="Xem kết quả và vấn đề nghiên cứu"
              >
                <span className="m02-hotspot-dot" style={{ background: "#E23D8B" }} />
                <span>Bảng nghiên cứu</span>
              </button>

              <button
                type="button"
                className="m02-office-hotspot"
                style={{ left: "61.0%", top: "48.0%" }}
                onClick={() => navigate(projectId ? `/calendar?project=${projectId}` : "/calendar")}
                title="Mở lịch họp và biên bản"
              >
                <span className="m02-hotspot-dot" style={{ background: "#5DEA90" }} />
                <span>Bàn họp</span>
              </button>

              <button
                type="button"
                className="m02-office-hotspot"
                style={{ left: "68.5%", top: "66.5%" }}
                onClick={() => setRoom("files")}
                title="Mở kho tài nguyên chung"
              >
                <span className="m02-hotspot-dot" style={{ background: "#45214D" }} />
                <span>Tủ tài liệu</span>
              </button>

              {/* Floating Circular Member Avatars at Workstations */}
              {memberList.map((m, idx) => {
                const spot = DESK_SPOTS[idx % DESK_SPOTS.length];
                const palette = ROLE_COLORS[idx % ROLE_COLORS.length];
                const isSelected = panelOpen && activeMember?.user_id === m.user_id;
                const shortName = m.full_name.split(" ").slice(-1)[0] || m.full_name;
                const initials = m.full_name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(-2)
                  .map((w) => w[0]?.toUpperCase() ?? "")
                  .join("");
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    className="m02-office-avatar"
                    style={{ left: spot.x, top: spot.y }}
                    data-selected={isSelected}
                    aria-pressed={isSelected}
                    aria-label={`${m.full_name} · ${roleLabel(m.role)}`}
                    onClick={() => {
                      setSelectedMemberId(m.user_id);
                      setPanelOpen(true);
                      setInspTab("inspector");
                    }}
                  >
                    <span
                      className="m02-office-avatar-ring"
                      style={{
                        background: palette.bg,
                        color: palette.fg,
                        ["--av-ring" as string]: palette.suit,
                      }}
                    >
                      {initials}
                    </span>
                    <span className="m02-office-avatar-name">{shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {room === "files" && (
          <div className="m02-stage-scroll">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Tài nguyên</th>
                  <th>Loại</th>
                  <th>Phạm vi</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {authorizedResources.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="pm-empty-cell">
                      Chưa có tài nguyên nào trong phạm vi quyền của bạn.
                    </td>
                  </tr>
                ) : (
                  authorizedResources.map((r) => (
                    <tr
                      key={r.id}
                      data-selected={currentResource?.id === r.id}
                      onClick={() => {
                        setSelectedResource(r);
                        setPanelOpen(true);
                        setInspTab("inspector");
                      }}
                    >
                      <td>
                        <strong>{r.title}</strong>
                      </td>
                      <td className="text-xs text-[var(--text-secondary)]">{r.resource_type}</td>
                      <td>
                        <span className="m02-scope-pill" data-scope={r.share_scope}>
                          {SCOPE_LABELS[r.share_scope]}
                        </span>
                      </td>
                      <td className="text-right">
                        <button type="button" className="pm-row-arrow">
                          Xem →
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {room === "issues" && (
          <div className="m02-stage-scroll">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Vấn đề phản biện</th>
                  <th>Câu hỏi nghiên cứu</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {issueList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="pm-empty-cell">
                      Chưa có vấn đề nào được mở.
                    </td>
                  </tr>
                ) : (
                  issueList.map((i) => (
                    <tr
                      key={i.id}
                      className="cursor-pointer"
                      onClick={() => {
                        setSelectedReview(null);
                        setSelectedIssue(i);
                        setRoom("guidance");
                      }}
                    >
                      <td className="font-semibold text-[var(--action-primary)]">{i.code}</td>
                      <td>
                        <strong>{i.title}</strong>
                      </td>
                      <td className="text-xs text-[var(--text-secondary)]">{i.research_question || "—"}</td>
                      <td>
                        <StatusPill value={i.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {room === "guidance" && (
          <div className="m02-stage-scroll">
            <div className="m02-guidance-grid">
              <div className="m02-guidance-list">
                <div className="m02-guidance-group-title">Yêu cầu phản biện ({reviewList.length})</div>
                {reviewList.length === 0 ? (
                  <p className="m02-sup-empty">Chưa có yêu cầu phản biện nào.</p>
                ) : (
                  reviewList.map((rev) => (
                    <button
                      key={rev.id}
                      type="button"
                      className="m02-guidance-item"
                      data-active={selectedReview?.id === rev.id}
                      onClick={() => {
                        setSelectedIssue(null);
                        setSelectedReview(rev);
                        setGuidanceNotice(null);
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <strong className="text-[13px] truncate min-w-0">{rev.title}</strong>
                        <span className="shrink-0"><StatusPill value={rev.status} /></span>
                      </div>
                      <small className="text-[11.5px] text-[var(--text-secondary)]">
                        Yêu cầu phản biện · {formatShortDate(rev.created_at)}
                      </small>
                    </button>
                  ))
                )}

                <div className="m02-guidance-group-title pt-3">Vấn đề cần hướng dẫn ({issueList.length})</div>
                {issueList.length === 0 ? (
                  <p className="m02-sup-empty">Chưa có vấn đề nào cần trao đổi.</p>
                ) : (
                  issueList.map((iss) => (
                    <button
                      key={iss.id}
                      type="button"
                      className="m02-guidance-item"
                      data-active={selectedIssue?.id === iss.id}
                      onClick={() => {
                        setSelectedReview(null);
                        setSelectedIssue(iss);
                        setGuidanceNotice(null);
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <strong className="text-[13px] truncate min-w-0">
                          {iss.code} · {iss.title}
                        </strong>
                        <span className="shrink-0"><StatusPill value={iss.status} /></span>
                      </div>
                      <small className="text-[11.5px] text-[var(--text-secondary)] truncate">
                        {iss.research_question || "Chưa có câu hỏi cụ thể"}
                      </small>
                    </button>
                  ))
                )}
              </div>

              <div className="m02-guidance-detail">
                {guidanceNotice && (
                  <div className="m01-profile-feedback mb-3" role="status">
                    <MaterialIcon name="check" size={14} />
                    <span>{guidanceNotice}</span>
                  </div>
                )}

                {selectedReview ? (
                  <div className="space-y-4">
                    <div className="space-y-1 pb-3 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">Yêu cầu phản biện</span>
                        <StatusPill value={selectedReview.status} />
                      </div>
                      <h2 className="text-lg font-semibold m-0">{selectedReview.title}</h2>
                      <p className="text-xs text-[var(--text-secondary)] m-0">
                        Ngày gửi: {formatShortDate(selectedReview.created_at)}
                      </p>
                    </div>

                    {selectedReview.conclusion && (
                      <div className="p-3 rounded-md bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-xs">
                        <strong>Kết luận trước đó:</strong> {selectedReview.conclusion}
                      </div>
                    )}

                    {isSupervisorInProject && (
                      <div className="space-y-3">
                        <label className="pm-field">
                          <span>Nhận xét / Kết luận phản biện</span>
                          <textarea
                            rows={3}
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                            placeholder="Ghi rõ điểm đạt, điểm cần hiệu chỉnh hoặc tiêu chí nghiệm thu..."
                          />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="ros-btn-primary"
                            disabled={updateReviewMut.isPending}
                            onClick={() =>
                              updateReviewMut.mutate({
                                status: "approved",
                                conclusion: reviewNote.trim() || "Đạt yêu cầu, tiếp tục triển khai.",
                              })
                            }
                          >
                            Phê duyệt
                          </button>
                          <button
                            type="button"
                            className="ros-btn-ghost"
                            disabled={updateReviewMut.isPending}
                            onClick={() =>
                              updateReviewMut.mutate({
                                status: "changes_requested",
                                conclusion: reviewNote.trim() || "Cần chỉnh sửa và bổ sung minh chứng.",
                              })
                            }
                          >
                            Yêu cầu chỉnh sửa
                          </button>
                        </div>
                      </div>
                    )}

                    {(decisions.data ?? []).length > 0 && (
                      <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                        <div className="text-xs font-semibold text-[var(--text-secondary)]">Quyết định nghiên cứu liên quan</div>
                        {(decisions.data ?? []).slice(0, 4).map((d) => (
                          <div key={d.id} className="text-xs py-1.5 border-b border-[var(--border-subtle)]">
                            <strong>{d.title}</strong> — {d.decision}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : selectedIssue ? (
                  <div className="space-y-4">
                    <div className="space-y-2 pb-3 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                        <span>Hướng dẫn &amp; phản biện / Chi tiết</span>
                        <StatusPill value={selectedIssue.status} />
                      </div>
                      <h2 className="text-lg font-semibold m-0">{selectedIssue.title}</h2>
                      <p className="text-xs text-[var(--text-secondary)] m-0">
                        {selectedIssue.code} · {activeProject?.title}
                      </p>

                      <div className="flex items-center gap-5 pt-2 border-t border-[var(--border-subtle)]" role="tablist">
                        {(
                          [
                            { id: "request", label: "Yêu cầu hướng dẫn" },
                            { id: "resources", label: "Tài liệu liên quan" },
                            { id: "history", label: "Lịch sử trao đổi" },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={guidanceTab === t.id}
                            onClick={() => setGuidanceTab(t.id)}
                            className={`pb-2 text-xs font-medium border-0 border-b-2 bg-transparent cursor-pointer transition-colors ${
                              guidanceTab === t.id
                                ? "border-[var(--action-primary)] text-[var(--text-primary)] font-semibold"
                                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {guidanceTab === "request" && (
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <h3 className="text-xs font-semibold text-[var(--text-primary)] m-0">Vấn đề cần hướng dẫn</h3>
                          <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                            {selectedIssue.context || "Nhóm chưa bổ sung mô tả bối cảnh chi tiết cho vấn đề này."}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <h3 className="text-xs font-semibold text-[var(--text-primary)] m-0">Các phương án đang cân nhắc</h3>
                          {selectedIssue.options_considered.length === 0 ? (
                            <p className="text-xs text-[var(--text-secondary)] m-0">Chưa liệt kê phương án so sánh.</p>
                          ) : (
                            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] divide-y divide-[var(--border-subtle)]">
                              {selectedIssue.options_considered.map((opt, idx) => (
                                <div key={idx} className="px-3.5 py-2.5 text-xs">
                                  <strong className="block text-[var(--text-primary)]">
                                    {String(idx + 1).padStart(2, "0")} — {opt}
                                  </strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1 pb-3 border-b border-[var(--border-subtle)]">
                          <h3 className="text-xs font-semibold text-[var(--text-primary)] m-0">Câu hỏi dành cho GVHD</h3>
                          <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                            {selectedIssue.research_question || "Chưa ghi nhận câu hỏi cụ thể."}
                          </p>
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (guidanceComment.trim()) addIssueCommentMut.mutate();
                          }}
                          className="space-y-3"
                        >
                          <h3 className="text-xs font-semibold text-[var(--text-primary)] m-0">Ý kiến hướng dẫn</h3>
                          <textarea
                            rows={3}
                            placeholder="Nhập nhận xét, hướng xử lý hoặc yêu cầu bổ sung..."
                            value={guidanceComment}
                            onChange={(e) => setGuidanceComment(e.target.value)}
                            className="m01-notes-textarea"
                          />
                          <div className="space-y-1.5 text-xs">
                            {(
                              [
                                { id: "guided", label: "Đã đưa ra hướng dẫn" },
                                { id: "needs_info", label: "Cần bổ sung thông tin" },
                                { id: "discuss", label: "Cần trao đổi thêm" },
                              ] as const
                            ).map((o) => (
                              <label key={o.id} className="flex items-center gap-2 cursor-pointer text-[var(--text-primary)]">
                                <input
                                  type="radio"
                                  name="guidance-outcome"
                                  checked={guidanceOutcome === o.id}
                                  onChange={() => setGuidanceOutcome(o.id)}
                                />
                                <span>{o.label}</span>
                              </label>
                            ))}
                          </div>
                          <button type="submit" disabled={addIssueCommentMut.isPending} className="ros-btn-primary">
                            {addIssueCommentMut.isPending ? "Đang gửi…" : "Gửi ý kiến hướng dẫn"}
                          </button>
                        </form>
                      </div>
                    )}

                    {guidanceTab === "resources" && (
                      <div className="space-y-2">
                        {authorizedResources.length === 0 ? (
                          <p className="m02-sup-empty">Chưa có tài liệu nào được chia sẻ trong phạm vi này.</p>
                        ) : (
                          authorizedResources.map((res) => (
                            <button
                              key={res.id}
                              type="button"
                              className="m02-res-row w-full text-left cursor-pointer"
                              onClick={() => {
                                setSelectedResource(res);
                                setPanelOpen(true);
                                setInspTab("inspector");
                              }}
                            >
                              <span className="truncate font-medium">{res.title}</span>
                              <span className="m02-scope-pill">{res.resource_type}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {guidanceTab === "history" && (
                      <div className="space-y-2.5">
                        {(issueComments.data ?? []).length === 0 ? (
                          <p className="m02-sup-empty">Chưa có trao đổi nào trong luồng này.</p>
                        ) : (
                          (issueComments.data ?? []).map((c) => (
                            <div key={c.id} className="m02-thread-item">
                              <strong>{c.author_name}</strong>
                              <p>{c.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="m02-sup-empty">Chọn một yêu cầu phản biện hoặc vấn đề ở danh sách bên trái để xem chi tiết và phản hồi.</p>
                )}
              </div>
            </div>
          </div>
        )}

      </section>

      {/* Contextual Right Inspector (only visible when an avatar or resource is selected) */}
      {panelOpen && (
        <aside className="m02-inspector" aria-label="Chi tiết thành viên và tài nguyên">
          <div className="m02-insp-tabs justify-between items-center">
            <div className="flex gap-1.5">
              {(
                [
                  { id: "inspector", label: "Tổng quan" },
                  { id: "output", label: "Tài nguyên" },
                  { id: "thread", label: "Thảo luận" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="m02-insp-tab"
                  aria-pressed={inspTab === t.id} data-active={inspTab === t.id}
                  onClick={() => setInspTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="w-7 h-7 rounded-md border-0 bg-transparent hover:bg-[var(--surface-muted)] text-[var(--text-secondary)] grid place-items-center cursor-pointer"
              onClick={() => {
                setPanelOpen(false);
                setSelectedMemberId(null);
              }}
              aria-label="Đóng bảng thông tin"
              title="Đóng"
            >
              <MaterialIcon name="close" size={15} />
            </button>
          </div>

          <div className="m02-insp-body">
            {inspTab === "inspector" && (
              <>
                {activeMember && (
                  <div className="m02-insp-box">
                    <div className="flex items-center gap-2.5">
                      <span className="m02-avatar" style={{ background: "var(--task-fill)", color: "var(--task-text)" }}>
                        {activeMember.full_name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <strong className="block text-xs truncate">{activeMember.full_name}</strong>
                        <small className="text-[11px] text-[var(--text-secondary)]">{roleLabel(activeMember.role)}</small>
                      </div>
                    </div>
                  </div>
                )}

                {activeMember && (() => {
                  const memberTasks = (tasksQuery.data ?? []).filter(
                    (t) => t.assignee_id === activeMember.user_id && t.status !== "done" && t.status !== "cancelled"
                  );
                  return (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold">Công việc đang thực hiện ({memberTasks.length})</div>
                      {memberTasks.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có công việc đang mở.</p>
                      ) : (
                        memberTasks.slice(0, 4).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            className="m02-res-row w-full text-left cursor-pointer"
                            onClick={() => navigate(`/tasks?project=${projectId}`)}
                          >
                            <span className="truncate font-medium">{t.title}</span>
                            <span className="text-[10.5px] text-[var(--text-secondary)] shrink-0">
                              {t.due_at ? new Date(t.due_at).toLocaleDateString("vi-VN") : "—"}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  );
                })()}

                <div className="text-xs font-semibold pt-1">Tài nguyên được phép truy cập ({authorizedResources.length})</div>
              {authorizedResources.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có tài nguyên nào.</p>
              ) : (
                authorizedResources.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="m02-res-row w-full text-left cursor-pointer"
                    aria-pressed={currentResource?.id === r.id} data-active={currentResource?.id === r.id}
                    onClick={() => setSelectedResource(r)}
                  >
                    <span className="truncate font-medium">{r.title}</span>
                    <span className="m02-scope-pill" data-scope={r.share_scope}>
                      {r.resource_type}
                    </span>
                  </button>
                ))
              )}

              {currentResource && (
                <div className="m02-insp-box mt-2">
                  <strong className="text-xs">{currentResource.title}</strong>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Phiên bản: {versions.data?.length ?? 0} · {SCOPE_LABELS[currentResource.share_scope]}
                  </div>
                  {currentResource.external_url && (
                    <a
                      href={currentResource.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[var(--action-primary)]"
                    >
                      Mở liên kết ngoài →
                    </a>
                  )}
                  {currentVersion?.parsed_preview?.cells && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                      {currentVersion.parsed_preview.cells.slice(0, 3).map((c, idx) => (
                        <pre key={idx} className="m02-code-preview">
                          {Array.isArray(c.source) ? c.source.join("") : c.source}
                        </pre>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {inspTab === "output" && (
            <>
              <div className="text-xs font-semibold">Kết quả &amp; Phiên bản đã ghim ({outputResources.length})</div>
              {outputResources.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có kết quả nào được ghim.</p>
              ) : (
                outputResources.map((r) => (
                  <div key={r.id} className="m02-res-row">
                    <span className="truncate font-medium">{r.title}</span>
                    <span className="m02-scope-pill">{r.kind}</span>
                  </div>
                ))
              )}
            </>
          )}

          {inspTab === "thread" && (
            <>
              <div className="text-xs font-semibold">
                Trao đổi {currentResource ? `· ${currentResource.title}` : ""}
              </div>
              <div className="space-y-3">
                {(comments.data ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có bình luận cho tài nguyên này.</p>
                ) : (
                  comments.data?.map((c) => (
                    <div key={c.id} className="m02-thread-item">
                      <strong>{c.author_name}</strong>
                      <p>{c.body}</p>
                    </div>
                  ))
                )}
              </div>

              {currentResource && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (commentBody.trim()) createCommentMut.mutate(commentBody.trim());
                  }}
                  className="space-y-2 pt-2 border-t border-[var(--border-subtle)]"
                >
                  <textarea
                    rows={2}
                    placeholder="Ghi chú theo phiên bản hiện tại…"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-input)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs outline-none"
                  />
                  <button type="submit" disabled={createCommentMut.isPending} className="pm-btn-primary w-full">
                    {createCommentMut.isPending ? "Đang gửi…" : "Gửi góp ý"}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </aside>
      )}

      {/* Add Resource Drawer */}
      <SlideDrawer
        open={drawer === "resource"}
        onClose={() => setDrawer(null)}
        eyebrow="Tài nguyên"
        title="Thêm tài nguyên nghiên cứu"
        description="Thêm tệp, dữ liệu hoặc liên kết và chọn quyền truy cập."
      >
        <form onSubmit={onCreateResource} className="space-y-4">
          <label className="pm-field">
            <span>Tên tài nguyên</span>
            <input required placeholder="Vd: Mô hình thực nghiệm v1.ipynb" value={resTitle} onChange={(e) => setResTitle(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="pm-field">
              <span>Loại tài liệu</span>
              <select value={resType} onChange={(e) => setResType(e.target.value)}>
                <option value="notebook">Notebook</option>
                <option value="dataset">Dataset</option>
                <option value="manuscript">Bản thảo</option>
                <option value="chart">Biểu đồ / Bảng</option>
              </select>
            </label>
            <label className="pm-field">
              <span>Phạm vi chia sẻ</span>
              <select value={shareScope} onChange={(e) => setShareScope(e.target.value as ResourceItem["share_scope"])}>
                <option value="project">Nội bộ đề tài</option>
                <option value="shared_with_supervisor">Chia sẻ GVHD</option>
                <option value="lead_only">Chỉ Chủ nhiệm</option>
              </select>
            </label>
          </div>
          <label className="pm-field">
            <span>Đường dẫn ngoài (Drive, GitHub)</span>
            <input placeholder="https://drive.google.com/..." value={resUrl} onChange={(e) => setResUrl(e.target.value)} />
          </label>
          <label className="pm-field">
            <span>Hoặc chọn file .ipynb để xem trước cells</span>
            <input type="file" accept=".ipynb,application/json" onChange={onNotebookFileChange} />
          </label>
          <button type="submit" disabled={createResourceMut.isPending} className="pm-btn-primary w-full">
            {createResourceMut.isPending ? "Đang tạo…" : "Lưu tài nguyên"}
          </button>
        </form>
      </SlideDrawer>

      {/* Create Issue Drawer */}
      <SlideDrawer
        open={drawer === "issue"}
        onClose={() => setDrawer(null)}
        eyebrow="Thảo luận"
        title="Mở vấn đề phản biện"
        description="Ghi nhận câu hỏi phương pháp hoặc điểm cần GVHD góp ý."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createIssueMut.mutate();
          }}
          className="space-y-4"
        >
          <label className="pm-field">
            <span>Mã vấn đề</span>
            <input required placeholder="ISS-04" value={issueCode} onChange={(e) => setIssueCode(e.target.value)} />
          </label>
          <label className="pm-field">
            <span>Tiêu đề</span>
            <input required placeholder="Kiểm định độ nhạy theo quý" value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} />
          </label>
          <label className="pm-field">
            <span>Câu hỏi nghiên cứu</span>
            <textarea rows={3} value={issueQuestion} onChange={(e) => setIssueQuestion(e.target.value)} />
          </label>
          <button type="submit" disabled={createIssueMut.isPending} className="pm-btn-primary w-full">
            {createIssueMut.isPending ? "Đang mở…" : "Tạo vấn đề"}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
}
