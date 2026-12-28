// Local temporary preview store ("Chế độ Lưu tạm") for testing UI flows & uploads locally.
// Strictly separated from real production API calls; clearly labeled in the UI.

const SANDBOX_FLAG_KEY = "ros-local-sandbox-enabled";
const SANDBOX_DATA_KEY = "ros-local-sandbox-data-v1";

export function isSandboxEnabled(): boolean {
  try {
    return localStorage.getItem(SANDBOX_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSandboxEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(SANDBOX_FLAG_KEY, "1");
    else localStorage.removeItem(SANDBOX_FLAG_KEY);
  } catch {
    // ignore
  }
}

export function resetSandboxData(): void {
  try {
    localStorage.removeItem(SANDBOX_DATA_KEY);
  } catch {
    // ignore
  }
}

function nowIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString();
}

function seedState() {
  const wsId = "ws-local-01";
  const p1 = "proj-local-01";
  const p2 = "proj-local-02";
  const p3 = "proj-local-03";
  const u1 = "user-local-01";
  const u2 = "user-local-02";
  const u3 = "user-local-03";
  const ms1 = "ms-local-01";
  const t1 = "task-local-01";
  const ev1 = "ev-local-01";

  return {
    me: {
      id: u1,
      email: "researcher@local.preview",
      full_name: "Minh Anh (Lưu tạm)",
      avatar_url: null,
      is_system_admin: false,
    },
    workspaces: [
      {
        id: wsId,
        name: "AI & Quantitative Lab",
        slug: "ai-quant-lab",
        description: "Nhóm nghiên cứu thử nghiệm cục bộ (Lưu tạm)",
        my_role: "owner",
      },
    ],
    projects: [
      {
        id: p1,
        workspace_id: wsId,
        title: "Dự báo Rủi ro Chuỗi Cung ứng Retail",
        slug: "retail-risk-2026",
        description: "Mô hình đồ thị kết hợp chuỗi thời gian cho bán lẻ đa kênh.",
        status: "active",
        my_role: "lead",
      },
      {
        id: p2,
        workspace_id: null,
        title: "Tổng quan Phương pháp RAG Học thuật",
        slug: "rag-survey",
        description: "Đề tài độc lập tổng hợp phương pháp trích xuất tri thức.",
        status: "active",
        my_role: "lead",
      },
      {
        id: p3,
        workspace_id: wsId,
        title: "Mô hình Khí hậu & Chuỗi cung ứng (Climate)",
        slug: "climate-supply-2026",
        description: "Đánh giá tác động biến đổi khí hậu lên tuyến vận tải biển.",
        status: "active",
        my_role: "member",
      },
    ],
    members: {
      [p1]: [
        { user_id: u1, email: "researcher@local.preview", full_name: "Minh Anh", role: "lead" },
        { user_id: u2, email: "gvhd@local.preview", full_name: "PGS.TS Hoàng Nam", role: "supervisor" },
      ],
      [p2]: [{ user_id: u1, email: "researcher@local.preview", full_name: "Minh Anh", role: "lead" }],
      [p3]: [
        { user_id: u3, email: "lanhuong@local.preview", full_name: "Lan Hương", role: "lead" },
        { user_id: u1, email: "researcher@local.preview", full_name: "Minh Anh", role: "member" },
        { user_id: u2, email: "gvhd@local.preview", full_name: "PGS.TS Hoàng Nam", role: "supervisor" },
      ],
    } as Record<string, Array<{ user_id: string; email: string; full_name: string; role: string }>>,
    library: {
      [p1]: [
        {
          id: "lib-local-01",
          project_id: p1,
          paper_id: "paper-local-01",
          doi: "10.1016/j.ejor.2024.01.012",
          title: "Temporal Graph Networks for Multi-Echelon Inventory Resilience",
          authors: ["L. Chen", "M. Patel"],
          venue: "European Journal of Operational Research",
          published_year: 2024,
          reading_status: "synthesized",
          tags: ["graph-nn", "supply-chain"],
          is_pinned: true,
          research_gap: "Chưa xử lý đứt gãy đồng thời ở 2 tầng kho.",
          methodology: "Temporal GNN + Attention",
          dataset_used: "M5 Forecasting + Synthetic Shock",
          key_findings: "Giảm 14.2% sai số dự báo tồn kho mùa cao điểm.",
        },
        {
          id: "lib-local-02",
          project_id: p1,
          paper_id: "paper-local-02",
          doi: "10.1109/TKDE.2023.330112",
          title: "Conformal Prediction under Distribution Shift in Retail Demand",
          authors: ["S. Kim", "R. Oliveira"],
          venue: "IEEE TKDE",
          published_year: 2023,
          reading_status: "reading",
          tags: ["uncertainty"],
          is_pinned: false,
          research_gap: "Cần hiệu chỉnh khoảng tin cậy theo mùa.",
          methodology: "Adaptive Conformal Inference",
          dataset_used: "Favorita Retail",
          key_findings: "Đạt độ phủ 95% ổn định khi nhu cầu biến động.",
        },
      ],
      [p2]: [],
    } as Record<string, unknown[]>,
    personalLibrary: [
      {
        id: "lib-personal-01",
        scope_type: "personal",
        workspace_id: null,
        project_id: null,
        paper_id: "paper-personal-01",
        doi: "10.1145/3580305.3599412",
        title: "Foundation Models for Spatio-Temporal Supply Chain Forecasting",
        authors: ["H. Nguyen", "A. Gupta"],
        venue: "ACM KDD",
        published_year: 2024,
        reading_status: "reading",
        assigned_to: null,
        tags: ["foundation-model", "personal"],
        is_pinned: true,
        private_notes: "Ghi chú riêng: cần thử nghiệm kiến trúc zero-shot trên tập Retail.",
        research_gap: "Chưa đánh giá độ ổn định khi thiếu dữ liệu theo mùa.",
        methodology: "Patch-based Time Series Transformer",
        dataset_used: "Public Retail Benchmark",
        key_findings: "Cải thiện 9.5% sMAPE so với baseline truyền thống.",
      },
    ] as Array<Record<string, unknown>>,
    workspaceLibrary: {
      [wsId]: [
        {
          id: "lib-ws-01",
          scope_type: "workspace",
          workspace_id: wsId,
          project_id: null,
          paper_id: "paper-local-01",
          doi: "10.1016/j.ejor.2024.01.012",
          title: "Temporal Graph Networks for Multi-Echelon Inventory Resilience",
          authors: ["L. Chen", "M. Patel"],
          venue: "European Journal of Operational Research",
          published_year: 2024,
          reading_status: "synthesized",
          assigned_to: u1,
          tags: ["graph-nn", "supply-chain"],
          is_pinned: true,
          private_notes: "Tài liệu nền dùng chung của nhóm Lab AI & Data.",
          research_gap: "Chưa xử lý đứt gãy đồng thời ở 2 tầng kho.",
          methodology: "Temporal GNN + Attention",
          dataset_used: "M5 Forecasting + Synthetic Shock",
          key_findings: "Giảm 14.2% sai số dự báo tồn kho mùa cao điểm.",
        },
      ],
    } as Record<string, Array<Record<string, unknown>>>,
    resources: {
      [p1]: [
        {
          id: "res-local-01",
          project_id: p1,
          kind: "resource",
          resource_type: "notebook",
          title: "baseline_tgn_retail_v2.ipynb",
          description: "Notebook huấn luyện baseline Temporal GNN",
          external_provider: "colab",
          external_url: "https://colab.research.google.com/",
          share_scope: "shared_with_supervisor",
          is_pinned: true,
          current_version_id: "ver-local-01",
        },
        {
          id: "res-local-02",
          project_id: p1,
          kind: "result",
          resource_type: "dataset",
          title: "Bảng kết quả Ablation Study (F1 & RMSE)",
          description: "So sánh mô hình đề xuất với LightGBM & TFT",
          external_provider: "github",
          external_url: "https://github.com/",
          share_scope: "shared_with_supervisor",
          is_pinned: true,
          current_version_id: null,
        },
      ],
      [p2]: [],
    } as Record<string, unknown[]>,
    versions: {
      "res-local-01": [
        {
          id: "ver-local-01",
          resource_id: "res-local-01",
          version_label: "v2.1-seed42",
          is_pinned_version: true,
          external_commit_sha: "a91f3c2",
          parsed_preview: null,
          created_at: nowIso(-2),
        },
      ],
    } as Record<string, unknown[]>,
    issues: {
      [p1]: [
        {
          id: "iss-local-01",
          project_id: p1,
          code: "ISS-01",
          title: "Chọn hàm mất mát cho chuỗi nhu cầu thưa (Zero-inflated)",
          research_question: "Tweedie Loss hay Hurdle Negative Binomial ổn định hơn?",
          status: "waiting_supervisor",
          options_considered: ["Tweedie Loss (p=1.5)", "Zero-inflated NB"],
          conclusion: null,
        },
      ],
      [p2]: [],
      [p3]: [],
    } as Record<string, unknown[]>,
    comments: {} as Record<string, unknown[]>,
    milestones: {
      [p1]: [
        {
          id: ms1,
          project_id: p1,
          title: "Chốt Baseline & Ablation",
          description: "Hoàn thiện bảng đối chiếu trước buổi họp GVHD",
          due_at: nowIso(5),
          status: "active",
        },
      ],
      [p2]: [],
    } as Record<string, unknown[]>,
    tasks: {
      [p1]: [
        {
          id: t1,
          project_id: p1,
          milestone_id: ms1,
          title: "Chạy thực nghiệm mô hình TGN trên tập Retail",
          description: "Kiểm tra seed 42, 1024 và xuất bảng RMSE.",
          status: "in_progress",
          priority: "high",
          size: "L",
          assignee_id: u1,
          due_at: nowIso(2),
          is_overdue: false,
        },
        {
          id: "task-local-02",
          project_id: p1,
          milestone_id: ms1,
          title: "Tổng hợp 5 bài báo Conformal Prediction",
          description: "Điền đủ cột Methodology và Gap vào Literature Matrix.",
          status: "todo",
          priority: "medium",
          size: "M",
          assignee_id: u1,
          due_at: nowIso(4),
          is_overdue: false,
        },
      ],
      [p2]: [],
      [p3]: [
        {
          id: "task-climate-01",
          project_id: p3,
          milestone_id: null,
          title: "Thu thập dữ liệu lượng mưa & cảng biển 2020–2025",
          description: "Chuẩn hóa chuỗi thời gian theo tuần cho khu vực Đông Nam Á.",
          status: "in_progress",
          priority: "high",
          size: "M",
          assignee_id: u1,
          due_at: nowIso(3),
          is_overdue: false,
        },
        {
          id: "task-climate-02",
          project_id: p3,
          milestone_id: null,
          title: "Tổng hợp mô hình rủi ro tuyến vận tải (Lan Hương)",
          description: "Chờ rà soát kịch bản cực đoan.",
          status: "in_review",
          priority: "medium",
          size: "L",
          assignee_id: u3,
          due_at: nowIso(6),
          is_overdue: false,
        },
      ],
    } as Record<string, unknown[]>,
    checklists: {
      [t1]: [
        { id: "chk-01", task_id: t1, label: "Chuẩn hóa dữ liệu đầu vào", is_done: true },
        { id: "chk-02", task_id: t1, label: "Chạy 3 random seeds và lưu log", is_done: false },
      ],
    } as Record<string, Array<{ id: string; task_id: string; label: string; is_done: boolean }>>,
    events: {
      [p1]: [
        {
          id: ev1,
          project_id: p1,
          title: "Họp rà soát tiến độ cùng PGS.TS Hoàng Nam",
          event_type: "meeting",
          start_at: nowIso(1).slice(0, 11) + "14:00:00.000Z",
          end_at: nowIso(1).slice(0, 11) + "15:00:00.000Z",
          location: "Phòng B4-203",
          meeting_url: "https://meet.google.com/",
        },
      ],
      [p2]: [],
    } as Record<string, unknown[]>,
    polls: {
      [p1]: [
        {
          id: "poll-local-01",
          project_id: p1,
          title: "Khảo sát lịch bảo vệ thử tuần tới",
          candidate_slots: ["Thứ 4 09:00", "Thứ 5 14:00", "Thứ 6 10:00"],
          status: "open",
          response_count: 2,
        },
      ],
      [p2]: [],
    } as Record<string, Array<{ id: string; project_id: string; title: string; candidate_slots: string[]; status: string; response_count: number }>>,
    minutes: {} as Record<string, unknown>,
    notifications: [
      {
        id: "not-local-01",
        project_id: p1,
        category: "inbox_action",
        event_type: "review_requested",
        title: "PGS.TS Hoàng Nam yêu cầu bổ sung bảng Ablation Study",
        body: "Vui lòng đính kèm phiên bản mới nhất vào Không gian phản biện.",
        target_type: "issue",
        target_id: "iss-local-01",
        read_at: null,
        resolved_at: null,
        created_at: nowIso(0),
      },
      {
        id: "not-local-02",
        project_id: p1,
        category: "update",
        event_type: "milestone_updated",
        title: "Cột mốc Chốt Baseline & Ablation còn 5 ngày",
        body: "Kiểm tra lại các task ưu tiên cao trong M03.",
        target_type: "task",
        target_id: t1,
        read_at: nowIso(-1),
        resolved_at: null,
        created_at: nowIso(-1),
      },
    ] as Array<{
      id: string;
      project_id: string;
      category: string;
      event_type: string;
      title: string;
      body: string | null;
      target_type: string | null;
      target_id: string | null;
      read_at: string | null;
      resolved_at: string | null;
      created_at: string;
    }>,
    preferences: {
      email_enabled: true,
      push_enabled: false,
      digest_frequency: "daily" as const,
      quiet_hours_start: "22:00:00",
      quiet_hours_end: "07:30:00",
    },
    reviews: {
      [p1]: [
        {
          id: "rev-local-01",
          project_id: p1,
          resource_id: "res-local-01",
          resource_version_id: "ver-local-01",
          title: "Review Notebook Baseline v2.1",
          scope_note: "Kiểm tra pipeline tách tập train/val theo thời gian",
          status: "in_review",
          conclusion: null,
          created_at: nowIso(-1),
        },
      ],
      [p2]: [],
    } as Record<string, Array<Record<string, unknown>>>,
    decisions: {
      [p1]: [
        {
          id: "dec-local-01",
          project_id: p1,
          title: "Chốt metric đánh giá chính",
          context: "Chuỗi nhu cầu bán lẻ có nhiều ngày bằng 0.",
          decision: "Dùng wRMSE và Pinball Loss (q=0.9) làm bộ chỉ số chuẩn.",
          rationale: "Phản ánh đúng chi phí thiếu hàng và tồn kho.",
          resource_version_id: "ver-local-01",
          decided_at: nowIso(-3),
        },
      ],
      [p2]: [],
    } as Record<string, unknown[]>,
    briefings: {
      [p1]: [
        {
          id: "brf-local-01",
          project_id: p1,
          title: "Báo cáo tiến độ Tuần 12",
          period_label: "Tuần 12",
          work_done: "Hoàn thành pipeline Temporal GNN baseline và tổng hợp 2 bài báo cốt lõi.",
          key_findings: "Mô hình giảm 14.2% sai số trên nhóm sản phẩm biến động mạnh.",
          blockers: "Đang chờ GVHD chốt hàm mất mát cho chuỗi thưa.",
          decisions_summary: "Chốt wRMSE + Pinball Loss.",
          guidance_questions: "Nên ưu tiên Tweedie Loss hay Hurdle NB ở bước tiếp theo?",
          next_plan: "Chạy Ablation Study với 3 random seeds.",
          status: "shared",
          shared_at: nowIso(-1),
          created_at: nowIso(-2),
        },
      ],
      [p2]: [],
    } as Record<string, Array<Record<string, unknown>>>,
  };
}

