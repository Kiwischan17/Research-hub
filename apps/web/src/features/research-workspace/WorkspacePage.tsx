import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toSafeExternalUrl } from "../../shared/lib/safeUrl";
import {
  ApiError,
  ResearchIssueItem,
  ResourceItem,
  ReviewRequestItem,
  researchApi,
} from "../../shared/api/client";
import { buildEntityUrl } from "../../shared/lib/deepLinks";
import { SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { useToast } from "../../shared/ui/ToastProvider";

const SCOPE_LABELS: Record<ResourceItem["share_scope"], string> = {
  private: "Riêng tư",
  restricted: "Chia sẻ giới hạn",
  project: "Dùng chung đề tài",
  workspace: "Dùng chung nhóm",
  shared_with_supervisor: "Đã chia sẻ GVHD",
  lead_only: "Chỉ Trưởng đề tài",
};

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

function guidanceStatusLabel(status?: string | null): string {
  return (
    {
      waiting_supervisor: "Chờ hướng dẫn",
      changes_requested: "Cần chỉnh sửa",
      in_review: "Đang phản biện",
      pending: "Chờ phản biện",
      approved: "Đã phê duyệt",
      open: "Đang trao đổi",
      resolved: "Đã giải quyết",
    }[status ?? ""] ?? "Đang xử lý"
  );
}

export function WorkspacePage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const [projectId, setProjectId] = useState<string>("");
  const [room, setRoom] = useState<RoomView>("studio");
  const [resFilter, setResFilter] = useState<"all" | "shared" | "shared_with_me" | "mine">("all");
  const [resQuery, setResQuery] = useState("");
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
  const [guidanceOutcome, setGuidanceOutcome] = useState<"guided" | "needs_info" | "discuss">("guided");
  const [reviewNote, setReviewNote] = useState("");
  const [guidanceComment, setGuidanceComment] = useState("");
  const [newReviewOpen, setNewReviewOpen] = useState(false);
  const [newRevTitle, setNewRevTitle] = useState("");
  const [newRevKind, setNewRevKind] = useState<"review" | "guidance" | "quick_feedback">("review");
  const [newRevNote, setNewRevNote] = useState("");
  const [newRevResourceId, setNewRevResourceId] = useState<string>("");
  const [studioCollapsed, setStudioCollapsed] = useState(false);
  const [studioFocus, setStudioFocus] = useState<
    | { kind: "overview" }
    | { kind: "member"; userId: string }
    | { kind: "hotspot"; spot: "board" | "files" | "meetings" | "books" }
  >({ kind: "overview" });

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

  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => researchApi.getMe(),
    retry: false,
  });

  const milestones = useQuery({
    queryKey: ["milestones", projectId],
    queryFn: () => researchApi.listMilestones(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const events = useQuery({
    queryKey: ["events", projectId],
    queryFn: () => researchApi.listEvents(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const libraryQuery = useQuery({
    queryKey: ["library", "project", projectId],
    queryFn: () => researchApi.listLibrary(projectId),
    enabled: Boolean(projectId),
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
      toast.success("Đã cập nhật kết quả phản biện.");
      queryClient.invalidateQueries({ queryKey: ["reviews", projectId] });
      queryClient.invalidateQueries({ queryKey: ["supervisor-view", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createReviewMut = useMutation({
    mutationFn: () =>
      researchApi.createReview(projectId, {
        title: newRevTitle.trim(),
        request_kind: newRevKind,
        scope_note: newRevNote.trim() || undefined,
        resource_id: newRevResourceId || null,
      }),
    onSuccess: (created) => {
      setNewRevTitle("");
      setNewRevNote("");
      setNewRevResourceId("");
      setNewReviewOpen(false);
      setSelectedIssue(null);
      setSelectedReview(created);
      toast.success("Đã gửi yêu cầu phản biện / hướng dẫn.");
      queryClient.invalidateQueries({ queryKey: ["reviews", projectId] });
      queryClient.invalidateQueries({ queryKey: ["supervisor-view", projectId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const convertToTaskMut = useMutation({
    mutationFn: (payload: { title: string; description?: string; input_resource_ids?: string[] }) =>
      researchApi.createTask(projectId, {
        title: payload.title,
        description: payload.description,
        priority: "high",
        input_resource_ids: payload.input_resource_ids,
      }),
    onSuccess: (created) => {
      toast.success(`Đã chuyển thành nhiệm vụ "${created.title}".`);
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
      navigate(buildEntityUrl({ entityType: "task", entityId: created.id, projectId }));
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateResourceShareMut = useMutation({
    mutationFn: ({ resourceId, share_scope, shared_with }: { resourceId: string; share_scope: ResourceItem["share_scope"]; shared_with?: string[] }) =>
      researchApi.updateResource(projectId, resourceId, { share_scope, shared_with }),
    onSuccess: (updated) => {
      setSelectedResource(updated);
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
      toast.success("Đã cập nhật quyền truy cập tài nguyên.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteResourceMut = useMutation({
    mutationFn: ({ resourceId, force = false }: { resourceId: string; force?: boolean }) =>
      researchApi.deleteResource(resourceId, force),
    onSuccess: (_data, vars) => {
      if (selectedResource?.id === vars.resourceId) setSelectedResource(null);
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      toast.success("Đã xóa tài nguyên.");
    },
    onError: (err: Error, vars) => {
      if (err instanceof ApiError && err.status === 409 && !vars.force) {
        if (window.confirm(err.message)) {
          deleteResourceMut.mutate({ resourceId: vars.resourceId, force: true });
        }
        return;
      }
      toast.error(err.message);
    },
  });

  const updateIssueMut = useMutation({
    mutationFn: ({ issueId, status }: { issueId: string; status: ResearchIssueItem["status"] }) =>
      researchApi.updateIssue(projectId, issueId, { status }),
    onSuccess: (updated) => {
      setSelectedIssue(updated);
      queryClient.invalidateQueries({ queryKey: ["issues", projectId] });
      toast.success("Đã cập nhật trạng thái vấn đề.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteIssueMut = useMutation({
    mutationFn: (issueId: string) => researchApi.deleteIssue(projectId, issueId),
    onSuccess: () => {
      setSelectedIssue(null);
      queryClient.invalidateQueries({ queryKey: ["issues", projectId] });
      toast.success("Đã xóa vấn đề.");
    },
    onError: (err: Error) => toast.error(err.message),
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
      toast.success("Đã gửi ý kiến hướng dẫn chuyên môn.");
      queryClient.invalidateQueries({ queryKey: ["comments", projectId, "issue", selectedIssue?.id] });
    },
    onError: (err: Error) => toast.error(err.message),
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
    if (room === "guidance" && !selectedReview && !selectedIssue) {
      if (reviewList.length > 0) setSelectedReview(reviewList[0]);
      else if (issueList.length > 0) setSelectedIssue(issueList[0]);
    }
  }, [room, selectedReview, selectedIssue, reviewList, issueList]);

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const reqIssue = sp.get("issue");
    const reqReview = sp.get("review");
    const reqResource = sp.get("resource");
    if (reqIssue && issues.isSuccess) {
      const found = issueList.find((i) => i.id === reqIssue);
      if (found) {
        setSelectedReview(null);
        setSelectedIssue(found);
      } else {
        toast.warning("Không tìm thấy vấn đề được yêu cầu hoặc bạn không có quyền truy cập.");
      }
    }
    if (reqReview && reviews.isSuccess) {
      const found = reviewList.find((r) => r.id === reqReview);
      if (found) {
        setSelectedIssue(null);
        setSelectedReview(found);
      } else {
        toast.warning("Không tìm thấy yêu cầu phản biện hoặc bạn không có quyền truy cập.");
      }
    }
    if (reqResource && resources.isSuccess) {
      const found = authorizedResources.find((r) => r.id === reqResource);
      if (found) {
        setSelectedResource(found);
        setPanelOpen(true);
        setInspTab("inspector");
      } else {
        toast.warning("Không tìm thấy tài nguyên hoặc tài nguyên không thuộc phạm vi quyền của bạn.");
      }
    }
  }, [location.search, issues.isSuccess, reviews.isSuccess, resources.isSuccess, issueList, reviewList, authorizedResources]);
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
        {room !== "overview" && room !== "studio" && (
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

        {(room === "overview" || room === "studio") && (
          <div className="m02-living-grid" data-collapsed={studioCollapsed}>
            {!studioCollapsed && (
              <div className="m02-living-canvas">
                <div className="m02-office-stage">
                  <img
                    src="/studio/research-studio-25d.jpg"
                    alt="Không gian văn phòng nghiên cứu 2.5D Research Studio"
                    loading="lazy"
                    className="m02-office-bg"
                  />

                  {/* Interactive Office Hotspots with Real Attention Badges */}
                  <button
                    type="button"
                    className="m02-office-hotspot"
                    data-active={studioFocus.kind === "hotspot" && studioFocus.spot === "books"}
                    style={{ left: "44.5%", top: "27.5%" }}
                    onClick={() => setStudioFocus({ kind: "hotspot", spot: "books" })}
                    title="Xem tài liệu nghiên cứu của đề tài"
                  >
                    <span className="m02-hotspot-dot" style={{ background: "#2A28AD" }} />
                    <span>Tủ sách</span>
                  </button>

                  <button
                    type="button"
                    className="m02-office-hotspot"
                    data-active={studioFocus.kind === "hotspot" && studioFocus.spot === "board"}
                    style={{ left: "57.5%", top: "30.0%" }}
                    onClick={() => setStudioFocus({ kind: "hotspot", spot: "board" })}
                    title="Xem vấn đề cần hướng dẫn và yêu cầu phản biện"
                  >
                    <span className="m02-hotspot-dot" style={{ background: "#E23D8B" }} />
                    <span>Bảng nghiên cứu</span>
                    {pendingFeedbackCount > 0 && (
                      <span className="m02-hotspot-alert" aria-label={`${pendingFeedbackCount} mục cần chú ý`}>
                        {pendingFeedbackCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    className="m02-office-hotspot"
                    data-active={studioFocus.kind === "hotspot" && studioFocus.spot === "meetings"}
                    style={{ left: "61.0%", top: "48.0%" }}
                    onClick={() => setStudioFocus({ kind: "hotspot", spot: "meetings" })}
                    title="Xem lịch họp và điều phối"
                  >
                    <span className="m02-hotspot-dot" style={{ background: "#5DEA90" }} />
                    <span>Bàn họp</span>
                  </button>

                  <button
                    type="button"
                    className="m02-office-hotspot"
                    data-active={studioFocus.kind === "hotspot" && studioFocus.spot === "files"}
                    style={{ left: "68.5%", top: "66.5%" }}
                    onClick={() => setStudioFocus({ kind: "hotspot", spot: "files" })}
                    title="Xem tài nguyên đề tài"
                  >
                    <span className="m02-hotspot-dot" style={{ background: "#45214D" }} />
                    <span>Tủ tài liệu</span>
                  </button>

                  {/* Floating Circular Member Avatars at Workstations */}
                  {memberList.map((m, idx) => {
                    const spot = DESK_SPOTS[idx % DESK_SPOTS.length];
                    const isSelected = studioFocus.kind === "member" && studioFocus.userId === m.user_id;
                    const shortName = m.full_name.split(" ").slice(-1)[0] || m.full_name;
                    return (
                      <button
                        key={m.user_id}
                        type="button"
                        className="m02-office-avatar"
                        style={{ left: spot.x, top: spot.y }}
                        data-selected={isSelected}
                        aria-pressed={isSelected}
                        aria-label={`${m.full_name} · ${roleLabel(m.role)}`}
                        onClick={() => setStudioFocus({ kind: "member", userId: m.user_id })}
                      >
                        <span className="m02-office-avatar-ring">
                          <UserAvatar
                            name={m.full_name}
                            avatarUrl={m.avatar_url}
                            seed={m.user_id || m.email || m.full_name}
                            size={36}
                            decorative
                          />
                        </span>
                        <span className="m02-office-avatar-name">{shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Right Contextual Business Panel (40-45%, expands to 100% when Studio collapsed) */}
            <div className="m02-living-panel" aria-label="Nội dung nghiệp vụ theo ngữ cảnh">
              <div className="m02-living-topbar">
                <div className="flex items-center gap-2 min-w-0">
                  {studioFocus.kind !== "overview" ? (
                    <button
                      type="button"
                      className="m02-sup-link !px-0"
                      onClick={() => setStudioFocus({ kind: "overview" })}
                    >
                      ← Tổng quan
                    </button>
                  ) : (
                    <span className="text-xs text-[var(--text-secondary)] truncate">
                      {activeWorkspace?.name || "Nhóm nghiên cứu"} / Đề tài
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canAuthorInProject && (
                    <button
                      type="button"
                      className="ros-btn-ghost !min-h-[28px] !py-0.5 !px-2.5 !text-[11.5px]"
                      onClick={() => setDrawer("issue")}
                    >
                      + Nêu vấn đề
                    </button>
                  )}
                  <button
                    type="button"
                    className="ros-btn-ghost !min-h-[28px] !py-0.5 !px-2.5 !text-[11.5px]"
                    onClick={() => setStudioCollapsed((v) => !v)}
                  >
                    {studioCollapsed ? "Mở Studio" : "Thu gọn Studio"}
                  </button>
                </div>
              </div>

              <div className="m02-living-scroll">
                {/* 1. OVERVIEW MODE: Adapts to GVHD, Leader, or Member */}
                {studioFocus.kind === "overview" && (
                  <div className="m02-sup-overview !max-w-none">
                    <header className="m02-sup-header">
                      <h1 className="m02-sup-title">{activeProject?.title ?? "Đề tài nghiên cứu"}</h1>
                      <p className="m02-sup-role">
                        {isSupervisorInProject
                          ? "Giảng viên hướng dẫn"
                          : activeProject?.my_role === "lead"
                            ? "Trưởng đề tài"
                            : "Thành viên nghiên cứu"}
                      </p>
                    </header>

                    {isSupervisorInProject ? (
                      <>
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
                              {authorizedResources.slice(0, 4).map((res) => (
                                <button
                                  key={res.id}
                                  type="button"
                                  className="m02-sup-row"
                                  onClick={() => {
                                    setSelectedResource(res);
                                    setStudioFocus({ kind: "hotspot", spot: "files" });
                                  }}
                                >
                                  <span className="m02-sup-row-icon" data-tone="sage">
                                    <MaterialIcon name="folder" size={16} />
                                  </span>
                                  <span className="m02-sup-row-body">
                                    <strong>{res.title}</strong>
                                    <small>{res.resource_type} · {SCOPE_LABELS[res.share_scope]}</small>
                                  </span>
                                  <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </section>
                      </>
                    ) : (
                      <>
                        {(() => {
                          const allOpen = (tasksQuery.data ?? []).filter(
                            (t) => t.status !== "done" && t.status !== "cancelled"
                          );
                          const myTasks = allOpen.filter((t) => !me.data?.id || t.assignee_id === me.data.id);
                          const coordTasks = allOpen.filter(
                            (t) => !t.assignee_id || t.status === "blocked" || t.status === "in_review"
                          );
                          return (
                            <>
                              <section className="m02-sup-section" aria-label="Công việc của tôi">
                                <div className="m02-sup-section-head">
                                  <h2>Công việc của tôi</h2>
                                  <button
                                    type="button"
                                    className="m02-sup-link"
                                    onClick={() => navigate(projectId ? `/tasks?project=${projectId}` : "/tasks")}
                                  >
                                    Mở bảng công việc
                                  </button>
                                </div>
                                {myTasks.length === 0 ? (
                                  <p className="m02-sup-empty">Bạn chưa có công việc đang mở trong đề tài này.</p>
                                ) : (
                                  <div className="m02-sup-list">
                                    {myTasks.slice(0, 4).map((t) => (
                                      <button
                                        key={t.id}
                                        type="button"
                                        className="m02-sup-row"
                                        onClick={() =>
                                          navigate(buildEntityUrl({ entityType: "task", entityId: t.id, projectId }))
                                        }
                                      >
                                        <span className="m02-sup-row-icon" data-tone="lavender">
                                          <MaterialIcon name="tasks" size={16} />
                                        </span>
                                        <span className="m02-sup-row-body">
                                          <strong>{t.title}</strong>
                                          <small>Hạn {formatShortDate(t.due_at)}</small>
                                        </span>
                                        <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </section>

                              {activeProject?.my_role === "lead" && (
                                <section className="m02-sup-section" aria-label="Cần điều phối">
                                  <div className="m02-sup-section-head">
                                    <h2>Cần điều phối</h2>
                                  </div>
                                  {coordTasks.length === 0 ? (
                                    <p className="m02-sup-empty">Không có công việc tắc nghẽn hay chờ duyệt.</p>
                                  ) : (
                                    <div className="m02-sup-list">
                                      {coordTasks.slice(0, 3).map((t) => (
                                        <button
                                          key={t.id}
                                          type="button"
                                          className="m02-sup-row"
                                          onClick={() =>
                                            navigate(buildEntityUrl({ entityType: "task", entityId: t.id, projectId }))
                                          }
                                        >
                                          <span className="m02-sup-row-icon" data-tone="butter">
                                            <MaterialIcon name="info" size={16} />
                                          </span>
                                          <span className="m02-sup-row-body">
                                            <strong>{t.title}</strong>
                                            <small>{t.assignee_id ? "Chờ xử lý / duyệt" : "Chưa phân công"}</small>
                                          </span>
                                          <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </section>
                              )}

                              <section className="m02-sup-section" aria-label="Trao đổi & Vấn đề">
                                <div className="m02-sup-section-head">
                                  <h2>Trao đổi &amp; Vấn đề</h2>
                                  <button
                                    type="button"
                                    className="m02-sup-link"
                                    onClick={() => setStudioFocus({ kind: "hotspot", spot: "board" })}
                                  >
                                    Xem tất cả
                                  </button>
                                </div>
                                {issueList.length === 0 ? (
                                  <p className="m02-sup-empty">Chưa có vấn đề nào cần trao đổi.</p>
                                ) : (
                                  <div className="m02-sup-list">
                                    {issueList.slice(0, 3).map((iss) => (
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
                                        <span className="m02-sup-row-icon" data-tone="sage">
                                          <MaterialIcon name="info" size={16} />
                                        </span>
                                        <span className="m02-sup-row-body">
                                          <strong>{iss.code} · {iss.title}</strong>
                                          <small>{iss.research_question || "Thảo luận phương pháp"}</small>
                                        </span>
                                        <span className="m02-sup-row-trail" aria-hidden="true">›</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </section>
                            </>
                          );
                        })()}
                      </>
                    )}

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
                        <h2>{isSupervisorInProject ? "Lịch hướng dẫn" : "Lịch họp sắp tới"}</h2>
                        <button
                          type="button"
                          className="m02-sup-link"
                          onClick={() => navigate(projectId ? `/calendar?project=${projectId}` : "/calendar")}
                        >
                          Mở lịch
                        </button>
                      </div>
                      {upcomingMeetings.length === 0 ? (
                        <p className="m02-sup-empty">Chưa có lịch họp sắp tới.</p>
                      ) : (
                        <div className="m02-sup-list">
                          {upcomingMeetings.map((ev) => (
                            <button
                              key={ev.id}
                              type="button"
                              className="m02-sup-row"
                              onClick={() =>
                                navigate(buildEntityUrl({ entityType: "event", entityId: ev.id, projectId }))
                              }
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
                )}

                {/* 2. MEMBER SELECTED IN STUDIO */}
                {studioFocus.kind === "member" && (() => {
                  const m = memberList.find((x) => x.user_id === studioFocus.userId);
                  if (!m) return <p className="m02-sup-empty">Không tìm thấy thông tin thành viên.</p>;
                  const memberTasks = (tasksQuery.data ?? []).filter(
                    (t) => t.assignee_id === m.user_id && t.status !== "done" && t.status !== "cancelled"
                  );
                  return (
                    <div className="m02-sup-overview !max-w-none">
                      <div className="flex items-center gap-3 pb-4 border-b border-[var(--border-subtle)]">
                        <UserAvatar
                          name={m.full_name}
                          avatarUrl={m.avatar_url}
                          seed={m.user_id || m.email || m.full_name}
                          size={44}
                        />
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold m-0 text-[var(--text-primary)] truncate">{m.full_name}</h2>
                          <p className="text-xs text-[var(--text-secondary)] m-0">{roleLabel(m.role)} · {m.email}</p>
                        </div>
                      </div>

                      <section className="m02-sup-section">
                        <div className="m02-sup-section-head">
                          <h2>Công việc đang thực hiện</h2>
                        </div>
                        {memberTasks.length === 0 ? (
                          <p className="m02-sup-empty">Chưa có công việc đang mở.</p>
                        ) : (
                          <div className="m02-sup-list">
                            {memberTasks.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                className="m02-sup-row"
                                onClick={() => navigate(buildEntityUrl({ entityType: "task", entityId: t.id, projectId }))}
                              >
                                <span className="m02-sup-row-body">
                                  <strong>{t.title}</strong>
                                  <small>Hạn {formatShortDate(t.due_at)}</small>
                                </span>
                                <span className="m02-sup-row-date">{t.status}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </section>

                      <section className="m02-sup-section">
                        <div className="m02-sup-section-head">
                          <h2>Tài nguyên đề tài</h2>
                        </div>
                        <div className="m02-sup-list">
                          {authorizedResources.slice(0, 5).map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              className="m02-sup-row"
                              onClick={() => {
                                setSelectedResource(r);
                                setStudioFocus({ kind: "hotspot", spot: "files" });
                              }}
                            >
                              <span className="m02-sup-row-body">
                                <strong>{r.title}</strong>
                                <small>{r.resource_type} · {SCOPE_LABELS[r.share_scope]}</small>
                              </span>
                              <span className="m02-sup-row-trail">›</span>
                            </button>
                          ))}
                        </div>
                      </section>
                    </div>
                  );
                })()}

                {/* 3. HOTSPOT SELECTED IN STUDIO */}
                {studioFocus.kind === "hotspot" && studioFocus.spot === "board" && (
                  <div className="m02-sup-overview !max-w-none">
                    <header className="m02-sup-header">
                      <h2 className="m02-sup-title !text-lg">Bảng nghiên cứu — Hướng dẫn &amp; Phản biện</h2>
                      <p className="m02-sup-role">Chọn một mục để xem chi tiết và trao đổi trực tiếp.</p>
                    </header>
                    <div className="m02-sup-list">
                      {reviewList.map((rev) => (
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
                          <span className="m02-sup-row-body">
                            <strong>{rev.title}</strong>
                            <small>Yêu cầu phản biện · {formatShortDate(rev.created_at)}</small>
                          </span>
                          <StatusPill value={rev.status} />
                        </button>
                      ))}
                      {issueList.map((iss) => (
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
                          <span className="m02-sup-row-body">
                            <strong>{iss.code} · {iss.title}</strong>
                            <small>{iss.research_question || "Thảo luận phương pháp"}</small>
                          </span>
                          <StatusPill value={iss.status} />
                        </button>
                      ))}
                      {reviewList.length === 0 && issueList.length === 0 && (
                        <p className="m02-sup-empty">Chưa có yêu cầu phản biện hay vấn đề nào.</p>
                      )}
                    </div>
                  </div>
                )}

                {studioFocus.kind === "hotspot" && studioFocus.spot === "files" && (
                  <div className="m02-sup-overview !max-w-none">
                    <header className="m02-sup-header flex items-center justify-between gap-2">
                      <div>
                        <h2 className="m02-sup-title !text-lg">Tủ tài liệu</h2>
                        <p className="m02-sup-role">Tài nguyên &amp; phiên bản trong phạm vi quyền của bạn.</p>
                      </div>
                      {canAuthorInProject && (
                        <button type="button" className="ros-btn-ghost !text-xs" onClick={() => setDrawer("resource")}>
                          + Thêm tài nguyên
                        </button>
                      )}
                    </header>
                    <div className="m02-sup-list">
                      {authorizedResources.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className="m02-sup-row"
                          onClick={() => {
                            setSelectedResource(r);
                            setPanelOpen(true);
                            setInspTab("inspector");
                          }}
                        >
                          <span className="m02-sup-row-body">
                            <strong>{r.title}</strong>
                            <small>{r.resource_type} · {SCOPE_LABELS[r.share_scope]}</small>
                          </span>
                          <span className="m02-sup-row-trail">›</span>
                        </button>
                      ))}
                      {authorizedResources.length === 0 && (
                        <p className="m02-sup-empty">Chưa có tài nguyên nào.</p>
                      )}
                    </div>
                  </div>
                )}

                {studioFocus.kind === "hotspot" && studioFocus.spot === "meetings" && (
                  <div className="m02-sup-overview !max-w-none">
                    <header className="m02-sup-header flex items-center justify-between gap-2">
                      <div>
                        <h2 className="m02-sup-title !text-lg">Bàn họp — Lịch họp đề tài</h2>
                        <p className="m02-sup-role">Bấm vào cuộc họp để mở chi tiết &amp; biên bản.</p>
                      </div>
                      <button
                        type="button"
                        className="m02-sup-link"
                        onClick={() => navigate(projectId ? `/calendar?project=${projectId}` : "/calendar")}
                      >
                        Mở Lịch
                      </button>
                    </header>
                    <div className="m02-sup-list">
                      {upcomingMeetings.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          className="m02-sup-row"
                          onClick={() => navigate(buildEntityUrl({ entityType: "event", entityId: ev.id, projectId }))}
                        >
                          <span className="m02-sup-row-body">
                            <strong>{ev.title}</strong>
                            <small>{ev.location || "Trực tuyến"}</small>
                          </span>
                          <span className="m02-sup-row-date">
                            {formatShortTime(ev.start_at)} · {formatShortDate(ev.start_at)}
                          </span>
                        </button>
                      ))}
                      {upcomingMeetings.length === 0 && (
                        <p className="m02-sup-empty">Chưa có lịch họp nào được lên lịch.</p>
                      )}
                    </div>
                  </div>
                )}

                {studioFocus.kind === "hotspot" && studioFocus.spot === "books" && (
                  <div className="m02-sup-overview !max-w-none">
                    <header className="m02-sup-header flex items-center justify-between gap-2">
                      <div>
                        <h2 className="m02-sup-title !text-lg">Tủ sách — Thư viện đề tài</h2>
                        <p className="m02-sup-role">Bấm vào bài báo để mở hồ sơ &amp; không gian đọc.</p>
                      </div>
                      <button
                        type="button"
                        className="m02-sup-link"
                        onClick={() => navigate(projectId ? `/library?project=${projectId}` : "/library")}
                      >
                        Mở toàn bộ thư viện
                      </button>
                    </header>
                    <div className="m02-sup-list">
                      {(libraryQuery.data ?? []).slice(0, 6).map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="m02-sup-row"
                          onClick={() =>
                            navigate(buildEntityUrl({ entityType: "library_entry", entityId: entry.id, projectId }))
                          }
                        >
                          <span className="m02-sup-row-body">
                            <strong>{entry.title}</strong>
                            <small>{entry.venue || "Ấn phẩm"} · {entry.published_year ?? "n.d."}</small>
                          </span>
                          <span className="m02-sup-row-trail">›</span>
                        </button>
                      ))}
                      {(libraryQuery.data ?? []).length === 0 && (
                        <p className="m02-sup-empty">Chưa có tài liệu nào trong thư viện đề tài.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {room === "files" && (
          <div className="m02-stage-scroll space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="m02-view-switch" role="group" aria-label="Bộ lọc tài nguyên">
                {(
                  [
                    { id: "all", label: "Tất cả tài nguyên" },
                    { id: "shared", label: "Dùng chung" },
                    { id: "shared_with_me", label: "Chia sẻ với tôi" },
                    { id: "mine", label: "Tài nguyên của tôi" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={resFilter === f.id}
                    data-active={resFilter === f.id}
                    onClick={() => setResFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={resQuery}
                onChange={(e) => setResQuery(e.target.value)}
                placeholder="Tìm tài nguyên..."
                className="ros-input !w-56 !min-h-[32px] !py-1 !text-xs"
              />
            </div>

            {(() => {
              const qLower = resQuery.trim().toLowerCase();
              const visibleRes = authorizedResources.filter((r) => {
                if (qLower && !r.title.toLowerCase().includes(qLower)) return false;
                if (resFilter === "shared") return ["project", "workspace", "shared_with_supervisor"].includes(r.share_scope);
                if (resFilter === "shared_with_me") return Boolean(r.is_shared_with_me);
                if (resFilter === "mine") return (r.created_by ?? "") === (me.data?.id ?? "");
                return true;
              });
              return (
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
                    {visibleRes.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="pm-empty-cell">
                          Chưa có tài nguyên nào phù hợp với bộ lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      visibleRes.map((r) => (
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
                              {SCOPE_LABELS[r.share_scope] ?? r.share_scope}
                            </span>
                          </td>
                          <td className="text-right" onClick={(e) => e.stopPropagation()}>
                            {r.share_scope !== "project" && activeProject?.my_role === "lead" && (
                              <button
                                type="button"
                                className="text-[11.5px] font-medium text-[var(--action-primary)] bg-transparent border-0 cursor-pointer mr-2 hover:underline"
                                onClick={async () => {
                                  try {
                                    await researchApi.promoteResourceToShared(r.id);
                                    queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
                                    toast.success("Đã lưu bản chính thức vào Tài nguyên chung.");
                                  } catch (err) {
                                    toast.error((err as Error).message);
                                  }
                                }}
                              >
                                Lưu vào tài nguyên chung
                              </button>
                            )}
                            <span className="text-[var(--text-secondary)]" aria-hidden="true">›</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              );
            })()}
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
              <aside className="m02-guidance-list" aria-label="Danh sách cần phản hồi">
                <div className="m02-guidance-list-head flex items-center justify-between gap-2">
                  <strong>Cần phản hồi</strong>
                  {canAuthorInProject && (
                    <button
                      type="button"
                      className="text-[11.5px] font-medium text-[var(--action-primary)] bg-transparent border-0 cursor-pointer p-0 hover:underline"
                      onClick={() => setNewReviewOpen((v) => !v)}
                    >
                      {newReviewOpen ? "Đóng" : "+ Tạo yêu cầu"}
                    </button>
                  )}
                </div>

                {newReviewOpen && (
                  <form
                    className="p-2.5 mb-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2 text-xs"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newRevTitle.trim()) createReviewMut.mutate();
                    }}
                  >
                    <input
                      type="text"
                      required
                      value={newRevTitle}
                      onChange={(e) => setNewRevTitle(e.target.value)}
                      placeholder="Tiêu đề yêu cầu phản biện / hỏi GVHD..."
                      className="ros-input !text-xs !py-1.5"
                    />
                    <select
                      aria-label="Loại yêu cầu"
                      value={newRevKind}
                      onChange={(e) => setNewRevKind(e.target.value as typeof newRevKind)}
                      className="ros-input !text-xs !py-1"
                    >
                      <option value="review">Yêu cầu phản biện chính thức</option>
                      <option value="guidance">Xin ý kiến GVHD</option>
                      <option value="quick_feedback">Phản hồi nhanh</option>
                    </select>
                    <textarea
                      rows={2}
                      value={newRevNote}
                      onChange={(e) => setNewRevNote(e.target.value)}
                      placeholder="Câu hỏi cụ thể hoặc nội dung cần xem xét (không bắt buộc đính kèm tệp)..."
                      className="ros-input !text-xs resize-y"
                    />
                    <select
                      aria-label="Liên kết tài nguyên (tùy chọn)"
                      value={newRevResourceId}
                      onChange={(e) => setNewRevResourceId(e.target.value)}
                      className="ros-input !text-xs !py-1"
                    >
                      <option value="">Không đính kèm tài nguyên</option>
                      {authorizedResources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                    <div className="flex justify-end gap-1.5">
                      <button type="button" className="ros-btn-ghost !min-h-[28px] !py-1 !px-2.5 !text-[11px]" onClick={() => setNewReviewOpen(false)}>
                        Hủy
                      </button>
                      <button type="submit" disabled={createReviewMut.isPending} className="ros-btn-primary !min-h-[28px] !py-1 !px-2.5 !text-[11px]">
                        {createReviewMut.isPending ? "Đang gửi..." : "Gửi yêu cầu"}
                      </button>
                    </div>
                  </form>
                )}

                {reviewList.length === 0 && issueList.length === 0 ? (
                  <p className="m02-sup-empty px-2">Chưa có yêu cầu phản biện hay xin hướng dẫn nào.</p>
                ) : (
                  <div className="space-y-1">
                    {reviewList.map((rev) => (
                      <button
                        key={rev.id}
                        type="button"
                        className="m02-guidance-item"
                        data-active={selectedReview?.id === rev.id}
                        onClick={() => {
                          setSelectedIssue(null);
                          setSelectedReview(rev);
                        }}
                      >
                        <span className="m02-guidance-kicker">Yêu cầu phản biện</span>
                        <strong className="m02-guidance-title">{rev.title}</strong>
                        <span className="m02-guidance-sub">{formatShortDate(rev.created_at)}</span>
                        <span className="m02-guidance-status" data-status={rev.status}>
                          {guidanceStatusLabel(rev.status)}
                        </span>
                      </button>
                    ))}
                    {issueList.map((iss) => (
                      <button
                        key={iss.id}
                        type="button"
                        className="m02-guidance-item"
                        data-active={selectedIssue?.id === iss.id}
                        onClick={() => {
                          setSelectedReview(null);
                          setSelectedIssue(iss);
                        }}
                      >
                        <span className="m02-guidance-kicker">Xin hướng dẫn</span>
                        <strong className="m02-guidance-title">{iss.title}</strong>
                        <span className="m02-guidance-sub">{iss.research_question ? "Có câu hỏi chuyên môn" : "Thảo luận phương pháp"}</span>
                        <span className="m02-guidance-status" data-status={iss.status}>
                          {guidanceStatusLabel(iss.status)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </aside>

              <div className="m02-guidance-detail">
                {selectedReview ? (
                  <article className="m02-editorial-article">
                    <header className="m02-editorial-head">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--text-secondary)]">Phản biện kết quả nghiên cứu</span>
                        <span className="m02-guidance-status" data-status={selectedReview.status}>
                          {guidanceStatusLabel(selectedReview.status)}
                        </span>
                      </div>
                      <h2 className="m02-editorial-title">{selectedReview.title}</h2>
                      <div className="flex items-center gap-2.5 pt-1">
                        <UserAvatar name={activeProject?.title || "Nhóm nghiên cứu"} seed={selectedReview.id} size={26} />
                        <span className="text-xs text-[var(--text-secondary)]">
                          {activeProject?.title} · {formatShortDate(selectedReview.created_at)}
                        </span>
                      </div>
                    </header>

                    <section className="m02-editorial-section">
                      <h3>Nội dung phản biện</h3>
                      {selectedReview.scope_note && (
                        <p className="text-[13px] text-[var(--text-primary)] m-0 mb-2.5 leading-relaxed">
                          {selectedReview.scope_note}
                        </p>
                      )}
                      {(() => {
                        const linkedRes = selectedReview.resource_id
                          ? authorizedResources.filter((r) => r.id === selectedReview.resource_id)
                          : authorizedResources.slice(0, 2);
                        return linkedRes.length === 0 ? (
                          <p className="m02-sup-empty">Không có tài liệu đính kèm (trao đổi trực tiếp theo ngữ cảnh).</p>
                        ) : (
                          <div className="space-y-2">
                            {linkedRes.map((res) => (
                              <button
                                key={res.id}
                                type="button"
                                className="m02-editorial-resource"
                                onClick={() => {
                                  setSelectedResource(res);
                                  setPanelOpen(true);
                                  setInspTab("inspector");
                                }}
                              >
                                <MaterialIcon name="workspace" size={16} />
                                <span className="flex-1 min-w-0 text-left">
                                  <strong className="block text-[13px] font-medium truncate">{res.title}</strong>
                                  <small className="block text-[11.5px] text-[var(--text-secondary)]">
                                    {res.resource_type} · {SCOPE_LABELS[res.share_scope]}
                                  </small>
                                </span>
                                <MaterialIcon name="diagonal" size={14} />
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </section>

                    <section className="m02-editorial-section">
                      <h3>Trao đổi trước đó</h3>
                      {!selectedReview.conclusion && (decisions.data ?? []).length === 0 ? (
                        <p className="m02-sup-empty">Chưa có nhận xét nào trước đó.</p>
                      ) : (
                        <div className="space-y-3">
                          {selectedReview.conclusion && (
                            <div className="m02-editorial-comment">
                              <UserAvatar name="Giảng viên hướng dẫn" seed="supervisor-note" size={26} />
                              <div className="min-w-0 space-y-0.5">
                                <strong className="block text-[12.5px]">Giảng viên hướng dẫn</strong>
                                <p className="text-[13px] text-[var(--text-primary)] m-0 leading-relaxed">
                                  {selectedReview.conclusion}
                                </p>
                              </div>
                            </div>
                          )}
                          {(decisions.data ?? []).slice(0, 3).map((d) => (
                            <div key={d.id} className="m02-editorial-comment">
                              <UserAvatar name="Quyết định nghiên cứu" seed={d.id} size={26} />
                              <div className="min-w-0 space-y-0.5">
                                <strong className="block text-[12.5px]">{d.title}</strong>
                                <p className="text-[13px] text-[var(--text-secondary)] m-0">{d.decision}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {canAuthorInProject && (
                      <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          className="ros-btn-ghost !min-h-[30px] !py-1 !px-3 !text-xs"
                          disabled={convertToTaskMut.isPending}
                          onClick={() =>
                            convertToTaskMut.mutate({
                              title: `Xử lý phản hồi: ${selectedReview.title}`,
                              description: selectedReview.conclusion || selectedReview.scope_note || undefined,
                              input_resource_ids: selectedReview.resource_id ? [selectedReview.resource_id] : undefined,
                            })
                          }
                        >
                          Chuyển góp ý thành nhiệm vụ →
                        </button>
                      </div>
                    )}

                    {isSupervisorInProject && (
                      <section className="m02-editorial-section !border-b-0">
                        <h3>Phản hồi của bạn</h3>
                        <div className="m02-editorial-composer">
                          <textarea
                            rows={3}
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                            placeholder="Nhập nhận xét chuyên môn..."
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-2.5">
                          <button
                            type="button"
                            className="ros-btn-ghost !min-h-[32px] !py-1 !px-3 !text-xs"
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
                          <button
                            type="button"
                            className="ros-btn-primary !min-h-[32px] !py-1 !px-3.5 !text-xs"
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
                        </div>
                      </section>
                    )}
                  </article>
                ) : selectedIssue ? (
                  <article className="m02-editorial-article">
                    <header className="m02-editorial-head">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--text-secondary)]">Xin hướng dẫn chuyên môn</span>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Trạng thái vấn đề"
                            value={selectedIssue.status}
                            onChange={(e) =>
                              updateIssueMut.mutate({
                                issueId: selectedIssue.id,
                                status: e.target.value as ResearchIssueItem["status"],
                              })
                            }
                            className="ros-input !py-0.5 !px-2 !text-[11px] !w-auto"
                          >
                            <option value="open">Đang mở</option>
                            <option value="in_discussion">Đang thảo luận</option>
                            <option value="resolved">Đã giải quyết</option>
                            <option value="closed">Đã đóng</option>
                          </select>
                          <button
                            type="button"
                            disabled={deleteIssueMut.isPending}
                            onClick={() => {
                              if (!window.confirm(`Xóa vấn đề "${selectedIssue.title}"?`)) return;
                              deleteIssueMut.mutate(selectedIssue.id);
                            }}
                            className="ros-btn-ghost !py-0.5 !px-2 !text-[11px] text-[var(--status-danger)]"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                      <h2 className="m02-editorial-title">{selectedIssue.title}</h2>
                      <div className="flex items-center gap-2.5 pt-1">
                        <UserAvatar name={activeProject?.title || "Nhóm nghiên cứu"} seed={selectedIssue.id} size={26} />
                        <span className="text-xs text-[var(--text-secondary)]">{activeProject?.title}</span>
                      </div>
                    </header>

                    <section className="m02-editorial-section space-y-3">
                      <h3>Vấn đề &amp; Phương án đang cân nhắc</h3>
                      <p className="text-[13px] text-[var(--text-primary)] m-0 leading-relaxed">
                        {selectedIssue.context || "Nhóm chưa bổ sung mô tả bối cảnh chi tiết."}
                      </p>
                      {selectedIssue.options_considered.length > 0 && (
                        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] divide-y divide-[var(--border-subtle)]">
                          {selectedIssue.options_considered.map((opt, idx) => (
                            <div key={idx} className="px-3.5 py-2 text-[12.5px]">
                              <strong>{String(idx + 1).padStart(2, "0")} — {opt}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                      {selectedIssue.research_question && (
                        <div className="text-[13px]">
                          <span className="text-xs font-semibold text-[var(--text-secondary)] block mb-0.5">
                            Câu hỏi dành cho GVHD
                          </span>
                          <p className="m-0 text-[var(--text-primary)]">{selectedIssue.research_question}</p>
                        </div>
                      )}
                      {authorizedResources.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <span className="text-xs font-semibold text-[var(--text-secondary)] block">Tài liệu liên quan</span>
                          {authorizedResources.slice(0, 2).map((res) => (
                            <button
                              key={res.id}
                              type="button"
                              className="m02-editorial-resource"
                              onClick={() => {
                                setSelectedResource(res);
                                setPanelOpen(true);
                                setInspTab("inspector");
                              }}
                            >
                              <MaterialIcon name="workspace" size={16} />
                              <span className="flex-1 min-w-0 text-left">
                                <strong className="block text-[13px] font-medium truncate">{res.title}</strong>
                                <small className="block text-[11.5px] text-[var(--text-secondary)]">{res.resource_type}</small>
                              </span>
                              <MaterialIcon name="diagonal" size={14} />
                            </button>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="m02-editorial-section">
                      <h3>Trao đổi trước đó</h3>
                      {(issueComments.data ?? []).length === 0 ? (
                        <p className="m02-sup-empty">Chưa có trao đổi nào trong luồng này.</p>
                      ) : (
                        <div className="space-y-3">
                          {(issueComments.data ?? []).map((c) => (
                            <div key={c.id} className="m02-editorial-comment">
                              <UserAvatar name={c.author_name} seed={c.author_id || c.author_name} size={26} />
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <strong className="text-[12.5px]">{c.author_name}</strong>
                                  <span className="text-[11px] text-[var(--text-secondary)]">{formatShortDate(c.created_at)}</span>
                                </div>
                                <p className="text-[13px] text-[var(--text-primary)] m-0 leading-relaxed">{c.body}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="m02-editorial-section !border-b-0">
                      <h3>Phản hồi của bạn</h3>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (guidanceComment.trim()) addIssueCommentMut.mutate();
                        }}
                      >
                        <div className="m02-editorial-composer">
                          <textarea
                            rows={3}
                            placeholder="Nhập nhận xét chuyên môn hoặc hướng xử lý..."
                            value={guidanceComment}
                            onChange={(e) => setGuidanceComment(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5">
                          <select
                            aria-label="Kết quả hướng dẫn"
                            value={guidanceOutcome}
                            onChange={(e) => setGuidanceOutcome(e.target.value as typeof guidanceOutcome)}
                            className="ros-input !w-auto !min-h-[32px] !py-1 !px-2.5 !text-xs"
                          >
                            <option value="guided">Đã đưa ra hướng dẫn</option>
                            <option value="needs_info">Cần bổ sung thông tin</option>
                            <option value="discuss">Cần trao đổi thêm</option>
                          </select>
                          <button
                            type="submit"
                            disabled={addIssueCommentMut.isPending}
                            className="ros-btn-primary !min-h-[32px] !py-1 !px-3.5 !text-xs"
                          >
                            {addIssueCommentMut.isPending ? "Đang gửi…" : "Gửi phản hồi"}
                          </button>
                        </div>
                      </form>
                      {canAuthorInProject && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            className="ros-btn-ghost !min-h-[30px] !py-1 !px-3 !text-xs"
                            disabled={convertToTaskMut.isPending}
                            onClick={() =>
                              convertToTaskMut.mutate({
                                title: `Triển khai hướng dẫn: ${selectedIssue.title}`,
                                description:
                                  (issueComments.data ?? []).slice(-1)[0]?.body ||
                                  selectedIssue.research_question ||
                                  selectedIssue.context ||
                                  undefined,
                              })
                            }
                          >
                            Chuyển thành nhiệm vụ →
                          </button>
                        </div>
                      )}
                    </section>
                  </article>
                ) : (
                  <p className="m02-sup-empty">Chọn một mục ở danh sách bên trái để xem chi tiết và phản hồi.</p>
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
              className="ros-icon-btn ros-icon-btn--sm"
              onClick={() => {
                setPanelOpen(false);
                setSelectedMemberId(null);
              }}
              aria-label="Đóng bảng thông tin"
              title="Đóng"
            >
              <MaterialIcon name="close" size={16} />
            </button>
          </div>

          <div className="m02-insp-body">
            {inspTab === "inspector" && (
              <>
                {activeMember && (
                  <div className="m02-insp-box">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={activeMember.full_name}
                        avatarUrl={activeMember.avatar_url}
                        seed={activeMember.user_id || activeMember.email || activeMember.full_name}
                        size={32}
                      />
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
                      <div className="text-xs font-semibold">Công việc đang thực hiện</div>
                      {memberTasks.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có công việc đang mở.</p>
                      ) : (
                        memberTasks.slice(0, 4).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            className="m02-res-row w-full text-left cursor-pointer"
                            onClick={() => navigate(buildEntityUrl({ entityType: "task", entityId: t.id, projectId }))}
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

                <div className="text-xs font-semibold pt-1">Tài nguyên đề tài</div>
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
                  {toSafeExternalUrl(currentResource.external_url) && (
                    <a
                      href={toSafeExternalUrl(currentResource.external_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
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
                  {(currentResource.can_share || canAuthorInProject) && (
                    <div className="pt-2.5 mt-2 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Phạm vi truy cập</span>
                        <select
                          aria-label="Phạm vi truy cập tài nguyên"
                          value={currentResource.share_scope}
                          onChange={(e) =>
                            updateResourceShareMut.mutate({
                              resourceId: currentResource.id,
                              share_scope: e.target.value as ResourceItem["share_scope"],
                              shared_with: currentResource.shared_with ?? [],
                            })
                          }
                          className="ros-input !text-xs !py-1"
                        >
                          <option value="restricted">Riêng tư / Chỉ người được chia sẻ</option>
                          <option value="project">Thành viên đề tài</option>
                          <option value="shared_with_supervisor">Chia sẻ với GVHD</option>
                          <option value="lead_only">Chỉ Trưởng đề tài</option>
                        </select>
                      </label>
                      {currentResource.share_scope === "restricted" && memberList.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                            Chia sẻ riêng cho thành viên:
                          </span>
                          <div className="max-h-28 overflow-y-auto space-y-1">
                            {memberList.map((m) => {
                              const checked = (currentResource.shared_with ?? []).includes(m.user_id);
                              return (
                                <label key={m.user_id} className="flex items-center gap-2 text-[11.5px] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const prev = currentResource.shared_with ?? [];
                                      const next = e.target.checked
                                        ? Array.from(new Set([...prev, m.user_id]))
                                        : prev.filter((id) => id !== m.user_id);
                                      updateResourceShareMut.mutate({
                                        resourceId: currentResource.id,
                                        share_scope: "restricted",
                                        shared_with: next,
                                      });
                                    }}
                                  />
                                  <span className="truncate">{m.full_name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {currentResource.can_delete && (
                    <div className="pt-2.5 mt-2 border-t border-[var(--border-subtle)] flex justify-end">
                      <button
                        type="button"
                        disabled={deleteResourceMut.isPending}
                        onClick={() => {
                          if (!window.confirm(`Xóa tài nguyên "${currentResource.title}"?`)) return;
                          deleteResourceMut.mutate({ resourceId: currentResource.id });
                        }}
                        className="ros-btn-ghost !text-xs text-[var(--status-danger)]"
                      >
                        {deleteResourceMut.isPending ? "Đang xóa…" : "Xóa tài nguyên"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {inspTab === "output" && (
            <>
              <div className="text-xs font-semibold">Kết quả &amp; Phiên bản đã ghim</div>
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
                    className="ros-input !py-1.5 !px-2.5 !text-xs"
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
