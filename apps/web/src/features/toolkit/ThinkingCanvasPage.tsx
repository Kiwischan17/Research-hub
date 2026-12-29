import { useEffect, useMemo, useRef, useState } from "react";
import { toSafeImageSrc } from "../../shared/lib/safeUrl";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { researchApi } from "../../shared/api/client";
import { buildEntityUrl } from "../../shared/lib/deepLinks";
import { MaterialIcon, type MaterialIconName } from "../../shared/ui/MaterialIcon";
import { useToast } from "../../shared/ui/ToastProvider";
import "./thinking-canvas.css";

export type CanvasMode = "notebook" | "map";

export type NotebookBlockKind =
  | "text"
  | "heading"
  | "list"
  | "math"
  | "code"
  | "sticky"
  | "group"
  | "image"
  | "link";

export type MapNodeKind =
  | "idea"
  | "question"
  | "hypothesis"
  | "theory"
  | "variable"
  | "method"
  | "paper"
  | "result";

export type StickyTone = "butter" | "lavender" | "sage" | "rose" | "blue";

export interface CanvasNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  kind: NotebookBlockKind | MapNodeKind;
  title?: string;
  content: string;
  tone?: StickyTone;
  imageUrl?: string;
  linkedEntity?: {
    entityType: string;
    entityId: string;
    projectId?: string | null;
    label: string;
  };
}

export interface CanvasEdge {
  id: string;
  fromId: string;
  toId: string;
  label: string;
  directed: boolean;
}

export interface ThinkingBoard {
  id: string;
  kind: CanvasMode;
  title: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: { x: number; y: number; zoom: number };
  updatedAt: string;
}

const STICKY_COLORS: Record<StickyTone, { bg: string; border: string; text: string; label: string }> = {
  butter: { bg: "var(--pastel-butter-bg)", border: "var(--paper-line)", text: "var(--pastel-butter-fg)", label: "Vàng" },
  lavender: { bg: "var(--pastel-lavender-bg)", border: "var(--task-line)", text: "var(--pastel-lavender-fg)", label: "Tím" },
  sage: { bg: "var(--pastel-sage-bg)", border: "var(--data-line)", text: "var(--pastel-sage-fg)", label: "Xanh lá" },
  rose: { bg: "var(--pastel-rose-bg)", border: "var(--review-line)", text: "var(--pastel-rose-fg)", label: "Hồng" },
  blue: { bg: "var(--pastel-blue-bg)", border: "var(--border-input)", text: "var(--pastel-blue-fg)", label: "Xanh dương" },
};

const MAP_NODE_META: Record<MapNodeKind, { label: string; bg: string; fg: string }> = {
  idea: { label: "Ý tưởng", bg: "var(--pastel-butter-bg)", fg: "var(--pastel-butter-fg)" },
  question: { label: "Câu hỏi nghiên cứu", bg: "var(--pastel-rose-bg)", fg: "var(--pastel-rose-fg)" },
  hypothesis: { label: "Giả thuyết", bg: "var(--pastel-lavender-bg)", fg: "var(--pastel-lavender-fg)" },
  theory: { label: "Lý thuyết", bg: "var(--pastel-blue-bg)", fg: "var(--pastel-blue-fg)" },
  variable: { label: "Biến số", bg: "var(--pastel-stone-bg)", fg: "var(--pastel-stone-fg)" },
  method: { label: "Phương pháp", bg: "var(--pastel-sage-bg)", fg: "var(--pastel-sage-fg)" },
  paper: { label: "Tài liệu", bg: "var(--pastel-peach-bg)", fg: "var(--pastel-peach-fg)" },
  result: { label: "Kết quả", bg: "var(--pastel-sage-bg)", fg: "var(--pastel-sage-fg)" },
};

