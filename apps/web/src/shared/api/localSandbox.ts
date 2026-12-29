// Local temporary preview store ("Chế độ Lưu tạm") for testing UI flows & uploads locally.
// Strictly separated from real production API calls; clearly labeled in the UI.

const SANDBOX_FLAG_KEY = "ros-local-sandbox-enabled";
const SANDBOX_DATA_KEY = "ros-local-sandbox-data-v4";
const SANDBOX_PERSONA_KEY = "ros-local-sandbox-persona-v1";

export const SANDBOX_PERSONAS = [
  { id: "user-local-01", email: "researcher@local.preview", full_name: "Minh Anh", label: "Minh Anh (Đa vai trò: Chủ nhóm · Lead · Member · GVHD)" },
  { id: "user-local-02", email: "gvhd@local.preview", full_name: "PGS.TS Hoàng Nam", label: "PGS.TS Hoàng Nam (Giảng viên hướng dẫn)" },
  { id: "user-local-03", email: "lanhuong@local.preview", full_name: "Lan Hương", label: "Lan Hương (Member Retail · Lead Climate/UX)" },
  { id: "user-local-04", email: "quocbao@local.preview", full_name: "Quốc Bảo", label: "Quốc Bảo (Chỉ đọc Retail · Member/Lead Cloud)" },
] as const;

export function getSandboxPersonaId(): string {
  try {
    return localStorage.getItem(SANDBOX_PERSONA_KEY) || "user-local-01";
  } catch {
    return "user-local-01";
  }
}

export function setSandboxPersonaId(id: string): void {
  try {
    localStorage.setItem(SANDBOX_PERSONA_KEY, id);
  } catch {
    // ignore
  }
}

export function isSandboxAllowed(): boolean {
  const env = String(import.meta.env.VITE_APP_ENV || "").trim().toLowerCase();
  const disabledFlag = String(import.meta.env.VITE_DISABLE_SANDBOX || "").trim().toLowerCase();
  if (env === "production" || disabledFlag === "true" || disabledFlag === "1") {
    return false;
  }
  return true;
}

