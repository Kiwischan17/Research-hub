import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LibraryEntryItem, researchApi } from "../../shared/api/client";
import { CopyChip, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

function buildBibtex(item: LibraryEntryItem): string {
  const firstAuthor = (item.authors[0] ?? "author").split(" ").pop()?.toLowerCase() ?? "ref";
  const key = `${firstAuthor}${item.published_year ?? "nd"}`;
  return `@article{${key},\n  title = {${item.title}},\n  author = {${item.authors.join(" and ") || "Unknown"}},\n  journal = {${item.venue ?? ""}},\n  year = {${item.published_year ?? ""}},\n  doi = {${item.doi ?? ""}}\n}`;
}

export function LibraryPage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | LibraryEntryItem["reading_status"]>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [doiInput, setDoiInput] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [selected, setSelected] = useState<LibraryEntryItem | null>(null);
  const [readingStatus, setReadingStatus] = useState<LibraryEntryItem["reading_status"]>("unread");
  const [gap, setGap] = useState("");
  const [method, setMethod] = useState("");
  const [dataset, setDataset] = useState("");
  const [findings, setFindings] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      const requested = new URLSearchParams(window.location.search).get("project");
      setProjectId(projects.data.find(p => p.id === requested)?.id ?? projects.data[0].id);
    }
  }, [projects.data, projectId]);

  const entries = useQuery({
    queryKey: ["library", projectId],
    queryFn: () => researchApi.listLibrary(projectId),
    enabled: Boolean(projectId),
  });

  const lookupAndAddMut = useMutation({
    mutationFn: async (doi: string) => {
      const meta = await researchApi.lookupDoi(projectId, doi);
      return researchApi.addPaperToLibrary(projectId, meta);
    },
    onSuccess: (created) => {
      setDoiInput("");
      setDrawerOpen(false);
      selectEntry(created);
      setFeedback("Đã tra cứu Crossref và bổ sung ấn phẩm vào thư viện.");
      queryClient.invalidateQueries({ queryKey: ["library", projectId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const addManualMut = useMutation({
    mutationFn: () => researchApi.addPaperToLibrary(projectId, { title: manualTitle.trim() }),
    onSuccess: (created) => {
      setManualTitle("");
      setDrawerOpen(false);
      selectEntry(created);
      setFeedback("Đã thêm tài liệu thủ công vào thư viện.");
      queryClient.invalidateQueries({ queryKey: ["library", projectId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const updateMatrixMut = useMutation({
    mutationFn: () =>
      researchApi.updateMatrix(projectId, selected!.id, {
        reading_status: readingStatus,
        research_gap: gap,
        methodology: method,
        dataset_used: dataset,
        key_findings: findings,
      }),
    onSuccess: (updated) => {
      setSelected(updated);
      setFeedback("Đã lưu tổng hợp Literature Matrix.");
      queryClient.invalidateQueries({ queryKey: ["library", projectId] });
    },
  });

  function selectEntry(item: LibraryEntryItem) {
    setSelected(item);
    setReadingStatus(item.reading_status);
    setGap(item.research_gap ?? "");
    setMethod(item.methodology ?? "");
    setDataset(item.dataset_used ?? "");
    setFindings(item.key_findings ?? "");
  }

  function onLookup(e: FormEvent) {
    e.preventDefault();
    if (projectId && doiInput.trim()) lookupAndAddMut.mutate(doiInput.trim());
  }

  const qLower = searchQuery.trim().toLowerCase();
  const visibleEntries = (entries.data ?? []).filter((e) => {
    const matchStatus = statusFilter === "all" ? true : e.reading_status === statusFilter;
    const matchSearch =
      !qLower ||
      e.title.toLowerCase().includes(qLower) ||
      (e.doi ?? "").toLowerCase().includes(qLower) ||
      e.authors.some((a) => a.toLowerCase().includes(qLower));
    return matchStatus && matchSearch;
  });

  return (
    <div className="max-w-[1200px] mx-auto space-y-5">
      {/* Clean Soft Matte Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold m-0 text-[var(--text-primary)]">
            Thư viện &amp; Literature Matrix
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0">
            Quản lý tài liệu tham khảo, trích xuất DOI và tổng hợp ma trận nghiên cứu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="mp-pill-select">
            <MaterialIcon name="folder" size={14} />
            <select
              aria-label="Chọn đề tài"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setSelected(null);
              }}
            >
              {projects.data?.length === 0 && <option value="">Chưa có đề tài</option>}
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <button type="button" onClick={() => setDrawerOpen(true)} className="pm-invite-btn">
            + Thêm bài báo / DOI
          </button>
        </div>
      </header>

      {feedback && (
        <div className="text-xs px-4 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[var(--text-secondary)] cursor-pointer">
            <MaterialIcon name="close" size={15} />
          </button>
        </div>
      )}

      {/* Filter Tabs & Search Strip */}
      <div className="pm-tabs-bar">
        <div className="pm-tabs" role="tablist">
          {(
            [
              { key: "all", label: "Tất cả" },
              { key: "unread", label: "Chưa đọc" },
              { key: "reading", label: "Đang đọc" },
              { key: "synthesized", label: "Đã tổng hợp" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === f.key}
              onClick={() => setStatusFilter(f.key)}
              className="pm-tab"
              data-active={statusFilter === f.key}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 pb-1.5">
          <label className="pm-side-search !bg-[var(--surface-panel)] min-w-[210px]">
            <MaterialIcon name="search" size={14} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tiêu đề, tác giả, DOI…"
              aria-label="Tìm trong thư viện"
            />
          </label>
          <span className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
            {visibleEntries.length} / {entries.data?.length ?? 0}
          </span>
        </div>
      </div>

      {/* Minimalist Table View */}
      <section>
        {entries.data && entries.data.length === 0 ? (
          <div className="py-16 text-center space-y-3 border border-dashed border-[var(--border-subtle)] rounded-lg bg-[var(--surface-panel)]">
            <h2 className="font-display text-2xl m-0 text-[var(--text-primary)]">Thư viện đề tài đang trống</h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto m-0">
              Nhập mã DOI để tự động trích xuất tiêu đề, tác giả, năm xuất bản từ Crossref hoặc thêm tài liệu thủ công.
            </p>
            <button type="button" onClick={() => setDrawerOpen(true)} className="pm-invite-btn">
              + Thêm bài báo / DOI
            </button>
          </div>
        ) : (
          <table className="pm-table">
            <thead>
              <tr>
                <th>Ấn phẩm</th>
                <th>Tác giả &amp; Năm</th>
                <th>Phương pháp</th>
                <th>Trạng thái</th>
                <th className="text-right">Trích dẫn</th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="pm-empty-cell">
                    Không có ấn phẩm nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                visibleEntries.map((e) => (
                  <tr
                    key={e.id}
                    data-selected={selected?.id === e.id}
                    onClick={() => selectEntry(e)}
                  >
                    <td>
                      <div className="font-medium text-[var(--text-primary)] leading-snug">{e.title}</div>
                      {e.venue && (
                        <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate max-w-[380px]">
                          {e.venue}
                        </div>
                      )}
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">
                      <div>{e.authors.slice(0, 2).join(", ") || "Chưa rõ tác giả"}</div>
                      <div>{e.published_year ?? "n.d."}</div>
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">
                      {e.methodology || "—"}
                    </td>
                    <td>
                      <StatusPill value={e.reading_status} />
                    </td>
                    <td className="text-right" onClick={(ev) => ev.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        {e.doi && <CopyChip text={e.doi} label="DOI" />}
                        <CopyChip text={buildBibtex(e)} label="BibTeX" />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </section>

      {/* Literature Matrix SlideDrawer (opens only when selecting a publication) */}
      <SlideDrawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        eyebrow="LITERATURE MATRIX"
        title={selected?.title ?? ""}
        description={selected?.doi ? `DOI: ${selected.doi}` : "Tổng hợp phương pháp, dữ liệu và khoảng trống nghiên cứu"}
      >
        {selected && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMatrixMut.mutate();
            }}
            className="space-y-4"
          >
            <label className="pm-field">
              <span>Trạng thái đọc</span>
              <select
                value={readingStatus}
                onChange={(e) => setReadingStatus(e.target.value as LibraryEntryItem["reading_status"])}
              >
                <option value="unread">Chưa đọc</option>
                <option value="reading">Đang đọc &amp; ghi chú</option>
                <option value="synthesized">Đã tổng hợp</option>
              </select>
            </label>

            <label className="pm-field">
              <span>Phương pháp (Methodology)</span>
              <input
                placeholder="Vd: Panel Fixed Effects, System GMM, IV-2SLS..."
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              />
            </label>

            <label className="pm-field">
              <span>Bộ dữ liệu &amp; Mẫu (Dataset)</span>
              <input
                placeholder="Vd: 32 ngân hàng TMCP Việt Nam giai đoạn 2012–2024"
                value={dataset}
                onChange={(e) => setDataset(e.target.value)}
              />
            </label>

            <label className="pm-field">
              <span>Phát hiện chính (Key Findings)</span>
              <textarea
                rows={3}
                placeholder="Kết quả định lượng / định tính cốt lõi..."
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
              />
            </label>

            <label className="pm-field">
              <span>Khoảng trống nghiên cứu (Research Gap)</span>
              <textarea
                rows={3}
                placeholder="Điểm hạn chế hoặc bối cảnh chưa được kiểm định..."
                value={gap}
                onChange={(e) => setGap(e.target.value)}
              />
            </label>

            <button type="submit" disabled={updateMatrixMut.isPending} className="pm-btn-primary w-full">
              {updateMatrixMut.isPending ? "Đang lưu..." : "Lưu phiếu Literature Matrix"}
            </button>
          </form>
        )}
      </SlideDrawer>

      {/* Add Paper Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        eyebrow="M01 · ADD PUBLICATION"
        title="Bổ sung ấn phẩm khoa học"
        description="Ưu tiên nhập DOI để hệ thống đồng bộ chính xác metadata chuẩn quốc tế từ Crossref."
      >
        <div className="space-y-6">
          <form onSubmit={onLookup} className="space-y-3">
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Tra cứu tự động qua DOI</span>
              <input
                required
                placeholder="10.1016/j.jbankfin.2023.106912"
                value={doiInput}
                onChange={(e) => setDoiInput(e.target.value)}
                className="ros-input font-technical"
              />
            </label>
            <button type="submit" disabled={lookupAndAddMut.isPending} className="ros-btn-primary w-full">
              {lookupAndAddMut.isPending ? "Đang kết nối Crossref..." : "Tra DOI & Lưu vào thư viện"}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
            <span className="px-3 font-technical text-[10px] uppercase text-[var(--text-muted)]">hoặc nhập tay</span>
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualTitle.trim()) addManualMut.mutate();
            }}
            className="space-y-3"
          >
            <label className="block space-y-1.5 text-xs font-semibold">
              <span>Tiêu đề tài liệu / Working Paper</span>
              <input
                required
                placeholder="Nhập tiêu đề đầy đủ của bài báo hoặc luận văn..."
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                className="ros-input"
              />
            </label>
            <button type="submit" disabled={addManualMut.isPending} className="ros-btn-ghost w-full">
              {addManualMut.isPending ? "Đang thêm..." : "Thêm thủ công"}
            </button>
          </form>
        </div>
      </SlideDrawer>
    </div>
  );
}

