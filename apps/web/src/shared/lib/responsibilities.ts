export type ProjectRole = "lead" | "member" | "supervisor" | "viewer" | string;
export type WorkspaceRole = "owner" | "admin" | "member" | string;

export interface ResponsibilityProfile {
  /** Member or lead who directly executes research tasks */
  hasResearchWork: boolean;
  /** Lead in the scoped project (or at least one project when scope = all) */
  canCoordinate: boolean;
  /** Supervisor in the scoped project (or at least one project when scope = all) */
  canSupervise: boolean;
  /** Owner/admin of at least one research group/workspace */
  isGroupOwner: boolean;
  /** Strictly read-only in the current scope */
  isReadOnly: boolean;
  /** Human-readable cumulative responsibility tags in Vietnamese */
  labels: string[];
}

export function deriveResponsibilityProfile(
  projectRoles: ProjectRole[],
  workspaceRoles: WorkspaceRole[] = []
): ResponsibilityProfile {
  const uniqueProjectRoles = Array.from(new Set(projectRoles.filter(Boolean)));
  const isLead = uniqueProjectRoles.includes("lead");
  const isMember = uniqueProjectRoles.includes("member");
  const isSupervisor = uniqueProjectRoles.includes("supervisor");
  const isGroupOwner = workspaceRoles.some((r) => r === "owner" || r === "admin");

  const hasResearchWork = isLead || isMember;
  const canCoordinate = isLead;
  const canSupervise = isSupervisor;
  const isReadOnly =
    uniqueProjectRoles.length > 0 &&
    !hasResearchWork &&
    !isSupervisor &&
    uniqueProjectRoles.every((r) => r === "viewer");

  const labels: string[] = [];
  if (isGroupOwner) labels.push("Chủ nhóm");
  if (isLead) labels.push("Trưởng đề tài");
  if (isMember || isLead) labels.push("Thành viên nghiên cứu");
  if (isSupervisor) labels.push("Giảng viên hướng dẫn");
  if (isReadOnly) labels.push("Chỉ đọc");

  return {
    hasResearchWork,
    canCoordinate,
    canSupervise,
    isGroupOwner,
    isReadOnly,
    labels,
  };
}

export function projectRoleLabel(role: ProjectRole): string {
  return (
    {
      lead: "Trưởng đề tài",
      member: "Thành viên",
      supervisor: "Giảng viên hướng dẫn",
      viewer: "Người xem",
    }[role] ?? role
  );
}