const NOTEBOOK_TOOLS: { kind: NotebookBlockKind; label: string; icon: MaterialIconName }[] = [
  { kind: "text", label: "Văn bản", icon: "library" },
  { kind: "sticky", label: "Ghi chú nhanh", icon: "pin" },
  { kind: "heading", label: "Tiêu đề", icon: "library" },
  { kind: "list", label: "Danh sách", icon: "tasks" },
  { kind: "math", label: "Công thức", icon: "workspace" },
  { kind: "code", label: "Mã nguồn", icon: "workspace" },
  { kind: "group", label: "Nhóm ý tưởng", icon: "folder" },
];

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadBoardsForUser(userId: string): ThinkingBoard[] {
  const key = `ros-toolkit-boards-v1:${userId || "default"}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as ThinkingBoard[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }

  // Preserve any existing plain-text notebook from prior My Space version
  let migratedText = "";
  try {
    migratedText =
      localStorage.getItem(`ros-myspace-notebook-v1:${userId || "default"}`) ||
      localStorage.getItem("ros-myspace-notebook-v1") ||
      "";
  } catch {
    migratedText = "";
  }

  const initialNodes: CanvasNode[] = migratedText.trim()
    ? [
        {
          id: makeId("nd"),
          x: 120,
          y: 90,
          width: 300,
          kind: "text",
          title: "Ghi chú cá nhân",
          content: migratedText,
        },
      ]
    : [];

  return [
    {
      id: makeId("brd"),
      kind: "notebook",
      title: "Sổ tay mặc định",
      nodes: initialNodes,
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: new Date().toISOString(),
    },
    {
      id: makeId("brd"),
      kind: "map",
      title: "Sơ đồ nghiên cứu 1",
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: new Date().toISOString(),
    },
  ];
}

export function ThinkingCanvasPage({ mode }: { mode: CanvasMode }) {
  const navigate = useNavigate();
  const toast = useToast();
  const me = useQuery({ queryKey: ["me"], queryFn: researchApi.getMe, retry: false });
  const personalLib = useQuery({ queryKey: ["library", "personal"], queryFn: () => researchApi.listPersonalLibrary(), retry: false });
  const projects = useQuery({ queryKey: ["projects", "all"], queryFn: () => researchApi.listProjects(), retry: false });
  const userId = me.data?.id || "default";
  const storageKey = `ros-toolkit-boards-v1:${userId}`;

  const [boards, setBoards] = useState<ThinkingBoard[]>(() => loadBoardsForUser(userId));
  const [activeBoardId, setActiveBoardId] = useState<string>("");
  const [historyPast, setHistoryPast] = useState<Record<string, { nodes: CanvasNode[]; edges: CanvasEdge[] }[]>>({});
  const [historyFuture, setHistoryFuture] = useState<Record<string, { nodes: CanvasNode[]; edges: CanvasEdge[] }[]>>({});

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState("");
  const [editingBoardTitle, setEditingBoardTitle] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const newNodeFocus = useRef<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const dragNodeRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panRef = useRef<{ startX: number; startY: number; origVx: number; origVy: number } | null>(null);

  useEffect(() => {
    const loaded = loadBoardsForUser(userId);
    setBoards(loaded);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectingFromId(null);
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(boards));
    } catch {
      // ignore
    }
  }, [storageKey, boards]);

  const modeBoards = useMemo(() => boards.filter((b) => b.kind === mode), [boards, mode]);
  const activeBoard = useMemo(
    () => modeBoards.find((b) => b.id === activeBoardId) ?? modeBoards[0] ?? null,
    [modeBoards, activeBoardId]
  );

  useEffect(() => {
    if (activeBoard && activeBoard.id !== activeBoardId) {
      setActiveBoardId(activeBoard.id);
    }
  }, [activeBoard, activeBoardId]);

  function commitBoardMutation(updater: (b: ThinkingBoard) => ThinkingBoard, recordHistory = true) {
    if (!activeBoard) return;
    if (recordHistory) {
      setHistoryPast((prev) => ({
        ...prev,
        [activeBoard.id]: [...(prev[activeBoard.id] ?? []).slice(-29), { nodes: activeBoard.nodes, edges: activeBoard.edges }],
      }));
      setHistoryFuture((prev) => ({ ...prev, [activeBoard.id]: [] }));
    }
    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoard.id ? { ...updater(b), updatedAt: new Date().toISOString() } : b))
    );
  }

  function undo() {
    if (!activeBoard) return;
    const past = historyPast[activeBoard.id] ?? [];
    if (past.length === 0) return;
    const prevSnapshot = past[past.length - 1];
    setHistoryPast((p) => ({ ...p, [activeBoard.id]: past.slice(0, -1) }));
    setHistoryFuture((f) => ({
      ...f,
      [activeBoard.id]: [{ nodes: activeBoard.nodes, edges: activeBoard.edges }, ...(f[activeBoard.id] ?? [])],
    }));
    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoard.id ? { ...b, nodes: prevSnapshot.nodes, edges: prevSnapshot.edges } : b))
    );
  }

  function redo() {
    if (!activeBoard) return;
    const future = historyFuture[activeBoard.id] ?? [];
    if (future.length === 0) return;
    const nextSnapshot = future[0];
    setHistoryFuture((f) => ({ ...f, [activeBoard.id]: future.slice(1) }));
    setHistoryPast((p) => ({
      ...p,
      [activeBoard.id]: [...(p[activeBoard.id] ?? []), { nodes: activeBoard.nodes, edges: activeBoard.edges }],
    }));
    setBoards((prev) =>
      prev.map((b) => (b.id === activeBoard.id ? { ...b, nodes: nextSnapshot.nodes, edges: nextSnapshot.edges } : b))
    );
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function centerCoords(width: number, height: number): { x: number; y: number } {
    if (!activeBoard || !canvasRef.current) return { x: 100, y: 90 };
    const rect = canvasRef.current.getBoundingClientRect();
    const { x: vx, y: vy, zoom } = activeBoard.viewport;
    const cx = Math.round((rect.width / 2 - vx) / zoom - width / 2);
    const cy = Math.round((rect.height / 2 - vy) / zoom - height / 2);
    // Prefer a free position near the center rather than stacking overlapping cards.
    const fits = (x: number, y: number) => activeBoard.nodes.every((n) => {
      const h = measureNodeHeight(n);
      return x + width + 24 <= n.x || x >= n.x + n.width + 24 ||
        y + height + 24 <= n.y || y >= n.y + h + 24;
    });
    const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (let ring = 1; ring <= 4; ring++) {
      for (const [dx, dy] of offsets) {
        const x = cx + dx * ring * (width + 36), y = cy + dy * ring * (height + 36);
        if (fits(x, y)) return { x, y };
      }
    }
    return { x: Math.max(cx, ...activeBoard.nodes.map(n => n.x + n.width + 36)), y: cy };
  }

  function measureNodeHeight(node: CanvasNode) {
    const element = Array.from(canvasRef.current?.querySelectorAll<HTMLElement>("[data-thinking-node]") ?? [])
      .find(el => el.dataset.thinkingNode === node.id);
    return element?.offsetHeight || node.height || 170;
  }

  function setViewport(zoom: number, centerX?: number, centerY?: number) {
    if (!activeBoard || !canvasRef.current) return;
    const { clientWidth: w, clientHeight: h } = canvasRef.current;
    const v = activeBoard.viewport;
    const z = Math.min(1.8, Math.max(0.4, +zoom.toFixed(2)));
    const x = centerX ?? (w / 2 - v.x) / v.zoom;
    const y = centerY ?? (h / 2 - v.y) / v.zoom;
    setBoards(prev => prev.map(b => b.id === activeBoard.id
      ? { ...b, viewport: { zoom: z, x: w / 2 - x * z, y: h / 2 - y * z } } : b));
  }

  function fitBoard(reset = false) {
    if (!activeBoard || !canvasRef.current) return;
    if (!activeBoard.nodes.length) {
      setBoards(prev => prev.map(b => b.id === activeBoard.id
        ? { ...b, viewport: { zoom: 1, x: 0, y: 0 } } : b));
      return;
    }
    const minX = Math.min(...activeBoard.nodes.map(n => n.x));
    const minY = Math.min(...activeBoard.nodes.map(n => n.y));
    const maxX = Math.max(...activeBoard.nodes.map(n => n.x + n.width));
    const maxY = Math.max(...activeBoard.nodes.map(n => n.y + measureNodeHeight(n)));
    const { clientWidth: w, clientHeight: h } = canvasRef.current;
    const zoom = reset ? 1 : Math.min(1, Math.max(0.4, Math.min((w - 72) / (maxX - minX), (h - 72) / (maxY - minY))));
    setViewport(zoom, (minX + maxX) / 2, (minY + maxY) / 2);
  }

  function addNode(kind: CanvasNode["kind"], extra?: Partial<CanvasNode>) {
    if (!activeBoard) return;
    const width = kind === "group" ? 420 : kind === "sticky" ? 240 : 300;
    const height = kind === "group" ? 280 : 170;
    const pos = centerCoords(width, height);
    const node: CanvasNode = {
      id: makeId("nd"),
      x: extra?.x ?? pos.x,
      y: extra?.y ?? pos.y,
      width,
      height: kind === "group" ? 280 : undefined,
      kind,
      title: extra?.title ?? (kind === "group" ? "Nhóm ý tưởng" : undefined),
      content: extra?.content ?? "",
      tone: extra?.tone ?? (kind === "sticky" ? "butter" : undefined),
      imageUrl: extra?.imageUrl,
      linkedEntity: extra?.linkedEntity,
    };
    commitBoardMutation((b) => ({ ...b, nodes: [...b.nodes, node] }));
    newNodeFocus.current = node.id;
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    if (canvasRef.current && extra?.x === undefined) {
      const { clientWidth: w, clientHeight: h } = canvasRef.current;
      const v = activeBoard.viewport;
      if ((node.x + width) * v.zoom + v.x > w - 24 || node.x * v.zoom + v.x < 20 ||
          (node.y + height) * v.zoom + v.y > h - 24 || node.y * v.zoom + v.y < 20 || v.zoom < 0.75) {
        setViewport(Math.max(0.75, v.zoom), node.x + width / 2, node.y + height / 2);
      }
    }
  }

  useEffect(() => {
    if (!newNodeFocus.current) return;
    const element = Array.from(canvasRef.current?.querySelectorAll<HTMLElement>("[data-thinking-node]") ?? [])
      .find(el => el.dataset.thinkingNode === newNodeFocus.current);
    if (element) {
      const field = element.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
      field?.focus({ preventScroll: true });
      if (field instanceof HTMLInputElement) field.select();
      newNodeFocus.current = null;
    }
  }, [activeBoard?.nodes]);

  function addBoard() {
    const count = modeBoards.length + 1;
    const nb: ThinkingBoard = {
      id: makeId("brd"),
      kind: mode,
      title: mode === "notebook" ? `Sổ tay ${count}` : `Sơ đồ nghiên cứu ${count}`,
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: new Date().toISOString(),
    };
    setBoards((prev) => [...prev, nb]);
    setActiveBoardId(nb.id);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  }

  function deleteCurrentBoard() {
    if (!activeBoard || modeBoards.length <= 1) return;
    if (!window.confirm(`Xóa "${activeBoard.title}"?`)) return;
    const next = boards.filter((b) => b.id !== activeBoard.id);
    setBoards(next);
    const fallback = next.find((b) => b.kind === mode);
    if (fallback) setActiveBoardId(fallback.id);
  }

  function onCanvasDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target !== canvasRef.current && !(e.target as HTMLElement).dataset.canvasSurface) return;
    if (!activeBoard || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const { x: vx, y: vy, zoom } = activeBoard.viewport;
    const x = Math.round((e.clientX - rect.left - vx) / zoom);
    const y = Math.round((e.clientY - rect.top - vy) / zoom);
    addNode(mode === "notebook" ? "text" : "idea", { x, y });
  }

  function onCanvasPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target !== canvasRef.current && !(e.target as HTMLElement).dataset.canvasSurface) return;
    if (!activeBoard || e.button !== 0) return;
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectingFromId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origVx: activeBoard.viewport.x,
      origVy: activeBoard.viewport.y,
    };
  }

  function onCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!activeBoard) return;
    if (dragNodeRef.current) {
      const { id, startX, startY, origX, origY } = dragNodeRef.current;
      const dx = (e.clientX - startX) / activeBoard.viewport.zoom;
      const dy = (e.clientY - startY) / activeBoard.viewport.zoom;
      setBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? {
                ...b,
                nodes: b.nodes.map((n) => (n.id === id ? { ...n, x: Math.round(origX + dx), y: Math.round(origY + dy) } : n)),
              }
            : b
        )
      );
      return;
    }
    if (panRef.current) {
      const { startX, startY, origVx, origVy } = panRef.current;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      setBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? { ...b, viewport: { ...b.viewport, x: origVx + dx, y: origVy + dy } }
            : b
        )
      );
    }
  }

  function onCanvasPointerUp() {
    if (dragNodeRef.current && activeBoard) {
      setBoards((prev) =>
        prev.map((b) => (b.id === activeBoard.id ? { ...b, updatedAt: new Date().toISOString() } : b))
      );
    }
    dragNodeRef.current = null;
    panRef.current = null;
  }

  function handleNodeClickForConnect(targetId: string) {
    if (!connectingFromId || !activeBoard) return;
    if (connectingFromId === targetId) {
      setConnectingFromId(null);
      return;
    }
    const edge: CanvasEdge = {
      id: makeId("edg"),
      fromId: connectingFromId,
      toId: targetId,
      label: "liên kết",
      directed: true,
    };
    commitBoardMutation((b) => ({ ...b, edges: [...b.edges, edge] }));
    setConnectingFromId(null);
    setSelectedEdgeId(edge.id);
    toast.success("Đã tạo liên kết giữa hai nút.");
  }

  function handleLocalImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      addNode("image", { title: file.name, content: file.name, imageUrl: String(reader.result) });
    };
    reader.readAsDataURL(file);
  }

  const notebookBlocksForReuse = useMemo(
    () =>
      boards
        .filter((b) => b.kind === "notebook")
        .flatMap((b) => b.nodes.map((n) => ({ boardTitle: b.title, node: n }))),
    [boards]
  );

  const linkableEntities = useMemo(() => {
    const items: Array<{ entityType: string; entityId: string; projectId?: string | null; label: string; sub: string }> = [];
    (personalLib.data ?? []).forEach((p) => {
      items.push({ entityType: "library_entry", entityId: p.id, label: p.title, sub: "Thư viện cá nhân" });
    });
    (projects.data ?? []).forEach((pr) => {
      items.push({ entityType: "project", entityId: pr.id, projectId: pr.id, label: pr.title, sub: "Đề tài nghiên cứu" });
    });
    const q = linkSearch.trim().toLowerCase();
    return q ? items.filter((i) => i.label.toLowerCase().includes(q) || i.sub.toLowerCase().includes(q)) : items;
  }, [personalLib.data, projects.data, linkSearch]);

  if (!activeBoard) return null;

  const selectedEdge = activeBoard.edges.find((e) => e.id === selectedEdgeId) ?? null;
  const canUndo = (historyPast[activeBoard.id]?.length ?? 0) > 0;
  const canRedo = (historyFuture[activeBoard.id]?.length ?? 0) > 0;

  return (
    <div className="ros-thinking-board">
      {/* Minimal Top Bar */}
      <header className="ros-thinking-header">
        <div className="ros-thinking-title">
          <button type="button" onClick={() => navigate("/")} className="ros-thinking-icon" aria-label="Về My Space" title="Về My Space">←</button>
          <div><h1>{mode === "notebook" ? "Sổ tay nghiên cứu" : "Research Map"}</h1><span>My Space</span></div>
        </div>
        <div className="ros-thinking-board-actions">
          <select
            aria-label="Chọn bảng làm việc"
            value={activeBoard.id}
            onChange={(e) => {
              setActiveBoardId(e.target.value);
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            className="ros-input ros-thinking-board-select"
          >
            {modeBoards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
          {editingBoardTitle ? (
            <input
              autoFocus
              value={activeBoard.title}
              onChange={(e) =>
                setBoards((prev) => prev.map((b) => (b.id === activeBoard.id ? { ...b, title: e.target.value } : b)))
              }
              onBlur={() => setEditingBoardTitle(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter") setEditingBoardTitle(false);
              }}
              className="ros-input !w-44 !py-1 !text-xs"
            />
          ) : (
            <button
              type="button"
              className="ros-btn-ghost !min-h-[28px] !py-1 !px-2 !text-[11.5px]"
              onClick={() => setEditingBoardTitle(true)}
              title="Đổi tên bảng"
            >
              Đổi tên
            </button>
          )}
          <button type="button" className="ros-btn-ghost !min-h-[28px] !py-1 !px-2 !text-[11.5px]" onClick={addBoard}>
            + Bảng mới
          </button>
          {modeBoards.length > 1 && (
            <button
              type="button"
              className="ros-icon-btn ros-icon-btn--sm"
              onClick={deleteCurrentBoard}
              title="Xóa bảng hiện tại"
              aria-label="Xóa bảng hiện tại"
            >
              <MaterialIcon name="close" size={14} />
            </button>
          )}
        </div>

        <div className="ros-thinking-history">
          {connectingFromId && (
            <span className="px-2.5 py-1 rounded-md bg-[var(--selected-bg)] text-[var(--selected-fg)] text-[11.5px] font-medium">
              Chọn nút đích để nối ·{" "}
              <button type="button" className="underline bg-transparent border-0 cursor-pointer p-0 text-inherit" onClick={() => setConnectingFromId(null)}>
                Hủy
              </button>
            </span>
          )}
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            className="ros-icon-btn ros-icon-btn--sm disabled:opacity-40"
            title="Hoàn tác (Ctrl+Z)"
            aria-label="Hoàn tác"
          >
            ↶
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            className="ros-icon-btn ros-icon-btn--sm disabled:opacity-40"
            title="Làm lại (Ctrl+Shift+Z)"
            aria-label="Làm lại"
          >
            ↷
          </button>
          <span className="ros-thinking-save"><MaterialIcon name="check" size={15} /> Lưu tự động</span>
        </div>
      </header>

      <div className="ros-thinking-workspace">
        <aside className="ros-thinking-tools" aria-label="Công cụ tạo nội dung">
          <div className="ros-thinking-tools-heading">Thêm nội dung</div>
          <div className="ros-thinking-tool-list">
            {mode === "notebook" ? NOTEBOOK_TOOLS.map(tool => (
              <button key={tool.kind} type="button" onClick={() => addNode(tool.kind)}>
                <MaterialIcon name={tool.icon} size={18} /><span>{tool.label}</span>
              </button>
            )) : (Object.keys(MAP_NODE_META) as MapNodeKind[]).map(kind => (
              <button key={kind} type="button" onClick={() => addNode(kind, { title: MAP_NODE_META[kind].label })}>
                <span className="ros-thinking-kind" style={{ background: MAP_NODE_META[kind].bg, color: MAP_NODE_META[kind].fg }}>
                  <MaterialIcon name={kind === "paper" ? "library" : kind === "method" ? "tasks" : "accountTree"} size={16} />
                </span><span>{MAP_NODE_META[kind].label}</span>
              </button>
            ))}
            {mode === "notebook" && <>
              <button type="button" onClick={() => imageInput.current?.click()}><MaterialIcon name="add" size={18} /><span>Hình ảnh</span></button>
              <input ref={imageInput} type="file" accept="image/*" hidden onChange={handleLocalImageUpload} />
            </>}
            <button type="button" onClick={() => setLinkModalOpen(true)} className="ros-thinking-link-tool">
              <MaterialIcon name="external" size={18} /><span>{mode === "map" ? "Từ sổ tay / liên kết" : "Liên kết tài liệu"}</span>
            </button>
          </div>
        </aside>
        <div className="ros-thinking-stage">
      {/* Freeform Dot-Grid Canvas */}
      <div
        ref={canvasRef}
        data-canvas-surface="true"
        onDoubleClick={onCanvasDoubleClick}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onCanvasPointerMove}
        onPointerUp={onCanvasPointerUp}
        onPointerCancel={onCanvasPointerUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.08 : -0.08;
            setViewport(activeBoard.viewport.zoom + delta);
          }
        }}
        style={{
          backgroundSize: `${Math.max(20, 28 * activeBoard.viewport.zoom)}px ${Math.max(20, 28 * activeBoard.viewport.zoom)}px`,
          backgroundPosition: `${activeBoard.viewport.x}px ${activeBoard.viewport.y}px`,
        }}
        className="ros-thinking-canvas"
      >
        {activeBoard.nodes.length === 0 && (
          <div className="ros-thinking-empty">
            <div className="ros-thinking-empty-icon"><MaterialIcon name={mode === "notebook" ? "library" : "accountTree"} size={34} /></div>
            <h2>{mode === "notebook" ? "Sổ tay trống" : "Bắt đầu sơ đồ nghiên cứu"}</h2>
            <p>{mode === "notebook" ? "Ghi lại ý tưởng, công thức hoặc tài liệu ngay trên bảng." : "Thêm ý tưởng, câu hỏi hoặc giả thuyết rồi nối các nút với nhau."}</p>
            <button type="button" className="ros-thinking-primary" onClick={() => addNode(mode === "notebook" ? "text" : "idea")}><MaterialIcon name="add" size={18} />{mode === "notebook" ? "Viết ghi chú" : "Thêm ý tưởng"}</button>
          </div>
        )}

        {/* Transformed Canvas Layer */}
        <div
          style={{
            transform: `translate(${activeBoard.viewport.x}px, ${activeBoard.viewport.y}px) scale(${activeBoard.viewport.zoom})`,
            transformOrigin: "0 0",
          }}
          className="absolute inset-0 pointer-events-none"
        >
          {/* SVG Edges Layer (Research Map & Linked Connections) */}
          <svg className="absolute overflow-visible pointer-events-none" width="1" height="1">
            <defs>
              <marker id="ros-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="var(--action-primary)" />
              </marker>
            </defs>
            {activeBoard.edges.map((edge) => {
              const from = activeBoard.nodes.find((n) => n.id === edge.fromId);
              const to = activeBoard.nodes.find((n) => n.id === edge.toId);
              if (!from || !to) return null;
              const rightwards = from.x + from.width / 2 <= to.x + to.width / 2;
              const x1 = rightwards ? from.x + from.width : from.x;
              const y1 = from.y + 42;
              const x2 = rightwards ? to.x - 5 : to.x + to.width + 5;
              const y2 = to.y + 42;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              const isSel = selectedEdgeId === edge.id;
              return (
                <g key={edge.id} className="pointer-events-auto cursor-pointer" onClick={() => { setSelectedEdgeId(edge.id); setSelectedNodeId(null); }}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth="14" />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isSel ? "var(--action-primary)" : "var(--text-secondary)"}
                    strokeWidth={isSel ? 2.2 : 1.5}
                    strokeOpacity={isSel ? 1 : 0.65}
                    markerEnd={edge.directed ? "url(#ros-arrow)" : undefined}
                  />
                  {edge.label && (
                    <g transform={`translate(${mx}, ${my})`}>
                      <rect
                        x={-Math.max(32, edge.label.length * 3.8 + 10)}
                        y={-11}
                        width={Math.max(64, edge.label.length * 7.6 + 20)}
                        height={22}
                        rx={6}
                        fill="var(--card-bg)"
                        stroke={isSel ? "var(--action-primary)" : "var(--border-subtle)"}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="11"
                        fill="var(--text-primary)"
                      >
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Nodes / Blocks */}
          {activeBoard.nodes.map((node) => {
            const isSel = selectedNodeId === node.id;
            const isSticky = node.kind === "sticky";
            const isGroup = node.kind === "group";
            const stickyTone = isSticky ? STICKY_COLORS[node.tone ?? "butter"] : null;
            const mapMeta = mode === "map" && node.kind in MAP_NODE_META ? MAP_NODE_META[node.kind as MapNodeKind] : null;

            return (
              <div
                key={node.id}
                data-thinking-node={node.id}
                data-selected={isSel}
                data-group={isGroup}
                onClick={(e) => {
                  e.stopPropagation();
                  if (connectingFromId) {
                    handleNodeClickForConnect(node.id);
                    return;
                  }
                  setSelectedNodeId(node.id);
                  setSelectedEdgeId(null);
                }}
                style={{
                  position: "absolute",
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  minHeight: isGroup ? node.height ?? 260 : undefined,
                  zIndex: isGroup ? 1 : isSel ? 20 : 10,
                  background: isGroup
                    ? "transparent"
                    : stickyTone
                      ? stickyTone.bg
                      : "var(--card-bg)",
                  borderColor: isSel
                    ? "var(--action-primary)"
                    : stickyTone
                      ? stickyTone.border
                      : "var(--border-subtle)",
                  borderStyle: isGroup ? "dashed" : "solid",
                }}
                className="ros-thinking-node"
              >
                {/* Drag Handle + Contextual Header */}
                <div
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest("button, input, textarea, a")) return;
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragNodeRef.current = {
                      id: node.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: node.x,
                      origY: node.y,
                    };
                  }}
                  className="ros-thinking-node-header"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {mapMeta ? (
                      <span
                        style={{ background: mapMeta.bg, color: mapMeta.fg }}
                        className="ros-thinking-node-type"
                      >
                        {mapMeta.label}
                      </span>
                    ) : (
                      <span className="ros-thinking-node-type">
                        {node.kind === "sticky"
                          ? "Ghi chú nhanh"
                          : node.kind === "heading"
                            ? "Tiêu đề"
                            : node.kind === "list"
                              ? "Danh sách"
                              : node.kind === "math"
                                ? "Công thức"
                                : node.kind === "code"
                                  ? "Mã nguồn"
                                  : node.kind === "group"
                                    ? "Nhóm"
                                    : node.kind === "image"
                                      ? "Hình ảnh"
                                      : node.kind === "link"
                                        ? "Liên kết"
                                        : "Văn bản"}
                      </span>
                    )}
                  </div>

                  <div className="ros-thinking-node-actions" onClick={(e) => e.stopPropagation()}>
                    {isSticky && (
                      <div className="flex items-center gap-0.5 mr-1">
                        {(Object.keys(STICKY_COLORS) as StickyTone[]).map((tone) => (
                          <button
                            key={tone}
                            type="button"
                            aria-label={`Màu ${STICKY_COLORS[tone].label}`}
                            onClick={() =>
                              commitBoardMutation((b) => ({
                                ...b,
                                nodes: b.nodes.map((n) => (n.id === node.id ? { ...n, tone } : n)),
                              }))
                            }
                            style={{ background: STICKY_COLORS[tone].bg, borderColor: STICKY_COLORS[tone].border }}
                            className="w-3 h-3 rounded-full border cursor-pointer p-0"
                          />
                        ))}
                      </div>
                    )}
                    {mode === "map" && (
                      <button
                        type="button"
                        className="ros-btn-ghost !min-h-[22px] !py-0 !px-1.5 !text-[10.5px]"
                        onClick={() => setConnectingFromId(node.id)}
                        title="Tạo liên kết từ nút này"
                      >
                        Nối
                      </button>
                    )}
                    <button
                      type="button"
                      className="ros-icon-btn ros-icon-btn--sm !w-5 !h-5"
                      aria-label="Xóa khối"
                      onClick={() =>
                        commitBoardMutation((b) => ({
                          ...b,
                          nodes: b.nodes.filter((n) => n.id !== node.id),
                          edges: b.edges.filter((ed) => ed.fromId !== node.id && ed.toId !== node.id),
                        }))
                      }
                    >
                      <MaterialIcon name="close" size={12} />
                    </button>
                  </div>
                </div>

                {/* Body */}
                {node.kind === "image" && toSafeImageSrc(node.imageUrl) && (
                  <img src={toSafeImageSrc(node.imageUrl)!} alt={node.title || ""} className="w-full max-h-48 object-contain rounded-md mb-2" />
                )}

                {node.linkedEntity && (
                  <button
                    type="button"
                    onClick={() => {
                      const url = buildEntityUrl({
                        entityType: node.linkedEntity!.entityType,
                        entityId: node.linkedEntity!.entityId,
                        projectId: node.linkedEntity!.projectId,
                      });
                      navigate(url);
                    }}
                    className="w-full text-left mb-2 px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--action-primary)] flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--action-primary)]"
                  >
                    <span className="truncate">{node.linkedEntity.label}</span>
                    <MaterialIcon name="diagonal" size={13} />
                  </button>
                )}

                {(isGroup || node.kind === "heading" || mode === "map") && (
                  <input
                    value={node.title ?? ""}
                    onChange={(e) =>
                      setBoards((prev) =>
                        prev.map((b) =>
                          b.id === activeBoard.id
                            ? { ...b, nodes: b.nodes.map((n) => (n.id === node.id ? { ...n, title: e.target.value } : n)) }
                            : b
                        )
                      )
                    }
                    aria-label="Tiêu đề khối"
                    placeholder={isGroup ? "Tên nhóm..." : node.kind === "heading" ? "Tiêu đề..." : "Tên ý tưởng..."}
                    className="ros-thinking-node-title"
                  />
                )}

                {!isGroup && (
                  <textarea
                    rows={node.kind === "heading" ? 1 : 3}
                    aria-label="Nội dung khối"
                    value={node.content}
                    onChange={(e) =>
                      setBoards((prev) =>
                        prev.map((b) =>
                          b.id === activeBoard.id
                            ? { ...b, nodes: b.nodes.map((n) => (n.id === node.id ? { ...n, content: e.target.value } : n)) }
                            : b
                        )
                      )
                    }
                    placeholder={
                      node.kind === "math"
                        ? "Ví dụ: L = y·log(ŷ) + (1-y)·log(1-ŷ)"
                        : node.kind === "code"
                          ? "// Đoạn mã hoặc pseudocode..."
                          : node.kind === "list"
                            ? "- Ý 1\n- Ý 2"
                            : "Viết suy nghĩ tự do..."
                    }
                    style={stickyTone ? { color: stickyTone.text } : undefined}
                    className={`ros-thinking-node-body ${node.kind === "code" || node.kind === "math" ? "font-mono" : ""}`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Edge Editor Pill */}
        {selectedEdge && (
          <div className="absolute top-3 right-4 z-30 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--card-bg)] shadow-md text-xs">
            <span className="text-[var(--text-secondary)]">Liên kết:</span>
            <input
              value={selectedEdge.label}
              onChange={(e) =>
                setBoards((prev) =>
                  prev.map((b) =>
                    b.id === activeBoard.id
                      ? { ...b, edges: b.edges.map((ed) => (ed.id === selectedEdge.id ? { ...ed, label: e.target.value } : ed)) }
                      : b
                  )
                )
              }
              className="ros-input !w-32 !py-0.5 !px-2 !text-xs"
            />
            <button
              type="button"
              className="ros-btn-ghost !min-h-[26px] !py-0.5 !px-2 !text-[11px]"
              onClick={() =>
                commitBoardMutation((b) => ({
                  ...b,
                  edges: b.edges.map((ed) => (ed.id === selectedEdge.id ? { ...ed, directed: !ed.directed } : ed)),
                }))
              }
            >
              {selectedEdge.directed ? "Có hướng →" : "Không hướng —"}
            </button>
            <button
              type="button"
              className="ros-icon-btn ros-icon-btn--sm"
              aria-label="Xóa liên kết"
              onClick={() => {
                commitBoardMutation((b) => ({
                  ...b,
                  edges: b.edges.filter((ed) => ed.id !== selectedEdge.id),
                }));
                setSelectedEdgeId(null);
              }}
            >
              <MaterialIcon name="close" size={14} />
            </button>
          </div>
        )}

      </div>
      <footer className="ros-thinking-footer">
        <span className="ros-thinking-hint">Kéo nền để di chuyển · Nhấp đúp để thêm</span>
        <div className="ros-thinking-zoom" aria-label="Thu phóng bảng">
          <button type="button" onClick={() => setViewport(activeBoard.viewport.zoom - 0.1)} aria-label="Thu nhỏ">−</button>
          <button type="button" onClick={() => fitBoard(true)} title="Về 100%" aria-label="Đặt lại thu phóng">{Math.round(activeBoard.viewport.zoom * 100)}%</button>
          <button type="button" onClick={() => setViewport(activeBoard.viewport.zoom + 0.1)} aria-label="Phóng to">+</button>
          <button type="button" onClick={() => fitBoard()} className="ros-thinking-fit" title="Hiện toàn bộ nội dung"><MaterialIcon name="filter" size={16} /> Vừa khung</button>
        </div>
      </footer>
      </div>
      </div>

      {/* Link Existing ResearchOS Object or Reuse Notebook Block Modal */}
      {linkModalOpen && (
        <div className="pm-modal-backdrop" onClick={() => setLinkModalOpen(false)}>
          <div className="pm-modal !max-w-[520px] max-h-[80dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="pm-modal-head">
              <h2>{mode === "map" ? "Tái sử dụng từ Sổ tay hoặc Liên kết đối tượng" : "Liên kết đối tượng ResearchOS"}</h2>
              <button type="button" className="ros-icon-btn ros-icon-btn--sm" onClick={() => setLinkModalOpen(false)}>
                <MaterialIcon name="close" size={16} />
              </button>
            </div>
            <div className="space-y-4 text-xs">
              <input
                type="search"
                value={linkSearch}
                onChange={(e) => setLinkSearch(e.target.value)}
                placeholder="Tìm tài liệu, đề tài..."
                className="ros-input"
              />

              {mode === "map" && notebookBlocksForReuse.length > 0 && (
                <div className="space-y-1.5">
                  <strong className="block text-[var(--text-secondary)]">Từ Sổ tay nghiên cứu</strong>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {notebookBlocksForReuse.map(({ boardTitle, node }) => (
                      <button
                        key={node.id}
                        type="button"
                        className="w-full text-left p-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] hover:border-[var(--action-primary)] cursor-pointer"
                        onClick={() => {
                          addNode("idea", {
                            title: node.title || boardTitle,
                            content: node.content,
                            linkedEntity: node.linkedEntity,
                          });
                          setLinkModalOpen(false);
                        }}
                      >
                        <strong className="block truncate">{node.title || boardTitle}</strong>
                        <span className="text-[11px] text-[var(--text-secondary)] line-clamp-1">{node.content || "Khối trống"}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <strong className="block text-[var(--text-secondary)]">Tài liệu &amp; Đề tài hiện có</strong>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {linkableEntities.length === 0 ? (
                    <p className="text-[var(--text-secondary)] m-0">Không có đối tượng phù hợp.</p>
                  ) : (
                    linkableEntities.map((item) => (
                      <button
                        key={`${item.entityType}-${item.entityId}`}
                        type="button"
                        className="w-full text-left p-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] hover:border-[var(--action-primary)] cursor-pointer"
                        onClick={() => {
                          addNode(mode === "map" ? "paper" : "link", {
                            title: item.label,
                            content: item.sub,
                            linkedEntity: {
                              entityType: item.entityType,
                              entityId: item.entityId,
                              projectId: item.projectId,
                              label: item.label,
                            },
                          });
                          setLinkModalOpen(false);
                        }}
                      >
                        <strong className="block truncate">{item.label}</strong>
                        <span className="text-[11px] text-[var(--text-secondary)]">{item.sub}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
