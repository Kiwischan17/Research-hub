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
  return (await response.json()) as T;
}

export interface ProjectSummary {
  id: string;
  workspace_id: string | null;
  title: string;
  slug: string;
  description: string | null;
  status: string;
}

export const researchApi = {
  health: () => apiFetch<{ status: string; service: string; version: string }>("/health"),
  listProjects: () => apiFetch<ProjectSummary[]>("/projects"),
};
