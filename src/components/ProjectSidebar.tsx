'use client';

import { useEffect, useState, useRef } from 'react';
import { useKanbanStore } from '@/store/kanbanStore';
import type { KanbanProject } from '@/types/kanban';
import { create } from 'zustand';

const PROJECT_COLORS = ['#6BCB77', '#4D96FF', '#FFD93D', '#FF914D', '#FF6B6B', '#a371f7', '#f0883e', '#da3633', '#3fb950', '#8b949e'];

const STATUS_COLORS: Record<string, string> = {
  'backlog': '#8b949e',
  'freeze': '#58a6ff',
  'in-progress': '#f0883e',
  'testing': '#a371f7',
  'complete': '#3fb950',
};

// Shared selection state
interface ProjectSelection {
  selectedProject: string | null;
  selectedSprint: string | 'backlog' | null;
  setSelectedProject: (id: string | null) => void;
  setSelectedSprint: (id: string | 'backlog' | null) => void;
}

export const useProjectSelection = create<ProjectSelection>((set) => ({
  selectedProject: null,
  selectedSprint: null,
  setSelectedProject: (id) => set({ selectedProject: id, selectedSprint: null }),
  setSelectedSprint: (id) => set({ selectedSprint: id }),
}));

// ─── Project Modal ──────────────────────────────────────────────
function ProjectModal({ project, onSave, onDelete, onClose }: {
  project: KanbanProject | null;
  onSave: (name: string, key: string, color: string) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(project?.name ?? '');
  const [key, setKey] = useState(project?.key ?? '');
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0]);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (name.trim() && key.trim()) onSave(name.trim(), key.trim().toUpperCase(), color); }}
        className="rounded-lg p-4 w-[300px] shadow-xl border flex flex-col gap-3" style={{ backgroundColor: 'var(--content-bg)', borderColor: 'var(--sidebar-border)' }}>
        <h4 className="text-sm font-bold" style={{ color: 'var(--content-text)' }}>{project ? 'Editar proyecto' : 'Nuevo proyecto'}</h4>
        <input ref={ref} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del proyecto" className="rounded px-2 py-1.5 text-sm border outline-none" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
        <input value={key} onChange={(e) => setKey(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5))} placeholder="Clave (ej: WEB)" maxLength={5} className="rounded px-2 py-1.5 text-sm border outline-none uppercase font-mono" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
        <div className="flex items-center gap-1.5 flex-wrap">
          {PROJECT_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} className="w-5 h-5 rounded-full" style={{ backgroundColor: c, outline: color === c ? '2px solid var(--accent)' : 'none', outlineOffset: 2 }} />
          ))}
        </div>
        <div className="flex justify-between mt-1">
          {project && onDelete ? <button type="button" onClick={onDelete} className="px-2 py-1 rounded text-xs" style={{ color: 'var(--danger)' }}>Eliminar</button> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1 rounded text-xs border" style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}>Cancelar</button>
            <button type="submit" className="px-3 py-1 rounded text-xs font-semibold" style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}>{project ? 'Guardar' : 'Crear'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ─── Progress bar ───────────────────────────────────────────────
function ProgressBar({ total, done }: { total: number; done: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-1.5 w-full mt-1">
      <div className="flex-1 h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--accent)', opacity: 0.2 }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: pct === 100 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)' }} />
      </div>
      <span className="text-[9px] font-mono shrink-0" style={{ color: 'var(--sidebar-text-muted)' }}>{pct}%</span>
    </div>
  );
}

// ─── Status dots ────────────────────────────────────────────────
function StatusDots({ cards }: { cards: { columnId: string }[] }) {
  const counts: Record<string, number> = {};
  for (const c of cards) counts[c.columnId] = (counts[c.columnId] ?? 0) + 1;
  const statuses = ['backlog', 'freeze', 'in-progress', 'testing', 'complete'];
  return (
    <div className="flex items-center gap-0.5 mt-0.5">
      {statuses.map((s) => {
        const count = counts[s] ?? 0;
        if (count === 0) return null;
        return (
          <div key={s} className="flex items-center gap-0.5" title={`${s}: ${count}`}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s] }} />
            <span className="text-[8px] font-mono" style={{ color: 'var(--sidebar-text-muted)' }}>{count}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Sidebar ───────────────────────────────────────────────
interface ProjectSidebarProps {
  collapsed: boolean;
}

export default function ProjectSidebar({ collapsed }: ProjectSidebarProps) {
  const { cards, projects, loaded, load, addProject, updateProject, reorderProjects, deleteProject } = useKanbanStore();
  const { selectedProject, setSelectedProject } = useProjectSelection();
  const [projModal, setProjModal] = useState<{ project: KanbanProject | null } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => { load(); }, [load]);

  if (collapsed) return null;

  const sortedProjects = [...projects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverId(id);
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) { setDragId(null); setDragOverId(null); return; }
    const ids = sortedProjects.map((p) => p.id);
    const fromIdx = ids.indexOf(dragId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, dragId);
    reorderProjects(ids);
    setDragId(null);
    setDragOverId(null);
  };

  return (
    <>
      <aside className="w-[220px] shrink-0 border-r flex flex-col overflow-y-auto" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
          <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--sidebar-text)' }}>Proyectos</span>
          <button onClick={() => setProjModal({ project: null })} className="text-[16px] leading-none px-1 rounded hover:opacity-80" style={{ color: 'var(--accent)' }} title="Nuevo proyecto">+</button>
        </div>

        {/* All tasks */}
        <button
          onClick={() => setSelectedProject(null)}
          className="flex items-center gap-2 px-3 py-2 text-[12px] border-b transition-colors text-left"
          style={{ borderColor: 'var(--sidebar-border)', backgroundColor: !selectedProject ? 'var(--muted)' : 'transparent', color: !selectedProject ? 'var(--on-panel)' : 'var(--sidebar-text)' }}
        >
          <span>Todas las tareas</span>
          <span className="ml-auto text-[10px] font-mono opacity-60">{cards.length}</span>
        </button>

        {/* Project list */}
        {sortedProjects.map((p) => {
          const isActive = selectedProject === p.id;
          const pCards = cards.filter((c) => c.projectId === p.id);
          const doneCount = pCards.filter((c) => c.columnId === 'complete').length;
          const isDragOver = dragOverId === p.id && dragId !== null && dragId !== p.id;
          return (
            <div
              key={p.id}
              draggable
              onDragStart={(e) => handleDragStart(e, p.id)}
              onDragOver={(e) => handleDragOver(e, p.id)}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(e) => handleDrop(e, p.id)}
              className="group border-b transition-colors"
              style={{
                borderColor: 'var(--sidebar-border)',
                backgroundColor: isActive ? 'var(--muted)' : isDragOver ? 'var(--accent)' + '15' : 'transparent',
                borderTopWidth: isDragOver ? 2 : 0,
                borderTopColor: isDragOver ? 'var(--accent)' : undefined,
              }}
            >
              <button
                onClick={() => setSelectedProject(p.id)}
                className="flex items-start gap-2 px-3 py-2 text-[12px] w-full text-left transition-colors cursor-pointer"
                style={{ color: isActive ? 'var(--on-panel)' : 'var(--sidebar-text)' }}
              >
                {/* Drag handle */}
                <span className="opacity-0 group-hover:opacity-40 text-[10px] shrink-0 cursor-grab active:cursor-grabbing mt-0.5" style={{ color: 'var(--sidebar-text-muted)' }}>⠿</span>
                {/* Color dot */}
                <span className="w-2.5 h-2.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: p.color }} />
                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-[10px] shrink-0">{p.key}</span>
                    <span className="truncate flex-1">{p.name}</span>
                    <span className="text-[10px] font-mono opacity-60 shrink-0">{pCards.length}</span>
                    <span onClick={(e) => { e.stopPropagation(); setProjModal({ project: p }); }} className="opacity-0 group-hover:opacity-100 text-[10px] px-0.5 cursor-pointer shrink-0" title="Editar">✎</span>
                  </div>
                  {/* Progress bar */}
                  <ProgressBar total={pCards.length} done={doneCount} />
                  {/* Status dots */}
                  <StatusDots cards={pCards} />
                </div>
              </button>
            </div>
          );
        })}

        {projects.length === 0 && (
          <div className="px-3 py-6 text-center text-[11px]" style={{ color: 'var(--content-text-muted)' }}>
            Sin proyectos.<br />Crea uno para empezar.
          </div>
        )}

        {/* Bottom status */}
        <div className="mt-auto flex items-center gap-2 px-3 py-2 border-t" style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--panel)' }}>
          <span className="text-[11px] font-mono truncate flex-1" style={{ color: 'var(--sidebar-text-muted)' }}>
            {projects.length} proyecto{projects.length !== 1 ? 's' : ''} · {cards.length} tarea{cards.length !== 1 ? 's' : ''}
          </span>
        </div>
      </aside>

      {/* Modal */}
      {projModal && (
        <ProjectModal
          project={projModal.project}
          onSave={(n, k, c) => { if (projModal.project) updateProject(projModal.project.id, { name: n, key: k, color: c }); else addProject(n, k, c); setProjModal(null); }}
          onDelete={projModal.project ? () => { deleteProject(projModal.project!.id); setSelectedProject(null); setProjModal(null); } : undefined}
          onClose={() => setProjModal(null)}
        />
      )}
    </>
  );

  void loaded;
}
