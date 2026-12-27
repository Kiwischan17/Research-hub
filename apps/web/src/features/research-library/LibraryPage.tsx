import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LibraryEntryItem, researchApi } from "../../shared/api/client";
import { CopyChip, EditorialEmptyState, SlideDrawer, StatusPill } from "../../shared/ui/EditorialPrimitives";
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

  const visibleEntries = (entries.data ?? []).filter((e) =>
    statusFilter === "all" ? true : e.reading_status === statusFilter
  );

  return (
    <div className="space-y-7">
      {/* Editorial Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M01 · RESEARCH LIBRARY &amp; SYNTHESIS
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Thư viện &amp; Literature Matrix
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setSelected(null);
            }}
            className="ros-input !w-auto min-w-[210px]"
          >
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <button type="button" onClick={() => setDrawerOpen(true)} className="ros-btn-primary">
            <MaterialIcon name="add" size={16} />
            <span>Thêm bài báo / DOI</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[var(--text-muted)] cursor-pointer">
            <MaterialIcon name="close" size={15} />
          </button>
        </div>
      )}

      {/* Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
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
              onClick={() => setStatusFilter(f.key)}
              className={`font-technical text-[11px] px-3 py-1 rounded-full border cursor-pointer transition ${
                statusFilter === f.key
                  ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                  : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="font-technical text-[11px] text-[var(--text-muted)]">
          Hiển thị {visibleEntries.length} / {entries.data?.length ?? 0} ấn phẩm
        </span>
      </div>

      {/* Two-Column Publication Index & Matrix Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 ros-card p-6">
          {entries.data && entries.data.length === 0 ? (
            <EditorialEmptyState
              variant="manuscript"
              title="Thư viện đề tài đang trống"
              description="Nhập mã DOI để tự động trích xuất tiêu đề, tác giả, năm xuất bản từ Crossref hoặc thêm tài liệu thủ công."
              actionLabel="Nhập bài báo qua DOI"
              onAction={() => setDrawerOpen(true)}
            />
          ) : (
            <div className="ros-hairline-list">
              {visibleEntries.map((e, idx) => (
                <div
                  key={e.id}
                  data-active={selected?.id === e.id}
                  onClick={() => selectEntry(e)}
                  className="ros-hairline-row cursor-pointer flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <span className="font-technical text-[11px] text-[var(--text-muted)] pt-0.5">
                      [{String(idx + 1).padStart(2, "0")}]
                    </span>
                    <div className="min-w-0">
                      <div className="font-display text-lg font-bold leading-snug text-[var(--text)]">
                        {e.title}
                      </div>
                      <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{e.published_year ?? "n.d."}</span>
                        {e.venue && (
                          <>
                            <span>·</span>
                            <span className="truncate max-w-[220px]">{e.venue}</span>
                          </>
                        )}
                        {e.authors.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="truncate max-w-[200px]">{e.authors.slice(0, 2).join(", ")}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <StatusPill value={e.reading_status} />
                    <div className="ros-row-actions flex items-center gap-1">
                      {e.doi && <CopyChip text={e.doi} label="DOI" />}
                      <CopyChip text={buildBibtex(e)} label="BibTeX" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Literature Matrix Sheet */}
        <section className="lg:col-span-5 ros-card p-6 space-y-4 sticky top-20">
          <div className="border-b border-[var(--border-subtle)] pb-3">
            <p className="font-technical text-[10px] uppercase tracking-widest text-[var(--action)] m-0">
              SYNTHESIS MATRIX
            </p>
            <h2 className="font-display text-2xl font-bold m-0 mt-0.5">Phiếu tổng quan tài liệu</h2>
          </div>

          {!selected ? (
            <p className="text-xs text-[var(--text-muted)] py-6 leading-relaxed m-0">
              Chọn một ấn phẩm từ danh mục bên trái để bóc tách phương pháp nghiên cứu, bộ dữ liệu, phát hiện chính và khoảng trống học thuật.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMatrixMut.mutate();
              }}
              className="space-y-3.5"
            >
              <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)]">
                <div className="font-display text-base font-bold leading-snug">{selected.title}</div>
                {selected.doi && (
                  <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1">DOI: {selected.doi}</div>
                )}
              </div>

              <label className="block space-y-1 text-xs font-semibold">
                <span>Trạng thái đọc</span>
                <select
                  value={readingStatus}
                  onChange={(e) => setReadingStatus(e.target.value as LibraryEntryItem["reading_status"])}
                  className="ros-input"
                >
                  <option value="unread">unread — Chưa đọc</option>
                  <option value="reading">reading — Đang đọc &amp; ghi chú</option>
                  <option value="synthesized">synthesized — Đã đưa vào tổng quan</option>
                </select>
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>Phương pháp (Methodology)</span>
                <input
                  placeholder="Vd: Panel Fixed Effects, System GMM, IV-2SLS..."
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="ros-input"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>Bộ dữ liệu &amp; Mẫu (Dataset)</span>
                <input
                  placeholder="Vd: 32 ngân hàng TMCP Việt Nam giai đoạn 2012–2024"
                  value={dataset}
                  onChange={(e) => setDataset(e.target.value)}
                  className="ros-input"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>Phát hiện chính (Key Findings)</span>
                <textarea
                  rows={2}
                  placeholder="Kết quả định lượng / định tính cốt lõi..."
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  className="ros-input"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold">
                <span>Khoảng trống nghiên cứu (Research Gap)</span>
                <textarea
                  rows={2}
                  placeholder="Điểm hạn chế hoặc bối cảnh chưa được kiểm định..."
                  value={gap}
                  onChange={(e) => setGap(e.target.value)}
                  className="ros-input"
                />
              </label>

              <button type="submit" disabled={updateMatrixMut.isPending} className="ros-btn-primary w-full">
                {updateMatrixMut.isPending ? "Đang lưu..." : "Lưu phiếu Literature Matrix"}
              </button>
            </form>
          )}
        </section>
      </div>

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

