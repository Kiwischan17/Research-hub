import { supabase } from "./supabase";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8000/api/v1";

export interface ApiProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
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
      // ignore non-JSON error body
    }
    throw new Error(message);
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
  role: "lead" | "member" | "supervisor" | "viewer";
}

export const researchApi = {
  health: () => apiFetch<{ status: string; service: string; version: string }>("/health"),
  getMe: () => apiFetch<UserProfile>("/me"),
  syncAuth: (full_name?: string) =>
    apiFetch<UserProfile>("/auth/sync", { method: "POST", body: JSON.stringify({ full_name }) }),
  listWorkspaces: () => apiFetch<WorkspaceSummary[]>("/workspaces"),
  createWorkspace: (payload: { name: string; slug: string; description?: string }) =>
    apiFetch<WorkspaceSummary>("/workspaces", { method: "POST", body: JSON.stringify(payload) }),
  listProjects: (params?: { workspace_id?: string; standalone?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.standalone) q.set("standalone", "true");
    else if (params?.workspace_id) q.set("workspace_id", params.workspace_id);
    const qs = q.toString();
    return apiFetch<ProjectSummary[]>(`/projects${qs ? `?${qs}` : ""}`);
  },
  createProject: (payload: { workspace_id?: string | null; title: string; slug: string; description?: string }) =>
    apiFetch<ProjectSummary>("/projects", { method: "POST", body: JSON.stringify(payload) }),
  listProjectMembers: (projectId: string) => apiFetch<ProjectMember[]>(`/projects/${projectId}/members`),
  upsertProjectMember: (projectId: string, payload: { email: string; role: ProjectMember["role"] }) =>
    apiFetch<ProjectMember>(`/projects/${projectId}/members`, { method: "POST", body: JSON.stringify(payload) }),
  removeProjectMember: (projectId: string, userId: string) =>
    apiFetch<void>(`/projects/${projectId}/members/${userId}`, { method: "DELETE" }),
};
