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
    <div style={{ display: "grid", gap: 20 }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", margin: 0 }}>M01 · RESEARCH LIBRARY</p>
          <h1 className="font-display" style={{ fontSize: 32, margin: "2px 0 0" }}>Thư viện &amp; Literature Matrix</h1>
        </div>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface-elevated)" }}>
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </header>

      {feedback && (
        <div className="font-technical" style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--brand-electric-yellow)", color: "var(--brand-deep-ink)", fontSize: 12 }}>
          {feedback}
        </div>
      )}

      {/* DOI Lookup & Manual Add */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
        <form onSubmit={onLookup} style={{ display: "flex", gap: 8, background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 10, padding: 12 }}>
          <input required placeholder="Nhập DOI (vd: 10.1016/j.jbankfin.2023.106912)" value={doiInput} onChange={(e) => setDoiInput(e.target.value)} className="font-technical" style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 12 }} />
          <button type="submit" disabled={lookupAndAddMut.isPending} style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--action)", color: "var(--on-action)", fontWeight: 600, cursor: "pointer" }}>
            Tra DOI
          </button>
        </form>

        <form onSubmit={(e) => { e.preventDefault(); if (manualTitle.trim()) addManualMut.mutate(); }} style={{ display: "flex", gap: 8, background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 10, padding: 12 }}>
          <input required placeholder="Hoặc thêm tên bài báo thủ công..." value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)", fontSize: 12 }} />
          <button type="submit" style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--brand-digital-mint)", color: "var(--brand-deep-ink)", fontWeight: 600, cursor: "pointer" }}>
            + Thêm
          </button>
        </form>
      </div>

      {/* Split: Papers List + Matrix Editor */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 8 }}>
          <h2 className="font-display" style={{ fontSize: 22, margin: "0 0 6px" }}>Bài báo trong dự án</h2>
          {entries.data?.map((e) => (
            <button key={e.id} type="button" onClick={() => selectEntry(e)} style={{ textAlign: "left", padding: "10px 12px", borderRadius: 8, border: `1px solid ${selected?.id === e.id ? "var(--action)" : "var(--border-subtle)"}`, background: selected?.id === e.id ? "var(--surface)" : "transparent", cursor: "pointer", color: "var(--text)" }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{e.title}</div>
              <div className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                {e.published_year ?? "—"} · {e.doi ?? "No DOI"} · {e.reading_status}
              </div>
            </button>
          ))}
          {entries.data?.length === 0 && <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chưa có bài báo nào.</p>}
        </section>

        <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18 }}>
          <h2 className="font-display" style={{ fontSize: 22, margin: "0 0 12px" }}>Literature Matrix</h2>
          {!selected ? (
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Chọn một bài báo bên trái để ghi chú phương pháp, dữ liệu và khoảng trống nghiên cứu.</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); updateMatrixMut.mutate(); }} style={{ display: "grid", gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{selected.title}</div>
              <input placeholder="Phương pháp (Methodology)" value={method} onChange={(e) => setMethod(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
              <input placeholder="Bộ dữ liệu (Dataset)" value={dataset} onChange={(e) => setDataset(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
              <textarea rows={2} placeholder="Khoảng trống nghiên cứu (Research Gap)" value={gap} onChange={(e) => setGap(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
              <textarea rows={2} placeholder="Phát hiện chính (Key Findings)" value={findings} onChange={(e) => setFindings(e.target.value)} style={{ padding: "8px 10px", borderRadius: 6, border: "1px solid var(--border-subtle)" }} />
              <button type="submit" style={{ padding: "9px 14px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--action)", color: "var(--on-action)", fontWeight: 600, cursor: "pointer" }}>
                Lưu Matrix
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