export function isSandboxEnabled(): boolean {
  if (!isSandboxAllowed()) return false;
  try {
    return localStorage.getItem(SANDBOX_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSandboxEnabled(enabled: boolean): void {
  try {
    if (!isSandboxAllowed()) {
      localStorage.removeItem(SANDBOX_FLAG_KEY);
      return;
    }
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
  const ws1 = "ws-local-01";
  const ws2 = "ws-local-02";
  const ws3 = "ws-local-03";
  const p1 = "proj-local-01";
  const p2 = "proj-local-02";
  const p3 = "proj-local-03";
  const p4 = "proj-local-04";
  const p5 = "proj-local-05";
  const p6 = "proj-local-06";
  const p7 = "proj-local-07";
  const p8 = "proj-local-08";
  const p9 = "proj-local-09";
  const p10 = "proj-local-10";

  const u1 = "user-local-01"; // Minh Anh
  const u2 = "user-local-02"; // PGS.TS Hoàng Nam (GVHD)
  const u3 = "user-local-03"; // Lan Hương
  const u4 = "user-local-04"; // Quốc Bảo
  const u5 = "user-local-05"; // Thảo Vy
  const u6 = "user-local-06"; // Đức Mạnh

  const U = {
    [u1]: { user_id: u1, email: "researcher@local.preview", full_name: "Minh Anh" },
    [u2]: { user_id: u2, email: "gvhd@local.preview", full_name: "PGS.TS Hoàng Nam" },
    [u3]: { user_id: u3, email: "lanhuong@local.preview", full_name: "Lan Hương" },
    [u4]: { user_id: u4, email: "quocbao@local.preview", full_name: "Quốc Bảo" },
    [u5]: { user_id: u5, email: "thaovy@local.preview", full_name: "Thảo Vy" },
    [u6]: { user_id: u6, email: "ducmanh@local.preview", full_name: "Đức Mạnh" },
  };
  const m = (uid: string, role: string) => ({ ...U[uid as keyof typeof U], role });

  const ms1 = "ms-local-01";
  const ms2 = "ms-local-02";
  const ms3 = "ms-local-03";
  const t1 = "task-local-01";
  const ev1 = "ev-local-01";

  const makeTasksForProject = (pid: string, leadId: string, memIds: string[], prefix: string, msId: string | null) => [
    {
      id: `${pid}-t1`,
      project_id: pid,
      milestone_id: msId,
      title: `[${prefix}] Chuẩn hóa tập dữ liệu & pipeline thực nghiệm`,
      description: "Kiểm tra phân phối dữ liệu đầu vào và xử lý ngoại lệ.",
      status: "in_progress",
      priority: "high",
      size: "L",
      assignee_id: memIds[0] ?? leadId,
      start_at: nowIso(-1),
      due_at: nowIso(2),
      is_overdue: false,
    },
    {
      id: `${pid}-t2`,
      project_id: pid,
      milestone_id: msId,
      title: `[${prefix}] Tổng hợp tài liệu liên quan & baseline`,
      description: "Cập nhật các bài báo mới nhất vào bảng tổng hợp.",
      status: "todo",
      priority: "medium",
      size: "M",
      assignee_id: memIds[1] ?? leadId,
      due_at: nowIso(3),
      is_overdue: false,
    },
    {
      id: `${pid}-t3`,
      project_id: pid,
      milestone_id: msId,
      title: `[${prefix}] Kiểm định kết quả & bảng Ablation`,
      description: "So sánh chỉ số với mô hình đối chứng để gửi phản biện.",
      status: "in_review",
      priority: "urgent",
      size: "M",
      assignee_id: leadId,
      due_at: nowIso(1),
      is_overdue: false,
    },
    {
      id: `${pid}-t4`,
      project_id: pid,
      milestone_id: null,
      title: `[${prefix}] Viết phần phương pháp & biểu đồ minh họa`,
      description: "Trình bày sơ đồ kiến trúc và công thức chính.",
      status: "done",
      priority: "low",
      size: "S",
      assignee_id: memIds[2] ?? leadId,
      due_at: nowIso(-2),
      is_overdue: false,
    },
  ];

  return {
    me: {
      id: u1,
      email: "researcher@local.preview",
      full_name: "Minh Anh",
      avatar_url: null,
      is_system_admin: false,
    },
    workspaces: [
      {
        id: ws1,
        name: "AI & Quantitative Lab",
        slug: "ai-quant-lab",
        description: "Nhóm nghiên cứu Trí tuệ nhân tạo & Định lượng",
        my_role: "owner",
      },
      {
        id: ws2,
        name: "Systems & Cloud Research",
        slug: "systems-cloud-lab",
        description: "Nhóm nghiên cứu Hệ thống phân tán & Tối ưu suy luận",
        my_role: "admin",
      },
      {
        id: ws3,
        name: "Human-Centered Computing",
        slug: "hcc-research-lab",
        description: "Nhóm nghiên cứu Tương tác người-máy & Tiếp cận số",
        my_role: "member",
      },
    ],
    workspaceMembers: {
      [ws1]: [m(u1, "owner"), m(u2, "member"), m(u3, "admin"), m(u4, "member"), m(u5, "member")],
      [ws2]: [m(u6, "owner"), m(u1, "admin"), m(u4, "member"), m(u3, "member"), m(u2, "member")],
      [ws3]: [m(u3, "owner"), m(u5, "admin"), m(u1, "member"), m(u2, "member"), m(u6, "member")],
    } as Record<string, Array<{ user_id: string; email: string; full_name: string; role: string }>>,
    projects: [
      // Nhóm 1 (3 đề tài)
      { id: p1, workspace_id: ws1, title: "Dự báo Rủi ro Chuỗi Cung ứng Retail", slug: "retail-risk-2026", description: "Mô hình đồ thị kết hợp chuỗi thời gian cho bán lẻ đa kênh.", status: "active", my_role: "lead" },
      { id: p3, workspace_id: ws1, title: "Mô hình Khí hậu & Chuỗi cung ứng (Climate)", slug: "climate-supply-2026", description: "Đánh giá tác động biến đổi khí hậu lên tuyến vận tải biển.", status: "active", my_role: "member" },
      { id: p4, workspace_id: ws1, title: "Phân tích Hồ sơ Y khoa (Healthcare NLP)", slug: "healthcare-nlp-2026", description: "Trích xuất thực thể lâm sàng tiếng Việt đa tầng.", status: "active", my_role: "supervisor" },
      // Nhóm 2 (3 đề tài)
      { id: p5, workspace_id: ws2, title: "Tối ưu Suy luận Mô hình Biên (Edge Inference)", slug: "edge-inference-2026", description: "Lượng tử hóa 4-bit và lập lịch tác vụ trên thiết bị nhúng.", status: "active", my_role: "lead" },
      { id: p6, workspace_id: ws2, title: "Bộ nhớ đệm Phân tán cho Vector Search", slug: "dist-vector-cache", description: "Giảm độ trễ truy vấn HNSW trên cụm nhiều node.", status: "active", my_role: "member" },
      { id: p7, workspace_id: ws2, title: "Điều phối GPU Đa người dùng (GPU Scheduler)", slug: "gpu-scheduler-2026", description: "Chia sẻ tài nguyên GPU công bằng cho nhóm nghiên cứu.", status: "active", my_role: "viewer" },
      // Nhóm 3 (3 đề tài)
      { id: p8, workspace_id: ws3, title: "Trải nghiệm Nghiên cứu Học thuật (Academic UX)", slug: "academic-ux-2026", description: "Thiết kế không gian tri thức thích ứng theo trách nhiệm.", status: "active", my_role: "member" },
      { id: p9, workspace_id: ws3, title: "Kiểm định Tiếp cận WCAG cho Hệ thống Tri thức", slug: "wcag-audit-2026", description: "Đo lường khả năng truy cập bàn phím và độ tương phản.", status: "active", my_role: "supervisor" },
      { id: p10, workspace_id: ws3, title: "Đồ thị Trích dẫn Khoa học (Citation Graph)", slug: "citation-graph-2026", description: "Trực quan hóa mạng lưới tri thức liên ngành.", status: "active", my_role: "viewer" },
      // Đề tài độc lập
      { id: p2, workspace_id: null, title: "Tổng quan Phương pháp RAG Học thuật", slug: "rag-survey", description: "Đề tài độc lập tổng hợp phương pháp trích xuất tri thức.", status: "active", my_role: "lead" },
    ],
    members: {
      [p1]: [m(u1, "lead"), m(u2, "supervisor"), m(u3, "member"), m(u5, "member"), m(u4, "viewer")],
      [p3]: [m(u3, "lead"), m(u1, "member"), m(u2, "supervisor"), m(u6, "member"), m(u4, "viewer")],
      [p4]: [m(u5, "lead"), m(u1, "supervisor"), m(u3, "member"), m(u6, "member"), m(u4, "viewer")],
      [p5]: [m(u1, "lead"), m(u6, "member"), m(u4, "member"), m(u5, "member"), m(u2, "supervisor")],
      [p6]: [m(u6, "lead"), m(u1, "member"), m(u4, "member"), m(u3, "member"), m(u5, "viewer")],
      [p7]: [m(u4, "lead"), m(u6, "member"), m(u5, "member"), m(u3, "member"), m(u1, "viewer")],
      [p8]: [m(u3, "lead"), m(u1, "member"), m(u5, "member"), m(u6, "member"), m(u2, "supervisor")],
      [p9]: [m(u5, "lead"), m(u1, "supervisor"), m(u3, "member"), m(u4, "member"), m(u6, "viewer")],
      [p10]: [m(u6, "lead"), m(u3, "member"), m(u5, "member"), m(u4, "member"), m(u1, "viewer")],
      [p2]: [m(u1, "lead"), m(u3, "member"), m(u5, "member"), m(u4, "viewer"), m(u2, "supervisor")],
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
      [ws1]: [
        {
          id: "lib-ws-01",
          scope_type: "workspace",
          workspace_id: ws1,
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
          owner_id: u1,
          shared_with: [] as string[],
          storage_provider: "researchos",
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
          owner_id: u1,
          shared_with: [] as string[],
          storage_provider: "researchos",
        },
        {
          id: "res-local-private",
          project_id: p1,
          kind: "resource",
          resource_type: "doc",
          title: "Ghi chú dữ liệu nội bộ (Chia sẻ riêng Lan Hương)",
          description: "Tài liệu nháp chỉ chia sẻ riêng cho Lan Hương, thành viên khác không thấy.",
          external_provider: null,
          external_url: null,
          share_scope: "restricted",
          is_pinned: false,
          current_version_id: null,
          owner_id: u1,
          shared_with: [u3],
          storage_provider: "researchos",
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
        { id: ms1, project_id: p1, title: "Chốt Baseline & Ablation", description: "Hoàn thiện bảng đối chiếu trước buổi họp GVHD", due_at: nowIso(5), status: "active" },
        { id: ms2, project_id: p1, title: "Nộp bản thảo vòng 1", description: "Gửi bản thảo hoàn chỉnh cho GVHD phản biện", due_at: nowIso(11), status: "active" },
      ],
      [p2]: [{ id: ms3, project_id: p2, title: "Hoàn thành tổng hợp 15 bài báo RAG", description: "Đủ 3 nhánh GraphRAG, Hybrid, Adaptive", due_at: nowIso(7), status: "active" }],
      [p3]: [{ id: "ms-climate-01", project_id: p3, title: "Chốt bộ dữ liệu khí hậu 2020–2025", description: "Đồng bộ trạm đo khu vực Đông Nam Á", due_at: nowIso(4), status: "active" }],
      [p4]: [{ id: "ms-health-01", project_id: p4, title: "Đánh giá F1 thực thể lâm sàng", description: "Báo cáo lỗi nhận diện viết tắt y khoa", due_at: nowIso(6), status: "active" }],
      [p5]: [{ id: "ms-edge-01", project_id: p5, title: "Benchmark INT4 trên Jetson Orin", description: "Đo độ trễ p95 và mức tiêu thụ điện", due_at: nowIso(5), status: "active" }],
      [p6]: [],
      [p7]: [],
      [p8]: [],
      [p9]: [],
      [p10]: [],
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
          start_at: nowIso(-1),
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
          assignee_id: u3,
          due_at: nowIso(4),
          is_overdue: false,
        },
        {
          id: "task-local-03",
          project_id: p1,
          milestone_id: ms1,
          title: "Rà soát hàm mất mát Zero-inflated với GVHD",
          description: "Tổng hợp 2 phương án Tweedie và Hurdle NB.",
          status: "in_review",
          priority: "urgent",
          size: "M",
          assignee_id: u5,
          due_at: nowIso(1),
          is_overdue: false,
        },
        {
          id: "task-local-04",
          project_id: p1,
          milestone_id: ms2,
          title: "Viết script trực quan hóa chuỗi đứt gãy kho",
          description: "Xuất SVG biểu đồ cho phần thực nghiệm.",
          status: "blocked",
          priority: "high",
          size: "S",
          assignee_id: u1,
          due_at: nowIso(3),
          is_overdue: false,
        },
      ],
      [p2]: makeTasksForProject(p2, u1, [u3, u5, u1], "RAG", ms3),
      [p3]: [
        {
          id: "task-climate-01",
          project_id: p3,
          milestone_id: "ms-climate-01",
          title: "Thu thập dữ liệu lượng mưa & cảng biển 2020–2025",
          description: "Chuẩn hóa chuỗi thời gian theo tuần cho khu vực Đông Nam Á.",
          status: "in_progress",
          priority: "high",
          size: "M",
          assignee_id: u1,
          start_at: nowIso(0),
          due_at: nowIso(3),
          is_overdue: false,
        },
        {
          id: "task-climate-02",
          project_id: p3,
          milestone_id: "ms-climate-01",
          title: "Tổng hợp mô hình rủi ro tuyến vận tải (Lan Hương)",
          description: "Chờ rà soát kịch bản cực đoan.",
          status: "in_review",
          priority: "medium",
          size: "L",
          assignee_id: u3,
          due_at: nowIso(5),
          is_overdue: false,
        },
        {
          id: "task-climate-03",
          project_id: p3,
          milestone_id: null,
          title: "Kiểm định sai số dự báo bão theo mùa",
          description: "Đối chiếu kết quả với trạm khí tượng.",
          status: "todo",
          priority: "medium",
          size: "M",
          assignee_id: u6,
          due_at: nowIso(2),
          is_overdue: false,
        },
      ],
      [p4]: makeTasksForProject(p4, u5, [u3, u6, u5], "NLP", "ms-health-01"),
      [p5]: makeTasksForProject(p5, u1, [u6, u4, u5], "EDGE", "ms-edge-01"),
      [p6]: makeTasksForProject(p6, u6, [u1, u4, u3], "CACHE", null),
      [p7]: makeTasksForProject(p7, u4, [u6, u5, u3], "GPU", null),
      [p8]: makeTasksForProject(p8, u3, [u1, u5, u6], "UX", null),
      [p9]: makeTasksForProject(p9, u5, [u3, u4, u5], "WCAG", null),
      [p10]: makeTasksForProject(p10, u6, [u3, u5, u4], "CITE", null),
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
          invited_user_ids: [u1, u2, u3, u5],
          required_member_ids: [u1, u2],
          responses: {
            [u1]: { slots: ["Thứ 5 14:00", "Thứ 6 10:00"], status: "available" as const, responded_at: nowIso(-1) },
            [u2]: { slots: ["Thứ 5 14:00"], status: "available" as const, responded_at: nowIso(-1) },
          },
        },
      ],
      [p2]: [],
    } as Record<string, Array<{
      id: string;
      project_id: string;
      title: string;
      candidate_slots: string[];
      status: string;
      response_count: number;
      invited_user_ids?: string[];
      required_member_ids?: string[];
      responses?: Record<string, { slots: string[]; status: "available" | "unavailable"; responded_at: string }>;
    }>>,
    minutes: {} as Record<string, unknown>,
    notifications: [
      {
        id: "not-local-01",
        project_id: p1,
        recipient_id: u1,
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
        recipient_id: u1,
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
      {
        id: "not-local-gvhd-01",
        project_id: p1,
        recipient_id: u2,
        category: "inbox_action",
        event_type: "review_requested",
        title: "Đề tài Retail chờ phản biện: Notebook Baseline v2.1",
        body: "Minh Anh đã gửi Notebook Baseline v2.1 để xin ý kiến đánh giá.",
        target_type: "review",
        target_id: "rev-local-01",
        read_at: null,
        resolved_at: null,
        created_at: nowIso(0),
      },
    ] as Array<{
      id: string;
      project_id: string;
      recipient_id?: string | null;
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

  const avatarMap = (state as unknown as { avatars?: Record<string, string | null> }).avatars ?? {};
  const activePersonaId = getSandboxPersonaId();
  const personaObj = SANDBOX_PERSONAS.find((x) => x.id === activePersonaId);
  const currentUser = personaObj
    ? {
        id: personaObj.id,
        email: personaObj.email,
        full_name: personaObj.full_name,
        avatar_url: avatarMap[personaObj.id] ?? null,
        is_system_admin: false,
      }
    : { ...state.me, avatar_url: avatarMap[state.me.id] ?? state.me.avatar_url ?? null };

  if (cleanPath === "/health") return { status: "ok", service: "local-sandbox", version: "preview" } as T;
  const getPersonalLib = (uid = currentUser.id): Array<Record<string, unknown>> => {
    const sAny = state as unknown as Record<string, unknown>;
    let byUser = sAny.personalLibraryByUser as Record<string, Array<Record<string, unknown>>> | undefined;
    if (!byUser) {
      byUser = { [u1IdFallback()]: (state.personalLibrary ?? []) as Array<Record<string, unknown>> };
      sAny.personalLibraryByUser = byUser;
    }
    return byUser[uid] ?? [];
  };
  const setPersonalLib = (next: Array<Record<string, unknown>>, uid = currentUser.id) => {
    const sAny = state as unknown as Record<string, unknown>;
    const byUser = (sAny.personalLibraryByUser as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
    byUser[uid] = next;
    sAny.personalLibraryByUser = byUser;
  };
  function u1IdFallback() {
    return state.me.id;
  }

  const attachLinkedScopes = (items: Array<Record<string, unknown>>) => {
    const pLib = getPersonalLib();
    const wLib = (state.workspaceLibrary ?? {}) as Record<string, Array<Record<string, unknown>>>;
    const permsMap = ((state as unknown as Record<string, unknown>).libraryPermissions ?? {}) as Record<
      string,
      Array<{ user_id: string; full_name: string; granted_at: string; revoked_at?: string | null }>
    >;
    const reqList = ((state as unknown as Record<string, unknown>).libraryEditRequests ?? []) as Array<{
      id: string;
      library_entry_id: string;
      requester_id: string;
      requester_name: string;
      owner_id: string;
      owner_name: string;
      reason: string | null;
      status: "pending" | "approved" | "rejected" | "cancelled";
      created_at: string;
      decided_at: string | null;
    }>;
    const uid = currentUser.id;
    const userName = (id: string) =>
      Object.values(state.members)
        .flat()
        .find((m) => m.user_id === id)?.full_name ??
      Object.values(state.workspaceMembers ?? {})
        .flat()
        .find((m) => m.user_id === id)?.full_name ??
      (id === currentUser.id ? currentUser.full_name : "Thành viên");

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

      const entryId = String(item.id ?? "");
      const scopeType = String(item.scope_type ?? (item.project_id ? "project" : item.workspace_id ? "workspace" : "personal"));
      const addedBy = String(item.added_by ?? (scopeType === "personal" ? uid : "user-local-03"));
      const activeEditors = (permsMap[entryId] ?? []).filter((p) => !p.revoked_at);
      const isPersonal = scopeType === "personal";
      const isOwner = addedBy === uid;
      const hasGrant = activeEditors.some((p) => p.user_id === uid);
      const canEdit = isPersonal || isOwner || hasGrant;
      const projRole = item.project_id
        ? (state.members[String(item.project_id)] ?? []).find((m) => m.user_id === uid)?.role
        : undefined;
      const wsRole = item.workspace_id
        ? (state.workspaceMembers?.[String(item.workspace_id)] ?? []).find((m) => m.user_id === uid)?.role
        : undefined;
      const isManager = (scopeType === "project" && projRole === "lead") || (scopeType === "workspace" && (wsRole === "owner" || wsRole === "admin"));
      const canDelete = canEdit || isManager;
      const canManageAccess = !isPersonal && isOwner;
      const canRequestEdit = !isPersonal && !canEdit;
      const pendingReq = !canEdit
        ? reqList.find((r) => r.library_entry_id === entryId && r.requester_id === uid && r.status === "pending")
        : undefined;

      return {
        ...item,
        added_by: addedBy,
        added_by_name: userName(addedBy),
        linked_scopes: linked,
        can_edit: canEdit,
        can_delete: canDelete,
        can_manage_access: canManageAccess,
        can_request_edit: canRequestEdit,
        my_edit_request: pendingReq
          ? { id: pendingReq.id, status: pendingReq.status, reason: pendingReq.reason, created_at: pendingReq.created_at }
          : null,
        editors: canManageAccess
          ? activeEditors.map((p) => ({ user_id: p.user_id, full_name: p.full_name, granted_at: p.granted_at }))
          : [],
      };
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
    return attachLinkedScopes(getPersonalLib()) as T;
  }
  if (cleanPath === "/library/personal" && method === "POST") {
    const entry = {
      id: makeId("lib-p"),
      scope_type: "personal",
      workspace_id: null,
      project_id: null,
      paper_id: makeId("pap"),
      added_by: currentUser.id,
      doi: (body.doi as string) ?? null,
      title: String(body.title ?? "Tài liệu mới"),
      authors: (body.authors as string[]) ?? ["Tác giả"],
      venue: (body.venue as string) ?? null,
      published_year: (body.published_year as number) ?? 2025,
      reading_status: "unread",
      assigned_to: null,
      tags: [],
      is_pinned: Boolean(body.is_pinned),
      private_notes: null,
      research_gap: null,
      methodology: null,
      dataset_used: null,
      key_findings: null,
    };
    setPersonalLib([entry, ...getPersonalLib()]);
    saveState(state);
    return attachLinkedScopes([entry])[0] as T;
  }
  const personalMat = cleanPath.match(/^\/library\/personal\/([^/]+)\/matrix$/);
  if (personalMat && method === "PATCH") {
    const list = getPersonalLib();
    const found = list.find((e) => e.id === personalMat[1]);
    if (!found) throw new Error("Không tìm thấy tài liệu cá nhân.");
    Object.assign(found, body);
    saveState(state);
    return attachLinkedScopes([found])[0] as T;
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
      if (!found) throw new Error("Không tìm thấy tài liệu.");
      const enriched = attachLinkedScopes([found])[0] as Record<string, unknown>;
      if (!enriched.can_edit) throw new Error("Bạn chỉ có quyền xem tài liệu này. Hãy xin quyền chỉnh sửa từ người đăng.");
      Object.assign(found, body);
      saveState(state);
      return attachLinkedScopes([found])[0] as T;
    }
  }

  const allLibraryEntries = (): Array<Record<string, unknown>> => [
    ...getPersonalLib(),
    ...Object.values(state.workspaceLibrary ?? {}).flat(),
    ...Object.values(state.library).flat().map((x) => x as Record<string, unknown>),
  ];

  const entryDetailMatch = cleanPath.match(/^\/library\/entries\/([^/]+)$/);
  if (entryDetailMatch && method === "GET") {
    const found = allLibraryEntries().find((x) => x.id === entryDetailMatch[1]);
    if (!found) throw new Error("Không tìm thấy tài liệu.");
    return attachLinkedScopes([found])[0] as T;
  }
  if (entryDetailMatch && method === "DELETE") {
    const eid = entryDetailMatch[1];
    const found = allLibraryEntries().find((x) => x.id === eid);
    if (!found) throw new Error("Không tìm thấy tài liệu.");
    const enriched = attachLinkedScopes([found])[0] as Record<string, unknown>;
    if (!enriched.can_delete) throw new Error("Bạn không có quyền xóa tài liệu này khỏi thư viện.");
    setPersonalLib(getPersonalLib().filter((x) => x.id !== eid));
    Object.keys(state.workspaceLibrary ?? {}).forEach((wid) => {
      const wMap = state.workspaceLibrary as Record<string, Array<Record<string, unknown>>>;
      wMap[wid] = (wMap[wid] ?? []).filter((x) => x.id !== eid);
    });
    Object.keys(state.library).forEach((pid2) => {
      state.library[pid2] = state.library[pid2].filter((x) => (x as { id: string }).id !== eid);
    });
    saveState(state);
    return undefined as T;
  }

  const reqCreateMatch = cleanPath.match(/^\/library\/entries\/([^/]+)\/edit-requests$/);
  if (reqCreateMatch && method === "POST") {
    const eid = reqCreateMatch[1];
    const found = allLibraryEntries().find((x) => x.id === eid);
    if (!found) throw new Error("Không tìm thấy tài liệu.");
    const enriched = attachLinkedScopes([found])[0] as Record<string, unknown>;
    if (enriched.can_edit) throw new Error("Bạn đã có quyền chỉnh sửa tài liệu này.");
    const sAny = state as unknown as Record<string, unknown>;
    const reqs = (sAny.libraryEditRequests as Array<Record<string, unknown>> | undefined) ?? [];
    if (reqs.some((r) => r.library_entry_id === eid && r.requester_id === currentUser.id && r.status === "pending")) {
      throw new Error("Bạn đã gửi yêu cầu và đang chờ cấp quyền.");
    }
    const reqId = makeId("lib-req");
    const newReq = {
      id: reqId,
      library_entry_id: eid,
      paper_title: String(found.title ?? "Tài liệu"),
      scope_type: String(found.scope_type ?? "project"),
      scope_label: found.workspace_id
        ? `Thư viện nhóm · ${state.workspaces.find((w) => w.id === found.workspace_id)?.name ?? ""}`
        : `Thư viện đề tài · ${state.projects.find((p) => p.id === found.project_id)?.title ?? ""}`,
      workspace_id: (found.workspace_id as string | null) ?? null,
      project_id: (found.project_id as string | null) ?? null,
      requester_id: currentUser.id,
      requester_name: currentUser.full_name,
      owner_id: String(enriched.added_by),
      owner_name: String(enriched.added_by_name ?? "Người đăng"),
      reason: (body.reason as string | null) ?? null,
      status: "pending",
      created_at: new Date().toISOString(),
      decided_at: null,
      can_decide: String(enriched.added_by) === currentUser.id,
      can_cancel: true,
      warning_includes_delete: true,
    };
    sAny.libraryEditRequests = [newReq, ...reqs];
    state.notifications = [
      {
        id: makeId("notif"),
        project_id: String(found.project_id ?? "proj-local-01"),
        category: "inbox_action",
        event_type: "library_edit_requested",
        title: `${currentUser.full_name} xin quyền chỉnh sửa tài liệu “${String(found.title ?? "")}”`,
        body: (body.reason as string | null) ?? newReq.scope_label,
        target_type: "library_edit_request",
        target_id: reqId,
        read_at: null,
        resolved_at: null,
        created_at: new Date().toISOString(),
      },
      ...state.notifications,
    ];
    saveState(state);
    return newReq as T;
  }

  const reqActionMatch = cleanPath.match(/^\/library\/edit-requests\/([^/]+)(?:\/(cancel|approve|reject))?$/);
  if (reqActionMatch) {
    const [, reqId, action] = reqActionMatch;
    const sAny = state as unknown as Record<string, unknown>;
    const reqs = (sAny.libraryEditRequests as Array<Record<string, unknown>> | undefined) ?? [];
    const req = reqs.find((r) => r.id === reqId);
    if (!req) throw new Error("Không tìm thấy yêu cầu.");
    if (method === "GET" && !action) {
      return {
        ...req,
        can_decide: req.status === "pending" && req.owner_id === currentUser.id,
        can_cancel: req.status === "pending" && req.requester_id === currentUser.id,
        warning_includes_delete: true,
      } as T;
    }
    if (method === "POST" && action === "cancel") {
      req.status = "cancelled";
      req.decided_at = new Date().toISOString();
      state.notifications = state.notifications.map((n) =>
        n.target_type === "library_edit_request" && n.target_id === reqId ? { ...n, resolved_at: new Date().toISOString() } : n
      );
      saveState(state);
      return { ...req, can_decide: false, can_cancel: false } as T;
    }
    if (method === "POST" && (action === "approve" || action === "reject")) {
      if (req.owner_id !== currentUser.id) throw new Error("Chỉ người đăng tài liệu mới có quyền duyệt.");
      const now = new Date().toISOString();
      req.status = action === "approve" ? "approved" : "rejected";
      req.decided_at = now;
      if (action === "approve") {
        const permsMap = (sAny.libraryPermissions as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
        const eid = String(req.library_entry_id);
        permsMap[eid] = [
          ...(permsMap[eid] ?? []).filter((p) => p.user_id !== req.requester_id || p.revoked_at),
          { user_id: req.requester_id, full_name: req.requester_name, granted_at: now, revoked_at: null },
        ];
        sAny.libraryPermissions = permsMap;
      }
      state.notifications = state.notifications.map((n) =>
        n.target_type === "library_edit_request" && n.target_id === reqId ? { ...n, read_at: n.read_at ?? now, resolved_at: now } : n
      );
      saveState(state);
      return { ...req, can_decide: false, can_cancel: false } as T;
    }
  }

  const revokeMatch = cleanPath.match(/^\/library\/entries\/([^/]+)\/permissions\/([^/]+)$/);
  if (revokeMatch && method === "DELETE") {
    const [, eid, targetUid] = revokeMatch;
    const sAny = state as unknown as Record<string, unknown>;
    const permsMap = (sAny.libraryPermissions as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
    permsMap[eid] = (permsMap[eid] ?? []).map((p) =>
      p.user_id === targetUid && !p.revoked_at ? { ...p, revoked_at: new Date().toISOString() } : p
    );
    sAny.libraryPermissions = permsMap;
    saveState(state);
    return undefined as T;
  }

  if (cleanPath === "/storage/oauth/google/status" && method === "GET") {
    return { oauth_configured: false, status: "not_configured", account_email: null, scopes: [] } as T;
  }

  const wsStorageMatch = cleanPath.match(/^\/workspaces\/([^/]+)\/storage-config$/);
  if (wsStorageMatch) {
    return {
      scope_type: "workspace",
      workspace_id: wsStorageMatch[1],
      project_id: null,
      inherit_workspace: false,
      inherited_from_workspace: false,
      provider: "researchos",
      drive_kind: null,
      drive_id: null,
      drive_name: null,
      root_folder_id: null,
      root_folder_name: null,
      connected_account_email: null,
      connection_status: "not_configured",
      quota_used_bytes: null,
      quota_limit_bytes: null,
      oauth_available: false,
    } as T;
  }

  const promMatch = cleanPath.match(/^\/resources\/([^/]+)\/promote-shared$/);
  if (promMatch && method === "POST") {
    const rid = promMatch[1];
    for (const pidKey of Object.keys(state.resources)) {
      const list = state.resources[pidKey] as Array<Record<string, unknown>>;
      const src = list.find((r) => r.id === rid);
      if (src) {
        const shared = { ...src, id: makeId("res"), share_scope: "project", is_pinned: true };
        state.resources[pidKey] = [shared, ...list];
        saveState(state);
        return shared as T;
      }
    }
    throw new Error("Không tìm thấy tài nguyên.");
  }

  const copyMatch = cleanPath.match(/^\/library\/entries\/([^/]+)\/copy$/);
  if (copyMatch && method === "POST") {
    const sourceId = copyMatch[1];
    const allSources: Array<Record<string, unknown>> = [
      ...getPersonalLib(),
      ...Object.values(state.workspaceLibrary ?? {}).flat(),
      ...Object.values(state.library).flat().map((x) => x as Record<string, unknown>),
    ];
    const src = allSources.find((x) => x.id === sourceId);
    if (!src) throw new Error("Không tìm thấy tài liệu nguồn.");
    const tScope = String(body.target_scope ?? "personal");
    const tId = (body.target_id as string) ?? null;

    if (tScope === "personal") {
      const curPersonal = getPersonalLib();
      if (curPersonal.some((x) => x.paper_id === src.paper_id)) {
        throw new Error("Tài liệu này đã có trong thư viện cá nhân.");
      }
      const copied = {
        ...src,
        id: makeId("lib-p"),
        scope_type: "personal",
        workspace_id: null,
        project_id: null,
        added_by: currentUser.id,
        reading_status: "unread",
        assigned_to: null,
        private_notes: null,
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      setPersonalLib([copied, ...curPersonal]);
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

  if (cleanPath === "/me") return currentUser as T;
  if (cleanPath === "/auth/sync") {
    if (method === "POST" && body) {
      const next = { ...avatarMap };
      if ("avatar_url" in body) next[currentUser.id] = (body.avatar_url as string | null) ?? null;
      (state as unknown as { avatars: Record<string, string | null> }).avatars = next;
      if (typeof body.full_name === "string" && body.full_name.trim() && currentUser.id === state.me.id) {
        state.me.full_name = body.full_name.trim();
      }
      saveState(state);
      return { ...currentUser, avatar_url: next[currentUser.id] ?? null } as T;
    }
    return currentUser as T;
  }

  if (cleanPath === "/workspaces" && method === "GET") {
    const wsMembersMap = (state as unknown as { workspaceMembers?: Record<string, Array<{ user_id: string; role: string }>> }).workspaceMembers ?? {};
    const scoped = state.workspaces
      .map((ws) => {
        const mems = wsMembersMap[ws.id];
        if (!mems) return ws;
        const found = mems.find((x) => x.user_id === currentUser.id);
        return found ? { ...ws, my_role: found.role } : null;
      })
      .filter(Boolean);
    return scoped as T;
  }
  if (cleanPath === "/workspaces" && method === "POST") {
    const ws = {
      id: makeId("ws"),
      name: String(body.name ?? "Nhóm mới"),
      slug: String(body.slug ?? "new-ws"),
      description: (body.description as string) ?? null,
      my_role: "owner",
    };
    state.workspaces.unshift(ws);
    if ((state as unknown as { workspaceMembers?: Record<string, Array<{ user_id: string; email: string; full_name: string; role: string }>> }).workspaceMembers) {
      (state as unknown as { workspaceMembers: Record<string, Array<{ user_id: string; email: string; full_name: string; role: string }>> }).workspaceMembers[ws.id] = [
        { user_id: currentUser.id, email: currentUser.email, full_name: currentUser.full_name, role: "owner" },
      ];
    }
    saveState(state);
    return ws as T;
  }

  if (cleanPath === "/projects" && method === "GET") {
    const wsId = params.get("workspace_id");
    const standalone = params.get("standalone") === "true";
    const list = state.projects
      .map((p) => {
        const mems = state.members[p.id] ?? [];
        const found = mems.find((x) => x.user_id === currentUser.id);
        if (!found) return null;
        return { ...p, my_role: found.role };
      })
      .filter((p): p is NonNullable<typeof p> => {
        if (!p) return false;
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
    state.members[proj.id] = [{ user_id: currentUser.id, email: currentUser.email, full_name: currentUser.full_name, role: "lead" }];
    saveState(state);
    return proj as T;
  }

  const getUserProjectRole = (pid: string): string | null => {
    const mem = (state.members[pid] ?? []).find((m) => m.user_id === currentUser.id);
    if (mem) return mem.role;
    return null;
  };
  const canAccessProject = (pid: string): boolean => Boolean(getUserProjectRole(pid));
  const hasTaskContextualAccess = (resourceId: string, pid: string, uid = currentUser.id): boolean => {
    const sAny = state as unknown as Record<string, unknown>;
    const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
    const links = (lMap[pid] ?? []).filter(
      (l) => l.source_type === "task" && l.target_id === resourceId && l.grant_contextual === true
    );
    if (links.length === 0) return false;
    const tasks = (state.tasks[pid] ?? []) as Array<Record<string, unknown>>;
    return links.some((l) => {
      const task = tasks.find((t) => t.id === l.source_id);
      return Boolean(
        task &&
          task.assignee_id === uid &&
          !task.deleted_at &&
          !task.is_archived &&
          task.status !== "cancelled"
      );
    });
  };
  const canViewResourceItem = (r: Record<string, unknown>, pid: string): boolean => {
    const role = getUserProjectRole(pid);
    if (!role) return false;
    const scope = String(r.share_scope ?? "project");
    const ownerId = String(r.owner_id ?? r.uploaded_by ?? r.created_by ?? "");
    const sharedWith = Array.isArray(r.shared_with) ? (r.shared_with as string[]) : [];
    const rid = String(r.id ?? "");
    if (scope === "restricted") {
      return ownerId === currentUser.id || sharedWith.includes(currentUser.id) || hasTaskContextualAccess(rid, pid);
    }
    if (scope === "lead_only") {
      return role === "lead";
    }
    if (role === "supervisor") {
      return scope === "shared_with_supervisor";
    }
    return true;
  };
  const enrichResourceItem = (r: Record<string, unknown>, pid: string) => {
    const role = getUserProjectRole(pid);
    const ownerId = String(r.owner_id ?? r.uploaded_by ?? r.created_by ?? "");
    const sharedWith = Array.isArray(r.shared_with) ? (r.shared_with as string[]) : [];
    const isOwner = ownerId === currentUser.id;
    return {
      ...r,
      owner_id: ownerId || null,
      shared_with: sharedWith,
      can_edit: isOwner || role === "lead",
      can_delete: isOwner || role === "lead",
      can_share: isOwner || role === "lead",
      is_shared_with_me: !isOwner && (sharedWith.includes(currentUser.id) || hasTaskContextualAccess(String(r.id ?? ""), pid)),
    };
  };

  const projMatch = cleanPath.match(/^\/projects\/([^/]+)(.*)$/);
  if (projMatch) {
    const pid = projMatch[1];
    const sub = projMatch[2];
    const currentRole = getUserProjectRole(pid);
    if (!currentRole) {
      throw new Error("Bạn không có quyền truy cập đề tài này.");
    }
    const assertCanWriteProject = () => {
      if (currentRole !== "lead" && currentRole !== "member") {
        throw new Error("Bạn chỉ có quyền xem trong đề tài này.");
      }
    };

    if (sub === "" && method === "PATCH") {
      const p = state.projects.find((x) => x.id === pid);
      if (!p) throw new Error("Không tìm thấy đề tài.");
      if (typeof body.status === "string") p.status = body.status;
      if (typeof body.title === "string") p.title = body.title;
      if ("description" in body) p.description = String(body.description ?? "");
      saveState(state);
      return p as T;
    }
    if (sub === "/archive" && method === "PATCH") {
      const p = state.projects.find((x) => x.id === pid);
      if (p) p.status = "archived";
      saveState(state);
      return p as T;
    }
    if (sub === "/members" && method === "GET")
      return ((state.members[pid] ?? []) as Array<{ user_id: string; email: string; full_name: string; role: string }>).map(
        (m) => ({ ...m, avatar_url: avatarMap[m.user_id] ?? null })
      ) as T;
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
      assertCanWriteProject();
      const entry = {
        id: makeId("lib"),
        scope_type: "project",
        project_id: pid,
        paper_id: makeId("pap"),
        added_by: currentUser.id,
        doi: (body.doi as string) ?? null,
        title: String(body.title ?? "Tài liệu mới"),
        authors: (body.authors as string[]) ?? ["Tác giả"],
        venue: (body.venue as string) ?? null,
        published_year: (body.published_year as number) ?? 2025,
        reading_status: "unread",
        tags: [],
        is_pinned: Boolean(body.is_pinned),
        research_gap: null,
        methodology: null,
        dataset_used: null,
        key_findings: null,
      };
      state.library[pid] = [entry, ...(state.library[pid] ?? [])];
      saveState(state);
      return attachLinkedScopes([entry])[0] as T;
    }
    const matMatch = sub.match(/^\/library\/([^/]+)\/matrix$/);
    if (matMatch && method === "PATCH") {
      const eid = matMatch[1];
      const list = (state.library[pid] ?? []) as Array<Record<string, unknown>>;
      const found = list.find((e) => e.id === eid);
      if (!found) throw new Error("Không tìm thấy tài liệu.");
      const enriched = attachLinkedScopes([found])[0] as Record<string, unknown>;
      if (!enriched.can_edit) throw new Error("Bạn chỉ có quyền xem tài liệu này. Hãy xin quyền chỉnh sửa từ người đăng.");
      Object.assign(found, body);
      saveState(state);
      return attachLinkedScopes([found])[0] as T;
    }

    if (sub === "/storage-config") {
      return {
        scope_type: "project",
        workspace_id: state.projects.find((p) => p.id === pid)?.workspace_id ?? null,
        project_id: pid,
        inherit_workspace: true,
        inherited_from_workspace: true,
        provider: "researchos",
        drive_kind: null,
        drive_id: null,
        drive_name: null,
        root_folder_id: null,
        root_folder_name: null,
        connected_account_email: null,
        connection_status: "not_configured",
        quota_used_bytes: null,
        quota_limit_bytes: null,
        oauth_available: false,
      } as T;
    }

    if (sub === "/folders") {
      const sAny = state as unknown as Record<string, unknown>;
      const fMap = (sAny.resourceFolders as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
      if (method === "GET") return (fMap[pid] ?? []) as T;
      if (method === "POST") {
        const folder = {
          id: makeId("fld"),
          scope_type: "project",
          project_id: pid,
          parent_id: (body.parent_id as string | null) ?? null,
          name: String(body.name ?? "Thư mục mới"),
          created_at: nowIso(0),
        };
        fMap[pid] = [...(fMap[pid] ?? []), folder];
        sAny.resourceFolders = fMap;
        saveState(state);
        return folder as T;
      }
    }

    if (sub === "/links") {
      const sAny = state as unknown as Record<string, unknown>;
      const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
      const list = lMap[pid] ?? [];
      if (method === "GET") {
        const st = params.get("source_type");
        const sid = params.get("source_id");
        return list
          .filter((l) => (!st || l.source_type === st) && (!sid || l.source_id === sid))
          .map((l) => ({
            ...l,
            resource: ((state.resources[pid] ?? []) as Array<Record<string, unknown>>).find((r) => r.id === l.target_id) ?? null,
          })) as T;
      }
      if (method === "POST") {
        const link = {
          id: makeId("lnk"),
          project_id: pid,
          source_type: String(body.source_type ?? "task"),
          source_id: String(body.source_id ?? ""),
          target_type: "resource",
          target_id: String(body.target_id ?? ""),
          relation: String(body.relation ?? "attachment"),
          created_at: nowIso(0),
          resource: ((state.resources[pid] ?? []) as Array<Record<string, unknown>>).find((r) => r.id === body.target_id) ?? null,
        };
        lMap[pid] = [...list, link];
        sAny.resourceLinks = lMap;
        saveState(state);
        return link as T;
      }
    }
    const delLinkMatch = sub.match(/^\/links\/([^/]+)$/);
    if (delLinkMatch && method === "DELETE") {
      const sAny = state as unknown as Record<string, unknown>;
      const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
      lMap[pid] = (lMap[pid] ?? []).filter((l) => l.id !== delLinkMatch[1]);
      sAny.resourceLinks = lMap;
      saveState(state);
      return undefined as T;
    }

    if (sub === "/resources" && method === "GET") {
      const list = (state.resources[pid] ?? []) as Array<Record<string, unknown>>;
      return list.filter((r) => canViewResourceItem(r, pid)).map((r) => enrichResourceItem(r, pid)) as T;
    }
    if (sub === "/resources" && method === "POST") {
      assertCanWriteProject();
      const res = {
        id: makeId("res"),
        project_id: pid,
        kind: (body.kind as string) ?? "resource",
        resource_type: String(body.resource_type ?? "link"),
        title: String(body.title ?? "Tài nguyên mới"),
        description: (body.description as string | null) ?? null,
        external_provider: (body.external_provider as string | null) ?? null,
        external_url: (body.external_url as string | null) ?? null,
        storage_provider: String(body.storage_provider ?? "researchos"),
        share_scope: String(body.share_scope ?? "project"),
        is_pinned: Boolean(body.is_pinned),
        current_version_id: null,
        owner_id: currentUser.id,
        uploaded_by: currentUser.id,
        shared_with: Array.isArray(body.shared_with) ? (body.shared_with as string[]) : [],
      };
      state.resources[pid] = [res, ...(state.resources[pid] ?? [])];
      saveState(state);
      return enrichResourceItem(res, pid) as T;
    }
    const resPatchMatch = sub.match(/^\/resources\/([^/]+)$/);
    if (resPatchMatch && method === "PATCH") {
      const rid = resPatchMatch[1];
      const list = (state.resources[pid] ?? []) as Array<Record<string, unknown>>;
      const target = list.find((r) => r.id === rid);
      if (!target) throw new Error("Không tìm thấy tài nguyên.");
      const ownerId = String(target.owner_id ?? target.uploaded_by ?? target.created_by ?? "");
      if (ownerId !== currentUser.id && currentRole !== "lead") {
        throw new Error("Bạn không có quyền chỉnh sửa hoặc chia sẻ tài nguyên này.");
      }
      if (typeof body.share_scope === "string") target.share_scope = body.share_scope;
      if (Array.isArray(body.shared_with)) target.shared_with = body.shared_with;
      if ("is_pinned" in body) target.is_pinned = Boolean(body.is_pinned);
      if (typeof body.title === "string") target.title = body.title;
      if ("description" in body) target.description = body.description ?? null;
      saveState(state);
      return enrichResourceItem(target, pid) as T;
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
          author_id: currentUser.id,
          author_name: currentUser.full_name,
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
        task_id: (body.task_id as string) ?? null,
        issue_id: (body.issue_id as string) ?? null,
        request_kind: String(body.request_kind ?? "review"),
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

    const hydrateTask = (t: Record<string, unknown>) => {
      const sAny = state as unknown as Record<string, unknown>;
      const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
      const taskLinks = (lMap[pid] ?? []).filter((l) => l.source_type === "task" && l.source_id === t.id);
      const mapLink = (l: Record<string, unknown>) => {
        const res = ((state.resources[pid] ?? []) as Array<Record<string, unknown>>).find((r) => r.id === l.target_id);
        if (!res || !canViewResourceItem(res, pid)) return null;
        return {
          link_id: String(l.id),
          resource_id: String(l.target_id),
          title: String(res.title ?? "Tài nguyên"),
          resource_type: String(res.resource_type ?? "other"),
          relation: String(l.relation ?? "input"),
          storage_provider: String(res.storage_provider ?? "researchos"),
          external_url: (res.external_url as string | null) ?? null,
          availability_status: "available",
          submission_state: (l.submission_state as string | null) ?? null,
        };
      };
      return {
        ...t,
        input_resources: taskLinks.filter((l) => l.relation !== "deliverable").map(mapLink).filter(Boolean),
        deliverable_resources: taskLinks.filter((l) => l.relation === "deliverable").map(mapLink).filter(Boolean),
      };
    };

    const pushTaskAssignedNotification = (task: Record<string, unknown>) => {
      const assigneeId = task.assignee_id as string | null;
      if (!assigneeId || assigneeId === currentUser.id) return;
      state.notifications.unshift({
        id: makeId("not"),
        project_id: pid,
        recipient_id: assigneeId,
        category: "inbox_action",
        event_type: "task_assigned",
        title: `${currentUser.full_name} đã giao nhiệm vụ: ${String(task.title ?? "Nhiệm vụ")}`,
        body: (task.description as string | null) ?? "Bấm để xem nội dung công việc và tài nguyên liên quan.",
        target_type: "task",
        target_id: String(task.id),
        read_at: null,
        resolved_at: null,
        created_at: nowIso(0),
      });
    };

    if (sub === "/tasks" && method === "GET") {
      const includeArchived = params.get("include_archived") === "1";
      const all = (state.tasks[pid] ?? []) as Array<Record<string, unknown>>;
      const visible = includeArchived
        ? all
        : all.filter((t) => !t.deleted_at && !t.is_archived);
      return visible.map(hydrateTask) as T;
    }
    if (sub === "/tasks" && method === "POST") {
      assertCanWriteProject();
      const tid = makeId("task");
      const t = {
        id: tid,
        project_id: pid,
        milestone_id: (body.milestone_id as string) ?? null,
        title: String(body.title ?? "Nhiệm vụ mới"),
        description: (body.description as string) ?? null,
        status: "todo",
        priority: String(body.priority ?? "medium"),
        size: (body.size as string) ?? null,
        assignee_id: "assignee_id" in body ? ((body.assignee_id as string | null) ?? null) : currentUser.id,
        due_at: (body.due_at as string) ?? null,
        is_overdue: false,
      };
      state.tasks[pid] = [t, ...(state.tasks[pid] ?? [])];
      const inputIds = (body.input_resource_ids as string[] | undefined) ?? [];
      if (inputIds.length > 0) {
        const sAny = state as unknown as Record<string, unknown>;
        const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
        const projResList = (state.resources[pid] ?? []) as Array<Record<string, unknown>>;
        const newLinks = inputIds
          .filter((rid) => {
            const r = projResList.find((x) => x.id === rid);
            return Boolean(r && canViewResourceItem(r, pid));
          })
          .map((rid) => {
            const r = projResList.find((x) => x.id === rid)!;
            const ownerId = String(r.owner_id ?? r.uploaded_by ?? r.created_by ?? "");
            const grantContextual = ownerId === currentUser.id || currentRole === "lead";
            return {
              id: makeId("lnk"),
              project_id: pid,
              source_type: "task",
              source_id: tid,
              target_type: "resource",
              target_id: rid,
              relation: "input",
              granted_by: currentUser.id,
              grant_contextual: grantContextual,
              created_at: nowIso(0),
            };
          });
        lMap[pid] = [...(lMap[pid] ?? []), ...newLinks];
        sAny.resourceLinks = lMap;
      }
      pushTaskAssignedNotification(t);
      saveState(state);
      return hydrateTask(t) as T;
    }
    const taskResAttach = sub.match(/^\/tasks\/([^/]+)\/resources$/);
    if (taskResAttach && method === "POST") {
      assertCanWriteProject();
      const tid = taskResAttach[1];
      const t = ((state.tasks[pid] ?? []) as Array<Record<string, unknown>>).find((x) => x.id === tid);
      if (!t) throw new Error("Không tìm thấy công việc.");
      const rid = String(body.resource_id ?? "");
      const resObj = ((state.resources[pid] ?? []) as Array<Record<string, unknown>>).find((r) => r.id === rid);
      if (!resObj || !canViewResourceItem(resObj, pid)) {
        throw new Error("Bạn không có quyền truy cập hoặc gắn tài nguyên này.");
      }
      const ownerId = String(resObj.owner_id ?? resObj.uploaded_by ?? resObj.created_by ?? "");
      const grantContextual = ownerId === currentUser.id || currentRole === "lead";
      const sAny = state as unknown as Record<string, unknown>;
      const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
      const lnk = {
        id: makeId("lnk"),
        project_id: pid,
        source_type: "task",
        source_id: tid,
        target_type: "resource",
        target_id: rid,
        relation: String(body.relation ?? "input"),
        submission_state: String(body.submission_state ?? "draft"),
        granted_by: currentUser.id,
        grant_contextual: grantContextual,
        created_at: nowIso(0),
      };
      lMap[pid] = [...(lMap[pid] ?? []), lnk];
      sAny.resourceLinks = lMap;
      saveState(state);
      return hydrateTask(t) as T;
    }
    const taskResDetach = sub.match(/^\/tasks\/([^/]+)\/resources\/([^/]+)$/);
    if (taskResDetach && method === "DELETE") {
      assertCanWriteProject();
      const [, tid, lid] = taskResDetach;
      const t = ((state.tasks[pid] ?? []) as Array<Record<string, unknown>>).find((x) => x.id === tid);
      if (!t) throw new Error("Không tìm thấy công việc.");
      const sAny = state as unknown as Record<string, unknown>;
      const lMap = (sAny.resourceLinks as Record<string, Array<Record<string, unknown>>> | undefined) ?? {};
      lMap[pid] = (lMap[pid] ?? []).filter((l) => l.id !== lid);
      sAny.resourceLinks = lMap;
      saveState(state);
      return hydrateTask(t) as T;
    }
    const taskPatch = sub.match(/^\/tasks\/([^/]+)$/);
    if (taskPatch && method === "PATCH") {
      assertCanWriteProject();
      const list = (state.tasks[pid] ?? []) as Array<Record<string, unknown>>;
      const t = list.find((x) => x.id === taskPatch[1]);
      if (t) {
        const prevAssignee = t.assignee_id;
        Object.assign(t, body);
        if ("assignee_id" in body && t.assignee_id && t.assignee_id !== prevAssignee) {
          pushTaskAssignedNotification(t);
        }
        if (t.status === "done" || t.status === "cancelled" || t.is_archived) {
          state.notifications.forEach((n) => {
            if (n.target_type === "task" && n.target_id === t.id && !n.resolved_at) {
              n.resolved_at = nowIso(0);
            }
          });
        }
      }
      saveState(state);
      return t ? (hydrateTask(t) as T) : (t as T);
    }
    if (taskPatch && method === "DELETE") {
      if (currentRole !== "lead") {
        throw new Error("Chỉ trưởng đề tài mới có quyền xóa nhiệm vụ.");
      }
      const list = (state.tasks[pid] ?? []) as Array<Record<string, unknown>>;
      const t = list.find((x) => x.id === taskPatch[1]);
      if (!t) throw new Error("Không tìm thấy công việc.");
      t.deleted_at = nowIso(0);
      state.notifications.forEach((n) => {
        if (n.target_type === "task" && n.target_id === t.id && !n.resolved_at) {
          n.resolved_at = nowIso(0);
        }
      });
      saveState(state);
      return undefined as T;
    }
    const taskRestore = sub.match(/^\/tasks\/([^/]+)\/restore$/);
    if (taskRestore && method === "POST") {
      if (currentRole !== "lead") {
        throw new Error("Chỉ trưởng đề tài mới có quyền khôi phục nhiệm vụ.");
      }
      const list = (state.tasks[pid] ?? []) as Array<Record<string, unknown>>;
      const t = list.find((x) => x.id === taskRestore[1]);
      if (!t) throw new Error("Không tìm thấy công việc.");
      t.deleted_at = null;
      t.is_archived = false;
      if (t.status === "cancelled") t.status = "todo";
      saveState(state);
      return hydrateTask(t) as T;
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
      if (poll) {
        const slots = Array.isArray(body.available_slots) ? (body.available_slots as string[]) : [];
        poll.responses = poll.responses ?? {};
        poll.responses[currentUser.id] = {
          slots,
          status: slots.length > 0 ? "available" : "unavailable",
          responded_at: nowIso(0),
        };
        poll.response_count = Object.keys(poll.responses).length;
      }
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
    return state.notifications.filter((n) => {
      if (cat && n.category !== cat) return false;
      if (n.recipient_id && n.recipient_id !== currentUser.id) return false;
      if (!n.recipient_id && n.project_id && !canAccessProject(n.project_id)) return false;
      return true;
    }) as T;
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
    const projName = (pid: string) => state.projects.find((p) => p.id === pid)?.title ?? "Đề tài";

    getPersonalLib().forEach((e) => {
      const title = String(e.title ?? "");
      if (!q || title.toLowerCase().includes(q)) {
        hits.push({
          entity_type: "library_entry",
          entity_id: String(e.id),
          project_id: null,
          title,
          snippet: `Thư viện cá nhân${e.methodology ? ` · ${String(e.methodology)}` : ""}`,
        });
      }
    });

    Object.entries(state.library).forEach(([pid, list]) => {
      if (!canAccessProject(pid)) return;
      (list as Array<{ id: string; title: string; methodology?: string }>).forEach((e) => {
        if (!q || e.title.toLowerCase().includes(q)) {
          hits.push({
            entity_type: "library_entry",
            entity_id: e.id,
            project_id: pid,
            title: e.title,
            snippet: `${projName(pid)}${e.methodology ? ` · ${e.methodology}` : ""}`,
          });
        }
      });
    });

    Object.entries(state.resources).forEach(([pid, list]) => {
      if (!canAccessProject(pid)) return;
      (list as Array<Record<string, unknown>>)
        .filter((r) => canViewResourceItem(r, pid))
        .forEach((r) => {
          const title = String(r.title ?? "");
          if (!q || title.toLowerCase().includes(q)) {
            hits.push({
              entity_type: "resource",
              entity_id: String(r.id),
              project_id: pid,
              title,
              snippet: `${projName(pid)}${r.description ? ` · ${String(r.description)}` : ""}`,
            });
          }
        });
    });

    Object.entries(state.tasks).forEach(([pid, list]) => {
      if (!canAccessProject(pid)) return;
      (list as Array<{ id: string; title: string; description?: string; status?: string; is_archived?: boolean; deleted_at?: string | null }>).forEach((t) => {
        if (t.deleted_at || t.is_archived || t.status === "cancelled") return;
        if (!q || t.title.toLowerCase().includes(q)) {
          hits.push({
            entity_type: "task",
            entity_id: t.id,
            project_id: pid,
            title: t.title,
            snippet: `${projName(pid)}${t.description ? ` · ${t.description}` : ""}`,
          });
        }
      });
    });

    Object.entries(state.events).forEach(([pid, list]) => {
      if (!canAccessProject(pid)) return;
      (list as Array<{ id: string; title: string; location?: string | null }>).forEach((ev) => {
        if (!q || ev.title.toLowerCase().includes(q)) {
          hits.push({
            entity_type: "meeting",
            entity_id: ev.id,
            project_id: pid,
            title: ev.title,
            snippet: `${projName(pid)} · Cuộc họp${ev.location ? ` (${ev.location})` : ""}`,
          });
        }
      });
    });

    Object.entries(state.reviews).forEach(([pid, list]) => {
      if (!canAccessProject(pid)) return;
      (list as Array<{ id: string; title: string; scope_note?: string | null }>).forEach((rv) => {
        if (!q || rv.title.toLowerCase().includes(q)) {
          hits.push({
            entity_type: "review",
            entity_id: rv.id,
            project_id: pid,
            title: rv.title,
            snippet: `${projName(pid)}${rv.scope_note ? ` · ${rv.scope_note}` : ""}`,
          });
        }
      });
    });

    Object.entries(state.issues).forEach(([pid, list]) => {
      if (!canAccessProject(pid)) return;
      (list as Array<{ id: string; code?: string; title: string }>).forEach((iss) => {
        if (!q || iss.title.toLowerCase().includes(q) || (iss.code ?? "").toLowerCase().includes(q)) {
          hits.push({
            entity_type: "issue",
            entity_id: iss.id,
            project_id: pid,
            title: iss.title,
            snippet: `${projName(pid)}${iss.code ? ` · ${iss.code}` : ""}`,
          });
        }
      });
    });

    return hits as T;
  }

  return [] as T;
}
