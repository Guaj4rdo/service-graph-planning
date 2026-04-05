'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useKanbanStore } from '@/store/kanbanStore';
import { useProjectSelection } from '@/components/ProjectSidebar';
import { COMPLEXITY_COLORS, COMPLEXITY_WEIGHT } from '@/types/complexity';
import type { KanbanCard } from '@/types/kanban';
import type { Complexity } from '@/types/complexity';

// ─── Layout ─────────────────────────────────────────────────────

interface DagNode {
  card: KanbanCard;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
  weight: number;
}

const NODE_R = 38; // circle radius — large enough for text inside
const NODE_W = NODE_R * 2;
const NODE_H = NODE_R * 2;
const GAP_X = 120;
const GAP_Y = 30;
const PAD = 80;

// Column status colors (GitHub-style)
const COLUMN_STATUS: Record<string, { color: string; icon: string }> = {
  'backlog':     { color: '#8b949e', icon: '○' },
  'freeze':      { color: '#da3633', icon: '⏸' },
  'in-progress': { color: '#f0883e', icon: '◐' },
  'testing':     { color: '#a371f7', icon: '◑' },
  'complete':    { color: '#3fb950', icon: '●' },
};

function topoLayers(cards: KanbanCard[]): Map<string, number> {
  const idSet = new Set(cards.map((c) => c.id));
  const adj = new Map<string, string[]>();
  const inDeg = new Map<string, number>();
  for (const c of cards) { adj.set(c.id, []); inDeg.set(c.id, 0); }
  for (const c of cards) {
    for (const dep of c.dependsOn ?? []) {
      if (!idSet.has(dep)) continue;
      adj.get(dep)!.push(c.id);
      inDeg.set(c.id, (inDeg.get(c.id) ?? 0) + 1);
    }
  }
  const layers = new Map<string, number>();
  const queue: string[] = [];
  for (const [id, deg] of inDeg) {
    if (deg === 0) { queue.push(id); layers.set(id, 0); }
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curLayer = layers.get(cur)!;
    for (const next of adj.get(cur) ?? []) {
      const nextDeg = (inDeg.get(next) ?? 1) - 1;
      inDeg.set(next, nextDeg);
      layers.set(next, Math.max(layers.get(next) ?? 0, curLayer + 1));
      if (nextDeg === 0) queue.push(next);
    }
  }
  for (const c of cards) { if (!layers.has(c.id)) layers.set(c.id, 0); }
  return layers;
}

function layoutNodes(cards: KanbanCard[]): DagNode[] {
  const layers = topoLayers(cards);
  const maxLayer = Math.max(0, ...layers.values());
  const buckets: KanbanCard[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const c of cards) buckets[layers.get(c.id) ?? 0].push(c);

  const nodes: DagNode[] = [];
  for (let layer = 0; layer <= maxLayer; layer++) {
    const bucket = buckets[layer];
    const x = PAD + layer * (NODE_W + GAP_X);
    for (let i = 0; i < bucket.length; i++) {
      const y = PAD + i * (NODE_H + GAP_Y);
      const weight = COMPLEXITY_WEIGHT[bucket[i].complexity as Complexity] ?? 0;
      nodes.push({ card: bucket[i], x, y, w: NODE_W, h: NODE_H, layer, weight });
    }
  }
  return nodes;
}

// ─── Helpers ────────────────────────────────────────────────────

function pointNearBezier(
  px: number, py: number,
  x1: number, y1: number, x2: number, y2: number,
  threshold: number = 8,
): boolean {
  const cpx1 = x1 + 60;
  const cpx2 = x2 - 60;
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const it = 1 - t;
    const bx = it * it * it * x1 + 3 * it * it * t * cpx1 + 3 * it * t * t * cpx2 + t * t * t * x2;
    const by = it * it * it * y1 + 3 * it * it * t * y1 + 3 * it * t * t * y2 + t * t * t * y2;
    const dx = px - bx;
    const dy = py - by;
    if (dx * dx + dy * dy <= threshold * threshold) return true;
  }
  return false;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function truncText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 0 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

// ─── Component ──────────────────────────────────────────────────

