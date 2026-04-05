'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useKanbanStore } from '@/store/kanbanStore';
import { useProjectSelection } from '@/components/ProjectSidebar';
import type { KanbanCard } from '@/types/kanban';
import { COMPLEXITY_OPTIONS, COMPLEXITY_COLORS } from '@/types/complexity';
import type { Complexity } from '@/types/complexity';

// ─── Card component ───────────────────────────────────────────────
function Card({
  card,
  onEdit,
  onDelete,
  onView,
  onDragStart,
}: {
  card: KanbanCard;
  onEdit: (card: KanbanCard) => void;
  onDelete: (id: string) => void;
  onView: (card: KanbanCard) => void;
  onDragStart: (e: React.DragEvent, card: KanbanCard) => void;
}) {
  const titleTruncated = card.title.length > 60;
  const descTruncated = (card.description?.length ?? 0) > 100;
  const needsExpand = titleTruncated || descTruncated;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, card)}
      className="group rounded-md p-2.5 text-sm cursor-grab active:cursor-grabbing transition-shadow hover:shadow-md border overflow-hidden"
      style={{
        backgroundColor: 'var(--content-bg)',
        borderColor: card.color || 'var(--sidebar-border)',
        borderLeftWidth: card.color ? 3 : 1,
      }}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="font-medium leading-tight flex-1 break-words overflow-hidden line-clamp-2" style={{ color: 'var(--content-text)' }}>
          {card.taskKey && <span className="font-mono text-[9px] mr-1" style={{ color: 'var(--content-text-muted)' }}>{card.taskKey}</span>}
          {card.title}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => onEdit(card)}
              className="p-0.5 rounded hover:bg-accent/20 text-[10px]"
              style={{ color: 'var(--content-text-muted)' }}
              title="Editar"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button
              onClick={() => onDelete(card.id)}
              className="p-0.5 rounded hover:bg-danger/20"
              style={{ color: 'var(--danger)' }}
              title="Eliminar"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
            </button>
          </div>
          {card.complexity && (
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center text-[8px] font-bold text-white"
              style={{ backgroundColor: COMPLEXITY_COLORS[card.complexity] }}
            >
              {card.complexity}
            </span>
          )}
        </div>
      </div>
      {card.description && (
        <p className="mt-1 text-[11px] leading-snug break-words overflow-hidden line-clamp-3" style={{ color: 'var(--content-text-muted)' }}>
          {card.description}
        </p>
      )}
      {needsExpand && (
        <button
          onClick={(e) => { e.stopPropagation(); onView(card); }}
          className="mt-1.5 text-[10px] font-medium hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          Ver más
        </button>
      )}
    </div>
  );
}

