import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sanitizeCsvCell } from "../../shared/lib/safeUrl";
import { LibraryEntryItem, researchApi } from "../../shared/api/client";
import { CenteredDialog, CopyChip, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { PaperCoverSvg } from "./PaperCoverSvg";
import { loadLocalFile, saveLocalFile } from "../../shared/lib/localFileStore";
import { useToast } from "../../shared/ui/ToastProvider";

type ArchiveViewMode = "archive" | "profile" | "reader";
type LayoutMode = "gallery" | "list" | "matrix";
type NavFilter = "all" | "pinned" | LibraryEntryItem["reading_status"];
type SortMode = "recent" | "title" | "year";

function buildBibtex(item: LibraryEntryItem): string {
  const firstAuthor = (item.authors[0] ?? "author").split(" ").pop()?.toLowerCase() ?? "ref";
  const key = `${firstAuthor}${item.published_year ?? "nd"}`;
  return `@article{${key},\n  title = {${item.title}},\n  author = {${item.authors.join(" and ") || "Unknown"}},\n  journal = {${item.venue ?? ""}},\n  year = {${item.published_year ?? ""}},\n  doi = {${item.doi ?? ""}}\n}`;
}

function buildRis(item: LibraryEntryItem): string {
  const lines = ["TY  - JOUR", `TI  - ${item.title}`];
  item.authors.forEach((a) => lines.push(`AU  - ${a}`));
  if (item.venue) lines.push(`JO  - ${item.venue}`);
  if (item.published_year) lines.push(`PY  - ${item.published_year}`);
  if (item.doi) lines.push(`DO  - ${item.doi}`);
  lines.push("ER  - ");
  return lines.join("\n");
}

function buildApa(item: LibraryEntryItem): string {
  const authors = item.authors.length > 0 ? item.authors.join(", ") : "Unknown";
  const year = item.published_year ? `(${item.published_year})` : "(n.d.)";
  const venue = item.venue ? ` ${item.venue}.` : "";
  const doi = item.doi ? ` https://doi.org/${item.doi}` : "";
  return `${authors} ${year}. ${item.title}.${venue}${doi}`;
}

function downloadText(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function LibraryPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const wsParam = searchParams.get("workspace");
  const projParam = searchParams.get("project");
  const scopeType: "personal" | "workspace" | "project" = wsParam ? "workspace" : projParam ? "project" : "personal";
  const activeTargetId = scopeType === "workspace" ? wsParam : scopeType === "project" ? projParam : null;

  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: () => researchApi.listWorkspaces(), retry: false });
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });

  const navParam = searchParams.get("nav");
  const [viewMode, setViewMode] = useState<ArchiveViewMode>("archive");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("gallery");
  const [navFilter, setNavFilter] = useState<NavFilter>(navParam === "pinned" ? "pinned" : "all");
  useEffect(() => {
    if (navParam === "pinned") setNavFilter("pinned");
  }, [navParam]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortMode>("recent");
  const [searchQuery, setSearchQuery] = useState("");
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [citationOpen, setCitationOpen] = useState(false);

  // Add Document Modal (Image 04)
  const [addOpen, setAddOpen] = useState(false);
  const [doiInput, setDoiInput] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [pinOnAdd, setPinOnAdd] = useState(false);
  const [localPdfMap, setLocalPdfMap] = useState<Record<string, { name: string; size: string; url: string }>>({});
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [pendingPdf, setPendingPdf] = useState<{ name: string; size: string; url: string; progress: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Selected entry for Profile (Images 05+07) & Reading Workspace (Image 06)
  const [selected, setSelected] = useState<LibraryEntryItem | null>(null);
  const [readingStatus, setReadingStatus] = useState<LibraryEntryItem["reading_status"]>("unread");
  const [assignedTo, setAssignedTo] = useState<string>("");
  const [privateNotes, setPrivateNotes] = useState("");
  const [gap, setGap] = useState("");
  const [method, setMethod] = useState("");
  const [dataset, setDataset] = useState("");
  const [findings, setFindings] = useState("");

  // Contextual permissions & edit access request states
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestReason, setRequestReason] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Split Reader Resizer & Focus Mode (Image 06)
  const [splitPct, setSplitPct] = useState(58);
  const [focusMode, setFocusMode] = useState(false);
  const [matrixCols, setMatrixCols] = useState({
    methodology: true,
    dataset: true,
    gap: true,
    findings: true,
  });
  const splitRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setSelected(null);
    setViewMode("archive");
    setShareMenuOpen(false);
    setCitationOpen(false);
    setRequestOpen(false);
    setConfirmDeleteOpen(false);
  }, [scopeType, activeTargetId]);

  const entryParam = searchParams.get("entry");
  useEffect(() => {
    if (!entryParam) return;
    if (selected?.id === entryParam) return;
    let cancelled = false;
    researchApi
      .getLibraryEntry(entryParam)
      .then((item) => {
        if (!cancelled) {
          syncForm(item);
          setViewMode("profile");
        }
      })
      .catch(() => {
        /* ignore if unauthorized or not found */
      });
    return () => {
      cancelled = true;
    };
  }, [entryParam]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current || !splitRef.current) return;
      const rect = splitRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.min(76, Math.max(30, Math.round(pct))));
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const entries = useQuery({
    queryKey: ["library", scopeType, activeTargetId ?? "me"],
    queryFn: () => {
      if (scopeType === "workspace" && activeTargetId) return researchApi.listWorkspaceLibrary(activeTargetId);
      if (scopeType === "project" && activeTargetId) return researchApi.listLibrary(activeTargetId);
      return researchApi.listPersonalLibrary();
    },
    enabled: scopeType === "personal" || Boolean(activeTargetId),
    retry: false,
  });

  useEffect(() => {
    const reqEntry = searchParams.get("entry");
    if (reqEntry && entries.isSuccess) {
      const found = (entries.data ?? []).find((e) => e.id === reqEntry || e.paper_id === reqEntry);
      if (found) openProfile(found);
      else toast.warning("Không tìm thấy tài liệu được yêu cầu hoặc bạn không có quyền truy cập.");
    }
  }, [searchParams, entries.isSuccess, entries.data]);

  const projectMembers = useQuery({
    queryKey: ["project-members", activeTargetId],
    queryFn: () => researchApi.listProjectMembers(activeTargetId!),
    enabled: scopeType === "project" && Boolean(activeTargetId),
    retry: false,
  });

  function syncForm(item: LibraryEntryItem) {
    setSelected(item);
    setReadingStatus(item.reading_status);
    setAssignedTo(item.assigned_to ?? "");
    setPrivateNotes(item.private_notes ?? "");
    setGap(item.research_gap ?? "");
    setMethod(item.methodology ?? "");
    setDataset(item.dataset_used ?? "");
    setFindings(item.key_findings ?? "");
  }

  function openProfile(item: LibraryEntryItem) {
    syncForm(item);
    setViewMode("profile");
  }

  function openReader(item: LibraryEntryItem) {
    syncForm(item);
    setViewMode("reader");
    if (!localPdfMap[item.id]) {
      void loadLocalFile(item.id).then((stored) => {
        if (!stored) return;
        const url = URL.createObjectURL(stored.blob);
        const size = `${(stored.size / (1024 * 1024)).toFixed(1)} MB`;
        setLocalPdfMap((prev) => ({ ...prev, [item.id]: { name: stored.name, size, url } }));
      });
    }
  }

  function attachLocalPdf(file: File | undefined, targetEntryId?: string) {
    if (!file) return;
    setUploadError(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Chỉ hỗ trợ tệp định dạng PDF.");
      return;
    }
    const url = URL.createObjectURL(file);
    const size = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
    if (targetEntryId) {
      setLocalPdfMap((prev) => ({ ...prev, [targetEntryId]: { name: file.name, size, url } }));
      void saveLocalFile(targetEntryId, file);
      toast.success(`Đã nạp PDF "${file.name}" vào không gian đọc cục bộ (lưu bền vững trên trình duyệt).`);
    } else {
      setPendingPdfFile(file);
      setPendingPdf({ name: file.name, size, url, progress: 100 });
    }
  }

  const addScopedPaper = async (meta: { doi?: string; title: string; authors?: string[]; venue?: string | null; published_year?: number | null; source_url?: string }) => {
    const body = { ...meta, is_pinned: pinOnAdd };
    if (scopeType === "workspace" && activeTargetId) return researchApi.addPaperToWorkspaceLibrary(activeTargetId, body);
    if (scopeType === "project" && activeTargetId) return researchApi.addPaperToLibrary(activeTargetId, body);
    return researchApi.addPaperToPersonalLibrary(body);
  };

  const lookupAndAddMut = useMutation({
    mutationFn: async (doi: string) => {
      const meta = await researchApi.lookupDoi(scopeType === "project" ? activeTargetId : null, doi);
      return addScopedPaper(meta);
    },
    onSuccess: (created) => {
      if (pendingPdf) {
        setLocalPdfMap((prev) => ({ ...prev, [created.id]: pendingPdf }));
        if (pendingPdfFile) void saveLocalFile(created.id, pendingPdfFile);
        setPendingPdfFile(null);
        setPendingPdf(null);
      }
      setDoiInput("");
      setPinOnAdd(false);
      setAddOpen(false);
      openProfile(created);
      toast.success("Đã tra cứu Crossref và lưu ấn phẩm vào thư viện.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const addManualMut = useMutation({
    mutationFn: () => addScopedPaper({ title: manualTitle.trim() }),
    onSuccess: (created) => {
      if (pendingPdf) {
        setLocalPdfMap((prev) => ({ ...prev, [created.id]: pendingPdf }));
        if (pendingPdfFile) void saveLocalFile(created.id, pendingPdfFile);
        setPendingPdfFile(null);
        setPendingPdf(null);
      }
      setManualTitle("");
      setPinOnAdd(false);
      setAddOpen(false);
      openProfile(created);
      toast.success("Đã thêm tài liệu vào thư viện.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateMatrixMut = useMutation({
    mutationFn: () => {
      const payload = {
        reading_status: readingStatus,
        assigned_to: assignedTo || null,
        private_notes: privateNotes,
        research_gap: gap,
        methodology: method,
        dataset_used: dataset,
        key_findings: findings,
      };
      if (scopeType === "workspace" && activeTargetId) return researchApi.updateWorkspaceMatrix(activeTargetId, selected!.id, payload);
      if (scopeType === "project" && activeTargetId) return researchApi.updateMatrix(activeTargetId, selected!.id, payload);
      return researchApi.updatePersonalMatrix(selected!.id, payload);
    },
    onSuccess: (updated) => {
      syncForm(updated);
      toast.success("Đã lưu ghi chú và bảng tổng quan tài liệu.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const copyEntryMut = useMutation({
    mutationFn: ({ entryId, target_scope, target_id }: { entryId: string; target_scope: "personal" | "workspace" | "project"; target_id?: string | null }) =>
      researchApi.copyLibraryEntry(entryId, { target_scope, target_id }),
    onSuccess: (_created, vars) => {
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              linked_scopes: [
                ...(prev.linked_scopes ?? []),
                { scope_type: vars.target_scope, target_id: vars.target_id ?? null },
              ],
            }
          : prev
      );
      setShareMenuOpen(false);
      toast.success(
        vars.target_scope === "personal"
          ? "Đã lưu bản sao vào Thư viện cá nhân của bạn."
          : "Đã thêm tài liệu vào thư viện đích (giữ nguyên bản gốc tại thư viện nguồn)."
      );
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const requestEditMut = useMutation({
    mutationFn: () => researchApi.requestLibraryEditAccess(selected!.id, requestReason.trim() || undefined),
    onSuccess: (req) => {
      setRequestOpen(false);
      setRequestReason("");
      setSelected((prev) =>
        prev
          ? {
              ...prev,
              my_edit_request: { id: req.id, status: req.status, reason: req.reason, created_at: req.created_at },
            }
          : prev
      );
      toast.success("Đã gửi yêu cầu xin quyền chỉnh sửa đến người đăng tài liệu.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const cancelRequestMut = useMutation({
    mutationFn: (requestId: string) => researchApi.cancelLibraryEditRequest(requestId),
    onSuccess: () => {
      setSelected((prev) => (prev ? { ...prev, my_edit_request: null } : prev));
      toast.info("Đã hủy yêu cầu xin quyền chỉnh sửa.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const revokeAccessMut = useMutation({
    mutationFn: (targetUserId: string) => researchApi.revokeLibraryEditPermission(selected!.id, targetUserId),
    onSuccess: (_res, targetUserId) => {
      setSelected((prev) =>
        prev ? { ...prev, editors: (prev.editors ?? []).filter((e) => e.user_id !== targetUserId) } : prev
      );
      toast.info("Đã thu hồi quyền chỉnh sửa.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const togglePinMut = useMutation({
    mutationFn: (entry: LibraryEntryItem) => {
      const payload = { is_pinned: !entry.is_pinned };
      if (scopeType === "workspace" && activeTargetId) return researchApi.updateWorkspaceMatrix(activeTargetId, entry.id, payload);
      if (scopeType === "project" && activeTargetId) return researchApi.updateMatrix(activeTargetId, entry.id, payload);
      return researchApi.updatePersonalMatrix(entry.id, payload);
    },
    onSuccess: (updated) => {
      if (selected?.id === updated.id) syncForm(updated);
      toast.success(updated.is_pinned ? "Đã ghim vào Tài liệu trọng tâm." : "Đã bỏ ghim khỏi Tài liệu trọng tâm.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteEntryMut = useMutation({
    mutationFn: () => researchApi.deleteLibraryEntry(selected!.id),
    onSuccess: () => {
      setConfirmDeleteOpen(false);
      setSelected(null);
      setViewMode("archive");
      toast.success("Đã gỡ tài liệu khỏi thư viện này.");
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function onLookup(e: FormEvent) {
    e.preventDefault();
    if (doiInput.trim()) lookupAndAddMut.mutate(doiInput.trim());
  }

  const allEntries = entries.data ?? [];
  const allTags = useMemo(() => {
    const set = new Set<string>();
    allEntries.forEach((e) => e.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [allEntries]);

  const featuredEntries = useMemo(() => {
    return allEntries.filter((e) => e.is_pinned).slice(0, 4);
  }, [allEntries]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allEntries.filter((e) => {
      const matchNav =
        navFilter === "all"
          ? true
          : navFilter === "pinned"
            ? e.is_pinned
            : e.reading_status === navFilter;
      const matchTag = !selectedTag || e.tags.includes(selectedTag);
      const matchSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        (e.doi ?? "").toLowerCase().includes(q) ||
        (e.methodology ?? "").toLowerCase().includes(q) ||
        e.authors.some((a) => a.toLowerCase().includes(q));
      return matchNav && matchTag && matchSearch;
    });

    if (sortBy === "title") return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === "year") return [...filtered].sort((a, b) => (b.published_year ?? 0) - (a.published_year ?? 0));
    return filtered;
  }, [allEntries, navFilter, selectedTag, searchQuery, sortBy]);

  // SCREEN 3: READING WORKSPACE (Image 06 — Split Resizable Reader + Margin Notes)
  if (viewMode === "reader" && selected) {
    const attachedPdf = localPdfMap[selected.id];
    return (
      <div className="m01-reader-shell" data-focus={focusMode}>
        <header className="m01-reader-bar">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" className="m01-ghost-btn" onClick={() => setViewMode("profile")}>
              ← Hồ sơ bài báo
            </button>
            <span className="text-sm font-medium truncate text-[var(--text-primary)]">{selected.title}</span>
          </div>

          <div className="flex items-center gap-2">
            <label className="m01-ghost-btn cursor-pointer">
              <span>{attachedPdf ? "Đổi PDF cục bộ" : "Mở PDF từ máy"}</span>
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => attachLocalPdf(e.target.files?.[0], selected.id)}
              />
            </label>
            <button
              type="button"
              className="m01-ghost-btn"
              onClick={() => setFocusMode((f) => !f)}
              title="Chế độ tập trung"
            >
              {focusMode ? "Hiện khung đầy đủ" : "Chế độ tập trung"}
            </button>
          </div>
        </header>

        <div ref={splitRef} className="m01-split-pane">
          <div className="m01-reader-doc" style={{ width: `${splitPct}%` }}>
            {attachedPdf ? (
              <iframe title={selected.title} src={attachedPdf.url} className="w-full h-full border-0 rounded-md" />
            ) : layoutMode === "matrix" ? (
              <section className="space-y-3" aria-label="Literature Review Matrix (LIB.10–14)">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)]">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-technical text-[11px] text-[var(--text-secondary)] uppercase">Cột Matrix:</span>
                    {(
                      [
                        { key: "methodology", label: "Phương pháp" },
                        { key: "dataset", label: "Dữ liệu" },
                        { key: "gap", label: "Khoảng trống" },
                        { key: "findings", label: "Kết quả chính" },
                      ] as const
                    ).map((col) => (
                      <label key={col.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={matrixCols[col.key]}
                          onChange={(e) => setMatrixCols((prev) => ({ ...prev, [col.key]: e.target.checked }))}
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => downloadText("library.bib", visibleEntries.map(buildBibtex).join("\n\n"))}
                    >
                      Xuất BibTeX
                    </button>
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => downloadText("library.ris", visibleEntries.map(buildRis).join("\n"))}
                    >
                      Xuất RIS
                    </button>
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => downloadText("citations-apa.txt", visibleEntries.map(buildApa).join("\n\n"))}
                    >
                      Xuất APA
                    </button>
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => {
                        const header = ["Title", "Authors", "Year", "Status", "Methodology", "Dataset", "Research Gap", "Key Findings"];
                        const rows = visibleEntries.map((e) =>
                          [
                            e.title,
                            e.authors.join("; "),
                            String(e.published_year ?? ""),
                            e.reading_status,
                            e.methodology ?? "",
                            e.dataset_used ?? "",
                            e.research_gap ?? "",
                            e.key_findings ?? "",
                          ]
                            .map((v) => `"${sanitizeCsvCell(v).replace(/"/g, '""')}"`)
                            .join(",")
                        );
                        downloadText("literature-matrix.csv", `\uFEFF${header.join(",")}\n${rows.join("\n")}`, "text/csv;charset=utf-8");
                      }}
                    >
                      Xuất CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--canvas)]">
                  <table className="pm-table">
                    <thead>
                      <tr>
                        <th>Ấn phẩm &amp; Năm</th>
                        <th>Trạng thái</th>
                        {matrixCols.methodology && <th>Phương pháp</th>}
                        {matrixCols.dataset && <th>Bộ dữ liệu</th>}
                        {matrixCols.gap && <th>Khoảng trống (Gap)</th>}
                        {matrixCols.findings && <th>Kết quả chính</th>}
                        <th className="text-right">Reader</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEntries.map((entry) => (
                        <tr key={entry.id} onClick={() => openReader(entry)}>
                          <td className="min-w-[200px]">
                            <div className="font-medium text-xs text-[var(--text-primary)]">{entry.title}</div>
                            <div className="font-technical text-[10.5px] text-[var(--text-secondary)]">
                              {entry.authors[0] || "—"} · {entry.published_year ?? "n.d."}
                            </div>
                          </td>
                          <td><StatusPill value={entry.reading_status} /></td>
                          {matrixCols.methodology && <td className="text-xs text-[var(--text-secondary)]">{entry.methodology || "—"}</td>}
                          {matrixCols.dataset && <td className="text-xs text-[var(--text-secondary)]">{entry.dataset_used || "—"}</td>}
                          {matrixCols.gap && <td className="text-xs text-[var(--text-secondary)]">{entry.research_gap || "—"}</td>}
                          {matrixCols.findings && <td className="text-xs text-[var(--text-secondary)]">{entry.key_findings || "—"}</td>}
                          <td className="text-right" onClick={(ev) => ev.stopPropagation()}>
                            <button type="button" className="pm-row-arrow" onClick={() => openReader(entry)}>
                              Split →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <article className="m01-reader-sheet">
                <div className="text-xs text-[var(--text-secondary)]">
                  {selected.venue || "Tài liệu học thuật"} · {selected.published_year ?? "n.d."}
                  {selected.doi ? ` · DOI: ${selected.doi}` : ""}
                </div>
                <h1 className="font-display text-3xl font-semibold mt-2 mb-3 text-[var(--text-primary)]">
                  {selected.title}
                </h1>
                <p className="text-sm text-[var(--text-secondary)] mb-6">
                  {selected.authors.join(", ") || "Chưa có thông tin tác giả"}
                </p>

                <div className="m01-reader-callout">
                  <strong>Chưa đính kèm tệp PDF</strong>
                  <span>
                    Thông tin tài liệu và bảng tổng quan đã được lưu. Chọn “Mở PDF từ máy” để đọc cùng ghi chú.
                  </span>
                </div>

                {selected.key_findings && (
                  <section className="mt-6 space-y-1">
                    <h3 className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Phát hiện chính</h3>
                    <p className="text-sm leading-relaxed">{selected.key_findings}</p>
                  </section>
                )}
              </article>
            )}
          </div>

          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Thay đổi kích thước vùng đọc"
            tabIndex={0}
            className="m01-resizer"
            onMouseDown={() => {
              draggingRef.current = true;
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSplitPct((p) => Math.max(30, p - 4));
              if (e.key === "ArrowRight") setSplitPct((p) => Math.min(76, p + 4));
            }}
          />

          <aside className="m01-reader-notes" style={{ width: `${100 - splitPct}%` }}>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <strong className="text-sm">Ghi chú bên lề &amp; Matrix</strong>
              <StatusPill value={readingStatus} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMatrixMut.mutate();
              }}
              className="space-y-3.5"
            >
              <label className="pm-field">
                <span>Trạng thái đọc</span>
                <select
                  value={readingStatus}
                  onChange={(e) => setReadingStatus(e.target.value as LibraryEntryItem["reading_status"])}
                >
                  <option value="unread">Chưa đọc</option>
                  <option value="reading">Đang đọc</option>
                  <option value="synthesized">Đã tổng hợp</option>
                </select>
              </label>
              {scopeType === "project" && (projectMembers.data ?? []).length > 0 && (
                <label className="pm-field">
                  <span>Phân công đọc</span>
                  <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                    <option value="">Chưa phân công</option>
                    {(projectMembers.data ?? []).map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="pm-field">
                <span>{scopeType === "personal" ? "Ghi chú riêng tư" : "Ghi chú & thảo luận"}</span>
                <textarea rows={2} value={privateNotes} onChange={(e) => setPrivateNotes(e.target.value)} placeholder="Nhận xét nhanh về tài liệu..." />
              </label>

              <label className="pm-field">
                <span>Phương pháp</span>
                <input value={method} onChange={(e) => setMethod(e.target.value)} placeholder="Vd: Panel Fixed Effects…" />
              </label>

              <label className="pm-field">
                <span>Bộ dữ liệu</span>
                <input value={dataset} onChange={(e) => setDataset(e.target.value)} placeholder="Phạm vi mẫu & dữ liệu…" />
              </label>

              <label className="pm-field">
                <span>Phát hiện chính</span>
                <textarea rows={3} value={findings} onChange={(e) => setFindings(e.target.value)} />
              </label>

              <label className="pm-field">
                <span>Khoảng trống nghiên cứu</span>
                <textarea rows={3} value={gap} onChange={(e) => setGap(e.target.value)} />
              </label>

              <button type="submit" disabled={updateMatrixMut.isPending} className="pm-btn-primary w-full">
                {updateMatrixMut.isPending ? "Đang lưu…" : "Lưu ghi chú"}
              </button>
            </form>
          </aside>
        </div>
      </div>
    );
  }

  // SCREEN 2: ACADEMIC PAPER PROFILE (Compact Editorial Detail)
  if (viewMode === "profile" && selected) {
    return (
      <div className="m01-profile-page">
        <div className="m01-profile-container">
          <div className="m01-profile-topbar">
            <button type="button" className="m01-profile-back" onClick={() => setViewMode("archive")}>
              <span>← Thư viện / Chi tiết tài liệu</span>
            </button>
            <button
              type="button"
              className="m01-profile-matrix-link"
              onClick={() => {
                setViewMode("archive");
                setLayoutMode("matrix");
              }}
            >
              <MaterialIcon name="library" size={15} />
              <span>Bảng tổng hợp</span>
            </button>
          </div>

          <header className="m01-profile-header">
            <PaperCoverSvg entry={selected} size="sm" />

            <div className="m01-profile-head-meta">
              <div className="m01-profile-kicker">
                {selected.venue || "Ấn phẩm nghiên cứu"} · {selected.published_year ?? "n.d."}
              </div>
              <h1 className="m01-profile-title">{selected.title}</h1>
              <p className="m01-profile-authors">{selected.authors.join(", ") || "Chưa cập nhật tác giả"}</p>

              <div className="m01-profile-meta-row">
                <select
                  aria-label="Trạng thái đọc"
                  disabled={selected.can_edit === false}
                  className="m01-status-select"
                  value={readingStatus}
                  onChange={(e) => setReadingStatus(e.target.value as LibraryEntryItem["reading_status"])}
                >
                  <option value="unread">Chưa đọc</option>
                  <option value="reading">Đang đọc</option>
                  <option value="synthesized">Đã tổng hợp</option>
                </select>
                {selected.tags.map((t) => (
                  <span key={t} className="m01-chip">
                    {t}
                  </span>
                ))}
              </div>

              <div className="m01-profile-actions">
                <button type="button" className="ros-btn-primary" onClick={() => openReader(selected)}>
                  <MaterialIcon name="library" size={16} />
                  <span>Đọc tài liệu</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    className="ros-btn-ghost"
                    aria-expanded={shareMenuOpen}
                    onClick={() => {
                      setCitationOpen(false);
                      setShareMenuOpen((v) => !v);
                    }}
                  >
                    + Thêm vào đề tài
                  </button>
                  {shareMenuOpen && (
                    <div className="m04-popover left-0 !min-w-[260px] space-y-1" role="menu">
                      <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase text-[var(--text-secondary)]">
                        Thư viện nhóm
                      </div>
                      {(workspaces.data ?? []).map((ws) => {
                        const saved = selected.linked_scopes?.some((s) => s.scope_type === "workspace" && s.target_id === ws.id);
                        return (
                          <button
                            key={ws.id}
                            type="button"
                            disabled={saved || copyEntryMut.isPending}
                            className="m04-popover-item"
                            onClick={() => copyEntryMut.mutate({ entryId: selected.id, target_scope: "workspace", target_id: ws.id })}
                          >
                            <span className="truncate">{ws.name}</span>
                            <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                              {saved ? "✓ Đã lưu" : "Thêm"}
                            </span>
                          </button>
                        );
                      })}
                      <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold uppercase text-[var(--text-secondary)] border-t border-[var(--border-subtle)]">
                        Tài liệu đề tài
                      </div>
                      {(projects.data ?? []).map((p) => {
                        const saved = selected.linked_scopes?.some((s) => s.scope_type === "project" && s.target_id === p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={saved || copyEntryMut.isPending}
                            className="m04-popover-item"
                            onClick={() => copyEntryMut.mutate({ entryId: selected.id, target_scope: "project", target_id: p.id })}
                          >
                            <span className="truncate">{p.title}</span>
                            <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                              {saved ? "✓ Đã lưu" : "Thêm"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {scopeType !== "personal" && (
                  <button
                    type="button"
                    className="ros-btn-ghost"
                    disabled={
                      copyEntryMut.isPending ||
                      Boolean(selected.linked_scopes?.some((s) => s.scope_type === "personal"))
                    }
                    onClick={() => copyEntryMut.mutate({ entryId: selected.id, target_scope: "personal", target_id: null })}
                  >
                    {selected.linked_scopes?.some((s) => s.scope_type === "personal")
                      ? "✓ Đã lưu cá nhân"
                      : "+ Lưu vào thư viện của tôi"}
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    className="ros-btn-ghost"
                    aria-expanded={citationOpen}
                    onClick={() => {
                      setShareMenuOpen(false);
                      setCitationOpen((v) => !v);
                    }}
                  >
                    <MaterialIcon name="copy" size={14} />
                    <span>Trích dẫn</span>
                  </button>
                  {citationOpen && (
                    <div className="m04-popover left-0 !min-w-[240px] space-y-1.5 p-2" role="menu">
                      <div className="px-1.5 py-0.5 text-[10.5px] font-semibold uppercase text-[var(--text-secondary)]">
                        Sao chép & Xuất trích dẫn
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <CopyChip text={buildBibtex(selected)} label="Sao chép BibTeX" />
                        <CopyChip text={buildApa(selected)} label="Sao chép APA" />
                        {selected.doi && <CopyChip text={selected.doi} label={`DOI: ${selected.doi}`} />}
                        <button
                          type="button"
                          className="m04-popover-item"
                          onClick={() => downloadText(`${selected.id}.ris`, buildRis(selected))}
                        >
                          <span>Tải tệp .ris</span>
                          <MaterialIcon name="external" size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {selected.can_edit !== false && (
                  <button
                    type="button"
                    className="ros-icon-btn m01-pin-btn"
                    data-pinned={selected.is_pinned}
                    aria-pressed={selected.is_pinned}
                    aria-label={selected.is_pinned ? "Bỏ ghim khỏi tài liệu trọng tâm" : "Ghim vào tài liệu trọng tâm"}
                    title={selected.is_pinned ? "Bỏ ghim khỏi tài liệu trọng tâm" : "Ghim vào tài liệu trọng tâm"}
                    disabled={togglePinMut.isPending}
                    onClick={() => togglePinMut.mutate(selected)}
                  >
                    <MaterialIcon name={selected.is_pinned ? "pinFilled" : "pin"} size={17} />
                  </button>
                )}
              </div>
            </div>
          </header>

          <form
            className="m01-profile-body"
            onSubmit={(e) => {
              e.preventDefault();
              updateMatrixMut.mutate();
            }}
          >
            <section className="m01-profile-main" aria-label="Tổng hợp nghiên cứu">
              <div className="m01-section-head">
                <div>
                  <h2 className="m01-section-title">Tổng hợp nghiên cứu</h2>
                  <p className="m01-section-sub">
                    {selected.can_edit !== false
                      ? "Chỉnh sửa trực tiếp — đồng bộ với Bảng tổng hợp của phạm vi hiện tại."
                      : "Bạn đang xem ở chế độ chỉ đọc."}
                  </p>
                </div>
                {selected.can_edit !== false ? (
                  <button type="submit" disabled={updateMatrixMut.isPending} className="ros-btn-primary">
                    {updateMatrixMut.isPending ? "Đang lưu…" : "Lưu thay đổi"}
                  </button>
                ) : selected.my_edit_request?.status === "pending" ? (
                  <div className="flex items-center gap-2">
                    <StatusPill value="pending" label="Đang chờ cấp quyền" />
                    <button
                      type="button"
                      disabled={cancelRequestMut.isPending}
                      onClick={() => cancelRequestMut.mutate(selected.my_edit_request!.id)}
                      className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-transparent border-0 cursor-pointer underline-offset-2 hover:underline"
                    >
                      Hủy yêu cầu
                    </button>
                  </div>
                ) : selected.can_request_edit ? (
                  <button
                    type="button"
                    onClick={() => setRequestOpen((v) => !v)}
                    className="ros-btn-ghost !min-h-[32px] !py-1 !px-3 !text-xs"
                  >
                    Xin quyền chỉnh sửa
                  </button>
                ) : null}
              </div>

              {requestOpen && selected.can_edit === false && !selected.my_edit_request && (
                <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xs font-semibold text-[var(--text-primary)]">
                      Gửi yêu cầu xin quyền chỉnh sửa tới {selected.added_by_name || "người đăng tài liệu"}
                    </strong>
                    <button
                      type="button"
                      className="ros-icon-btn ros-icon-btn--sm"
                      onClick={() => setRequestOpen(false)}
                      aria-label="Đóng biểu mẫu xin quyền"
                    >
                      <MaterialIcon name="close" size={15} />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    className="ros-input !text-xs"
                    placeholder="Lý do ngắn (không bắt buộc)..."
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" className="ros-btn-ghost !min-h-[30px] !py-1 !px-3 !text-xs" onClick={() => setRequestOpen(false)}>
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={requestEditMut.isPending}
                      onClick={() => requestEditMut.mutate()}
                      className="ros-btn-primary !min-h-[30px] !py-1 !px-3 !text-xs"
                    >
                      {requestEditMut.isPending ? "Đang gửi…" : "Gửi yêu cầu"}
                    </button>
                  </div>
                </div>
              )}

              <div className="m01-synthesis-list">
                <label className="m01-synthesis-field">
                  <span>Phương pháp</span>
                  <textarea
                    rows={2}
                    readOnly={selected.can_edit === false}
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                    placeholder={selected.can_edit === false ? "Chưa có nội dung" : "Bấm để bổ sung phương pháp nghiên cứu..."}
                  />
                </label>

                <label className="m01-synthesis-field">
                  <span>Bộ dữ liệu</span>
                  <textarea
                    rows={2}
                    readOnly={selected.can_edit === false}
                    value={dataset}
                    onChange={(e) => setDataset(e.target.value)}
                    placeholder={selected.can_edit === false ? "Chưa có nội dung" : "Bấm để bổ sung bộ dữ liệu sử dụng..."}
                  />
                </label>

                <label className="m01-synthesis-field">
                  <span>Phát hiện chính</span>
                  <textarea
                    rows={3}
                    readOnly={selected.can_edit === false}
                    value={findings}
                    onChange={(e) => setFindings(e.target.value)}
                    placeholder={selected.can_edit === false ? "Chưa có nội dung" : "Bấm để tổng hợp phát hiện chính..."}
                  />
                </label>

                <label className="m01-synthesis-field">
                  <span>Khoảng trống nghiên cứu</span>
                  <textarea
                    rows={2}
                    readOnly={selected.can_edit === false}
                    value={gap}
                    onChange={(e) => setGap(e.target.value)}
                    placeholder={selected.can_edit === false ? "Chưa có nội dung" : "Bấm để ghi nhận khoảng trống nghiên cứu..."}
                  />
                </label>
              </div>
            </section>

            <aside className="m01-profile-side" aria-label="Thông tin và ghi chú">
              <div className="m01-meta-block">
                <h2 className="m01-section-title">Thông tin tài liệu</h2>
                <dl className="m01-meta-dl">
                  <div className="m01-meta-row">
                    <dt>Tạp chí / Hội nghị</dt>
                    <dd>{selected.venue || "Chưa cập nhật"}</dd>
                  </div>
                  <div className="m01-meta-row">
                    <dt>Năm xuất bản</dt>
                    <dd>{selected.published_year ?? "n.d."}</dd>
                  </div>
                  <div className="m01-meta-row">
                    <dt>DOI</dt>
                    <dd className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[12px]">{selected.doi || "Chưa có DOI"}</span>
                      {selected.doi && <CopyChip text={selected.doi} label="Sao chép" />}
                    </dd>
                  </div>
                  {selected.added_by_name && (
                    <div className="m01-meta-row">
                      <dt>Người đăng</dt>
                      <dd>{selected.added_by_name}</dd>
                    </div>
                  )}
                  {scopeType === "project" && (projectMembers.data ?? []).length > 0 && (
                    <div className="m01-meta-row">
                      <dt>Phân công đọc</dt>
                      <dd>
                        <select
                          aria-label="Phân công đọc"
                          disabled={selected.can_edit === false}
                          className="m01-side-select"
                          value={assignedTo}
                          onChange={(e) => setAssignedTo(e.target.value)}
                        >
                          <option value="">Chưa phân công</option>
                          {(projectMembers.data ?? []).map((m) => (
                            <option key={m.user_id} value={m.user_id}>
                              {m.full_name}
                            </option>
                          ))}
                        </select>
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              {selected.can_manage_access && (
                <div className="m01-notes-block">
                  <h2 className="m01-section-title">Quyền chỉnh sửa</h2>
                  {(selected.editors ?? []).length === 0 ? (
                    <p className="m01-notes-hint m-0">Chưa cấp quyền chỉnh sửa cho thành viên nào khác.</p>
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {(selected.editors ?? []).map((ed) => (
                        <div key={ed.user_id} className="flex items-center justify-between gap-2 py-2 text-xs">
                          <span className="text-[var(--text-primary)] font-medium truncate">{ed.full_name}</span>
                          <button
                            type="button"
                            disabled={revokeAccessMut.isPending}
                            onClick={() => revokeAccessMut.mutate(ed.user_id)}
                            className="text-[11.5px] font-medium text-[var(--review-text)] bg-transparent border-0 cursor-pointer hover:underline"
                          >
                            Thu hồi
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="m01-notes-block">
                <div className="flex items-center gap-1.5 mb-2">
                  <MaterialIcon name="info" size={15} />
                  <h2 className="m01-section-title">
                    {scopeType === "personal" ? "Ghi chú riêng tư" : "Ghi chú & thảo luận"}
                  </h2>
                </div>
                <textarea
                  rows={5}
                  readOnly={selected.can_edit === false}
                  className="m01-notes-textarea"
                  value={privateNotes}
                  onChange={(e) => setPrivateNotes(e.target.value)}
                  placeholder={
                    selected.can_edit === false
                      ? "Chưa có ghi chú"
                      : scopeType === "personal"
                        ? "Ghi lại suy nghĩ riêng tư của bạn về bài báo..."
                        : "Nhận xét và trao đổi cùng thành viên trong phạm vi này..."
                  }
                />
                <p className="m01-notes-hint">
                  {scopeType === "personal"
                    ? "Chỉ hiển thị trong thư viện cá nhân của bạn."
                    : "Tách biệt với phần tổng hợp chính thức ở cột bên trái."}
                </p>
              </div>

              {selected.can_delete && (
                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="text-xs font-medium text-[var(--review-text)] bg-transparent border-0 cursor-pointer p-0 hover:underline"
                  >
                    Xóa tài liệu khỏi thư viện này
                  </button>
                </div>
              )}
            </aside>
          </form>
        </div>

        {confirmDeleteOpen && (
          <CenteredDialog title="Xác nhận xóa tài liệu" onClose={() => setConfirmDeleteOpen(false)}>
            <div className="pm-modal-head">
              <h2>Xóa tài liệu khỏi thư viện?</h2>
              <button type="button" className="ros-icon-btn" onClick={() => setConfirmDeleteOpen(false)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
              Thao tác này chỉ gỡ <strong>{selected.title}</strong> khỏi thư viện hiện tại, không ảnh hưởng đến các thư viện khác đang lưu cùng bài báo.
            </p>
            <div className="pm-modal-foot">
              <button type="button" className="pm-btn-cancel" onClick={() => setConfirmDeleteOpen(false)}>
                Hủy
              </button>
              <button
                type="button"
                disabled={deleteEntryMut.isPending}
                onClick={() => deleteEntryMut.mutate()}
                className="ros-btn-primary"
              >
                {deleteEntryMut.isPending ? "Đang xóa…" : "Xác nhận xóa"}
              </button>
            </div>
          </CenteredDialog>
        )}
      </div>
    );
  }

  // SCREEN 1: ARCHIVE OVERVIEW & GALLERY/LIST DISCOVERY (Images 01, 02, 03, 04)
  return (
    <div className="m01-shell">
      {/* Left Category & Reading Status Sidebar (Images 01 & 02) */}
      <aside className="m01-sidebar" aria-label="Phân loại thư viện" data-mobile-expanded={mobileNavOpen}>
        <button type="button" className="ros-mobile-nav-toggle" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((value) => !value)}><span>Lọc thư viện</span><span aria-hidden="true">{mobileNavOpen ? "−" : "+"}</span></button>
        <div className="m01-side-group">
          <div className="m01-side-title">Thư viện</div>
          {(
            [
              { id: "all", label: "Tất cả ấn phẩm", icon: "library" as const },
              { id: "pinned", label: "Đã ghim", icon: "folder" as const },
              { id: "unread", label: "Chưa đọc", icon: "tasks" as const },
              { id: "reading", label: "Đang đọc", icon: "workspace" as const },
              { id: "synthesized", label: "Đã tổng hợp", icon: "check" as const },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className="m01-side-item"
              aria-pressed={navFilter === item.id && !selectedTag} data-active={navFilter === item.id && !selectedTag}
              onClick={() => {
                setNavFilter(item.id);
                setSelectedTag(null);
              }}
            >
              <MaterialIcon name={item.icon} size={15} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {allTags.length > 0 && (
          <div className="m01-side-group">
            <div className="m01-side-title">Chủ đề</div>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className="m01-side-item"
                aria-pressed={selectedTag === tag} data-active={selectedTag === tag}
                onClick={() => setSelectedTag((prev) => (prev === tag ? null : tag))}
              >
                <span className="m01-tag-dot" />
                <span className="truncate">{tag}</span>
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* Main Archive Canvas */}
      <div className="m01-main">
        {/* Top Search & Action Strip (Contextual Ownership Header) */}
        <header className="m01-topbar">
          <div>
            {scopeType !== "personal" && (
              <button
                type="button"
                onClick={() => navigate("/projects")}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-transparent border-0 p-0 mb-1 cursor-pointer block"
              >
                ← Quay lại Quản lý dự án
              </button>
            )}
            <h1 className="font-display m01-title">
              {scopeType === "personal"
                ? "Thư viện cá nhân"
                : scopeType === "workspace"
                  ? `Thư viện nhóm · ${workspaces.data?.find((w) => w.id === activeTargetId)?.name ?? "Nhóm nghiên cứu"}`
                  : `Tài liệu đề tài · ${projects.data?.find((p) => p.id === activeTargetId)?.title ?? "Đề tài"}`}
            </h1>
          </div>

          <div className="m01-top-controls">
            {scopeType === "project" && (
              <div className="mp-pill-select">
                <MaterialIcon name="folder" size={14} />
                <select
                  aria-label="Chọn đề tài"
                  value={activeTargetId ?? ""}
                  onChange={(e) => {
                    setSearchParams(e.target.value ? { project: e.target.value } : {});
                    setSelected(null);
                  }}
                >
                  {projects.data?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="m01-search-box">
              <MaterialIcon name="search" size={15} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tiêu đề, tác giả, DOI…"
                aria-label="Tìm tài liệu"
              />
            </label>

            <div className="mp-pill-select">
              <select aria-label="Sắp xếp" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortMode)}>
                <option value="recent">Mới nhất</option>
                <option value="title">Tên A–Z</option>
                <option value="year">Năm xuất bản</option>
              </select>
            </div>

            <div className="m01-view-toggle" role="group" aria-label="Chế độ hiển thị">
              <button type="button" aria-pressed={layoutMode === "gallery"} data-active={layoutMode === "gallery"} onClick={() => setLayoutMode("gallery")}>
                Gallery
              </button>
              <button type="button" aria-pressed={layoutMode === "list"} data-active={layoutMode === "list"} onClick={() => setLayoutMode("list")}>
                List
              </button>
              <button type="button" aria-pressed={layoutMode === "matrix"} data-active={layoutMode === "matrix"} onClick={() => setLayoutMode("matrix")}>
                Matrix
              </button>
            </div>

            <button type="button" className="pm-invite-btn" onClick={() => setAddOpen(true)}>
              + Thêm tài liệu
            </button>
          </div>
        </header>

        {/* Loading / Error / Empty States (Image 03) */}
        {entries.isLoading ? (
          <div className="py-20 text-center text-sm text-[var(--text-secondary)]">Đang tải thư viện tài liệu…</div>
        ) : entries.isError ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-[var(--review-text)]">Không tải được danh sách tài liệu. Kiểm tra kết nối API hoặc quyền truy cập.</p>
            <button type="button" className="pm-btn-cancel" onClick={() => entries.refetch()}>
              Thử lại
            </button>
          </div>
        ) : allEntries.length === 0 ? (
          <div className="m01-empty">
            <div className="w-12 h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--text-secondary)] flex items-center justify-center">
              <MaterialIcon name="library" size={22} />
            </div>
            <h2 className="font-display">Chưa có tài liệu</h2>
          </div>
        ) : (
          <>
            {/* Featured Warm Backdrop Shelf (Image 02) */}
            {navFilter === "all" && !selectedTag && !searchQuery && featuredEntries.length > 0 && (
              <section className="m01-featured-shelf" aria-label="Tài liệu trọng tâm">
                <div className="m01-shelf-head">
                  <span>Tài liệu trọng tâm</span>
                  <button type="button" onClick={() => setNavFilter("pinned")}>
                    Xem tất cả →
                  </button>
                </div>
                <div className="m01-shelf-row">
                  {featuredEntries.map((entry) => (
                    <button key={entry.id} type="button" className="m01-shelf-item" onClick={() => openProfile(entry)}>
                      <PaperCoverSvg entry={entry} size="md" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Gallery View (Image 01) vs List View */}
            {visibleEntries.length === 0 ? (
              <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
                Không có ấn phẩm nào khớp bộ lọc hiện tại.
              </div>
            ) : layoutMode === "gallery" ? (
              <section className="m01-gallery-grid" aria-label="Thư viện dạng lưới">
                {visibleEntries.map((entry) => (
                  <article key={entry.id} className="m01-gallery-card relative group" onClick={() => openProfile(entry)}>
                    {entry.can_edit !== false && (
                      <button
                        type="button"
                        className={`ros-icon-btn ros-icon-btn--sm m01-pin-btn absolute right-1.5 top-1.5 z-10 transition-opacity ${
                          entry.is_pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        }`}
                        data-pinned={entry.is_pinned}
                        aria-pressed={entry.is_pinned}
                        aria-label={entry.is_pinned ? "Bỏ ghim khỏi tài liệu trọng tâm" : "Ghim vào tài liệu trọng tâm"}
                        title={entry.is_pinned ? "Bỏ ghim" : "Ghim vào tài liệu trọng tâm"}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinMut.mutate(entry);
                        }}
                      >
                        <MaterialIcon name={entry.is_pinned ? "pinFilled" : "pin"} size={15} />
                      </button>
                    )}
                    <PaperCoverSvg entry={entry} size="md" />
                    <div className="m01-gallery-meta">
                      <strong title={entry.title}>{entry.title}</strong>
                      <span>
                        {entry.authors[0] || entry.venue || "Tài liệu"} · {entry.published_year ?? "n.d."}
                      </span>
                    </div>
                  </article>
                ))}
              </section>
            ) : layoutMode === "matrix" ? (
              <section className="space-y-3" aria-label="Literature Review Matrix (LIB.10–14)">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)]">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-technical text-[11px] text-[var(--text-secondary)] uppercase">Cột Matrix:</span>
                    {(
                      [
                        { key: "methodology", label: "Phương pháp" },
                        { key: "dataset", label: "Dữ liệu" },
                        { key: "gap", label: "Khoảng trống" },
                        { key: "findings", label: "Kết quả chính" },
                      ] as const
                    ).map((col) => (
                      <label key={col.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={matrixCols[col.key]}
                          onChange={(e) => setMatrixCols((prev) => ({ ...prev, [col.key]: e.target.checked }))}
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => downloadText("library.bib", visibleEntries.map(buildBibtex).join("\n\n"))}
                    >
                      Xuất BibTeX
                    </button>
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => downloadText("library.ris", visibleEntries.map(buildRis).join("\n"))}
                    >
                      Xuất RIS
                    </button>
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => downloadText("citations-apa.txt", visibleEntries.map(buildApa).join("\n\n"))}
                    >
                      Xuất APA
                    </button>
                    <button
                      type="button"
                      className="ros-btn-ghost !py-1 !px-2.5 !text-[11px]"
                      onClick={() => {
                        const header = ["Title", "Authors", "Year", "Status", "Methodology", "Dataset", "Research Gap", "Key Findings"];
                        const rows = visibleEntries.map((e) =>
                          [
                            e.title,
                            e.authors.join("; "),
                            String(e.published_year ?? ""),
                            e.reading_status,
                            e.methodology ?? "",
                            e.dataset_used ?? "",
                            e.research_gap ?? "",
                            e.key_findings ?? "",
                          ]
                            .map((v) => `"${sanitizeCsvCell(v).replace(/"/g, '""')}"`)
                            .join(",")
                        );
                        downloadText("literature-matrix.csv", `\uFEFF${header.join(",")}\n${rows.join("\n")}`, "text/csv;charset=utf-8");
                      }}
                    >
                      Xuất CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--canvas)]">
                  <table className="pm-table">
                    <thead>
                      <tr>
                        <th>Ấn phẩm &amp; Năm</th>
                        <th>Trạng thái</th>
                        {matrixCols.methodology && <th>Phương pháp</th>}
                        {matrixCols.dataset && <th>Bộ dữ liệu</th>}
                        {matrixCols.gap && <th>Khoảng trống (Gap)</th>}
                        {matrixCols.findings && <th>Kết quả chính</th>}
                        <th className="text-right">Reader</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEntries.map((entry) => (
                        <tr key={entry.id} onClick={() => openReader(entry)}>
                          <td className="min-w-[200px]">
                            <div className="font-medium text-xs text-[var(--text-primary)]">{entry.title}</div>
                            <div className="font-technical text-[10.5px] text-[var(--text-secondary)]">
                              {entry.authors[0] || "—"} · {entry.published_year ?? "n.d."}
                            </div>
                          </td>
                          <td><StatusPill value={entry.reading_status} /></td>
                          {matrixCols.methodology && <td className="text-xs text-[var(--text-secondary)]">{entry.methodology || "—"}</td>}
                          {matrixCols.dataset && <td className="text-xs text-[var(--text-secondary)]">{entry.dataset_used || "—"}</td>}
                          {matrixCols.gap && <td className="text-xs text-[var(--text-secondary)]">{entry.research_gap || "—"}</td>}
                          {matrixCols.findings && <td className="text-xs text-[var(--text-secondary)]">{entry.key_findings || "—"}</td>}
                          <td className="text-right" onClick={(ev) => ev.stopPropagation()}>
                            <button type="button" className="pm-row-arrow" onClick={() => openReader(entry)}>
                              Split →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <table className="pm-table">
                <thead>
                  <tr>
                    <th>Ấn phẩm</th>
                    <th>Tác giả &amp; Năm</th>
                    <th>Phương pháp</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.map((entry) => (
                    <tr key={entry.id} onClick={() => openProfile(entry)}>
                      <td>
                        <div className="font-medium text-[var(--text-primary)]">{entry.title}</div>
                        {entry.venue && <div className="text-xs text-[var(--text-secondary)]">{entry.venue}</div>}
                      </td>
                      <td className="text-xs text-[var(--text-secondary)]">
                        {entry.authors.slice(0, 2).join(", ") || "—"} · {entry.published_year ?? "n.d."}
                      </td>
                      <td className="text-xs text-[var(--text-secondary)]">{entry.methodology || "—"}</td>
                      <td>
                        <StatusPill value={entry.reading_status} />
                      </td>
                      <td className="text-right" onClick={(ev) => ev.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          {entry.can_edit !== false && (
                            <button
                              type="button"
                              className="ros-icon-btn ros-icon-btn--sm m01-pin-btn"
                              data-pinned={entry.is_pinned}
                              aria-pressed={entry.is_pinned}
                              aria-label={entry.is_pinned ? "Bỏ ghim khỏi tài liệu trọng tâm" : "Ghim vào tài liệu trọng tâm"}
                              title={entry.is_pinned ? "Bỏ ghim" : "Ghim vào tài liệu trọng tâm"}
                              onClick={() => togglePinMut.mutate(entry)}
                            >
                              <MaterialIcon name={entry.is_pinned ? "pinFilled" : "pin"} size={15} />
                            </button>
                          )}
                          <button type="button" className="pm-row-arrow" onClick={() => openReader(entry)}>
                            Đọc →
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>

      {/* Add Document & PDF Upload Modal (Image 04) */}
      {addOpen && (
        <CenteredDialog onClose={() => setAddOpen(false)} title="Thêm tài liệu nghiên cứu">
            <div className="pm-modal-head">
              <h2>Thêm tài liệu</h2>
              <button type="button" onClick={() => setAddOpen(false)} aria-label="Đóng">
                <MaterialIcon name="close" size={18} />
              </button>
            </div>

            <label
              className="m01-dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                attachLocalPdf(e.dataTransfer.files?.[0]);
              }}
            >
              <MaterialIcon name="folder" size={20} />
              <strong>Kéo thả tệp PDF vào đây hoặc bấm để chọn</strong>
              <span>Mở chế độ đọc song song</span>
              <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => attachLocalPdf(e.target.files?.[0])} />
            </label>

            {uploadError && <div className="text-xs text-[var(--review-text)]">{uploadError}</div>}

            {pendingPdf && (
              <div className="m01-upload-item">
                <span className="m01-pdf-badge">PDF</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate">{pendingPdf.name}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{pendingPdf.size} · Sẵn sàng</div>
                  <div className="m01-progress-track">
                    <div style={{ width: `${pendingPdf.progress}%` }} />
                  </div>
                </div>
                <button type="button" className="ros-icon-btn ros-icon-btn--sm" onClick={() => setPendingPdf(null)} aria-label="Gỡ tệp" title="Gỡ tệp">
                  <MaterialIcon name="close" size={15} />
                </button>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pinOnAdd}
                onChange={(e) => setPinOnAdd(e.target.checked)}
                className="accent-[var(--action-primary)]"
              />
              <span>Ghim vào tài liệu trọng tâm</span>
            </label>

            <form onSubmit={onLookup} className="pm-modal-form">
              <label className="pm-field">
                <span>Tra cứu tự động qua DOI (Crossref)</span>
                <input
                  required
                  placeholder="10.1016/j.jbankfin.2023.106912"
                  value={doiInput}
                  onChange={(e) => setDoiInput(e.target.value)}
                />
              </label>
              <button type="submit" disabled={lookupAndAddMut.isPending} className="pm-btn-primary w-full">
                {lookupAndAddMut.isPending ? "Đang tra cứu Crossref…" : "Tra DOI và thêm tài liệu"}
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualTitle.trim()) addManualMut.mutate();
              }}
              className="pm-modal-form pt-2 border-t border-[var(--border-subtle)]"
            >
              <label className="pm-field">
                <span>Hoặc nhập tên tài liệu</span>
                <input
                  required
                  placeholder="Tên bài báo / Working paper…"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                />
              </label>
              <div className="pm-modal-foot">
                <button type="button" className="pm-btn-cancel" onClick={() => setAddOpen(false)}>
                  Hủy
                </button>
                <button type="submit" disabled={addManualMut.isPending} className="pm-btn-cancel">
                  {addManualMut.isPending ? "Đang thêm…" : "Thêm thủ công"}
                </button>
              </div>
            </form>
        </CenteredDialog>
      )}
    </div>
  );
}
