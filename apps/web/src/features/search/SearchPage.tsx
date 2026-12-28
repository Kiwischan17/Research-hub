import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SearchHit, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type SearchView = "split" | "constellation";

const ENTITY_ROUTE: Record<string, string> = {
  paper: "/library",
  library_entry: "/library",
  resource: "/workspace",
  issue: "/workspace",
  task: "/tasks",
  event: "/calendar",
};

const ENTITY_LABEL: Record<string, string> = {
  paper: "Bài báo",
  library_entry: "Thư viện",
  resource: "Tài nguyên",
  issue: "Vấn đề",
  task: "Nhiệm vụ",
  event: "Sự kiện",
};

const HISTORY_KEY = "ros-search-history";

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function SearchPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const initialQ = params.get("q") ?? "";
  const [inputQ, setInputQ] = useState(initialQ);
  const [activeQ, setActiveQ] = useState(initialQ);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [view, setView] = useState<SearchView>("split");
  const [selected, setSelected] = useState<SearchHit | null>(null);
  const [history, setHistory] = useState<string[]>(() => loadHistory());

  useEffect(() => {
    const q = params.get("q") ?? "";
    setInputQ(q);
    setActiveQ(q);
  }, [params]);

  const projects = useQuery({
    queryKey: ["projects", "all"],
    queryFn: () => researchApi.listProjects(),
    retry: false,
  });

  const searchQuery = useQuery({
    queryKey: ["global-search", activeQ],
    queryFn: () => researchApi.globalSearch(activeQ.trim()),
    enabled: activeQ.trim().length > 0,
    retry: false,
  });

  function runSearch(term: string) {
    const clean = term.trim();
    setActiveQ(clean);
    setSelected(null);
    if (clean) {
      setParams({ q: clean });
      const next = [clean, ...history.filter((h) => h !== clean)].slice(0, 8);
      setHistory(next);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } else {
      setParams({});
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    runSearch(inputQ);
  }

  function clearHistory() {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  }

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    (projects.data ?? []).forEach((p) => map.set(p.id, p.title));
    return map;
  }, [projects.data]);

  const filteredHits = useMemo(() => {
    const all = searchQuery.data ?? [];
    return all.filter((h) => {
      if (typeFilter !== "all" && h.entity_type !== typeFilter) return false;
      if (projectFilter !== "all" && h.project_id !== projectFilter) return false;
      return true;
    });
  }, [searchQuery.data, typeFilter, projectFilter]);

  const activeHit = selected ?? filteredHits[0] ?? null;

  // Direct real links only: items sharing the same authorized project_id as activeHit (zero AI inference)
  const directLinks = useMemo(() => {
    if (!activeHit || !activeHit.project_id) return [];
    return (searchQuery.data ?? [])
      .filter((h) => h.entity_id !== activeHit.entity_id && h.project_id === activeHit.project_id)
      .slice(0, 8);
  }, [activeHit, searchQuery.data]);

  function openSource(hit: SearchHit) {
    const base = ENTITY_ROUTE[hit.entity_type] ?? "/workspace";
    navigate(hit.project_id ? `${base}?project=${hit.project_id}` : base);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action-primary)] m-0">
            M06 · THE ART OF FINDING
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Tìm kiếm Hợp nhất &amp; Chòm sao Tri thức
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0">
            Chỉ hiển thị kết quả và liên kết trực tiếp thuộc phạm vi quyền truy cập của bạn.
          </p>
        </div>

        <div className="m02-view-switch" role="tablist" aria-label="Chế độ M06">
          <button type="button" role="tab" aria-selected={view === "split"} data-active={view === "split"} onClick={() => setView("split")}>
            3A · Split Preview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "constellation"}
            data-active={view === "constellation"}
            onClick={() => setView("constellation")}
          >
            4A · Knowledge Constellation
          </button>
        </div>
      </header>

      <form onSubmit={onSubmit} className="ros-card p-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={inputQ}
          onChange={(e) => setInputQ(e.target.value)}
          placeholder="Nhập từ khóa tiếng Việt có/không dấu, tên bài báo, nhiệm vụ, tài nguyên…"
          className="ros-input flex-1 min-w-[220px]"
          aria-label="Từ khóa tìm kiếm M06"
        />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="ros-input !w-auto text-xs" aria-label="Lọc loại đối tượng">
          <option value="all">Mọi loại</option>
          {Object.entries(ENTITY_LABEL).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="ros-input !w-auto text-xs" aria-label="Lọc theo đề tài">
          <option value="all">Mọi đề tài</option>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
        <button type="submit" className="ros-btn-primary">
          <MaterialIcon name="search" size={15} />
          <span>Tìm kiếm</span>
        </button>
      </form>

      {/* SEA.03 — Personal Search History */}
      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-technical text-[11px] text-[var(--text-secondary)]">Tìm gần đây:</span>
          {history.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => {
                setInputQ(h);
                runSearch(h);
              }}
              className="px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-xs cursor-pointer hover:border-[var(--action-primary)]"
            >
              {h}
            </button>
          ))}
          <button type="button" onClick={clearHistory} className="font-technical text-[11px] text-[var(--text-secondary)] underline bg-transparent border-0 cursor-pointer">
            Xóa lịch sử
          </button>
        </div>
      )}

      {!activeQ.trim() ? (
        <EditorialEmptyState
          variant="orbit"
          title="Nhập từ khóa để bắt đầu tìm kiếm"
          description="Hệ thống tra cứu tài liệu, nhiệm vụ, vấn đề nghiên cứu và lịch họp trong phạm vi đề tài được cấp quyền."
        />
      ) : searchQuery.isLoading ? (
        <div className="ros-card p-6 text-xs text-[var(--text-secondary)]">Đang tìm kiếm trên chỉ mục được cấp quyền…</div>
      ) : searchQuery.isError ? (
        <div className="ros-card p-6 text-xs text-[var(--review-text)]" role="alert">
          Không thể thực hiện tìm kiếm. Vui lòng kiểm tra kết nối và thử lại.
        </div>
      ) : filteredHits.length === 0 ? (
        <EditorialEmptyState
          variant="orbit"
          title="Không tìm thấy kết quả phù hợp"
          description="Thử đổi từ khóa hoặc nới lỏng bộ lọc loại đối tượng / đề tài."
        />
      ) : view === "split" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 ros-card p-4 space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <strong className="text-xs font-technical uppercase text-[var(--text-secondary)]">
                {filteredHits.length} kết quả khớp
              </strong>
            </div>
            <div className="ros-hairline-list">
              {filteredHits.map((h) => (
                <button
                  key={`${h.entity_type}-${h.entity_id}`}
                  type="button"
                  onClick={() => setSelected(h)}
                  data-active={activeHit?.entity_id === h.entity_id && activeHit?.entity_type === h.entity_type}
                  className="ros-hairline-row w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusPill value="neutral" label={ENTITY_LABEL[h.entity_type] ?? h.entity_type} />
                      <strong className="text-sm">{h.title}</strong>
                    </div>
                    {h.snippet && <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0 line-clamp-2">{h.snippet}</p>}
                  </div>
                  {h.project_id && (
                    <span className="font-technical text-[10.5px] text-[var(--text-secondary)] shrink-0">
                      {projectMap.get(h.project_id) ?? "Đề tài"}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>

          <aside className="lg:col-span-5 ros-card p-5 space-y-4 sticky top-4" aria-label="3A Split Preview">
            {activeHit && (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                  <StatusPill value="neutral" label={ENTITY_LABEL[activeHit.entity_type] ?? activeHit.entity_type} />
                  {activeHit.project_id && (
                    <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                      {projectMap.get(activeHit.project_id) ?? "Đề tài"}
                    </span>
                  )}
                </div>
                <h2 className="font-display text-2xl font-bold m-0">{activeHit.title}</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed m-0">
                  {activeHit.snippet || "Chưa có đoạn trích văn bản; bấm mở đối tượng nguồn để xem chi tiết đầy đủ."}
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button type="button" className="ros-btn-primary !text-xs" onClick={() => openSource(activeHit)}>
                    Mở đối tượng nguồn →
                  </button>
                  <button type="button" className="ros-btn-ghost !text-xs" onClick={() => setView("constellation")}>
                    Xem liên kết trực tiếp
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      ) : (
        <section className="ros-card p-5 space-y-4" aria-label="4A Knowledge Constellation">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-sm">4A · Knowledge Constellation (Liên kết trực tiếp trong cùng đề tài)</strong>
              <p className="text-xs text-[var(--text-secondary)] m-0">
                Trung tâm: <strong>{activeHit?.title}</strong> — chỉ vẽ liên kết có thật trong phạm vi đề tài, không suy diễn AI.
              </p>
            </div>
            {activeHit && (
              <button type="button" className="ros-btn-primary !text-xs" onClick={() => openSource(activeHit)}>
                Mở đối tượng trung tâm →
              </button>
            )}
          </div>

          {directLinks.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center m-0">
              Không có đối tượng liên kết trực tiếp nào khác trong kết quả hiện tại thuộc cùng đề tài.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 flex justify-center bg-[var(--surface-panel)] rounded-xl border border-[var(--border-subtle)] p-4">
                <svg viewBox="0 0 420 300" className="w-full max-w-[460px] h-auto" role="img" aria-label="Sơ đồ liên kết trực tiếp">
                  <circle cx="210" cy="150" r="95" fill="none" stroke="var(--border-subtle)" strokeDasharray="4 4" />
                  {directLinks.map((node, i) => {
                    const angle = (i / directLinks.length) * Math.PI * 2 - Math.PI / 2;
                    const nx = 210 + Math.cos(angle) * 95;
                    const ny = 150 + Math.sin(angle) * 95;
                    return (
                      <g key={node.entity_id} className="cursor-pointer" onClick={() => setSelected(node)}>
                        <line x1="210" y1="150" x2={nx} y2={ny} stroke="var(--action-primary)" strokeWidth="1.25" strokeOpacity="0.45" />
                        <circle cx={nx} cy={ny} r="8" fill="var(--canvas)" stroke="var(--action-primary)" strokeWidth="2" />
                        <text
                          x={nx}
                          y={ny + 18}
                          textAnchor="middle"
                          fontSize="9.5"
                          fill="var(--text-primary)"
                          fontFamily="var(--font-sans)"
                        >
                          {node.title.length > 18 ? `${node.title.slice(0, 17)}…` : node.title}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="210" cy="150" r="14" fill="var(--action-primary)" />
                  <text x="210" y="154" textAnchor="middle" fontSize="9" fill="#FFFFFF" fontWeight="700">
                    M06
                  </text>
                </svg>
              </div>

              <div className="lg:col-span-5 ros-hairline-list" aria-label="Danh sách liên kết tương đương">
                {directLinks.map((node) => (
                  <button
                    key={node.entity_id}
                    type="button"
                    onClick={() => setSelected(node)}
                    className="ros-hairline-row w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-xs font-medium truncate">{node.title}</span>
                    <StatusPill value="neutral" label={ENTITY_LABEL[node.entity_type] ?? node.entity_type} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
