import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LibraryEntryItem, researchApi } from "../../shared/api/client";

export function LibraryPage() {
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects() });
  const [projectId, setProjectId] = useState("");
  const [doiInput, setDoiInput] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [selected, setSelected] = useState<LibraryEntryItem | null>(null);
  const [gap, setGap] = useState("");
  const [method, setMethod] = useState("");
  const [dataset, setDataset] = useState("");
  const [findings, setFindings] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId && projects.data && projects.data.length > 0) {
      setProjectId(projects.data[0].id);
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
    onSuccess: () => {
      setDoiInput("");
      setFeedback("Đã tra cứu Crossref và lưu bài báo vào thư viện.");
      queryClient.invalidateQueries({ queryKey: ["library", projectId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const addManualMut = useMutation({
    mutationFn: () => researchApi.addPaperToLibrary(projectId, { title: manualTitle.trim() }),
    onSuccess: () => {
      setManualTitle("");
      setFeedback("Đã thêm bài báo vào thư viện.");
      queryClient.invalidateQueries({ queryKey: ["library", projectId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const updateMatrixMut = useMutation({
    mutationFn: () =>
      researchApi.updateMatrix(projectId, selected!.id, {
        research_gap: gap,
        methodology: method,
        dataset_used: dataset,
        key_findings: findings,
      }),
    onSuccess: (updated) => {
      setSelected(updated);
      setFeedback("Đã cập nhật Literature Matrix.");
      queryClient.invalidateQueries({ queryKey: ["library", projectId] });
    },
  });

  function selectEntry(item: LibraryEntryItem) {
    setSelected(item);
    setGap(item.research_gap ?? "");
    setMethod(item.methodology ?? "");
    setDataset(item.dataset_used ?? "");
    setFindings(item.key_findings ?? "");
  }

  function onLookup(e: FormEvent) {
    e.preventDefault();
    if (projectId && doiInput.trim()) lookupAndAddMut.mutate(doiInput.trim());
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">M01 · RESEARCH LIBRARY</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">Thư viện &amp; Literature Matrix</h1>
        </div>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="ros-input !w-auto min-w-[220px]">
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </header>

      {feedback && (
        <div className="font-technical text-xs px-4 py-2.5 rounded-xl border border-[#151525] bg-[#FBF09E] text-[#151525] flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form onSubmit={onLookup} className="ros-card p-3.5 flex gap-2">
          <input
            required
            placeholder="Tra DOI tự động (vd: 10.1016/j.jbankfin.2023.106912)"
            value={doiInput}
            onChange={(e) => setDoiInput(e.target.value)}
            className="ros-input font-technical"
          />
          <button type="submit" disabled={lookupAndAddMut.isPending} className="ros-btn-primary shrink-0">
            Tra DOI
          </button>
        </form>

        <form onSubmit={(e) => { e.preventDefault(); if (manualTitle.trim()) addManualMut.mutate(); }} className="ros-card p-3.5 flex gap-2">
          <input
            required
            placeholder="Hoặc thêm tên bài báo thủ công..."
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            className="ros-input"
          />
          <button type="submit" className="ros-btn-mint shrink-0">
            + Thêm
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 ros-card p-6 space-y-3">
          <h2 className="font-display text-2xl font-bold m-0">Bài báo trong dự án</h2>
          <div className="space-y-2.5">
            {entries.data?.map((e, idx) => (
              <button
                key={e.id}
                type="button"
                onClick={() => selectEntry(e)}
                className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                  selected?.id === e.id
                    ? "border-[var(--action)] bg-[var(--surface)] ring-1 ring-[var(--action)]"
                    : "border-[var(--border-subtle)] hover:border-[var(--border)] bg-transparent"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-sm leading-snug">{e.title}</span>
                  <span className="font-technical text-[10px] px-2 py-0.5 rounded bg-[#2A28AD]/10 text-[#2A28AD] shrink-0">
                    #{String(idx + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="font-technical text-[11px] text-[var(--text-muted)] mt-1.5">
                  {e.published_year ?? "—"} · {e.doi ?? "No DOI"} · {e.reading_status}
                </div>
              </button>
            ))}
            {entries.data?.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center border border-dashed border-[var(--border-subtle)] rounded-xl">
                Chưa có bài báo nào. Nhập DOI ở trên để tự động kéo metadata từ Crossref!
              </p>
            )}
          </div>
        </section>

        <section className="lg:col-span-6 ros-card p-6 space-y-4">
          <h2 className="font-display text-2xl font-bold m-0">Literature Matrix</h2>
          {!selected ? (
            <p className="text-xs text-[var(--text-muted)]">Chọn một bài báo bên trái để ghi chú phương pháp, dữ liệu và khoảng trống nghiên cứu.</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); updateMatrixMut.mutate(); }} className="space-y-3">
              <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] font-semibold text-sm">
                {selected.title}
              </div>
              <input placeholder="Phương pháp (Methodology)" value={method} onChange={(e) => setMethod(e.target.value)} className="ros-input" />
              <input placeholder="Bộ dữ liệu (Dataset)" value={dataset} onChange={(e) => setDataset(e.target.value)} className="ros-input" />
              <textarea rows={2} placeholder="Khoảng trống nghiên cứu (Research Gap)" value={gap} onChange={(e) => setGap(e.target.value)} className="ros-input" />
              <textarea rows={2} placeholder="Phát hiện chính (Key Findings)" value={findings} onChange={(e) => setFindings(e.target.value)} className="ros-input" />
              <button type="submit" className="ros-btn-primary">
                Lưu Matrix
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
