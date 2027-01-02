import { supabase } from "./supabase";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8000/api/v1";

export interface ApiProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const problem = (await response.json()) as ApiProblemDetail;
      message = problem.detail ?? problem.title ?? message;
    } catch {
      // ignore
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  is_system_admin: boolean;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  my_role: string;
}

export interface ProjectSummary {
  id: string;
  workspace_id: string | null;
  title: string;
  slug: string;
  description: string | null;
  status: string;
  my_role: string;
}

export interface ProjectMember {
  user_id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: "owner" | "lead" | "member" | "supervisor" | "viewer";
  status?: "active" | "pending";
}

export interface MemberInvitationItem {
  id: string;
  scope_type: "workspace" | "project";
  workspace_id: string | null;
  project_id: string | null;
  invitee_user_id: string;
  invitee_email: string;
  invitee_name: string;
  role: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  invited_by: string;
  inviter_name: string;
  scope_title: string;
  created_at: string;
}

export interface ResourceItem {
  id: string;
  scope_type?: "personal" | "workspace" | "project";
  workspace_id?: string | null;
  project_id: string | null;
  folder_id?: string | null;
  kind: "resource" | "result";
  resource_type: string;
  title: string;
  description: string | null;
  storage_provider?: "researchos" | "gdrive" | "github" | "colab" | "other" | string;
  storage_owner_id?: string | null;
  mime_type?: string | null;
  availability_status?: "available" | "unavailable" | "oauth_disconnected" | string;
  external_provider: string | null;
  external_url: string | null;
  external_file_id?: string | null;
  share_scope: "private" | "restricted" | "project" | "workspace" | "lead_only" | "shared_with_supervisor";
  is_pinned: boolean;
  current_version_id: string | null;
  created_by?: string | null;
  can_edit?: boolean;
  can_delete?: boolean;
  can_share?: boolean;
  is_shared_with_me?: boolean;
  active_link_count?: number;
  owner_id?: string | null;
  shared_with?: string[];
}

export interface ResourceFolderItem {
  id: string;
  scope_type: string;
  project_id: string | null;
  parent_id: string | null;
  name: string;
  created_at: string;
}

export interface ResourceLinkItem {
  id: string;
  project_id: string;
  source_type: "task" | "review_request" | "research_issue" | "calendar_event" | "library_entry" | string;
  source_id: string;
  target_type: string;
  target_id: string;
  relation: "input" | "deliverable" | "attachment" | "reference" | string;
  resource?: ResourceItem | null;
  created_at: string;
}

export interface StorageConfigItem {
  scope_type: "workspace" | "project" | string;
  workspace_id: string | null;
  project_id: string | null;
  inherit_workspace: boolean;
  inherited_from_workspace: boolean;
  provider: "researchos" | "gdrive" | string;
  drive_kind: "my_drive" | "shared_drive" | null;
  drive_id: string | null;
  drive_name: string | null;
  root_folder_id: string | null;
  root_folder_name: string | null;
  connected_account_email: string | null;
  connection_status: "not_configured" | "connected" | "oauth_disconnected" | "quota_exceeded" | "unavailable" | string;
  quota_used_bytes: number | null;
  quota_limit_bytes: number | null;
  oauth_available: boolean;
}

export interface GoogleOAuthStatus {
  oauth_configured: boolean;
  status: string;
  account_email: string | null;
  scopes: string[];
}

export interface ResourceVersionItem {
  id: string;
  resource_id: string;
  version_label: string;
  is_pinned_version: boolean;
  external_commit_sha: string | null;
  parsed_preview: { cells?: Array<{ cell_type: string; source: string[] | string }> } | null;
  created_at: string;
}

export interface ResearchIssueItem {
  id: string;
  project_id: string;
  code: string;
  title: string;
  context: string | null;
  research_question: string | null;
  options_considered: string[];
  status: string;
}

export interface CommentItem {
  id: string;
  thread_id: string;
  author_id: string;
  author_name: string;
  resource_version_id: string | null;
  anchor_json: Record<string, unknown> | null;
  body: string;
  is_resolved: boolean;
  created_at: string;
}

export interface MilestoneItem {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  status: string;
}

