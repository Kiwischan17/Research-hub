export type DeepLinkEntityType =
  | "task"
  | "milestone"
  | "issue"
  | "review"
  | "review_request"
  | "resource"
  | "paper"
  | "library_entry"
  | "event"
  | "meeting"
  | string;

export function buildEntityUrl({
  entityType,
  entityId,
  projectId,
}: {
  entityType?: DeepLinkEntityType | null;
  entityId?: string | null;
  projectId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (projectId) params.set("project", projectId);

  const q = (extra: Record<string, string | null | undefined>) => {
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  };

  switch (entityType) {
    case "task":
      return `/tasks${q({ task: entityId })}`;
    case "milestone":
      return `/tasks${q({ tab: "progress" })}`;
    case "issue":
      return `/workspace${q({ room: "guidance", issue: entityId })}`;
    case "review":
    case "review_request":
      return `/workspace${q({ room: "guidance", review: entityId })}`;
    case "resource":
      return `/workspace${q({ room: "files", resource: entityId })}`;
    case "paper":
    case "library_entry":
      return `/library${q({ entry: entityId })}`;
    case "event":
    case "meeting":
      return `/calendar${q({ event: entityId })}`;
    default:
      return `/workspace${q({})}`;
  }
}
