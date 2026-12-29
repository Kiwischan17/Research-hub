import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ResourceItem, researchApi } from "../api/client";
import { MaterialIcon } from "./MaterialIcon";
import { useToast } from "./ToastProvider";

interface ResourcePickerProps {
  projectId: string;
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  relationLabel?: string;
  defaultKind?: "resource" | "result";
  defaultShareScope?: ResourceItem["share_scope"];
  allowMultiple?: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  notebook: "Notebook",
  code: "Mã nguồn",
  dataset: "Dữ liệu",
  pdf: "PDF",
  doc: "Tài liệu",
  sheet: "Bảng tính",
  slide: "Trình chiếu",
  image: "Hình ảnh",
  link: "Liên kết",
  other: "Tệp khác",
};

export function ResourcePicker({
  projectId,
  selectedIds,
  onChange,
  relationLabel = "Tài nguyên liên quan",
  defaultKind = "resource",
  defaultShareScope = "restricted",
  allowMultiple = true,
}: ResourcePickerProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"browse" | "new" | "drive">("browse");
  const [query, setQuery] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState("doc");
  const [newUrl, setNewUrl] = useState("");
  const [newProvider, setNewProvider] = useState<"researchos" | "gdrive" | "github">("researchos");

  const resources = useQuery({
    queryKey: ["resources", projectId, "picker"],
    queryFn: () => researchApi.listResources(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const oauthStatus = useQuery({
    queryKey: ["oauth-google-status"],
    queryFn: () => researchApi.getGoogleOAuthStatus(),
    retry: false,
  });

  const storageCfg = useQuery({
    queryKey: ["storage-config", "project", projectId],
    queryFn: () => researchApi.getProjectStorageConfig(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const createAndSelectMut = useMutation({
    mutationFn: () =>
      researchApi.createResource(projectId, {
        kind: defaultKind,
        resource_type: newType,
        title: newTitle.trim(),
        storage_provider: mode === "drive" ? "gdrive" : newProvider,
        external_provider: mode === "drive" ? "gdrive" : newProvider === "researchos" ? null : newProvider,
        external_url: newUrl.trim() || undefined,
        share_scope: defaultShareScope,
        submission_state: defaultKind === "result" ? "draft" : "draft",
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["resources", projectId] });
      const next = allowMultiple ? Array.from(new Set([...selectedIds, created.id])) : [created.id];
      onChange(next);
      setNewTitle("");
      setNewUrl("");
      setMode("browse");
      toast.success(`Đã đăng ký "${created.title}" vào kho tài nguyên đề tài và gắn liên kết.`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (resources.data ?? []).filter((r) => !q || r.title.toLowerCase().includes(q));
  }, [resources.data, query]);

  const selectedItems = useMemo(() => {
    const map = new Map((resources.data ?? []).map((r) => [r.id, r]));
    return selectedIds.map((id) => map.get(id)).filter((x): x is ResourceItem => Boolean(x));
  }, [resources.data, selectedIds]);

  function toggleId(id: string) {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange(allowMultiple ? [...selectedIds, id] : [id]);
    }
  }

  const storageAccountLabel =
    storageCfg.data?.connection_status === "connected" && storageCfg.data.connected_account_email
      ? `${storageCfg.data.connected_account_email}${storageCfg.data.root_folder_name ? ` / ${storageCfg.data.root_folder_name}` : ""}`
      : "Lưu trữ cá nhân / ResearchOS (chưa kết nối Google Drive)";

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">{relationLabel}</span>
        <div className="inline-flex items-center gap-1 text-[11.5px]" role="tablist" aria-label="Nguồn tài nguyên">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "browse"}
            onClick={() => setMode("browse")}
            className={`px-2 py-1 rounded-md border-0 cursor-pointer transition-colors ${
              mode === "browse"
                ? "bg-[var(--selected-bg)] text-[var(--selected-fg)] font-semibold"
                : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            Có sẵn trong đề tài
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "new"}
            onClick={() => setMode("new")}
            className={`px-2 py-1 rounded-md border-0 cursor-pointer transition-colors ${
              mode === "new"
                ? "bg-[var(--selected-bg)] text-[var(--selected-fg)] font-semibold"
                : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            Tài nguyên mới
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "drive"}
            onClick={() => setMode("drive")}
            className={`px-2 py-1 rounded-md border-0 cursor-pointer transition-colors ${
              mode === "drive"
                ? "bg-[var(--selected-bg)] text-[var(--selected-fg)] font-semibold"
                : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            Google Drive
          </button>
        </div>
      </div>

      {selectedItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedItems.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-xs text-[var(--text-primary)]"
            >
              <MaterialIcon name="folder" size={13} />
              <span className="max-w-[200px] truncate">{item.title}</span>
              <button
                type="button"
                className="ros-icon-btn ros-icon-btn--sm !w-5 !h-5 !min-w-0 !min-h-0"
                onClick={() => toggleId(item.id)}
                aria-label={`Gỡ ${item.title}`}
                title="Gỡ liên kết (không xóa tệp gốc)"
              >
                <MaterialIcon name="close" size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      {mode === "browse" && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-2 space-y-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tài nguyên trong đề tài..."
            className="ros-input !min-h-[30px] !py-1 !px-2.5 !text-xs"
          />
          <div className="max-h-36 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {filtered.length === 0 ? (
              <p className="text-[11.5px] text-[var(--text-secondary)] m-0 py-2 px-1">
                Chưa có tài nguyên phù hợp. Bạn có thể chuyển sang tab Tài nguyên mới để đăng ký.
              </p>
            ) : (
              filtered.map((r) => {
                const checked = selectedIds.includes(r.id);
                return (
                  <label
                    key={r.id}
                    className="flex items-center justify-between gap-2 py-1.5 px-1.5 cursor-pointer hover:bg-[var(--surface-muted)] rounded text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type={allowMultiple ? "checkbox" : "radio"}
                        checked={checked}
                        onChange={() => toggleId(r.id)}
                        className="accent-[var(--action-primary)]"
                      />
                      <span className="truncate text-[var(--text-primary)]">{r.title}</span>
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      {TYPE_LABELS[r.resource_type] ?? r.resource_type}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}

      {(mode === "new" || mode === "drive") && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] p-3 space-y-2.5 text-xs">
          <div className="text-[11px] text-[var(--text-secondary)]">
            Vị trí lưu: <strong className="text-[var(--text-primary)]">{storageAccountLabel}</strong>
          </div>
          {mode === "drive" && !oauthStatus.data?.oauth_configured && (
            <div className="p-2 rounded bg-[var(--pastel-butter-bg)] text-[var(--pastel-butter-fg)] text-[11.5px] leading-relaxed">
              Chưa cấu hình Google OAuth trên máy chủ. Bạn vẫn có thể dán liên kết tệp Google Drive sẵn có để lưu tham chiếu (không sao chép tệp).
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={mode === "drive" ? "Tên tệp trên Google Drive..." : "Tên tài nguyên mới..."}
              className="ros-input !min-h-[32px] !py-1 !text-xs sm:col-span-2"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="ros-input !min-h-[32px] !py-1 !text-xs"
              aria-label="Loại tài nguyên"
            >
              {Object.entries(TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder={mode === "drive" ? "https://drive.google.com/file/d/..." : "Liên kết tệp / GitHub / Colab (tùy chọn)"}
              className="ros-input !min-h-[32px] !py-1 !text-xs sm:col-span-2"
            />
            {mode === "new" ? (
              <select
                value={newProvider}
                onChange={(e) => setNewProvider(e.target.value as typeof newProvider)}
                className="ros-input !min-h-[32px] !py-1 !text-xs"
                aria-label="Nguồn lưu trữ"
              >
                <option value="researchos">ResearchOS</option>
                <option value="gdrive">Google Drive</option>
                <option value="github">GitHub</option>
              </select>
            ) : (
              <div className="text-[11px] text-[var(--text-secondary)] flex items-center">
                Lưu tham chiếu Drive
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!newTitle.trim() || createAndSelectMut.isPending}
              onClick={() => createAndSelectMut.mutate()}
              className="ros-btn-ghost !min-h-[30px] !py-1 !px-3 !text-xs"
            >
              {createAndSelectMut.isPending ? "Đang đăng ký…" : "Lưu vào kho & gắn liên kết"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
