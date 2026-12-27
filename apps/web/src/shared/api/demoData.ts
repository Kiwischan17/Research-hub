import {
  CalendarEventItem,
  LibraryEntryItem,
  MilestoneItem,
  ProjectMember,
  ProjectSummary,
  ResearchIssueItem,
  ResourceItem,
  TaskItem,
  WorkspaceSummary,
} from "./client";

const isoPlusDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

export const DEMO_WORKSPACES: WorkspaceSummary[] = [
  {
    id: "demo-ws-retail",
    name: "Retail Lab",
    slug: "retail-lab",
    description: "Nhóm nghiên cứu kinh tế lượng & dữ liệu bán lẻ",
    my_role: "lead",
  },
  {
    id: "demo-ws-climate",
    name: "Climate Finance",
    slug: "climate-finance",
    description: "Nhóm phân tích tài chính xanh & rủi ro khí hậu",
    my_role: "member",
  },
];

export const DEMO_PROJECTS: ProjectSummary[] = [
  {
    id: "demo-proj-retail",
    workspace_id: "demo-ws-retail",
    title: "Retail Geography",
    slug: "retail-geography",
    description: "Mô hình định vị chuỗi bán lẻ & dự báo doanh số vùng.",
    status: "active",
    my_role: "lead",
  },
  {
    id: "demo-proj-customer",
    workspace_id: "demo-ws-retail",
    title: "Customer Profile",
    slug: "customer-profile",
    description: "Phân khúc hành vi khách hàng đa kênh.",
    status: "active",
    my_role: "member",
  },
];

export const DEMO_TASKS: Record<string, TaskItem[]> = {
  "demo-proj-retail": [
    {
      id: "demo-task-1",
      project_id: "demo-proj-retail",
      milestone_id: "demo-ms-1",
      source_comment_id: null,
      title: "Chạy mô hình Retail",
      description: "Huấn luyện mô hình dự báo doanh số theo cụm khu vực trên dữ liệu Q4.",
      status: "in_progress",
      priority: "high",
      size: "L",
      assignee_id: null,
      due_at: isoPlusDays(0),
      is_overdue: false,
    },
    {
      id: "demo-task-2",
      project_id: "demo-proj-retail",
      milestone_id: "demo-ms-1",
      source_comment_id: null,
      title: "Kiểm định mô hình",
      description: "Kiểm tra chéo MAPE/RMSE và đối chiếu góp ý của GVHD.",
      status: "in_review",
      priority: "medium",
      size: "M",
      assignee_id: null,
      due_at: isoPlusDays(1),
      is_overdue: false,
    },
    {
      id: "demo-task-3",
      project_id: "demo-proj-retail",
      milestone_id: null,
      source_comment_id: null,
      title: "Tổng hợp kết quả",
      description: "Xuất bảng kết quả chính thức cho báo cáo tiến độ.",
      status: "todo",
      priority: "medium",
      size: "S",
      assignee_id: null,
      due_at: isoPlusDays(2),
      is_overdue: false,
    },
  ],
  "demo-proj-customer": [
    {
      id: "demo-task-4",
      project_id: "demo-proj-customer",
      milestone_id: null,
      source_comment_id: null,
      title: "Hoàn thiện tổng quan",
      description: "Tổng hợp 12 bài báo về RFM và clustering.",
      status: "todo",
      priority: "high",
      size: "M",
      assignee_id: null,
      due_at: isoPlusDays(2),
      is_overdue: false,
    },
  ],
};