export interface TaskLinkedResourceItem {
  link_id: string;
  resource_id: string;
  title: string;
  resource_type: string;
  relation: string;
  storage_provider: string;
  external_url: string | null;
  availability_status: string;
  submission_state: string | null;
}

export interface TaskItem {
  id: string;
  project_id: string;
  milestone_id: string | null;
  source_comment_id: string | null;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "in_review" | "done" | "blocked" | "cancelled";
  priority: "low" | "medium" | "high" | "urgent";
  size: "XS" | "S" | "M" | "L" | "XL" | null;
  assignee_id: string | null;
  reviewer_id?: string | null;
  due_at: string | null;
  is_overdue: boolean;
  is_archived?: boolean;
  deleted_at?: string | null;
  input_resources?: TaskLinkedResourceItem[];
  deliverable_resources?: TaskLinkedResourceItem[];
}

export interface LinkedScopeItem {
  scope_type: "personal" | "workspace" | "project";
  target_id: string | null;
}

export interface EntryEditorItem {
  user_id: string;
  full_name: string;
  granted_at: string;
}

export interface EditRequestSummaryItem {
  id: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reason: string | null;
  created_at: string;
}

export interface LibraryEditRequestDetail {
  id: string;
  library_entry_id: string;
  paper_title: string;
  scope_type: string;
  scope_label: string;
  workspace_id: string | null;
  project_id: string | null;
  requester_id: string;
  requester_name: string;
  owner_id: string;
  owner_name: string;
  reason: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  created_at: string;
  decided_at: string | null;
  can_decide: boolean;
  can_cancel: boolean;
  warning_includes_delete: boolean;
}

export interface LibraryEntryItem {
  id: string;
  scope_type?: "personal" | "workspace" | "project";
  workspace_id?: string | null;
  project_id: string | null;
  paper_id: string;
  added_by?: string;
  added_by_name?: string | null;
  doi: string | null;
  title: string;
  authors: string[];
  venue: string | null;
  published_year: number | null;
  reading_status: "unread" | "reading" | "synthesized";
  assigned_to?: string | null;
  tags: string[];
  is_pinned: boolean;
  private_notes?: string | null;
  research_gap: string | null;
  methodology: string | null;
  dataset_used: string | null;
  key_findings: string | null;
  linked_scopes?: LinkedScopeItem[];
  can_edit?: boolean;
  can_delete?: boolean;
  can_manage_access?: boolean;
  can_request_edit?: boolean;
  my_edit_request?: EditRequestSummaryItem | null;
  editors?: EntryEditorItem[];
}

export interface CalendarEventItem {
  id: string;
  project_id: string | null;
  title: string;
  event_type: "meeting" | "milestone" | "personal";
  start_at: string;
  end_at: string;
  location: string | null;
  meeting_url: string | null;
}

export interface AvailabilityPollItem {
  id: string;
  project_id: string;
  title: string;
  candidate_slots: string[];
  status: string;
  response_count: number;
  required_member_ids?: string[];
  invited_user_ids?: string[];
  responses?: Record<string, { slots: string[]; status: "available" | "unavailable"; responded_at: string }>;
}