type SandboxState = ReturnType<typeof seedState>;

function loadState(): SandboxState {
  try {
    const raw = localStorage.getItem(SANDBOX_DATA_KEY);
    if (raw) return JSON.parse(raw) as SandboxState;
  } catch {
    // ignore
  }
  const initial = seedState();
  saveState(initial);
  return initial;
}

function saveState(state: SandboxState): void {
  try {
    localStorage.setItem(SANDBOX_DATA_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function handleSandboxFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
  const state = loadState();
  const [cleanPath, queryString] = path.split("?");
  const params = new URLSearchParams(queryString ?? "");

  if (cleanPath === "/health") return { status: "ok", service: "local-sandbox", version: "preview" } as T;
  const attachLinkedScopes = (items: Array<Record<string, unknown>>) => {
    const pLib = (state.personalLibrary ?? []) as Array<Record<string, unknown>>;
    const wLib = (state.workspaceLibrary ?? {}) as Record<string, Array<Record<string, unknown>>>;
    return items.map((item) => {
      const pidPaper = String(item.paper_id ?? "");
      const linked: Array<{ scope_type: string; target_id: string | null }> = [];
      if (pLib.some((x) => x.paper_id === pidPaper)) linked.push({ scope_type: "personal", target_id: null });
      Object.entries(wLib).forEach(([wid, arr]) => {
        if (arr.some((x) => x.paper_id === pidPaper)) linked.push({ scope_type: "workspace", target_id: wid });
      });
      Object.entries(state.library).forEach(([projId, arr]) => {
        if ((arr as Array<Record<string, unknown>>).some((x) => x.paper_id === pidPaper)) {
          linked.push({ scope_type: "project", target_id: projId });
        }
      });
      return { ...item, linked_scopes: linked };
    });
  };

  if (cleanPath === "/library/lookup-doi" && method === "POST") {
    const doi = String(body.doi ?? "10.0000/preview");
    return {
      doi,
      title: `Ấn phẩm tra cứu tạm (${doi})`,
      authors: ["Local Preview Author"],
      venue: "ResearchOS Sandbox Journal",
      published_year: 2025,
      source_url: `https://doi.org/${doi}`,
    } as T;
  }

  if (cleanPath === "/library/personal" && method === "GET") {
    return attachLinkedScopes((state.personalLibrary ?? []) as Array<Record<string, unknown>>) as T;
  }
  if (cleanPath === "/library/personal" && method === "POST") {
    const entry = {
      id: makeId("lib-p"),
      scope_type: "personal",
      workspace_id: null,
      project_id: null,
      paper_id: makeId("pap"),
      doi: (body.doi as string) ?? null,
      title: String(body.title ?? "Tài liệu mới"),
      authors: (body.authors as string[]) ?? ["Tác giả"],
      venue: (body.venue as string) ?? null,
      published_year: (body.published_year as number) ?? 2025,
      reading_status: "unread",
      assigned_to: null,
      tags: [],
      is_pinned: false,
      private_notes: null,
      research_gap: null,
      methodology: null,
      dataset_used: null,
      key_findings: null,
    };
    state.personalLibrary = [entry, ...(state.personalLibrary ?? [])];
    saveState(state);
    return attachLinkedScopes([entry])[0] as T;
  }
  const personalMat = cleanPath.match(/^\/library\/personal\/([^/]+)\/matrix$/);
  if (personalMat && method === "PATCH") {
    const list = (state.personalLibrary ?? []) as Array<Record<string, unknown>>;
    const found = list.find((e) => e.id === personalMat[1]);
    if (found) Object.assign(found, body);
    saveState(state);
    return (found ? attachLinkedScopes([found])[0] : found) as T;
  }

  const wsLibMatch = cleanPath.match(/^\/workspaces\/([^/]+)\/library(.*)$/);
  if (wsLibMatch) {
    const wid = wsLibMatch[1];
    const sub = wsLibMatch[2];
    state.workspaceLibrary = state.workspaceLibrary ?? {};
    if (sub === "" && method === "GET") {
      return attachLinkedScopes(state.workspaceLibrary[wid] ?? []) as T;
    }
    if (sub === "" && method === "POST") {
      const entry = {
        id: makeId("lib-w"),
        scope_type: "workspace",
        workspace_id: wid,
        project_id: null,
        paper_id: makeId("pap"),
        doi: (body.doi as string) ?? null,
        title: String(body.title ?? "Tài liệu nhóm mới"),
        authors: (body.authors as string[]) ?? ["Tác giả"],
        venue: (body.venue as string) ?? null,
        published_year: (body.published_year as number) ?? 2025,
        reading_status: "unread",
        assigned_to: null,
        tags: [],
        is_pinned: false,
        private_notes: null,
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      state.workspaceLibrary[wid] = [entry, ...(state.workspaceLibrary[wid] ?? [])];
      saveState(state);
      return attachLinkedScopes([entry])[0] as T;
    }
    const wsMat = sub.match(/^\/([^/]+)\/matrix$/);
    if (wsMat && method === "PATCH") {
      const list = state.workspaceLibrary[wid] ?? [];
      const found = list.find((e) => e.id === wsMat[1]);
      if (found) Object.assign(found, body);
      saveState(state);
      return (found ? attachLinkedScopes([found])[0] : found) as T;
    }
  }

  const copyMatch = cleanPath.match(/^\/library\/entries\/([^/]+)\/copy$/);
  if (copyMatch && method === "POST") {
    const sourceId = copyMatch[1];
    const allSources: Array<Record<string, unknown>> = [
      ...((state.personalLibrary ?? []) as Array<Record<string, unknown>>),
      ...Object.values(state.workspaceLibrary ?? {}).flat(),
      ...Object.values(state.library).flat().map((x) => x as Record<string, unknown>),
    ];
    const src = allSources.find((x) => x.id === sourceId);
    if (!src) throw new Error("Không tìm thấy tài liệu nguồn.");
    const tScope = String(body.target_scope ?? "personal");
    const tId = (body.target_id as string) ?? null;

    if (tScope === "personal") {
      state.personalLibrary = state.personalLibrary ?? [];
      if (state.personalLibrary.some((x) => x.paper_id === src.paper_id)) {
        throw new Error("Tài liệu này đã có trong thư viện cá nhân.");
      }
      const copied = {
        ...src,
        id: makeId("lib-p"),
        scope_type: "personal",
        workspace_id: null,
        project_id: null,
        reading_status: "unread",
        assigned_to: null,
        private_notes: null,
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      state.personalLibrary = [copied, ...state.personalLibrary];
      saveState(state);
      return attachLinkedScopes([copied])[0] as T;
    }
    if (tScope === "workspace" && tId) {
      state.workspaceLibrary = state.workspaceLibrary ?? {};
      const list = state.workspaceLibrary[tId] ?? [];
      if (list.some((x) => x.paper_id === src.paper_id)) {
        throw new Error("Tài liệu này đã có trong thư viện nhóm.");
      }
      const copied = {
        ...src,
        id: makeId("lib-w"),
        scope_type: "workspace",
        workspace_id: tId,
        project_id: null,
        reading_status: "unread",
        assigned_to: null,
        private_notes: null,
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      state.workspaceLibrary[tId] = [copied, ...list];
      saveState(state);
      return attachLinkedScopes([copied])[0] as T;
    }
    if (tScope === "project" && tId) {
      const list = (state.library[tId] ?? []) as Array<Record<string, unknown>>;
      if (list.some((x) => x.paper_id === src.paper_id)) {
        throw new Error("Tài liệu này đã có trong thư viện đề tài.");
      }
      const copied = {
        ...src,
        id: makeId("lib"),
        scope_type: "project",
        workspace_id: null,
        project_id: tId,
        reading_status: "unread",
        assigned_to: null,
        private_notes: null,
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      state.library[tId] = [copied, ...list];
      saveState(state);
      return attachLinkedScopes([copied])[0] as T;
    }
  }

  if (cleanPath === "/me") return state.me as T;
  if (cleanPath === "/auth/sync") return state.me as T;

  if (cleanPath === "/workspaces" && method === "GET") return state.workspaces as T;
  if (cleanPath === "/workspaces" && method === "POST") {
    const ws = {
      id: makeId("ws"),
      name: String(body.name ?? "Nhóm mới"),
      slug: String(body.slug ?? "new-ws"),
      description: (body.description as string) ?? null,
      my_role: "owner",
    };
    state.workspaces.unshift(ws);
    saveState(state);
    return ws as T;
  }

  if (cleanPath === "/projects" && method === "GET") {
    const wsId = params.get("workspace_id");
    const standalone = params.get("standalone") === "true";
    const list = state.projects.filter((p) => {
      if (standalone) return !p.workspace_id;
      if (wsId) return p.workspace_id === wsId;
      return true;
    });
    return list as T;
  }
  if (cleanPath === "/projects" && method === "POST") {
    const proj = {
      id: makeId("proj"),
      workspace_id: (body.workspace_id as string) ?? null,
      title: String(body.title ?? "Đề tài mới"),
      slug: String(body.slug ?? "new-proj"),
      description: (body.description as string) ?? null,
      status: "active",
      my_role: "lead",
    };
    state.projects.unshift(proj);
    state.members[proj.id] = [{ user_id: state.me.id, email: state.me.email, full_name: state.me.full_name, role: "lead" }];
    saveState(state);
    return proj as T;
  }

  const projMatch = cleanPath.match(/^\/projects\/([^/]+)(.*)$/);
  if (projMatch) {
    const pid = projMatch[1];
    const sub = projMatch[2];

    if (sub === "/archive" && method === "PATCH") {
      const p = state.projects.find((x) => x.id === pid);
      if (p) p.status = "archived";
      saveState(state);
      return p as T;
    }
    if (sub === "/members" && method === "GET") return (state.members[pid] ?? []) as T;
    if (sub === "/members" && method === "POST") {
      const mem = {
        user_id: makeId("usr"),
        email: String(body.email ?? "member@local.preview"),
        full_name: String(body.email ?? "Thành viên").split("@")[0],
        role: String(body.role ?? "member"),
      };
      state.members[pid] = [...(state.members[pid] ?? []), mem];
      saveState(state);
      return mem as T;
    }
    if (sub.startsWith("/members/") && method === "DELETE") {
      const uid = sub.replace("/members/", "");
      state.members[pid] = (state.members[pid] ?? []).filter((m) => m.user_id !== uid);
      saveState(state);
      return undefined as T;
    }

    if (sub === "/library/lookup-doi" && method === "POST") {
      const doi = String(body.doi ?? "10.0000/preview");
      return {
        doi,
        title: `Ấn phẩm tra cứu tạm (${doi})`,
        authors: ["Local Preview Author"],
        venue: "ResearchOS Sandbox Journal",
        published_year: 2025,
        source_url: `https://doi.org/${doi}`,
      } as T;
    }
    if (sub === "/library" && method === "GET") {
      return attachLinkedScopes((state.library[pid] ?? []) as Array<Record<string, unknown>>) as T;
    }
    if (sub === "/library" && method === "POST") {
      const entry = {
        id: makeId("lib"),
        project_id: pid,
        paper_id: makeId("pap"),
        doi: (body.doi as string) ?? null,
        title: String(body.title ?? "Tài liệu mới"),
        authors: (body.authors as string[]) ?? ["Tác giả"],
        venue: (body.venue as string) ?? null,
        published_year: (body.published_year as number) ?? 2025,
        reading_status: "unread",
        tags: [],
        is_pinned: false,
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      state.library[pid] = [entry, ...(state.library[pid] ?? [])];
      saveState(state);
      return entry as T;
    }
    const matMatch = sub.match(/^\/library\/([^/]+)\/matrix$/);
    if (matMatch && method === "PATCH") {
      const eid = matMatch[1];
      const list = (state.library[pid] ?? []) as Array<Record<string, unknown>>;
      const found = list.find((e) => e.id === eid);
      if (found) Object.assign(found, body);
      saveState(state);
      return found as T;
    }

    if (sub === "/resources" && method === "GET") return (state.resources[pid] ?? []) as T;
    if (sub === "/resources" && method === "POST") {
      const res = {
        id: makeId("res"),
        project_id: pid,
        kind: (body.kind as string) ?? "resource",
        resource_type: String(body.resource_type ?? "link"),
        title: String(body.title ?? "Tài nguyên mới"),
        description: null,
        external_provider: null,
        external_url: (body.external_url as string) ?? null,
        share_scope: String(body.share_scope ?? "project"),
        is_pinned: Boolean(body.is_pinned),
        current_version_id: null,
      };
      state.resources[pid] = [res, ...(state.resources[pid] ?? [])];
      saveState(state);
      return res as T;
    }
    const verMatch = sub.match(/^\/resources\/([^/]+)\/versions$/);
    if (verMatch && method === "GET") return (state.versions[verMatch[1]] ?? []) as T;

    if (sub === "/issues" && method === "GET") return (state.issues[pid] ?? []) as T;
    if (sub === "/issues" && method === "POST") {
      const iss = {
        id: makeId("iss"),
        project_id: pid,
        code: String(body.code ?? "ISS-NEW"),
        title: String(body.title ?? "Vấn đề mới"),
        research_question: (body.research_question as string) ?? null,
        status: "open",
        options_considered: [],
        conclusion: null,
      };
      state.issues[pid] = [iss, ...(state.issues[pid] ?? [])];
      saveState(state);
      return iss as T;
    }

    const cmtMatch = sub.match(/^\/threads\/([^/]+)\/([^/]+)\/comments$/);
    if (cmtMatch) {
      const key = `${cmtMatch[1]}:${cmtMatch[2]}`;
      if (method === "GET") return (state.comments[key] ?? []) as T;
      if (method === "POST") {
        const c = {
          id: makeId("cmt"),
          thread_id: key,
          author_id: state.me.id,
          author_name: state.me.full_name,
          resource_version_id: (body.resource_version_id as string) ?? null,
          anchor_json: (body.anchor_json as Record<string, unknown>) ?? null,
          body: String(body.body ?? ""),
          is_resolved: false,
          created_at: nowIso(0),
        };
        state.comments[key] = [...(state.comments[key] ?? []), c];
        saveState(state);
        return c as T;
      }
    }

    if (sub === "/supervisor-view" && method === "GET") {
      const resList = (state.resources[pid] ?? []) as Array<{ id: string; title: string; resource_type: string; is_pinned: boolean; share_scope: string }>;
      const issList = (state.issues[pid] ?? []) as Array<{ id: string; code: string; title: string; status: string }>;
      const revList = (state.reviews[pid] ?? []) as Array<{ id: string; title: string; status: string }>;
      return {
        shared_resources: resList.filter((r) => r.share_scope === "shared_with_supervisor"),
        waiting_issues: issList.filter((i) => i.status === "waiting_supervisor"),
        review_requests: revList,
      } as T;
    }

    if (sub === "/reviews" && method === "GET") return (state.reviews[pid] ?? []) as T;
    if (sub === "/reviews" && method === "POST") {
      const rv = {
        id: makeId("rev"),
        project_id: pid,
        resource_id: (body.resource_id as string) ?? null,
        resource_version_id: (body.resource_version_id as string) ?? null,
        title: String(body.title ?? "Review mới"),
        scope_note: (body.scope_note as string) ?? null,
        status: "pending",
        conclusion: null,
        created_at: nowIso(0),
      };
      state.reviews[pid] = [rv, ...(state.reviews[pid] ?? [])];
      saveState(state);
      return rv as T;
    }
    const revPatch = sub.match(/^\/reviews\/([^/]+)$/);
    if (revPatch && method === "PATCH") {
      const rv = (state.reviews[pid] ?? []).find((x) => x.id === revPatch[1]);
      if (rv) Object.assign(rv, body);
      saveState(state);
      return rv as T;
    }

    if (sub === "/decisions" && method === "GET") return (state.decisions[pid] ?? []) as T;
    if (sub === "/decisions" && method === "POST") {
      const d = {
        id: makeId("dec"),
        project_id: pid,
        title: String(body.title ?? "Quyết định"),
        context: (body.context as string) ?? null,
        decision: String(body.decision ?? ""),
        rationale: (body.rationale as string) ?? null,
        resource_version_id: (body.resource_version_id as string) ?? null,
        decided_at: nowIso(0),
      };
      state.decisions[pid] = [d, ...(state.decisions[pid] ?? [])];
      saveState(state);
      return d as T;
    }

    if (sub === "/briefings" && method === "GET") return (state.briefings[pid] ?? []) as T;
    if (sub === "/briefings" && method === "POST") {
      const b = {
        id: makeId("brf"),
        project_id: pid,
        ...body,
        status: "draft",
        shared_at: null,
        created_at: nowIso(0),
      };
      state.briefings[pid] = [b, ...(state.briefings[pid] ?? [])];
      saveState(state);
      return b as T;
    }
    const brfShare = sub.match(/^\/briefings\/([^/]+)\/share$/);
    if (brfShare && method === "POST") {
      const b = (state.briefings[pid] ?? []).find((x) => x.id === brfShare[1]);
      if (b) {
        b.status = "shared";
        b.shared_at = nowIso(0);
      }
      saveState(state);
      return b as T;
    }

    if (sub === "/milestones" && method === "GET") return (state.milestones[pid] ?? []) as T;
    if (sub === "/milestones" && method === "POST") {
      const ms = {
        id: makeId("ms"),
        project_id: pid,
        title: String(body.title ?? "Cột mốc mới"),
        description: null,
        due_at: (body.due_at as string) ?? null,
        status: "planned",
      };
      state.milestones[pid] = [ms, ...(state.milestones[pid] ?? [])];
      saveState(state);
      return ms as T;
    }

    if (sub === "/tasks" && method === "GET") return (state.tasks[pid] ?? []) as T;
    if (sub === "/tasks" && method === "POST") {
      const t = {
        id: makeId("task"),
        project_id: pid,
        milestone_id: (body.milestone_id as string) ?? null,
        title: String(body.title ?? "Nhiệm vụ mới"),
        description: null,
        status: "todo",
        priority: String(body.priority ?? "medium"),
        size: (body.size as string) ?? null,
        assignee_id: state.me.id,
        due_at: (body.due_at as string) ?? null,
        is_overdue: false,
      };
      state.tasks[pid] = [t, ...(state.tasks[pid] ?? [])];
      saveState(state);
      return t as T;
    }
    const taskPatch = sub.match(/^\/tasks\/([^/]+)$/);
    if (taskPatch && method === "PATCH") {
      const list = (state.tasks[pid] ?? []) as Array<Record<string, unknown>>;
      const t = list.find((x) => x.id === taskPatch[1]);
      if (t) Object.assign(t, body);
      saveState(state);
      return t as T;
    }
    const chkList = sub.match(/^\/tasks\/([^/]+)\/checklists$/);
    if (chkList) {
      const tid = chkList[1];
      if (method === "GET") return (state.checklists[tid] ?? []) as T;
      if (method === "POST") {
        const item = { id: makeId("chk"), task_id: tid, label: String(body.label ?? ""), is_done: false };
        state.checklists[tid] = [...(state.checklists[tid] ?? []), item];
        saveState(state);
        return item as T;
      }
    }
    const chkToggle = sub.match(/^\/tasks\/([^/]+)\/checklists\/([^/]+)$/);
    if (chkToggle && method === "PATCH") {
      const item = (state.checklists[chkToggle[1]] ?? []).find((x) => x.id === chkToggle[2]);
      if (item) item.is_done = Boolean(body.is_done);
      saveState(state);
      return item as T;
    }

    if (sub === "/events" && method === "GET") return (state.events[pid] ?? []) as T;
    if (sub === "/events" && method === "POST") {
      const ev = {
        id: makeId("ev"),
        project_id: pid,
        title: String(body.title ?? "Buổi họp mới"),
        event_type: String(body.event_type ?? "meeting"),
        start_at: String(body.start_at ?? nowIso(1)),
        end_at: String(body.end_at ?? nowIso(1)),
        location: null,
        meeting_url: (body.meeting_url as string) ?? null,
      };
      state.events[pid] = [ev, ...(state.events[pid] ?? [])];
      saveState(state);
      return ev as T;
    }
    const minMatch = sub.match(/^\/events\/([^/]+)\/minutes$/);
    if (minMatch) {
      const eid = minMatch[1];
      if (method === "GET") return (state.minutes[eid] ?? null) as T;
      if (method === "PUT") {
        state.minutes[eid] = { id: eid, event_id: eid, ...body };
        saveState(state);
        return state.minutes[eid] as T;
      }
    }

    if (sub === "/polls" && method === "GET") return (state.polls[pid] ?? []) as T;
    if (sub === "/polls" && method === "POST") {
      const poll = {
        id: makeId("poll"),
        project_id: pid,
        title: String(body.title ?? "Khảo sát mới"),
        candidate_slots: (body.candidate_slots as string[]) ?? [],
        status: "open",
        response_count: 0,
      };
      state.polls[pid] = [poll, ...(state.polls[pid] ?? [])];
      saveState(state);
      return poll as T;
    }
    const pollResp = sub.match(/^\/polls\/([^/]+)\/respond$/);
    if (pollResp && method === "POST") {
      const poll = (state.polls[pid] ?? []).find((x) => x.id === pollResp[1]);
      if (poll) poll.response_count += 1;
      saveState(state);
      return { status: "recorded", poll_id: pollResp[1] } as T;
    }
    const pollPatch = sub.match(/^\/polls\/([^/]+)$/);
    if (pollPatch && method === "PATCH") {
      const poll = (state.polls[pid] ?? []).find((x) => x.id === pollPatch[1]);
      if (poll) {
        poll.status = String(body.status ?? "confirmed");
        saveState(state);
        return poll as T;
      }
      throw new Error("Không tìm thấy khảo sát.");
    }
  }

  if (cleanPath === "/notifications" && method === "GET") {
    const cat = params.get("category");
    return state.notifications.filter((n) => !cat || n.category === cat) as T;
  }
  const notRead = cleanPath.match(/^\/notifications\/([^/]+)\/read$/);
  if (notRead && method === "PATCH") {
    const n = state.notifications.find((x) => x.id === notRead[1]);
    if (n) n.read_at = nowIso(0);
    saveState(state);
    return n as T;
  }
  const notRes = cleanPath.match(/^\/notifications\/([^/]+)\/resolve$/);
  if (notRes && method === "PATCH") {
    const n = state.notifications.find((x) => x.id === notRes[1]);
    if (n) n.resolved_at = nowIso(0);
    saveState(state);
    return n as T;
  }
  if (cleanPath === "/notifications/preferences") {
    if (method === "GET") return state.preferences as T;
    if (method === "PUT") {
      Object.assign(state.preferences, body);
      saveState(state);
      return state.preferences as T;
    }
  }

  if (cleanPath === "/search" && method === "GET") {
    const q = (params.get("q") ?? "").toLowerCase();
    const hits: Array<{ entity_type: string; entity_id: string; project_id: string | null; title: string; snippet: string | null }> = [];
    Object.entries(state.library).forEach(([pid, list]) => {
      (list as Array<{ id: string; title: string; methodology?: string }>).forEach((e) => {
        if (!q || e.title.toLowerCase().includes(q)) {
          hits.push({ entity_type: "library_entry", entity_id: e.id, project_id: pid, title: e.title, snippet: e.methodology ?? null });
        }
      });
    });
    Object.entries(state.resources).forEach(([pid, list]) => {
      (list as Array<{ id: string; title: string; description?: string }>).forEach((r) => {
        if (!q || r.title.toLowerCase().includes(q)) {
          hits.push({ entity_type: "resource", entity_id: r.id, project_id: pid, title: r.title, snippet: r.description ?? null });
        }
      });
    });
    Object.entries(state.tasks).forEach(([pid, list]) => {
      (list as Array<{ id: string; title: string; description?: string }>).forEach((t) => {
        if (!q || t.title.toLowerCase().includes(q)) {
          hits.push({ entity_type: "task", entity_id: t.id, project_id: pid, title: t.title, snippet: t.description ?? null });
        }
      });
    });
    return hits as T;
  }

  return [] as T;
}
