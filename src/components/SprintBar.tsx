'use client';

import { useState, useRef, useEffect } from 'react';
import { useKanbanStore } from '@/store/kanbanStore';
import { useProjectSelection } from './ProjectSidebar';
import type { KanbanSprint } from '@/types/kanban';

// ─── Sprint Modal ───────────────────────────────────────────────
function SprintModal({ sprint, onSave, onClose }: {
  sprint: KanbanSprint | null;
  onSave: (name: string, goal: string, start: string, end: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(sprint?.name ?? '');
  const [goal, setGoal] = useState(sprint?.goal ?? '');
  const [start, setStart] = useState(sprint?.startDate ?? '');
  const [end, setEnd] = useState(sprint?.endDate ?? '');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name.trim(), goal.trim(), start, end); }}
        className="rounded-lg p-4 w-[320px] shadow-xl border flex flex-col gap-3" style={{ backgroundColor: 'var(--content-bg)', borderColor: 'var(--sidebar-border)' }}>
        <h4 className="text-sm font-bold" style={{ color: 'var(--content-text)' }}>{sprint ? 'Editar sprint' : 'Nuevo sprint'}</h4>
        <input ref={ref} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del sprint" className="rounded px-2 py-1.5 text-sm border outline-none" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
        <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Objetivo (opcional)" className="rounded px-2 py-1.5 text-sm border outline-none" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-[10px] block mb-0.5" style={{ color: 'var(--content-text-muted)' }}>Inicio</label>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded px-2 py-1 text-[11px] border outline-none w-full" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
          </div>
          <div className="flex-1">
            <label className="text-[10px] block mb-0.5" style={{ color: 'var(--content-text-muted)' }}>Fin</label>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded px-2 py-1 text-[11px] border outline-none w-full" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-1">
          <button type="button" onClick={onClose} className="px-3 py-1 rounded text-xs border" style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}>Cancelar</button>
          <button type="submit" className="px-3 py-1 rounded text-xs font-semibold" style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}>{sprint ? 'Guardar' : 'Crear'}</button>
        </div>
      </form>
    </div>
  );
}

// ─── Sprint Bar ─────────────────────────────────────────────────
export default function SprintBar() {
  const { cards, sprints, addSprint, updateSprint, deleteSprint } = useKanbanStore();
  const { selectedProject, selectedSprint, setSelectedSprint } = useProjectSelection();
  const [sprintModal, setSprintModal] = useState<{ sprint: KanbanSprint | null } | null>(null);

  if (!selectedProject) return null;

  const projSprints = sprints
    .filter((s) => s.projectId === selectedProject)
    .sort((a, b) => {
      const order = { active: 0, planned: 1, completed: 2 };
      return (order[a.status] ?? 1) - (order[b.status] ?? 1);
    });

  const backlogCount = cards.filter((c) => c.projectId === selectedProject && !c.sprintId).length;

  return (
    <>
      <div className="flex items-center gap-1 px-3 py-1.5 border-b shrink-0 overflow-x-auto" style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-bg)' }}>
        {/* All */}
        <button
          onClick={() => setSelectedSprint(null)}
          className="px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap transition-colors shrink-0"
          style={{ backgroundColor: !selectedSprint ? 'var(--accent)' : 'transparent', color: !selectedSprint ? 'var(--on-panel)' : 'var(--content-text-muted)' }}
        >
          Todo
        </button>

        {/* Sprints */}
        {projSprints.map((sp) => {
          const isActive = selectedSprint === sp.id;
          const spCards = cards.filter((c) => c.sprintId === sp.id);
          const statusColor = sp.status === 'active' ? '#3fb950' : sp.status === 'completed' ? '#8b949e' : 'var(--accent)';
          return (
            <div key={sp.id} className="flex items-center shrink-0 group">
              <button
                onClick={() => setSelectedSprint(sp.id)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap transition-colors"
                style={{ backgroundColor: isActive ? 'var(--accent)' : 'transparent', color: isActive ? 'var(--on-panel)' : 'var(--content-text-muted)' }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                {sp.name}
                <span className="text-[9px] font-mono opacity-60">{spCards.length}</span>
              </button>
              <button
                onClick={() => setSprintModal({ sprint: sp })}
                className="opacity-0 group-hover:opacity-100 text-[10px] px-0.5 transition-opacity"
                style={{ color: 'var(--content-text-muted)' }}
                title="Editar sprint"
              >✎</button>
            </div>
          );
        })}

        {/* Backlog */}
        <button
          onClick={() => setSelectedSprint('backlog')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap transition-colors shrink-0"
          style={{ backgroundColor: selectedSprint === 'backlog' ? 'var(--accent)' : 'transparent', color: selectedSprint === 'backlog' ? 'var(--on-panel)' : 'var(--content-text-muted)' }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--content-text-muted)' }} />
          Backlog
          <span className="text-[9px] font-mono opacity-60">{backlogCount}</span>
        </button>

        {/* Separator + Add */}
        <span className="w-px h-4 mx-1 shrink-0" style={{ backgroundColor: 'var(--sidebar-border)' }} />
        <button
          onClick={() => setSprintModal({ sprint: null })}
          className="text-[11px] px-2 py-1 rounded-full whitespace-nowrap hover:opacity-80 transition-opacity shrink-0"
          style={{ color: 'var(--accent)' }}
          title="Nuevo sprint"
        >+ Sprint</button>

        {/* Active sprint info */}
        {selectedSprint && selectedSprint !== 'backlog' && (() => {
          const sp = sprints.find((s) => s.id === selectedSprint);
          if (!sp) return null;
          return (
            <>
              <span className="flex-1" />
              <div className="flex items-center gap-2 text-[10px] shrink-0" style={{ color: 'var(--content-text-muted)' }}>
                {sp.startDate && <span>{sp.startDate}</span>}
                {sp.startDate && sp.endDate && <span>→</span>}
                {sp.endDate && <span>{sp.endDate}</span>}
                <select
                  value={sp.status}
                  onChange={(e) => updateSprint(sp.id, { status: e.target.value as KanbanSprint['status'] })}
                  className="rounded px-1 py-0.5 border outline-none text-[10px] bg-transparent"
                  style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }}
                >
                  <option value="planned">Planificado</option>
                  <option value="active">Activo</option>
                  <option value="completed">Completado</option>
                </select>
              </div>
            </>
          );
        })()}
      </div>

      {/* Sprint modal */}
      {sprintModal && (
        <SprintModal
          sprint={sprintModal.sprint}
          onSave={(n, g, s, e) => {
            if (sprintModal.sprint) {
              updateSprint(sprintModal.sprint.id, { name: n, goal: g || undefined, startDate: s || undefined, endDate: e || undefined });
            } else {
              addSprint(selectedProject!, n, g || undefined, s || undefined, e || undefined);
            }
            setSprintModal(null);
          }}
          onClose={() => setSprintModal(null)}
        />
      )}
    </>
  );

  void deleteSprint;
}
