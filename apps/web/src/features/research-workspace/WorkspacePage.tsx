import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ResourceItem, researchApi } from "../../shared/api/client";
import { SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import studioBaseImg from "../../assets/studio/studio-env.webp";
import occupant0Img from "../../assets/studio/char-kenney2-0.webp";
import occupant1Img from "../../assets/studio/char-kenney2-1.webp";
import occupant2Img from "../../assets/studio/char-kenney2-2.webp";
import occupant3Img from "../../assets/studio/char-kenney2-3.webp";

const OCCUPANT_IMGS = [occupant0Img, occupant1Img, occupant2Img, occupant3Img];

const DESK_SLOTS = [
  { left: "27.58%", top: "50.95%" },
  { left: "33.61%", top: "55.13%" },
  { left: "39.65%", top: "59.30%" },
  { left: "45.68%", top: "63.48%" },
];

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

type RoomView = "studio" | "files" | "issues" | "supervisor";
type InspTab = "inspector" | "output" | "thread";

export function WorkspacePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const [projectId, setProjectId] = useState<string>("");
  const [room, setRoom] = useState<RoomView>("studio");
  const [studioMode, setStudioMode] = useState<"scene" | "list">("scene");
  const [gfxPreset, setGfxPreset] = useState<"balanced" | "performance">("balanced");
  const [studioZoom, setStudioZoom] = useState(1);
  const [studioPan, setStudioPan] = useState({ x: 0, y: 0 });
  const [isHidden, setIsHidden] = useState(() => (typeof document !== "undefined" ? document.hidden : false));
  const dragRef = useRef<{ active: boolean; sx: number; sy: number }>({ active: false, sx: 0, sy: 0 });
  const [inspTab, setInspTab] = useState<InspTab>("inspector");

  useEffect(() => {
    const onVis = () => setIsHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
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
      setProjectId(projects.data.find((p) => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const activeProject = (projects.data ?? []).find((p) => p.id === projectId) ?? null;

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

  const supervisorView = useQuery({
    queryKey: ["supervisor-view", projectId],
    queryFn: () => researchApi.getSupervisorView(projectId),
    enabled: Boolean(projectId && room === "supervisor"),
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
  const activeMember = memberList.find((m) => m.user_id === selectedMemberId) ?? memberList[0] ?? null;

  const rawResources = resources.data ?? [];
  const authorizedResources =
    activeProject?.my_role === "supervisor"
      ? rawResources.filter((r) => r.share_scope === "shared_with_supervisor")
      : activeProject?.my_role !== "lead"
        ? rawResources.filter((r) => r.share_scope !== "lead_only")
        : rawResources;

  const outputResources = authorizedResources.filter((r) => r.kind === "result" || r.is_pinned);
  const issueList = issues.data ?? [];
  const pendingReviewIssue = issueList.find((i) => i.status === "waiting_supervisor" || i.status === "discussing");
  const currentResource = selectedResource ?? authorizedResources[0] ?? null;
  const currentVersion = versions.data?.find((v) => v.id === currentResource?.current_version_id) ?? versions.data?.[0];

  const roleLabel = (r: string) => ({ lead: "Leader", member: "Member", supervisor: "GVHD", viewer: "Chỉ đọc" }[r] ?? r);

  return (
    <div className="m02-shell">
      {/* Left Studio Sidebar */}
      <aside className="m02-sidebar" aria-label="Điều hướng không gian tài nguyên">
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

        <div className="m02-side-group">
          <div className="m02-side-label">Khu vực Studio</div>
          {(
            [
              { id: "studio", label: "Studio 2.5D", sub: `${memberList.length} bàn · ${authorizedResources.length} tệp`, dot: "#2A28AD" },
              { id: "files", label: "Tệp & Thư mục", sub: `${authorizedResources.length} tài nguyên`, dot: "#5DEA90" },
              { id: "issues", label: "Vấn đề phản biện", sub: `${issueList.length} luồng thảo luận`, dot: "#E23D8B" },
              { id: "supervisor", label: "Góc nhìn GVHD", sub: "Nội dung đã chia sẻ", dot: "#45214D" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className="m02-room-btn"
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

        <div className="m02-side-group">
          <div className="m02-side-label">Thành viên ({memberList.length})</div>
          {memberList.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] px-2 m-0">Chưa có danh sách thành viên.</p>
          ) : (
            memberList.map((m, idx) => {
              const palette = ROLE_COLORS[idx % ROLE_COLORS.length];
              return (
                <button
                  key={m.user_id}
                  type="button"
                  className="m02-member-btn"
                  data-active={activeMember?.user_id === m.user_id}
                  onClick={() => {
                    setSelectedMemberId(m.user_id);
                    setRoom("studio");
                    setInspTab("inspector");
                  }}
                >
                  <span className="m02-avatar" style={{ background: palette.bg, color: palette.fg }}>
                    {m.full_name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-xs font-semibold truncate">{m.full_name}</strong>
                    <small className="block text-[11px] text-[var(--text-secondary)]">{roleLabel(m.role)}</small>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Center Stage */}
      <section className="m02-stage" aria-label="Không gian nghiên cứu M02">
        <header className="m02-stage-head">
          <div>
            <h1 className="font-display text-2xl font-semibold m-0 text-[var(--text-primary)]">
              {activeProject ? activeProject.title : "Không gian Studio M02"}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 mb-0">
              {room === "studio"
                ? "Mỗi bàn đại diện một thành viên đề tài; bấm vào bàn để xem tài nguyên theo đúng quyền truy cập."
                : room === "files"
                  ? "Danh mục tài nguyên, notebook và kết quả nghiên cứu."
                  : room === "issues"
                    ? "Các vấn đề phương pháp và phản biện theo phiên bản."
                    : "Nội dung được chia sẻ minh bạch cho Giảng viên hướng dẫn."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {room === "studio" && (
              <div className="m02-view-switch" role="group" aria-label="Chế độ hiển thị Studio">
                <button type="button" data-active={studioMode === "scene"} onClick={() => setStudioMode("scene")}>
                  2.5D
                </button>
                <button type="button" data-active={studioMode === "list"} onClick={() => setStudioMode("list")}>
                  Danh sách
                </button>
              </div>
            )}
            <button type="button" className="pm-invite-ghost" onClick={() => setDrawer("issue")}>
              + Vấn đề mới
            </button>
            <button type="button" className="pm-invite-btn" onClick={() => setDrawer("resource")}>
              + Thêm tài nguyên
            </button>
          </div>
        </header>

        {room === "studio" && studioMode === "list" && (
          <div className="m02-stage-scroll">
            <div className="grid gap-2 max-w-[680px]">
              {memberList.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">Chưa có thành viên trong đề tài.</p>
              ) : (
                memberList.map((m) => {
                  const memberTasks = (tasksQuery.data ?? []).filter(
                    (t) => t.assignee_id === m.user_id && t.status !== "done" && t.status !== "cancelled"
                  );
                  const isSelected = activeMember?.user_id === m.user_id;
                  return (
                    <button
                      key={m.user_id}
                      type="button"
                      className="m02-res-row text-left cursor-pointer"
                      data-active={isSelected}
                      onClick={() => {
                        setSelectedMemberId(m.user_id);
                        setInspTab("inspector");
                      }}
                    >
                      <span>
                        <strong className="block text-[13px]">{m.full_name}</strong>
                        <small className="text-[11px] text-[var(--text-secondary)]">{roleLabel(m.role)}</small>
                      </span>
                      <span className="m02-scope-pill">
                        {memberTasks.length > 0 ? `${memberTasks.length} việc đang mở` : "Sẵn sàng"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {room === "studio" && studioMode === "scene" && (
          <div
            className="m02-iso-viewport"
            data-preset={gfxPreset}
            data-paused={isHidden}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              dragRef.current = { active: true, sx: e.clientX - studioPan.x, sy: e.clientY - studioPan.y };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              setStudioPan({ x: e.clientX - dragRef.current.sx, y: e.clientY - dragRef.current.sy });
            }}
            onPointerUp={() => { dragRef.current.active = false; }}
            onPointerLeave={() => { dragRef.current.active = false; }}
          >
            {pendingReviewIssue && (
              <div className="m02-callout">
                <span className="m02-callout-tag">CHỜ PHẢN BIỆN · {pendingReviewIssue.code}</span>
                <p>{pendingReviewIssue.title}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="pm-btn-cancel !py-1 !px-2.5 !text-xs flex-1"
                    onClick={() => setInspTab("thread")}
                  >
                    Xem luồng
                  </button>
                  <button
                    type="button"
                    className="pm-btn-primary !py-1 !px-2.5 !text-xs flex-1"
                    onClick={() => setRoom("issues")}
                  >
                    Mở Issue
                  </button>
                </div>
              </div>
            )}

            {/* Hybrid 2.5D-3D Studio (100% CC0 Assets + Kenney Mini Characters 2.0) */}
            <div
              className="m02-scene-box"
              aria-label="Bản đồ 2.5D Studio nghiên cứu"
              style={{ transform: `translate(${studioPan.x}px, ${studioPan.y}px) scale(${studioZoom})` }}
            >
              <img src={studioBaseImg} alt="Không gian Studio nghiên cứu 2.5D" className="m02-studio-base" loading="lazy" />

              {memberList.slice(0, DESK_SLOTS.length).map((m, idx) => (
                <img
                  key={`occ-${m.user_id}`}
                  src={OCCUPANT_IMGS[idx]}
                  alt=""
                  className="m02-studio-occupant"
                  data-selected={activeMember?.user_id === m.user_id}
                  data-animate={gfxPreset === "balanced" && !isHidden}
                  style={{ animationDelay: `${idx * 0.45}s` }}
                  loading="lazy"
                />
              ))}

              {/* Functional Mapping: Kệ sách -> M01 Research Library */}
              <button
                type="button"
                className="m02-zone-hotspot"
                style={{ left: "72.52%", top: "42.38%" }}
                onClick={() => navigate("/library")}
                title="Mở M01 Research Library"
              >
                <span className="m02-desk-pill">Kệ sách · Library</span>
              </button>

              {/* Functional Mapping: Tủ hồ sơ -> Tài nguyên dùng chung */}
              <button
                type="button"
                className="m02-zone-hotspot"
                style={{ left: "79.25%", top: "50.07%" }}
                onClick={() => setRoom("files")}
                title="Mở Tủ hồ sơ & Tài nguyên dùng chung"
              >
                <span className="m02-desk-pill">Tủ hồ sơ · Chung</span>
              </button>

              {/* Functional Mapping: Bảng nghiên cứu -> Kết quả & Phản biện */}
              <button
                type="button"
                className="m02-zone-hotspot"
                style={{ left: "63.00%", top: "29.61%" }}
                onClick={() => setRoom("issues")}
                title="Xem Bảng nghiên cứu & Vấn đề phản biện"
              >
                <span className="m02-desk-pill">
                  {pendingReviewIssue && <span className="m02-status-dot" data-state="review" aria-hidden="true" />}
                  Bảng nghiên cứu
                </span>
              </button>

              {/* Functional Mapping: Phòng họp -> M04 Lịch họp */}
              <button
                type="button"
                className="m02-zone-hotspot"
                style={{ left: "41.18%", top: "40.04%" }}
                onClick={() => navigate("/calendar")}
                title="Mở M04 Lịch họp & Hoạt động nhóm"
              >
                <span className="m02-desk-pill">Phòng họp · Lịch</span>
              </button>

              {/* Functional Mapping: Khu Lounge -> Output */}
              <button
                type="button"
                className="m02-zone-hotspot"
                style={{ left: "52.32%", top: "50.59%" }}
                onClick={() => setInspTab("output")}
                title="Xem kết quả thảo luận (Output)"
              >
                <span className="m02-desk-pill">Thảo luận · Output</span>
              </button>

              {memberList.slice(0, DESK_SLOTS.length).map((m, idx) => {
                const slot = DESK_SLOTS[idx];
                const isSelected = activeMember?.user_id === m.user_id;
                const shortName = m.full_name.split(" ").slice(-2).join(" ");
                const memberTasks = (tasksQuery.data ?? []).filter(
                  (t) => t.assignee_id === m.user_id && t.status !== "done" && t.status !== "cancelled"
                );
                const statusState = memberTasks.some((t) => t.status === "in_review" || t.status === "blocked")
                  ? "review"
                  : memberTasks.length > 0
                    ? "active"
                    : "idle";
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    className="m02-desk-hotspot"
                    data-selected={isSelected}
                    style={{ left: slot.left, top: slot.top }}
                    title={`${m.full_name} (${roleLabel(m.role)}) · ${memberTasks.length} việc đang mở`}
                    onClick={() => {
                      setSelectedMemberId(m.user_id);
                      setInspTab("inspector");
                    }}
                  >
                    <span className="m02-hotspot-ring" aria-hidden="true" />
                    <span className="m02-desk-pill" data-role={m.role} data-stagger={idx % 2 === 1 ? "up" : "down"}>
                      <span className="m02-status-dot" data-state={statusState} aria-hidden="true" />
                      {shortName} · {roleLabel(m.role)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Studio Zoom & Preset Controls */}
            <div className="m02-stage-dock" role="toolbar" aria-label="Điều khiển không gian Studio">
              <button type="button" className="m02-dock-pill" onClick={() => setStudioZoom((z) => Math.min(1.75, +(z + 0.15).toFixed(2)))}>+</button>
              <button type="button" className="m02-dock-pill" onClick={() => setStudioZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}>−</button>
              <button type="button" className="m02-dock-pill" onClick={() => { setStudioZoom(1); setStudioPan({ x: 0, y: 0 }); }}>Reset</button>
              <button
                type="button"
                className="m02-dock-pill"
                data-active={gfxPreset === "balanced"}
                onClick={() => setGfxPreset((p) => (p === "balanced" ? "performance" : "balanced"))}
                title="Chuyển cấu hình Balanced / Performance"
              >
                {gfxPreset === "balanced" ? "Balanced" : "Performance"}
              </button>
            </div>

            {memberList.length > DESK_SLOTS.length && (
              <div className="text-xs text-[var(--text-secondary)] mt-2">
                Đang hiển thị {DESK_SLOTS.length}/{memberList.length} bàn trên sơ đồ; xem đầy đủ ở cột Thành viên bên trái.
              </div>
            )}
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
                    <tr key={i.id}>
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

        {room === "supervisor" && (
          <div className="m02-stage-scroll space-y-5">
            <div className="m02-insp-box">
              <strong className="text-sm">Tài nguyên đã chia sẻ với GVHD</strong>
              {(supervisorView.data?.shared_resources ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có tài nguyên nào ở phạm vi shared_with_supervisor.</p>
              ) : (
                supervisorView.data?.shared_resources.map((r) => (
                  <div key={r.id} className="m02-res-row">
                    <span>{r.title}</span>
                    <span className="m02-scope-pill">{r.resource_type}</span>
                  </div>
                ))
              )}
            </div>
            <div className="m02-insp-box">
              <strong className="text-sm">Vấn đề đang chờ GVHD góp ý</strong>
              {(supervisorView.data?.waiting_issues ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">Không có vấn đề chờ duyệt.</p>
              ) : (
                supervisorView.data?.waiting_issues.map((i) => (
                  <div key={i.id} className="m02-res-row">
                    <span>
                      <strong>{i.code}</strong> · {i.title}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Bottom Floating Dock */}
        <div className="m02-stage-dock">
          <button type="button" className="m02-dock-pill" data-active={room === "studio"} onClick={() => setRoom("studio")}>
            Studio 2.5D
          </button>
          <button type="button" className="m02-dock-pill" data-active={room === "files"} onClick={() => setRoom("files")}>
            Tệp &amp; Thư mục
          </button>
          <button type="button" className="m02-dock-pill" data-active={room === "issues"} onClick={() => setRoom("issues")}>
            Phản biện
          </button>
          <button type="button" className="m02-dock-pill" onClick={() => setDrawer("resource")}>
            + Tài nguyên
          </button>
        </div>
      </section>

      {/* Right Inspector */}
      <aside className="m02-inspector" aria-label="Chi tiết tài nguyên và phản biện">
        <div className="m02-insp-tabs">
          {(
            [
              { id: "inspector", label: "Inspector" },
              { id: "output", label: "Output" },
              { id: "thread", label: "Thread" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className="m02-insp-tab"
              data-active={inspTab === t.id}
              onClick={() => setInspTab(t.id)}
            >
              {t.label}
            </button>
          ))}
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

              <div className="text-xs font-semibold">Tài nguyên được phép truy cập ({authorizedResources.length})</div>
              {authorizedResources.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có tài nguyên nào.</p>
              ) : (
                authorizedResources.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="m02-res-row w-full text-left cursor-pointer"
                    data-active={currentResource?.id === r.id}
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

      {/* Add Resource Drawer */}
      <SlideDrawer
        open={drawer === "resource"}
        onClose={() => setDrawer(null)}
        eyebrow="M02 · ADD RESOURCE"
        title="Thêm tài nguyên nghiên cứu"
        description="Gắn kết notebook, dataset, bản thảo và phân định phạm vi truy cập."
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
        eyebrow="M02 · RESEARCH ISSUE"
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
