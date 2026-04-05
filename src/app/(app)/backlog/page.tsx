'use client';

import { useEffect, useState, useRef } from 'react';
import { useKanbanStore } from '@/store/kanbanStore';
import { useNotesStore } from '@/store/notesStore';
import { useProjectSelection } from '@/components/ProjectSidebar';
import { COMPLEXITY_COLORS, COMPLEXITY_OPTIONS } from '@/types/complexity';
import type { Complexity } from '@/types/complexity';
import type { KanbanCard, KanbanSprint } from '@/types/kanban';

const STATUS_ICONS: Record<string, string> = { 'backlog': '○', 'freeze': '⏸', 'in-progress': '◐', 'testing': '◑', 'complete': '●' };

// ─── Sprint Modal ───────────────────────────────────────────────
function SprintModal({ sprint, onSave, onDelete, onClose }: {
  sprint: KanbanSprint | null;
  onSave: (name: string, goal: string, start: string, end: string) => void;
  onDelete?: () => void;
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
        <div className="flex justify-between mt-1">
          {sprint && onDelete ? <button type="button" onClick={onDelete} className="px-2 py-1 rounded text-xs" style={{ color: 'var(--danger)' }}>Eliminar</button> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1 rounded text-xs border" style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}>Cancelar</button>
            <button type="submit" className="px-3 py-1 rounded text-xs font-semibold" style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}>{sprint ? 'Guardar' : 'Crear'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ─── Task row ───────────────────────────────────────────────────
function TaskRow({ card, columns, onEdit, onDelete, onDragStart }: {
  card: KanbanCard;
  columns: { id: string; title: string }[];
  onEdit: (card: KanbanCard) => void;
  onDelete: (id: string) => void;
  onDragStart: (e: React.DragEvent, id: string) => void;
}) {
  const col = columns.find((c) => c.id === card.columnId);
  const cc = card.complexity ? COMPLEXITY_COLORS[card.complexity] : undefined;
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, card.id)}
      className="flex items-center gap-3 px-4 py-2.5 text-sm group cursor-grab active:cursor-grabbing transition-colors hover:brightness-105"
    >
      <span className="text-sm shrink-0" style={{ color: 'var(--content-text-muted)' }}>{STATUS_ICONS[card.columnId] ?? '○'}</span>
      {card.taskKey && <span className="font-mono text-xs shrink-0" style={{ color: 'var(--content-text-muted)' }}>{card.taskKey}</span>}
      <span className="flex-1 truncate font-medium" style={{ color: 'var(--content-text)' }}>{card.title}</span>
      {/* Right side — always pushed to the end */}
      <div className="flex items-center gap-2 ml-auto shrink-0">
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
          <button onClick={() => onEdit(card)} className="p-1 rounded hover:bg-accent/20" style={{ color: 'var(--content-text-muted)' }} title="Editar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button onClick={() => onDelete(card.id)} className="p-1 rounded hover:bg-danger/20" style={{ color: 'var(--danger)' }} title="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
          </button>
        </div>
        {cc ? <span className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold text-white" style={{ backgroundColor: cc }}>{card.complexity}</span> : null}
        <span className="text-xs hidden sm:inline" style={{ color: 'var(--content-text-muted)' }}>{col?.title}</span>
      </div>
    </div>
  );
}

// ─── Sprint Section ─────────────────────────────────────────────
function SprintSection({ sprint, cards, columns, onEdit, onDelete, onAddTask, onEditCard, onDeleteCard, onDragStart, onDragOver, onDrop, dragOver }: {
  sprint: KanbanSprint;
  cards: KanbanCard[];
  columns: { id: string; title: string }[];
  onEdit: () => void;
  onDelete: () => void;
  onAddTask: () => void;
  onEditCard: (card: KanbanCard) => void;
  onDeleteCard: (id: string) => void;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  dragOver: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const statusColor = sprint.status === 'active' ? '#3fb950' : sprint.status === 'completed' ? '#8b949e' : 'var(--accent)';
  const statusLabel = sprint.status === 'active' ? 'Activo' : sprint.status === 'completed' ? 'Completado' : 'Planificado';
  const totalPoints = cards.reduce((sum, c) => {
    const pts: Record<string, number> = { XS: 1, S: 2, M: 3, L: 5, XL: 8 };
    return sum + (pts[c.complexity ?? ''] ?? 0);
  }, 0);

  return (
    <div
      className="rounded-lg border mb-3 overflow-hidden transition-colors"
      style={{ borderColor: dragOver ? 'var(--accent)' : 'var(--sidebar-border)' }}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="flex items-center gap-2.5 px-4 py-3 cursor-pointer group border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)' }} onClick={() => setCollapsed(!collapsed)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`transition-transform shrink-0 ${collapsed ? '' : 'rotate-90'}`} style={{ color: 'var(--content-text-muted)' }}><path d="M9 18l6-6-6-6" /></svg>
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: statusColor }} />
        <span className="text-sm font-semibold" style={{ color: 'var(--content-text)' }}>{sprint.name}</span>
        <span className="text-xs px-2 py-0.5 rounded" style={{ backgroundColor: statusColor + '20', color: statusColor }}>{statusLabel}</span>
        <span className="text-xs font-mono" style={{ color: 'var(--content-text-muted)' }}>{cards.length} tarea{cards.length !== 1 ? 's' : ''}</span>
        {totalPoints > 0 && <span className="text-xs font-mono" style={{ color: 'var(--content-text-muted)' }}>· {totalPoints} pts</span>}
        {sprint.startDate && <span className="text-xs hidden md:inline" style={{ color: 'var(--content-text-muted)' }}>{sprint.startDate}{sprint.endDate ? ` → ${sprint.endDate}` : ''}</span>}
        <span className="flex-1" />
        <button onClick={(e) => { e.stopPropagation(); onEdit(); }} className="text-[10px] px-1 opacity-60 hover:opacity-100" style={{ color: 'var(--content-text-muted)' }} title="Editar sprint">✎</button>
        <button onClick={(e) => { e.stopPropagation(); if (confirm('Eliminar sprint?')) onDelete(); }} className="opacity-0 group-hover:opacity-60 hover:!opacity-100 px-0.5" style={{ color: 'var(--danger)' }} title="Eliminar sprint">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
        </button>
      </div>
      {!collapsed && (
        <div>
          {cards.map((card) => (
            <TaskRow key={card.id} card={card} columns={columns} onEdit={onEditCard} onDelete={onDeleteCard} onDragStart={onDragStart} />
          ))}
          {cards.length === 0 && (
            <div className="px-3 py-4 text-center text-[11px]" style={{ color: 'var(--content-text-muted)' }}>Sin tareas en este sprint</div>
          )}
          <button onClick={onAddTask} className="flex items-center gap-1 px-4 py-2.5 text-sm w-full text-left hover:opacity-80 border-t" style={{ color: 'var(--accent)', borderColor: 'var(--sidebar-border)' }}>
            + Crear tarea
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Task Modal (create + edit) ─────────────────────────────────
function TaskModal({ card, columns, sprints, defaultSprintId, onSave, onClose }: {
  card: KanbanCard | null; // null = create mode
  columns: { id: string; title: string }[];
  sprints: KanbanSprint[];
  defaultSprintId?: string;
  onSave: (data: Partial<Pick<KanbanCard, 'title' | 'description' | 'color' | 'complexity' | 'sprintId' | 'columnId' | 'linkedNoteIds'>>) => void;
  onClose: () => void;
}) {
  const isEdit = card !== null;
  const notes = useNotesStore((s) => s.notes);
  const [title, setTitle] = useState(card?.title ?? '');
  const [desc, setDesc] = useState(card?.description ?? '');
  const [color, setColor] = useState(card?.color ?? '');
  const [complexity, setComplexity] = useState<Complexity | null>(card?.complexity ?? null);
  const [columnId, setColumnId] = useState(card?.columnId ?? 'backlog');
  const [sprintId, setSprintId] = useState(card?.sprintId ?? defaultSprintId ?? '');
  const [linkedNoteIds, setLinkedNoteIds] = useState<string[]>(card?.linkedNoteIds ?? []);
  const [noteSearch, setNoteSearch] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteHighlight, setNoteHighlight] = useState(-1);
  const notesDropdownRef = useRef<HTMLDivElement>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  // Focus search input when dropdown opens
  useEffect(() => {
    if (notesOpen) setTimeout(() => noteInputRef.current?.focus(), 0);
  }, [notesOpen]);
  // Close on click outside
  useEffect(() => {
    if (!notesOpen) return;
    const handler = (e: MouseEvent) => {
      if (notesDropdownRef.current && !notesDropdownRef.current.contains(e.target as Node)) {
        setNotesOpen(false); setNoteHighlight(-1);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [notesOpen]);
  // Keyboard navigation for notes dropdown
  useEffect(() => {
    if (!notesOpen) return;
    const handler = (e: KeyboardEvent) => {
      const q = noteInputRef.current?.value ?? '';
      const filtered = notes.filter((n) => !q || n.nombre.toLowerCase().includes(q.toLowerCase()));
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        setNotesOpen(false); setNoteHighlight(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        setNoteHighlight((h) => h < filtered.length - 1 ? h + 1 : 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        setNoteHighlight((h) => h > 0 ? h - 1 : filtered.length - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault(); e.stopPropagation();
        setNotesOpen(false); setNoteHighlight(-1);
      } else if (e.key === ' ' && noteHighlight >= 0 && noteHighlight < filtered.length) {
        e.preventDefault(); e.stopPropagation();
        const n = filtered[noteHighlight];
        setLinkedNoteIds((prev) => prev.includes(n.id) ? prev.filter((id) => id !== n.id) : [...prev, n.id]);
      }
    };
    document.addEventListener('keydown', handler, true);
    return () => document.removeEventListener('keydown', handler, true);
  }, [notesOpen, noteHighlight, notes]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (title.trim()) onSave({ title: title.trim(), description: desc.trim() || undefined, color: color || undefined, complexity, columnId, sprintId: sprintId || undefined, linkedNoteIds: linkedNoteIds.length > 0 ? linkedNoteIds : undefined }); }}
        className="rounded-xl w-[420px] shadow-2xl border flex flex-col" style={{ backgroundColor: 'var(--content-bg)', borderColor: 'var(--sidebar-border)', overflow: 'visible' }}>
        {/* Header */}
        <div className="px-5 pt-5 pb-3 border-b rounded-t-xl" style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--content-bg)' }}>
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold" style={{ color: 'var(--content-text)' }}>{isEdit ? 'Editar tarea' : 'Nueva tarea'}</h4>
            {card?.taskKey && <span className="font-mono text-xs px-1.5 py-0.5 rounded" style={{ color: 'var(--content-text-muted)', backgroundColor: 'var(--sidebar-bg)' }}>{card.taskKey}</span>}
            <span className="flex-1" />
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:opacity-70" style={{ color: 'var(--content-text-muted)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-4 flex flex-col gap-4">
          <div>
            <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>Titulo</label>
            <input ref={ref} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titulo" className="rounded-lg px-3 py-2.5 text-sm border outline-none focus:ring-2 focus:ring-accent/40 w-full" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>Descripcion</label>
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Detalles adicionales..." rows={3} className="rounded-lg px-3 py-2.5 text-sm border outline-none focus:ring-2 focus:ring-accent/40 resize-none w-full" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
          </div>

          {/* Status + Sprint row */}
          <div className="flex gap-4">
            <div className="flex-1">
              <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>Estado</label>
              <select value={columnId} onChange={(e) => setColumnId(e.target.value)} className="rounded-lg px-3 py-2 text-xs border outline-none w-full" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }}>
                {columns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            {sprints.length > 0 && (
              <div className="flex-1">
                <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>Sprint</label>
                <select value={sprintId} onChange={(e) => setSprintId(e.target.value)} className="rounded-lg px-3 py-2 text-xs border outline-none w-full" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }}>
                  <option value="">Sin sprint</option>
                  {sprints.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
          </div>

          {/* Color + Complexity row */}
          <div className="flex items-start gap-6">
            <div>
              <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>Color</label>
              <div className="flex items-center gap-2">
                <input type="color" value={color || '#525FB8'} onChange={(e) => setColor(e.target.value)} className="w-8 h-8 rounded-lg cursor-pointer border p-0.5" style={{ borderColor: 'var(--sidebar-border)' }} />
                {color && <button type="button" onClick={() => setColor('')} className="text-xs underline" style={{ color: 'var(--content-text-muted)' }}>Quitar</button>}
              </div>
            </div>
            <div className="flex-1">
              <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>Complejidad</label>
              <div className="flex items-center gap-1.5">
                {COMPLEXITY_OPTIONS.map((opt) => (
                  <button key={opt} type="button" onClick={() => setComplexity(complexity === opt ? null : opt)}
                    className="text-xs font-bold px-2.5 py-1.5 rounded-lg transition-all"
                    style={{ backgroundColor: complexity === opt ? COMPLEXITY_COLORS[opt] : 'transparent', color: complexity === opt ? '#fff' : COMPLEXITY_COLORS[opt], border: `1.5px solid ${COMPLEXITY_COLORS[opt]}` }}>
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Linked Notes */}
          <div>
            <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--content-text-muted)' }}>
              Notas adjuntas
              {linkedNoteIds.length > 0 && <span className="ml-1 font-mono" style={{ color: 'var(--accent)' }}>({linkedNoteIds.length})</span>}
            </label>
            {/* Input / selector */}
            <div className="relative" ref={notesDropdownRef}>
              {notesOpen ? (
                <input
                  ref={noteInputRef}
                  value={noteSearch}
                  onChange={(e) => { setNoteSearch(e.target.value); setNoteHighlight(-1); }}
                  placeholder="Buscar notas..."
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border w-full text-xs outline-none focus:ring-2 focus:ring-accent/40"
                  style={{ borderColor: 'var(--accent)', backgroundColor: 'var(--sidebar-bg)', color: 'var(--content-text)' }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => { setNotesOpen(true); setNoteSearch(''); }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border w-full text-left transition-colors"
                  style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-bg)', color: 'var(--content-text)' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--accent)' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  <span className="text-xs flex-1 truncate">
                    {linkedNoteIds.length > 0
                      ? linkedNoteIds.map((nid) => notes.find((n) => n.id === nid)?.nombre ?? '?').join(', ')
                      : 'Seleccionar notas...'}
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0" style={{ color: 'var(--content-text-muted)' }}><path d="M6 9l6 6 6-6" /></svg>
                </button>
              )}
              {/* Dropdown — opens upward above the input */}
            {notesOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 rounded-lg border shadow-xl z-20 overflow-hidden" style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--content-bg)' }}>
                  {/* Items */}
                  <div className="max-h-[120px] overflow-y-auto px-1 pb-1">
                    {notes
                      .filter((n) => !noteSearch || n.nombre.toLowerCase().includes(noteSearch.toLowerCase()))
                      .map((n, idx) => {
                        const isLinked = linkedNoteIds.includes(n.id);
                        const isHighlighted = idx === noteHighlight;
                        return (
                          <button key={`n-${n.id}`} type="button"
                            ref={(el) => { if (isHighlighted && el) el.scrollIntoView({ block: 'nearest' }); }}
                            onClick={() => setLinkedNoteIds((prev) => isLinked ? prev.filter((id) => id !== n.id) : [...prev, n.id])}
                            onMouseEnter={() => setNoteHighlight(idx)}
                            className="flex items-center gap-2 px-2.5 py-1.5 text-xs w-full text-left transition-colors rounded-md"
                            style={{ backgroundColor: isHighlighted ? 'var(--muted)' : isLinked ? 'var(--accent)' + '15' : 'transparent', color: isHighlighted ? 'var(--on-panel)' : 'var(--content-text)' }}>
                            <span className="w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 text-[9px]" style={{ borderColor: isHighlighted ? 'var(--on-panel)' : isLinked ? 'var(--accent)' : 'var(--sidebar-border)', backgroundColor: isLinked ? (isHighlighted ? 'var(--on-panel)' : 'var(--accent)') : 'transparent', color: isLinked ? (isHighlighted ? 'var(--muted)' : 'var(--on-panel)') : 'transparent' }}>{isLinked ? '✓' : ''}</span>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0" style={{ color: isHighlighted ? 'var(--on-panel)' : isLinked ? 'var(--accent)' : 'var(--content-text-muted)' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            <span className="truncate flex-1">{n.nombre}</span>
                          </button>
                        );
                      })}
                    {notes.length === 0 && (
                      <div className="px-3 py-3 text-center text-xs" style={{ color: 'var(--content-text-muted)' }}>Sin notas disponibles</div>
                    )}
                  </div>
                </div>
            )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t flex justify-end gap-2 rounded-b-xl" style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-bg)' }}>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium border hover:opacity-80" style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}>Cancelar</button>
          <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90" style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}>{isEdit ? 'Guardar' : 'Crear tarea'}</button>
        </div>
      </form>
    </div>
  );
}

// ─── Main ───────────────────────────────────────────────────────
export default function BacklogPage() {
  const { cards, columns, projects, sprints, loaded, load, addCard, updateCard, deleteCard, addSprint, updateSprint, deleteSprint } = useKanbanStore();
  const { selectedProject } = useProjectSelection();
  const [search, setSearch] = useState('');
  const [sprintModal, setSprintModal] = useState<{ sprint: KanbanSprint | null } | null>(null);
  const [newTaskTarget, setNewTaskTarget] = useState<string | null>(null);
  const [editingCard, setEditingCard] = useState<KanbanCard | null>(null);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  useEffect(() => { load(); }, [load]);

  const proj = projects.find((p) => p.id === selectedProject);
  const projSprints = sprints
    .filter((s) => s.projectId === selectedProject)
    .sort((a, b) => {
      const order = { active: 0, planned: 1, completed: 2 };
      return (order[a.status] ?? 1) - (order[b.status] ?? 1);
    });

  let allCards = selectedProject ? cards.filter((c) => c.projectId === selectedProject) : cards;
  if (search) {
    const q = search.toLowerCase();
    allCards = allCards.filter((c) => c.title.toLowerCase().includes(q) || c.description?.toLowerCase().includes(q) || c.taskKey?.toLowerCase().includes(q));
  }

  const backlogCards = allCards.filter((c) => !c.sprintId).sort((a, b) => a.order - b.order);

  const handleAddTask = (sprintId: string | null) => {
    setNewTaskTarget(sprintId ?? 'backlog');
  };

  const handleDragStart = (_e: React.DragEvent, id: string) => { setDragCardId(id); };

  const handleDragOver = (e: React.DragEvent, target: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverTarget(target);
  };

  const handleDrop = (e: React.DragEvent, targetSprintId: string | undefined) => {
    e.preventDefault();
    if (!dragCardId) return;
    updateCard(dragCardId, { sprintId: targetSprintId });
    setDragCardId(null);
    setDragOverTarget(null);
  };

  if (!loaded) return <div className="flex items-center justify-center h-full"><span className="text-sm animate-pulse" style={{ color: 'var(--content-text-muted)' }}>Cargando...</span></div>;

  return (
    <div className="flex-1 flex flex-col overflow-hidden h-full" style={{ backgroundColor: 'var(--content-bg)' }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2 border-b shrink-0" style={{ borderColor: 'var(--sidebar-border)' }}>
        <h2 className="text-sm font-bold" style={{ color: 'var(--content-text)' }}>
          {proj ? `${proj.key} — ${proj.name}` : 'Todas las tareas'}
        </h2>
        <span className="text-[11px] px-1.5 py-0.5 rounded font-mono" style={{ backgroundColor: 'var(--sidebar-bg)', color: 'var(--content-text-muted)' }}>{allCards.length}</span>
        <span className="flex-1" />
        {selectedProject && (
          <button onClick={() => setSprintModal({ sprint: null })} className="px-2.5 py-1 rounded text-[11px] font-semibold border" style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }}>+ Sprint</button>
        )}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className="rounded px-2 py-1 text-[11px] border outline-none w-[160px]" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }} />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto px-4 py-3">
        {!selectedProject ? (
          <>
            {/* ── Stats overview ── */}
            <div className="grid grid-cols-5 gap-2 mb-4">
              {columns.map((col) => {
                const count = allCards.filter((c) => c.columnId === col.id).length;
                return (
                  <div key={col.id} className="rounded-lg border px-3 py-2 text-center" style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-bg)' }}>
                    <div className="text-lg font-bold font-mono" style={{ color: 'var(--content-text)' }}>{count}</div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--content-text-muted)' }}>{col.title}</div>
                  </div>
                );
              })}
            </div>

            {/* Per-project breakdown */}
            {projects.map((p) => {
              const pCards = allCards.filter((c) => c.projectId === p.id);
              if (pCards.length === 0) return null;
              const done = pCards.filter((c) => c.columnId === 'complete').length;
              const pct = pCards.length > 0 ? Math.round((done / pCards.length) * 100) : 0;
              return (
                <div key={p.id} className="rounded-lg border mb-3 overflow-hidden" style={{ borderColor: 'var(--sidebar-border)' }}>
                  <div className="flex items-center gap-2.5 px-4 py-3 border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)' }}>
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="font-mono text-xs shrink-0" style={{ color: 'var(--content-text-muted)' }}>{p.key}</span>
                    <span className="text-sm font-semibold" style={{ color: 'var(--content-text)' }}>{p.name}</span>
                    <span className="text-xs font-mono" style={{ color: 'var(--content-text-muted)' }}>{pCards.length} tarea{pCards.length !== 1 ? 's' : ''}</span>
                    <span className="text-xs font-mono" style={{ color: 'var(--content-text-muted)' }}>· {pct}%</span>
                    <div className="flex-1 h-1 rounded-full ml-2" style={{ backgroundColor: 'var(--sidebar-border)' }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: pct === 100 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)' }} />
                    </div>
                  </div>
                  <div>
                    {pCards.sort((a, b) => a.order - b.order).map((card) => (
                      <TaskRow key={card.id} card={card} columns={columns} onEdit={setEditingCard} onDelete={deleteCard} onDragStart={handleDragStart} />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Unassigned tasks (no project) */}
            {(() => {
              const noProj = allCards.filter((c) => !c.projectId);
              if (noProj.length === 0) return null;
              return (
                <div className="rounded-lg border mb-3 overflow-hidden" style={{ borderColor: 'var(--sidebar-border)' }}>
                  <div className="flex items-center gap-2.5 px-4 py-3 border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)' }}>
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--content-text-muted)' }} />
                    <span className="text-sm font-semibold" style={{ color: 'var(--content-text)' }}>Sin proyecto</span>
                    <span className="text-xs font-mono" style={{ color: 'var(--content-text-muted)' }}>{noProj.length}</span>
                  </div>
                  <div>
                    {noProj.sort((a, b) => a.order - b.order).map((card) => (
                      <TaskRow key={card.id} card={card} columns={columns} onEdit={setEditingCard} onDelete={deleteCard} onDragStart={handleDragStart} />
                    ))}
                  </div>
                </div>
              );
            })()}

            {allCards.length === 0 && (
              <div className="text-center py-8 text-sm" style={{ color: 'var(--content-text-muted)' }}>Sin tareas. Selecciona un proyecto para comenzar.</div>
            )}
          </>
        ) : (
          <>
            {/* ── Sprint sections (project selected) ── */}
            {projSprints.map((sp) => {
              const spCards = allCards.filter((c) => c.sprintId === sp.id).sort((a, b) => a.order - b.order);
              return (
                <SprintSection
                  key={sp.id}
                  sprint={sp}
                  cards={spCards}
                  columns={columns}
                  dragOver={dragOverTarget === sp.id && dragCardId !== null}
                  onEdit={() => setSprintModal({ sprint: sp })}
                  onDelete={() => deleteSprint(sp.id)}
                  onAddTask={() => handleAddTask(sp.id)}
                  onEditCard={setEditingCard}
                  onDeleteCard={deleteCard}
                  onDragStart={handleDragStart}
                  onDragOver={(e) => handleDragOver(e, sp.id)}
                  onDrop={(e) => handleDrop(e, sp.id)}
                />
              );
            })}

            {/* Backlog section */}
            <div
              className="rounded-lg border mb-3 overflow-hidden transition-colors"
              style={{ borderColor: dragOverTarget === 'backlog' && dragCardId ? 'var(--accent)' : 'var(--sidebar-border)' }}
              onDragOver={(e) => handleDragOver(e, 'backlog')}
              onDrop={(e) => handleDrop(e, undefined)}
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b" style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)' }}>
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--content-text-muted)' }} />
                <span className="text-sm font-semibold" style={{ color: 'var(--content-text)' }}>Backlog</span>
                <span className="text-xs font-mono" style={{ color: 'var(--content-text-muted)' }}>{backlogCards.length} tarea{backlogCards.length !== 1 ? 's' : ''}</span>
              </div>
              <div>
                {backlogCards.map((card) => (
                  <TaskRow key={card.id} card={card} columns={columns} onEdit={setEditingCard} onDelete={deleteCard} onDragStart={handleDragStart} />
                ))}
                {backlogCards.length === 0 && (
                  <div className="px-3 py-4 text-center text-[11px]" style={{ color: 'var(--content-text-muted)' }}>Sin tareas sin asignar</div>
                )}
                <button onClick={() => handleAddTask(null)} className="flex items-center gap-1 px-4 py-2.5 text-sm w-full text-left hover:opacity-80 border-t" style={{ color: 'var(--accent)', borderColor: 'var(--sidebar-border)' }}>
                  + Crear tarea
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* New task modal */}
      {newTaskTarget && (
        <TaskModal
          card={null}
          columns={columns}
          sprints={projSprints}
          defaultSprintId={newTaskTarget !== 'backlog' ? newTaskTarget : undefined}
          onSave={(data) => {
            if (!data.title?.trim()) { setNewTaskTarget(null); return; }
            addCard(data.columnId ?? 'backlog', data.title.trim(), data.description, data.color, data.complexity, selectedProject ?? undefined, data.sprintId);
            setNewTaskTarget(null);
          }}
          onClose={() => setNewTaskTarget(null)}
        />
      )}

      {/* Edit task modal */}
      {editingCard && (
        <TaskModal
          card={editingCard}
          columns={columns}
          sprints={projSprints}
          onSave={(updates: Partial<Pick<KanbanCard, 'title' | 'description' | 'color' | 'complexity' | 'sprintId' | 'columnId' | 'linkedNoteIds'>>) => { updateCard(editingCard.id, updates); setEditingCard(null); }}
          onClose={() => setEditingCard(null)}
        />
      )}

      {/* Sprint modal */}
      {sprintModal && selectedProject && (
        <SprintModal
          sprint={sprintModal.sprint}
          onSave={(n, g, s, e) => {
            if (sprintModal.sprint) updateSprint(sprintModal.sprint.id, { name: n, goal: g || undefined, startDate: s || undefined, endDate: e || undefined });
            else addSprint(selectedProject, n, g || undefined, s || undefined, e || undefined);
            setSprintModal(null);
          }}
          onDelete={sprintModal.sprint ? () => { deleteSprint(sprintModal.sprint!.id); setSprintModal(null); } : undefined}
          onClose={() => setSprintModal(null)}
        />
      )}
    </div>
  );
}