// ─── Column component ─────────────────────────────────────────────
function Column({
  columnId,
  title,
  cards,
  onEditCard,
  onDeleteCard,
  onViewCard,
  onDragStart,
  onDrop,
}: {
  columnId: string;
  title: string;
  cards: KanbanCard[];
  onEditCard: (card: KanbanCard) => void;
  onDeleteCard: (id: string) => void;
  onViewCard: (card: KanbanCard) => void;
  onDragStart: (e: React.DragEvent, card: KanbanCard) => void;
  onDrop: (e: React.DragEvent, columnId: string, order: number) => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const dropIndicatorRef = useRef<number>(-1);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOver(true);
  };

  return (
    <div
      className="flex flex-col rounded-lg min-w-[180px] flex-1 border transition-colors"
      style={{
        backgroundColor: dragOver ? 'var(--sidebar-bg)' : 'var(--content-bg)',
        borderColor: dragOver ? 'var(--accent)' : 'var(--sidebar-border)',
      }}
      onDragOver={handleDragOver}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        onDrop(e, columnId, dropIndicatorRef.current >= 0 ? dropIndicatorRef.current : cards.length);
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--content-text)' }}>
            {title}
          </h3>
          <span
            className="text-[10px] font-mono rounded-full px-1.5 py-0.5"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}
          >
            {cards.length}
          </span>
        </div>
      </div>

      {/* Cards */}
      <div className="flex flex-col gap-1.5 p-2 flex-1 overflow-y-auto min-h-[60px]">
        {cards.map((card) => (
          <Card
            key={card.id}
            card={card}
            onEdit={onEditCard}
            onDelete={onDeleteCard}
            onView={onViewCard}
            onDragStart={onDragStart}
          />
        ))}
        {cards.length === 0 && (
          <div className="flex items-center justify-center h-12 text-[10px] rounded border border-dashed" style={{ color: 'var(--content-text-muted)', borderColor: 'var(--sidebar-border)' }}>
            Arrastra aqui
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Detail view modal ────────────────────────────────────────────
function CardDetail({
  card,
  columnTitle,
  onEdit,
  onClose,
}: {
  card: KanbanCard;
  columnTitle: string;
  onEdit: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-lg w-[420px] max-h-[80vh] overflow-y-auto shadow-xl border flex flex-col"
        style={{ backgroundColor: 'var(--content-bg)', borderColor: 'var(--sidebar-border)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 p-4 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold break-words" style={{ color: 'var(--content-text)' }}>
              {card.taskKey && <span className="font-mono text-[11px] mr-1.5" style={{ color: 'var(--content-text-muted)' }}>{card.taskKey}</span>}
              {card.title}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}>
                {columnTitle}
              </span>
              {card.complexity && (
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: COMPLEXITY_COLORS[card.complexity] }}
                >
                  {card.complexity}
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-accent/20 shrink-0" style={{ color: 'var(--content-text-muted)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>

        {/* Body */}
        <div className="p-4">
          {card.description ? (
            <p className="text-xs leading-relaxed break-words whitespace-pre-wrap" style={{ color: 'var(--content-text)' }}>
              {card.description}
            </p>
          ) : (
            <p className="text-xs italic" style={{ color: 'var(--content-text-muted)' }}>Sin descripcion</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-3 border-t" style={{ borderColor: 'var(--sidebar-border)' }}>
          <span className="text-[10px]" style={{ color: 'var(--content-text-muted)' }}>
            {new Date(card.createdAt).toLocaleDateString()}
          </span>
          <button
            onClick={onEdit}
            className="px-3 py-1 rounded text-xs font-semibold transition-colors"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}
          >
            Editar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Edit modal ───────────────────────────────────────────────────
function CardModal({
  card,
  columnId,
  allCards,
  onSave,
  onClose,
}: {
  card: KanbanCard | null;
  columnId: string;
  allCards: KanbanCard[];
  onSave: (title: string, description: string, color: string, complexity: Complexity | null, dependsOn: string[]) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(card?.title ?? '');
  const [desc, setDesc] = useState(card?.description ?? '');
  const [color, setColor] = useState(card?.color ?? '');
  const [complexity, setComplexity] = useState<Complexity | null>(card?.complexity ?? null);
  const [dependsOn, setDependsOn] = useState<string[]>(card?.dependsOn ?? []);
  const inputRef = useRef<HTMLInputElement>(null);
  const otherCards = allCards.filter((c) => c.id !== card?.id);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave(title.trim(), desc.trim(), color, complexity, dependsOn);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="rounded-lg p-4 w-[320px] shadow-xl border flex flex-col gap-3"
        style={{ backgroundColor: 'var(--content-bg)', borderColor: 'var(--sidebar-border)' }}
      >
        <h4 className="text-sm font-bold" style={{ color: 'var(--content-text)' }}>
          {card ? 'Editar tarjeta' : 'Nueva tarjeta'}
        </h4>
        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titulo"
          className="rounded px-2 py-1.5 text-sm border outline-none focus:ring-1 focus:ring-accent"
          style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }}
        />
        <textarea
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Descripcion (opcional)"
          rows={3}
          className="rounded px-2 py-1.5 text-sm border outline-none focus:ring-1 focus:ring-accent resize-none"
          style={{ backgroundColor: 'var(--sidebar-bg)', borderColor: 'var(--sidebar-border)', color: 'var(--content-text)' }}
        />
        <div className="flex items-center gap-2">
          <label className="text-[11px]" style={{ color: 'var(--content-text-muted)' }}>Color:</label>
          <input
            type="color"
            value={color || '#525FB8'}
            onChange={(e) => setColor(e.target.value)}
            className="w-6 h-6 rounded cursor-pointer border-0 p-0"
          />
          {color && (
            <button type="button" onClick={() => setColor('')} className="text-[10px] underline" style={{ color: 'var(--content-text-muted)' }}>
              Quitar
            </button>
          )}
        </div>
        {/* Complexity */}
        <div className="flex items-center gap-1.5">
          <label className="text-[11px]" style={{ color: 'var(--content-text-muted)' }}>Complejidad:</label>
          {COMPLEXITY_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setComplexity(complexity === opt ? null : opt)}
              className="text-[10px] font-bold px-1.5 py-0.5 rounded-full transition-all"
              style={{
                backgroundColor: complexity === opt ? COMPLEXITY_COLORS[opt] : 'transparent',
                color: complexity === opt ? '#fff' : COMPLEXITY_COLORS[opt],
                border: `1.5px solid ${COMPLEXITY_COLORS[opt]}`,
              }}
            >
              {opt}
            </button>
          ))}
        </div>
        {/* Dependencies */}
        {otherCards.length > 0 && (
          <div>
            <label className="text-[11px] block mb-1" style={{ color: 'var(--content-text-muted)' }}>Depende de:</label>
            <div className="flex flex-wrap gap-1 max-h-[80px] overflow-y-auto">
              {otherCards.map((oc) => {
                const selected = dependsOn.includes(oc.id);
                return (
                  <button
                    key={oc.id}
                    type="button"
                    onClick={() => setDependsOn((prev) =>
                      selected ? prev.filter((d) => d !== oc.id) : [...prev, oc.id]
                    )}
                    className="text-[10px] px-1.5 py-0.5 rounded border transition-all truncate max-w-[140px]"
                    style={{
                      backgroundColor: selected ? 'var(--accent)' : 'transparent',
                      color: selected ? 'var(--on-panel)' : 'var(--content-text-muted)',
                      borderColor: selected ? 'var(--accent)' : 'var(--sidebar-border)',
                    }}
                    title={oc.title}
                  >
                    {oc.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2 mt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded text-xs border transition-colors hover:opacity-80"
            style={{ borderColor: 'var(--sidebar-border)', color: 'var(--content-text-muted)' }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-3 py-1 rounded text-xs font-semibold transition-colors"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-panel)' }}
          >
            {card ? 'Guardar' : 'Crear'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Board page ───────────────────────────────────────────────────
export default function BoardPage() {
  const { columns, cards, loaded, load, updateCard, moveCard, deleteCard } = useKanbanStore();
  const { selectedProject } = useProjectSelection();
  const [modal, setModal] = useState<{ card: KanbanCard | null; columnId: string } | null>(null);
  const [viewCard, setViewCard] = useState<KanbanCard | null>(null);
  const dragCardRef = useRef<string | null>(null);

  useEffect(() => {
    load();
  }, [load]);

  const getColumnCards = useCallback(
    (columnId: string) => {
      let filtered = cards.filter((c) => c.columnId === columnId);
      if (selectedProject) {
        filtered = filtered.filter((c) => c.projectId === selectedProject);
      }
      return filtered.sort((a, b) => a.order - b.order);
    },
    [cards, selectedProject],
  );

  const handleDragStart = (_e: React.DragEvent, card: KanbanCard) => {
    dragCardRef.current = card.id;
  };

  const handleDrop = (_e: React.DragEvent, columnId: string, order: number) => {
    if (!dragCardRef.current) return;
    moveCard(dragCardRef.current, columnId, order);
    dragCardRef.current = null;
  };

  const handleSave = (title: string, description: string, color: string, complexity: Complexity | null, dependsOn: string[]) => {
    if (!modal?.card) return;
    updateCard(modal.card.id, { title, description: description || undefined, color: color || undefined, complexity, dependsOn: dependsOn.length > 0 ? dependsOn : undefined });
    setModal(null);
  };

  const handleDelete = (id: string) => {
    deleteCard(id);
  };

  if (!loaded) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-sm animate-pulse" style={{ color: 'var(--content-text-muted)' }}>Cargando...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--background)' }}>
      {/* Board header */}
      <div className="flex items-center px-4 py-2 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
        <h1 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--foreground)' }}>
          Board
        </h1>
      </div>

      {/* Columns */}
      <div className="flex-1 flex gap-2 p-3 overflow-x-auto min-h-0">
        {columns.sort((a, b) => a.order - b.order).map((col) => (
          <Column
            key={col.id}
            columnId={col.id}
            title={col.title}
            cards={getColumnCards(col.id)}
            onEditCard={(card) => setModal({ card, columnId: card.columnId })}
            onDeleteCard={handleDelete}
            onViewCard={setViewCard}
            onDragStart={handleDragStart}
            onDrop={handleDrop}
          />
        ))}
      </div>

      {/* Edit Modal */}
      {modal && (
        <CardModal
          card={modal.card}
          columnId={modal.columnId}
          allCards={cards}
          onSave={handleSave}
          onClose={() => setModal(null)}
        />
      )}

      {/* Detail View */}
      {viewCard && (
        <CardDetail
          card={viewCard}
          columnTitle={columns.find((c) => c.id === viewCard.columnId)?.title ?? ''}
          onEdit={() => {
            setViewCard(null);
            setModal({ card: viewCard, columnId: viewCard.columnId });
          }}
          onClose={() => setViewCard(null)}
        />
      )}
    </div>
  );
}