export interface NotificationPreferences {
  email_enabled: boolean;
  push_enabled: boolean;
  digest_frequency: "realtime" | "daily" | "weekly" | "off";
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

export interface ReviewRequestItem {
  id: string;
  project_id: string;
  resource_id: string | null;
  resource_version_id: string | null;
  task_id?: string | null;
  issue_id?: string | null;
  request_kind?: "review" | "guidance" | "quick_feedback" | string;
  title: string;
  scope_note: string | null;
  status: "pending" | "in_review" | "changes_requested" | "approved";
  conclusion: string | null;
  created_at: string;
}

export interface DecisionRecordItem {
  id: string;
  project_id: string;
  title: string;
  context: string | null;
  decision: string;
  rationale: string | null;
  resource_version_id: string | null;
  decided_at: string;
}

export interface ResearchBriefingItem {
  id: string;
  project_id: string;
  title: string;
  period_label: string;
  work_done: string;
  key_findings: string;
  blockers: string;
  decisions_summary: string;
  guidance_questions: string;
  next_plan: string;
  status: "draft" | "shared";
  shared_at: string | null;
  created_at: string;
}

export interface TaskChecklistItem {
  id: string;
  task_id: string;
  label: string;
  is_done: boolean;
}

export interface MeetingMinuteItem {
  id: string;
  event_id: string;
  agenda: string | null;
  notes: string | null;
  supervisor_feedback: string | null;
  decisions: string[];
}

export interface NotificationItem {
  id: string;
  project_id: string | null;
  category: "inbox_action" | "update";
  event_type: string;
  title: string;
  body: string | null;
  target_type: string | null;
  target_id: string | null;
  read_at: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface SearchHit {
  entity_type: string;
  entity_id: string;
  project_id: string | null;
  title: string;
  snippet: string;
  score: number;
}

export const researchApi = {
  health: () => apiFetch<{ status: string; service: string; version: string }>("/health"),
  getMe: () => apiFetch<UserProfile>("/me"),
  syncProfile: (payload: { full_name?: string; avatar_url?: string | null }) =>
    apiFetch<UserProfile>("/auth/sync", { method: "POST", body: JSON.stringify(payload) }),
  syncAuth: (full_name?: string) =>
    apiFetch<UserProfile>("/auth/sync", { method: "POST", body: JSON.stringify({ full_name }) }),
  listWorkspaces: () => apiFetch<WorkspaceSummary[]>("/workspaces"),
  createWorkspace: (payload: { name: string; slug: string; description?: string; creator_role?: "owner" | "member" }) =>
    apiFetch<WorkspaceSummary>("/workspaces", { method: "POST", body: JSON.stringify(payload) }),
  deleteWorkspace: (workspaceId: string, force = false) =>
    apiFetch<void>(`/workspaces/${workspaceId}?force=${force}`, { method: "DELETE" }),
  addWorkspaceMember: (workspaceId: string, payload: { email: string; role: "owner" | "member" }) =>
    apiFetch<{ workspace_id: string; user_id: string; role: string; status?: string }>(
      `/workspaces/${workspaceId}/members`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  listWorkspaceMembers: (workspaceId: string) =>
    apiFetch<ProjectMember[]>(`/workspaces/${workspaceId}/members`),
  removeWorkspaceMember: (workspaceId: string, userId: string) =>
    apiFetch<void>(`/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }),
  listProjects: (params?: { workspace_id?: string; standalone?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.standalone) q.set("standalone", "true");
    else if (params?.workspace_id) q.set("workspace_id", params.workspace_id);
    const qs = q.toString();
    return apiFetch<ProjectSummary[]>(`/projects${qs ? `?${qs}` : ""}`);
  },
  createProject: (payload: { workspace_id?: string | null; title: string; slug: string; description?: string; creator_role?: "lead" | "member" | "supervisor" }) =>
    apiFetch<ProjectSummary>("/projects", { method: "POST", body: JSON.stringify(payload) }),
  listProjectMembers: (projectId: string) => apiFetch<ProjectMember[]>(`/projects/${projectId}/members`),
  upsertProjectMember: (projectId: string, payload: { email: string; role: ProjectMember["role"] }) =>
    apiFetch<ProjectMember>(`/projects/${projectId}/members`, { method: "POST", body: JSON.stringify(payload) }),
  updateProjectMemberRole: (projectId: string, userId: string, role: ProjectMember["role"]) =>
    apiFetch<ProjectMember>(`/projects/${projectId}/members/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  removeProjectMember: (projectId: string, userId: string) =>
    apiFetch<void>(`/projects/${projectId}/members/${userId}`, { method: "DELETE" }),
  listMyInvitations: (status = "pending") =>
    apiFetch<MemberInvitationItem[]>(`/invitations?status=${encodeURIComponent(status)}`),
  listProjectInvitations: (projectId: string) =>
    apiFetch<MemberInvitationItem[]>(`/projects/${projectId}/invitations`),
  acceptInvitation: (invitationId: string) =>
    apiFetch<MemberInvitationItem>(`/invitations/${invitationId}/accept`, { method: "POST" }),
  declineInvitation: (invitationId: string) =>
    apiFetch<MemberInvitationItem>(`/invitations/${invitationId}/decline`, { method: "POST" }),
  cancelInvitation: (invitationId: string) =>
    apiFetch<void>(`/invitations/${invitationId}`, { method: "DELETE" }),
  archiveProject: (projectId: string) =>
    apiFetch<ProjectSummary>(`/projects/${projectId}/archive`, { method: "PATCH" }),
  deleteProject: (projectId: string) =>
    apiFetch<void>(`/projects/${projectId}`, { method: "DELETE" }),
  updateProjectStatus: (projectId: string, status: string) =>
    apiFetch<ProjectSummary>(`/projects/${projectId}`, { method: "PATCH", body: JSON.stringify({ status }) }),

  // M01 — Research Library (Contextual: Personal, Workspace/Group, Project)
  lookupDoi: (projectId: string | null, doi: string) =>
    apiFetch<{ doi: string; title: string; authors: string[]; venue: string | null; published_year: number | null; source_url: string }>(
      projectId ? `/projects/${projectId}/library/lookup-doi` : `/library/lookup-doi`,
      { method: "POST", body: JSON.stringify({ doi }) }
    ),
  listPersonalLibrary: () => apiFetch<LibraryEntryItem[]>(`/library/personal`),
  addPaperToPersonalLibrary: (payload: {
    doi?: string;
    title: string;
    authors?: string[];
    venue?: string | null;
    published_year?: number | null;
    source_url?: string;
    is_pinned?: boolean;
  }) => apiFetch<LibraryEntryItem>(`/library/personal`, { method: "POST", body: JSON.stringify(payload) }),
  updatePersonalMatrix: (
    entryId: string,
    payload: {
      reading_status?: LibraryEntryItem["reading_status"];
      is_pinned?: boolean;
      research_gap?: string;
      methodology?: string;
      dataset_used?: string;
      key_findings?: string;
      private_notes?: string;
    }
  ) => apiFetch<LibraryEntryItem>(`/library/personal/${entryId}/matrix`, { method: "PATCH", body: JSON.stringify(payload) }),
  listWorkspaceLibrary: (workspaceId: string) => apiFetch<LibraryEntryItem[]>(`/workspaces/${workspaceId}/library`),
  addPaperToWorkspaceLibrary: (
    workspaceId: string,
    payload: { doi?: string; title: string; authors?: string[]; venue?: string | null; published_year?: number | null; source_url?: string; is_pinned?: boolean }
  ) => apiFetch<LibraryEntryItem>(`/workspaces/${workspaceId}/library`, { method: "POST", body: JSON.stringify(payload) }),
  updateWorkspaceMatrix: (
    workspaceId: string,
    entryId: string,
    payload: {
      reading_status?: LibraryEntryItem["reading_status"];
      assigned_to?: string | null;
      is_pinned?: boolean;
      research_gap?: string;
      methodology?: string;
      dataset_used?: string;
      key_findings?: string;
      private_notes?: string;
    }
  ) => apiFetch<LibraryEntryItem>(`/workspaces/${workspaceId}/library/${entryId}/matrix`, { method: "PATCH", body: JSON.stringify(payload) }),
  listLibrary: (projectId: string) => apiFetch<LibraryEntryItem[]>(`/projects/${projectId}/library`),
  addPaperToLibrary: (
    projectId: string,
    payload: { doi?: string; title: string; authors?: string[]; venue?: string | null; published_year?: number | null; source_url?: string; is_pinned?: boolean }
  ) => apiFetch<LibraryEntryItem>(`/projects/${projectId}/library`, { method: "POST", body: JSON.stringify(payload) }),
  updateMatrix: (
    projectId: string,
    entryId: string,
    payload: {
      reading_status?: LibraryEntryItem["reading_status"];
      assigned_to?: string | null;
      is_pinned?: boolean;
      research_gap?: string;
      methodology?: string;
      dataset_used?: string;
      key_findings?: string;
      private_notes?: string;
    }
  ) => apiFetch<LibraryEntryItem>(`/projects/${projectId}/library/${entryId}/matrix`, { method: "PATCH", body: JSON.stringify(payload) }),
  copyLibraryEntry: (
    entryId: string,
    payload: { target_scope: "personal" | "workspace" | "project"; target_id?: string | null }
  ) => apiFetch<LibraryEntryItem>(`/library/entries/${entryId}/copy`, { method: "POST", body: JSON.stringify(payload) }),
  getLibraryEntry: (entryId: string) => apiFetch<LibraryEntryItem>(`/library/entries/${entryId}`),
  deleteLibraryEntry: (entryId: string) => apiFetch<void>(`/library/entries/${entryId}`, { method: "DELETE" }),
  requestLibraryEditAccess: (entryId: string, reason?: string) =>
    apiFetch<LibraryEditRequestDetail>(`/library/entries/${entryId}/edit-requests`, {
      method: "POST",
      body: JSON.stringify({ reason: reason || null }),
    }),
  getLibraryEditRequest: (requestId: string) =>
    apiFetch<LibraryEditRequestDetail>(`/library/edit-requests/${requestId}`),
  cancelLibraryEditRequest: (requestId: string) =>
    apiFetch<LibraryEditRequestDetail>(`/library/edit-requests/${requestId}/cancel`, { method: "POST" }),
  approveLibraryEditRequest: (requestId: string) =>
    apiFetch<LibraryEditRequestDetail>(`/library/edit-requests/${requestId}/approve`, { method: "POST" }),
  rejectLibraryEditRequest: (requestId: string) =>
    apiFetch<LibraryEditRequestDetail>(`/library/edit-requests/${requestId}/reject`, { method: "POST" }),
  revokeLibraryEditPermission: (entryId: string, targetUserId: string) =>
    apiFetch<void>(`/library/entries/${entryId}/permissions/${targetUserId}`, { method: "DELETE" }),

  // M02 — Research Workspace & Unified Federated Resources
  listResources: (projectId: string, opts?: { filter?: "all" | "shared" | "shared_with_me" | "mine"; folderId?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.filter) qs.set("filter", opts.filter);
    if (opts?.folderId) qs.set("folder_id", opts.folderId);
    if (opts?.q) qs.set("q", opts.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<ResourceItem[]>(`/projects/${projectId}/resources${suffix}`);
  },
  createResource: (
    projectId: string,
    payload: {
      kind?: "resource" | "result";
      resource_type: string;
      title: string;
      description?: string;
      folder_id?: string | null;
      storage_provider?: string;
      mime_type?: string;
      external_provider?: string | null;
      external_url?: string;
      external_file_id?: string;
      share_scope: ResourceItem["share_scope"];
      is_pinned?: boolean;
      submission_state?: "draft" | "submitted";
      parsed_preview?: Record<string, unknown>;
    }
  ) => apiFetch<ResourceItem>(`/projects/${projectId}/resources`, { method: "POST", body: JSON.stringify(payload) }),
  listFolders: (projectId: string) => apiFetch<ResourceFolderItem[]>(`/projects/${projectId}/folders`),
  createFolder: (projectId: string, payload: { name: string; parent_id?: string | null }) =>
    apiFetch<ResourceFolderItem>(`/projects/${projectId}/folders`, { method: "POST", body: JSON.stringify(payload) }),
  deleteFolder: (projectId: string, folderId: string) =>
    apiFetch<void>(`/projects/${projectId}/folders/${folderId}`, { method: "DELETE" }),
  listLinks: (projectId: string, opts?: { sourceType?: string; sourceId?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.sourceType) qs.set("source_type", opts.sourceType);
    if (opts?.sourceId) qs.set("source_id", opts.sourceId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<ResourceLinkItem[]>(`/projects/${projectId}/links${suffix}`);
  },
  createLink: (
    projectId: string,
    payload: { source_type: string; source_id: string; target_id: string; relation?: string }
  ) => apiFetch<ResourceLinkItem>(`/projects/${projectId}/links`, { method: "POST", body: JSON.stringify(payload) }),
  deleteLink: (projectId: string, linkId: string) =>
    apiFetch<void>(`/projects/${projectId}/links/${linkId}`, { method: "DELETE" }),
  promoteResourceToShared: (resourceId: string) =>
    apiFetch<ResourceItem>(`/resources/${resourceId}/promote-shared`, { method: "POST" }),
  updateResource: (
    projectId: string,
    resourceId: string,
    payload: {
      share_scope?: ResourceItem["share_scope"];
      shared_with?: string[];
      is_pinned?: boolean;
      title?: string;
      description?: string;
    }
  ) => apiFetch<ResourceItem>(`/projects/${projectId}/resources/${resourceId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteResource: (resourceId: string, force = false) =>
    apiFetch<void>(`/resources/${resourceId}?force=${force}`, { method: "DELETE" }),
  getWorkspaceStorageConfig: (workspaceId: string) =>
    apiFetch<StorageConfigItem>(`/workspaces/${workspaceId}/storage-config`),
  updateWorkspaceStorageConfig: (
    workspaceId: string,
    payload: {
      inherit_workspace?: boolean;
      provider: "researchos" | "gdrive";
      drive_kind?: "my_drive" | "shared_drive" | null;
      drive_id?: string | null;
      drive_name?: string | null;
      root_folder_id?: string | null;
      root_folder_name?: string | null;
    }
  ) => apiFetch<StorageConfigItem>(`/workspaces/${workspaceId}/storage-config`, { method: "PUT", body: JSON.stringify(payload) }),
  getProjectStorageConfig: (projectId: string) =>
    apiFetch<StorageConfigItem>(`/projects/${projectId}/storage-config`),
  updateProjectStorageConfig: (
    projectId: string,
    payload: {
      inherit_workspace: boolean;
      provider: "researchos" | "gdrive";
      drive_kind?: "my_drive" | "shared_drive" | null;
      drive_id?: string | null;
      drive_name?: string | null;
      root_folder_id?: string | null;
      root_folder_name?: string | null;
    }
  ) => apiFetch<StorageConfigItem>(`/projects/${projectId}/storage-config`, { method: "PUT", body: JSON.stringify(payload) }),
  getGoogleOAuthStatus: () => apiFetch<GoogleOAuthStatus>(`/storage/oauth/google/status`),
  authorizeGoogleDrive: (purpose: "personal" | "central" = "personal") =>
    apiFetch<{ auth_url: string; scope: string }>(`/storage/oauth/google/authorize?purpose=${purpose}`),
  disconnectGoogleDrive: (connectionId: string) =>
    apiFetch<void>(`/storage/oauth/google/connections/${connectionId}`, { method: "DELETE" }),
  listResourceVersions: (projectId: string, resourceId: string) =>
    apiFetch<ResourceVersionItem[]>(`/projects/${projectId}/resources/${resourceId}/versions`),
  listIssues: (projectId: string) => apiFetch<ResearchIssueItem[]>(`/projects/${projectId}/issues`),
  updateIssue: (
    projectId: string,
    issueId: string,
    payload: { title?: string; context?: string | null; research_question?: string | null; status?: ResearchIssueItem["status"] }
  ) => apiFetch<ResearchIssueItem>(`/projects/${projectId}/issues/${issueId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteIssue: (projectId: string, issueId: string) =>
    apiFetch<void>(`/projects/${projectId}/issues/${issueId}`, { method: "DELETE" }),
  createIssue: (projectId: string, payload: { code: string; title: string; research_question?: string }) =>
    apiFetch<ResearchIssueItem>(`/projects/${projectId}/issues`, { method: "POST", body: JSON.stringify(payload) }),
  listComments: (projectId: string, entityType: "resource" | "issue", entityId: string) =>
    apiFetch<CommentItem[]>(`/projects/${projectId}/threads/${entityType}/${entityId}/comments`),
  createComment: (
    projectId: string,
    entityType: "resource" | "issue",
    entityId: string,
    payload: { body: string; resource_version_id?: string | null; anchor_json?: Record<string, unknown> }
  ) =>
    apiFetch<CommentItem>(`/projects/${projectId}/threads/${entityType}/${entityId}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSupervisorView: (projectId: string) =>
    apiFetch<{
      shared_resources: Array<{ id: string; title: string; resource_type: string; is_pinned: boolean }>;
      waiting_issues: Array<{ id: string; code: string; title: string }>;
      review_requests: Array<{ id: string; title: string; status: string }>;
    }>(`/projects/${projectId}/supervisor-view`),
  listReviews: (projectId: string) => apiFetch<ReviewRequestItem[]>(`/projects/${projectId}/reviews`),
  createReview: (
    projectId: string,
    payload: {
      title: string;
      resource_id?: string | null;
      resource_version_id?: string | null;
      task_id?: string | null;
      issue_id?: string | null;
      request_kind?: "review" | "guidance" | "quick_feedback";
      scope_note?: string;
    }
  ) => apiFetch<ReviewRequestItem>(`/projects/${projectId}/reviews`, { method: "POST", body: JSON.stringify(payload) }),
  updateReview: (
    projectId: string,
    reviewId: string,
    payload: { status?: ReviewRequestItem["status"]; conclusion?: string }
  ) => apiFetch<ReviewRequestItem>(`/projects/${projectId}/reviews/${reviewId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  listDecisions: (projectId: string) => apiFetch<DecisionRecordItem[]>(`/projects/${projectId}/decisions`),
  createDecision: (
    projectId: string,
    payload: { title: string; context?: string; decision: string; rationale?: string; resource_version_id?: string | null }
  ) => apiFetch<DecisionRecordItem>(`/projects/${projectId}/decisions`, { method: "POST", body: JSON.stringify(payload) }),
  listBriefings: (projectId: string) => apiFetch<ResearchBriefingItem[]>(`/projects/${projectId}/briefings`),
  createBriefing: (
    projectId: string,
    payload: {
      title: string;
      period_label: string;
      work_done: string;
      key_findings: string;
      blockers: string;
      decisions_summary: string;
      guidance_questions: string;
      next_plan: string;
    }
  ) => apiFetch<ResearchBriefingItem>(`/projects/${projectId}/briefings`, { method: "POST", body: JSON.stringify(payload) }),
  shareBriefing: (projectId: string, briefingId: string) =>
    apiFetch<ResearchBriefingItem>(`/projects/${projectId}/briefings/${briefingId}/share`, { method: "POST" }),

  // M03 — Research Management
  listMilestones: (projectId: string) => apiFetch<MilestoneItem[]>(`/projects/${projectId}/milestones`),
  updateMilestone: (
    projectId: string,
    milestoneId: string,
    payload: { title?: string; description?: string | null; due_at?: string | null; status?: MilestoneItem["status"] }
  ) => apiFetch<MilestoneItem>(`/projects/${projectId}/milestones/${milestoneId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteMilestone: (projectId: string, milestoneId: string) =>
    apiFetch<void>(`/projects/${projectId}/milestones/${milestoneId}`, { method: "DELETE" }),
  createMilestone: (projectId: string, payload: { title: string; due_at?: string }) =>
    apiFetch<MilestoneItem>(`/projects/${projectId}/milestones`, { method: "POST", body: JSON.stringify(payload) }),
  listTasks: (projectId: string, opts?: { includeArchived?: boolean }) =>
    apiFetch<TaskItem[]>(`/projects/${projectId}/tasks${opts?.includeArchived ? "?include_archived=1" : ""}`),
  createTask: (
    projectId: string,
    payload: {
      title: string;
      description?: string;
      assignee_id?: string | null;
      reviewer_id?: string | null;
      priority?: TaskItem["priority"];
      size?: TaskItem["size"];
      milestone_id?: string | null;
      due_at?: string;
      input_resource_ids?: string[];
    }
  ) => apiFetch<TaskItem>(`/projects/${projectId}/tasks`, { method: "POST", body: JSON.stringify(payload) }),
  attachTaskResource: (
    projectId: string,
    taskId: string,
    payload: { resource_id: string; relation: "input" | "deliverable"; submission_state?: "draft" | "submitted" }
  ) => apiFetch<TaskItem>(`/projects/${projectId}/tasks/${taskId}/resources`, { method: "POST", body: JSON.stringify(payload) }),
  detachTaskResource: (projectId: string, taskId: string, linkId: string) =>
    apiFetch<TaskItem>(`/projects/${projectId}/tasks/${taskId}/resources/${linkId}`, { method: "DELETE" }),
  updateTask: (
    projectId: string,
    taskId: string,
    payload: {
      title?: string;
      description?: string | null;
      status?: TaskItem["status"];
      priority?: TaskItem["priority"];
      size?: TaskItem["size"];
      assignee_id?: string | null;
      reviewer_id?: string | null;
      due_at?: string | null;
      milestone_id?: string | null;
      is_archived?: boolean;
    }
  ) => apiFetch<TaskItem>(`/projects/${projectId}/tasks/${taskId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteTask: (projectId: string, taskId: string) =>
    apiFetch<void>(`/projects/${projectId}/tasks/${taskId}`, { method: "DELETE" }),
  restoreTask: (projectId: string, taskId: string) =>
    apiFetch<TaskItem>(`/projects/${projectId}/tasks/${taskId}/restore`, { method: "POST" }),
  listTaskChecklists: (projectId: string, taskId: string) =>
    apiFetch<TaskChecklistItem[]>(`/projects/${projectId}/tasks/${taskId}/checklists`),
  createTaskChecklist: (projectId: string, taskId: string, label: string) =>
    apiFetch<TaskChecklistItem>(`/projects/${projectId}/tasks/${taskId}/checklists`, {
      method: "POST",
      body: JSON.stringify({ label }),
    }),
  toggleTaskChecklist: (projectId: string, taskId: string, itemId: string, is_done: boolean) =>
    apiFetch<TaskChecklistItem>(`/projects/${projectId}/tasks/${taskId}/checklists/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_done }),
    }),
  deleteTaskChecklist: (projectId: string, taskId: string, itemId: string) =>
    apiFetch<void>(`/projects/${projectId}/tasks/${taskId}/checklists/${itemId}`, { method: "DELETE" }),

  // M04 — Calendar & Scheduling
  listEvents: (projectId: string) => apiFetch<CalendarEventItem[]>(`/projects/${projectId}/events`),
  updateEvent: (
    projectId: string,
    eventId: string,
    payload: { title?: string; event_type?: CalendarEventItem["event_type"]; start_at?: string; end_at?: string; location?: string | null; meeting_url?: string | null }
  ) => apiFetch<CalendarEventItem>(`/projects/${projectId}/events/${eventId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteEvent: (projectId: string, eventId: string) =>
    apiFetch<void>(`/projects/${projectId}/events/${eventId}`, { method: "DELETE" }),
  createEvent: (
    projectId: string,
    payload: { title: string; event_type?: CalendarEventItem["event_type"]; start_at: string; end_at: string; meeting_url?: string }
  ) => apiFetch<CalendarEventItem>(`/projects/${projectId}/events`, { method: "POST", body: JSON.stringify(payload) }),
  listPolls: (projectId: string) => apiFetch<AvailabilityPollItem[]>(`/projects/${projectId}/polls`),
  createPoll: (projectId: string, payload: { title: string; candidate_slots: string[] }) =>
    apiFetch<AvailabilityPollItem>(`/projects/${projectId}/polls`, { method: "POST", body: JSON.stringify(payload) }),
  respondPoll: (projectId: string, pollId: string, available_slots: string[]) =>
    apiFetch<{ status: string; poll_id: string }>(`/projects/${projectId}/polls/${pollId}/respond`, {
      method: "POST",
      body: JSON.stringify({ available_slots }),
    }),
  updatePollStatus: (projectId: string, pollId: string, status: "open" | "closed" | "confirmed") =>
    apiFetch<AvailabilityPollItem>(`/projects/${projectId}/polls/${pollId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  getMinutes: (projectId: string, eventId: string) =>
    apiFetch<MeetingMinuteItem | null>(`/projects/${projectId}/events/${eventId}/minutes`),
  saveMinutes: (
    projectId: string,
    eventId: string,
    payload: { agenda?: string; notes?: string; supervisor_feedback?: string; decisions?: string[] }
  ) => apiFetch<MeetingMinuteItem>(`/projects/${projectId}/events/${eventId}/minutes`, { method: "PUT", body: JSON.stringify(payload) }),

  // M05 — Notifications
  listNotifications: (category?: "inbox_action" | "update") =>
    apiFetch<NotificationItem[]>(`/notifications${category ? `?category=${category}` : ""}`),
  markNotificationRead: (id: string) => apiFetch<NotificationItem>(`/notifications/${id}/read`, { method: "PATCH" }),
  resolveNotification: (id: string) => apiFetch<NotificationItem>(`/notifications/${id}/resolve`, { method: "PATCH" }),
  getNotificationPreferences: () => apiFetch<NotificationPreferences>("/notifications/preferences"),
  updateNotificationPreferences: (payload: NotificationPreferences) =>
    apiFetch<NotificationPreferences>("/notifications/preferences", { method: "PUT", body: JSON.stringify(payload) }),

  // M06 — Global Search
  globalSearch: (q: string) => apiFetch<SearchHit[]>(`/search?q=${encodeURIComponent(q)}`),
};