export default function DagPage() {
  const { cards: allCards, columns, projects, loaded, load, updateCard } = useKanbanStore();
  const { selectedProject } = useProjectSelection();
  const cards = selectedProject ? allCards.filter((c) => c.projectId === selectedProject) : allCards;
  const proj = projects.find((p) => p.id === selectedProject);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const connectMouseRef = useRef<{ x: number; y: number } | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => { load(); }, [load]);

  const nodes = layoutNodes(cards);
  const nodeMap = new Map(nodes.map((n) => [n.card.id, n]));
  const totalWeight = nodes.reduce((s, n) => s + n.weight, 0);

  // ── Render ──────────────────────────────────────────────────

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    // Read theme colors from CSS variables
    const cs = getComputedStyle(canvas);
    const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    const contentBg = v('--content-bg', '#1a1a2e');
    const sidebarBg = v('--sidebar-bg', '#161b22');
    const borderClr = v('--sidebar-border', '#30363d');
    const textClr = v('--primary', '#e8d8ff');
    const mutedClr = v('--primary', '#e8d8ff');
    const accentClr = v('--accent', '#b58fff');
    const dangerClr = v('--danger', '#f85149');

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = contentBg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // ── Edges (git-style lines between circles) ────────────
    for (const node of nodes) {
      for (const depId of node.card.dependsOn ?? []) {
        const dep = nodeMap.get(depId);
        if (!dep) continue;

        const cx1 = dep.x + NODE_R;
        const cy1 = dep.y + NODE_R;
        const cx2 = node.x + NODE_R;
        const cy2 = node.y + NODE_R;
        const isSelected = selectedEdge?.from === depId && selectedEdge?.to === node.card.id;

        // Edge from circle border to circle border
        const dx = cx2 - cx1;
        const dy = cy2 - cy1;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const x1 = cx1 + (dx / dist) * NODE_R;
        const y1 = cy1 + (dy / dist) * NODE_R;
        const x2 = cx2 - (dx / dist) * NODE_R;
        const y2 = cy2 - (dy / dist) * NODE_R;

        ctx.save();
        ctx.strokeStyle = isSelected ? dangerClr : borderClr;
        ctx.lineWidth = isSelected ? 3 : 2;
        if (isSelected) ctx.setLineDash([6, 4]);

        // Git-style: go right, then curve to target
        const cpx1 = x1 + 50;
        const cpx2 = x2 - 50;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.bezierCurveTo(cpx1, y1, cpx2, y2, x2, y2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ── In-progress connection ────────────────────────────────
    if (connectFrom && connectMouseRef.current) {
      const fromNode = nodeMap.get(connectFrom);
      if (fromNode) {
        const cx1 = fromNode.x + NODE_R;
        const cy1 = fromNode.y + NODE_R;
        const mx = connectMouseRef.current.x;
        const my = connectMouseRef.current.y;
        const dx = mx - cx1;
        const dy = my - cy1;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ex = cx1 + (dx / dist) * NODE_R;
        const ey = cy1 + (dy / dist) * NODE_R;
        ctx.save();
        ctx.strokeStyle = accentClr;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.fillStyle = accentClr;
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(mx, my, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // ── Nodes (git-style circles) ────────────────────────────
    for (const n of nodes) {
      const isHovered = hoveredId === n.card.id;
      const isConnectSource = connectFrom === n.card.id;
      const status = COLUMN_STATUS[n.card.columnId] ?? { color: mutedClr, icon: '○' };
      const cc = n.card.complexity ? COMPLEXITY_COLORS[n.card.complexity] : null;
      const cx = n.x + NODE_R;
      const cy = n.y + NODE_R;

      ctx.save();

      // Glow on hover
      if (isHovered) {
        ctx.shadowColor = accentClr;
        ctx.shadowBlur = 14;
      }

      // Outer ring (status color)
      ctx.beginPath();
      ctx.arc(cx, cy, NODE_R, 0, Math.PI * 2);
      ctx.fillStyle = status.color;
      ctx.fill();

      // Inner circle (background)
      ctx.beginPath();
      ctx.arc(cx, cy, NODE_R - 3, 0, Math.PI * 2);
      ctx.fillStyle = isHovered || isConnectSource ? sidebarBg : contentBg;
      ctx.fill();

      ctx.shadowBlur = 0;

      // Accent ring on hover/connect
      if (isHovered || isConnectSource) {
        ctx.beginPath();
        ctx.arc(cx, cy, NODE_R, 0, Math.PI * 2);
        ctx.strokeStyle = accentClr;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Title (inside circle, centered)
      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = textClr;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const titleMaxW = NODE_R * 1.5;
      const title = truncText(ctx, n.card.title, titleMaxW);
      ctx.fillText(title, cx, cy - 6);

      // Column label (inside, below title)
      const col = columns.find((c) => c.id === n.card.columnId);
      if (col) {
        ctx.font = '8px sans-serif';
        ctx.fillStyle = mutedClr;
        ctx.fillText(col.title, cx, cy + 8);
      }

      // Complexity badge (bottom-right of circle)
      if (cc && n.card.complexity) {
        const bx = cx + NODE_R * 0.65;
        const by = cy + NODE_R * 0.65;
        ctx.fillStyle = cc;
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 8px sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(n.card.complexity, bx, by);
      }

      // Weight (top-right, subtle)
      if (n.weight > 0) {
        ctx.font = '8px monospace';
        ctx.fillStyle = mutedClr;
        ctx.globalAlpha = 0.6;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${n.weight}pt`, cx, cy + 18);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }, [nodes, nodeMap, pan, zoom, hoveredId, columns, connectFrom, selectedEdge]);

  // ── Canvas sizing ────────────────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const observer = new ResizeObserver(() => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.scale(dpr, dpr);
      render();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [render]);

  useEffect(() => { render(); }, [render]);

  // ── Interaction ──────────────────────────────────────────────

  const getWorldPos = (e: React.PointerEvent | React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left - pan.x) / zoom, y: (e.clientY - rect.top - pan.y) / zoom };
  };

  const hitTestNode = (wx: number, wy: number): string | null => {
    for (const n of nodes) {
      const cx = n.x + NODE_R;
      const cy = n.y + NODE_R;
      const dx = wx - cx;
      const dy = wy - cy;
      if (dx * dx + dy * dy <= NODE_R * NODE_R) return n.card.id;
    }
    return null;
  };

  const hitTestEdge = (wx: number, wy: number): { from: string; to: string } | null => {
    for (const node of nodes) {
      for (const depId of node.card.dependsOn ?? []) {
        const dep = nodeMap.get(depId);
        if (!dep) continue;
        const cx1 = dep.x + NODE_R;
        const cy1 = dep.y + NODE_R;
        const cx2 = node.x + NODE_R;
        const cy2 = node.y + NODE_R;
        const dx = cx2 - cx1;
        const dy = cy2 - cy1;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const x1 = cx1 + (dx / dist) * NODE_R;
        const y1 = cy1 + (dy / dist) * NODE_R;
        const x2 = cx2 - (dx / dist) * NODE_R;
        const y2 = cy2 - (dy / dist) * NODE_R;
        if (pointNearBezier(wx, wy, x1, y1, x2, y2, 10)) return { from: depId, to: node.card.id };
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const { x: wx, y: wy } = getWorldPos(e);
    const nodeId = hitTestNode(wx, wy);
    if (nodeId) {
      setConnectFrom(nodeId);
      connectMouseRef.current = { x: wx, y: wy };
      setSelectedEdge(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const edge = hitTestEdge(wx, wy);
    if (edge) { setSelectedEdge(edge); return; }
    setSelectedEdge(null);
    draggingRef.current = true;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const { x: wx, y: wy } = getWorldPos(e);
    const found = hitTestNode(wx, wy);
    if (found !== hoveredId) setHoveredId(found);
    if (connectFrom) { connectMouseRef.current = { x: wx, y: wy }; render(); return; }
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (connectFrom) {
      const { x: wx, y: wy } = getWorldPos(e);
      const targetId = hitTestNode(wx, wy);
      if (targetId && targetId !== connectFrom) {
        const targetCard = cards.find((c) => c.id === targetId);
        if (targetCard) {
          const currentDeps = targetCard.dependsOn ?? [];
          if (!currentDeps.includes(connectFrom)) {
            updateCard(targetId, { dependsOn: [...currentDeps, connectFrom] });
          }
        }
      }
      setConnectFrom(null);
      connectMouseRef.current = null;
      return;
    }
    draggingRef.current = false;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedEdge) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        const targetCard = cards.find((c) => c.id === selectedEdge.to);
        if (targetCard) {
          const newDeps = (targetCard.dependsOn ?? []).filter((d) => d !== selectedEdge.from);
          updateCard(selectedEdge.to, { dependsOn: newDeps.length > 0 ? newDeps : undefined });
        }
        setSelectedEdge(null);
      }
      if (e.key === 'Escape') setSelectedEdge(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedEdge, cards, updateCard]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(3, Math.max(0.2, z * (e.deltaY > 0 ? 0.9 : 1.1))));
  };

  if (!loaded) {
    return (
      <div className="flex items-center justify-center h-full" style={{ backgroundColor: 'var(--content-bg)' }}>
        <span className="text-sm animate-pulse" style={{ color: 'var(--content-text-muted)' }}>Cargando...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full select-none" style={{ backgroundColor: 'var(--content-bg)' }}>
      {/* Stats bar */}
      <div className="flex items-center gap-4 px-4 py-2 border-b text-[12px] shrink-0" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}>
        <span className="font-semibold" style={{ color: 'var(--content-text)' }}>
          {proj ? `${proj.key} — ${proj.name}` : 'Todos los proyectos'}
        </span>
        <span>·</span>
        <span>{cards.length} tareas</span>
        <span>·</span>
        <span>{totalWeight} pts</span>
        <span>·</span>
        <span>{new Set(nodes.map((n) => n.layer)).size} capas</span>

        {selectedEdge && (
          <>
            <span>·</span>
            <span style={{ color: 'var(--danger)' }}>Conexion seleccionada — <kbd className="px-1 py-0.5 rounded text-[10px]" style={{ backgroundColor: 'var(--content-bg)', border: '1px solid var(--sidebar-border)' }}>Delete</kbd> borrar · <kbd className="px-1 py-0.5 rounded text-[10px]" style={{ backgroundColor: 'var(--content-bg)', border: '1px solid var(--sidebar-border)' }}>Esc</kbd> cancelar</span>
          </>
        )}

        <span className="flex-1" />

        {/* Legend */}
        <div className="flex items-center gap-2 text-[10px]">
          {Object.entries(COLUMN_STATUS).map(([id, s]) => {
            const col = columns.find((c) => c.id === id);
            return col ? (
              <span key={id} className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: s.color }} />
                {col.title}
              </span>
            ) : null;
          })}
        </div>

        <span className="text-[10px]" style={{ color: 'var(--content-text-muted)' }}>|</span>

        <button
          onClick={() => { setPan({ x: 0, y: 0 }); setZoom(1); setSelectedEdge(null); }}
          className="px-2 py-0.5 rounded text-[11px] font-medium transition-colors hover:opacity-80"
          style={{ color: 'var(--content-text)', border: '1px solid var(--sidebar-border)' }}
        >
          Reset
        </button>
        <span className="text-[10px] tabular-nums" style={{ color: 'var(--content-text-muted)' }}>{Math.round(zoom * 100)}%</span>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className={`flex-1 overflow-hidden ${connectFrom ? 'cursor-crosshair' : hoveredId ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onWheel={handleWheel}
          className="block touch-none"
        />
      </div>

      {/* Bottom bar */}
      <div className="flex items-center gap-3 px-4 py-1 border-t text-[10px] shrink-0" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}>
        <span>Arrastrar nodo → nodo para conectar</span>
        <span>·</span>
        <span>Click en linea para seleccionar</span>
        <span>·</span>
        <span>Scroll para zoom</span>
        <span className="flex-1" />
        {(['XS', 'S', 'M', 'L', 'XL'] as const).map((c) => (
          <span key={c} className="flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: COMPLEXITY_COLORS[c] }} />
            <span>{c}={COMPLEXITY_WEIGHT[c]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