export const DEMO_RESOURCES: ResourceItem[] = [
  {
    id: "demo-res-1",
    project_id: "demo-proj-retail",
    kind: "resource",
    resource_type: "dataset",
    title: "Dữ liệu gốc · retail_raw.csv",
    description: "Bộ dữ liệu giao dịch 2.4 GB đã làm sạch.",
    external_provider: "google_drive",
    external_url: null,
    share_scope: "shared_with_supervisor",
    is_pinned: true,
    current_version_id: null,
  },
  {
    id: "demo-res-2",
    project_id: "demo-proj-retail",
    kind: "resource",
    resource_type: "notebook",
    title: "Notebook v.03 · retail_model.ipynb",
    description: "Pipeline XGBoost + Spatial Lag phiên bản 3.",
    external_provider: "github",
    external_url: null,
    share_scope: "shared_with_supervisor",
    is_pinned: true,
    current_version_id: null,
  },
  {
    id: "demo-res-3",
    project_id: "demo-proj-retail",
    kind: "resource",
    resource_type: "notebook",
    title: "Notebook v.02 · baseline.ipynb",
    description: "Phiên bản baseline so sánh.",
    external_provider: "github",
    external_url: null,
    share_scope: "project",
    is_pinned: false,
    current_version_id: null,
  },
  {
    id: "demo-res-4",
    project_id: "demo-proj-retail",
    kind: "result",
    resource_type: "table",
    title: "Kết quả v.02 · result_v02.csv",
    description: "Bảng chỉ số đánh giá 14.8 MB.",
    external_provider: "google_drive",
    external_url: null,
    share_scope: "shared_with_supervisor",
    is_pinned: false,
    current_version_id: null,
  },
];

export const DEMO_PAPERS: LibraryEntryItem[] = [
  {
    id: "demo-pap-1",
    project_id: "demo-proj-retail",
    paper_id: "paper-wang-2023",
    doi: "10.1016/j.jretconser.2023.103412",
    title: "Bài báo tham chiếu · Wang et al. (2023)",
    authors: ["Wang, L.", "Chen, H."],
    venue: "Journal of Retailing & Consumer Services",
    published_year: 2023,
    reading_status: "synthesized",
    tags: ["Retail ML", "Spatial"],
    is_pinned: true,
    research_gap: "Thiếu kiểm định theo cụm đô thị đang phát triển.",
    methodology: "Spatial XGBoost",
    dataset_used: "POS Multi-city",
    key_findings: "Spatial features giảm 14% RMSE.",
  },
];

export const DEMO_ISSUES: ResearchIssueItem[] = [
  {
    id: "demo-iss-1",
    project_id: "demo-proj-retail",
    code: "ISS-03",
    title: "Góp ý GVHD · 3 nhận xét",
    context: "Cần bổ sung kiểm định độ nhạy theo mùa vụ trước khi chốt bản thảo.",
    research_question: "Có nên tách biến thời tiết theo quý không?",
    options_considered: ["Giữ theo tháng", "Gộp theo quý"],
    status: "waiting_supervisor",
  },
];

export const DEMO_MILESTONES: MilestoneItem[] = [
  {
    id: "demo-ms-1",
    project_id: "demo-proj-retail",
    title: "Nộp bản thảo giữa kỳ",
    description: "Hoàn thiện phương pháp và kết quả thực nghiệm vòng 1.",
    due_at: isoPlusDays(5),
    status: "in_progress",
  },
];

export const DEMO_MEMBERS: ProjectMember[] = [
  { user_id: "u1", email: "minhanh@research.edu.vn", full_name: "Nguyễn Minh Anh", role: "lead" },
  { user_id: "u2", email: "quocbao@research.edu.vn", full_name: "Trần Quốc Bảo", role: "member" },
  { user_id: "u3", email: "phuongthao@research.edu.vn", full_name: "Lê Phương Thảo", role: "member" },
  { user_id: "u4", email: "ducnam@research.edu.vn", full_name: "Hoàng Đức Nam", role: "supervisor" },
];

export const DEMO_EVENTS: CalendarEventItem[] = [
  {
    id: "demo-ev-1",
    project_id: "demo-proj-retail",
    title: "Họp duyệt kết quả mô hình với GVHD",
    event_type: "meeting",
    start_at: isoPlusDays(1),
    end_at: isoPlusDays(1),
    location: "Phòng Lab B2 / Google Meet",
    meeting_url: null,
  },
];
