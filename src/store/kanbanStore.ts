import { create } from 'zustand';
import { get, set } from 'idb-keyval';
import type { KanbanCard, KanbanColumn, KanbanProject, KanbanSprint } from '@/types/kanban';
import { DEFAULT_COLUMNS } from '@/types/kanban';

const KANBAN_COLUMNS_KEY = 'kanban:columns';
const KANBAN_CARDS_KEY = 'kanban:cards';
const KANBAN_PROJECTS_KEY = 'kanban:projects';
const KANBAN_SPRINTS_KEY = 'kanban:sprints';

interface KanbanState {
  columns: KanbanColumn[];
  cards: KanbanCard[];
  projects: KanbanProject[];
  sprints: KanbanSprint[];
  loaded: boolean;

  load: () => Promise<void>;
  addCard: (columnId: string, title: string, description?: string, color?: string, complexity?: import('@/types/complexity').Complexity | null, projectId?: string, sprintId?: string) => void;
  updateCard: (id: string, updates: Partial<Pick<KanbanCard, 'title' | 'description' | 'color' | 'complexity' | 'dependsOn' | 'linkedNoteIds' | 'projectId' | 'sprintId' | 'assignee' | 'columnId'>>) => void;
  moveCard: (cardId: string, toColumnId: string, toOrder: number) => void;
  deleteCard: (id: string) => void;

  addProject: (name: string, key: string, color: string) => void;
  updateProject: (id: string, updates: Partial<Pick<KanbanProject, 'name' | 'key' | 'color'>>) => void;
  reorderProjects: (orderedIds: string[]) => void;
  deleteProject: (id: string) => void;

  addSprint: (projectId: string, name: string, goal?: string, startDate?: string, endDate?: string) => void;
  updateSprint: (id: string, updates: Partial<Pick<KanbanSprint, 'name' | 'goal' | 'startDate' | 'endDate' | 'status'>>) => void;
  deleteSprint: (id: string) => void;
}

function persistData(state: { columns: KanbanColumn[]; cards: KanbanCard[]; projects: KanbanProject[]; sprints: KanbanSprint[] }) {
  set(KANBAN_COLUMNS_KEY, state.columns).catch(() => {});
  set(KANBAN_CARDS_KEY, state.cards).catch(() => {});
  set(KANBAN_PROJECTS_KEY, state.projects).catch(() => {});
  set(KANBAN_SPRINTS_KEY, state.sprints).catch(() => {});
}

export const useKanbanStore = create<KanbanState>((setState, getState) => ({
  columns: DEFAULT_COLUMNS,
  cards: [],
  projects: [],
  sprints: [],
  loaded: false,

  load: async () => {
    if (getState().loaded) return;
    try {
      const [cols, cards, projects, sprints] = await Promise.all([
        get<KanbanColumn[]>(KANBAN_COLUMNS_KEY),
        get<KanbanCard[]>(KANBAN_CARDS_KEY),
        get<KanbanProject[]>(KANBAN_PROJECTS_KEY),
        get<KanbanSprint[]>(KANBAN_SPRINTS_KEY),
      ]);
      setState({
        columns: cols && cols.length > 0 ? cols : DEFAULT_COLUMNS,
        cards: cards ?? [],
        projects: projects ?? [],
        sprints: sprints ?? [],
        loaded: true,
      });
    } catch {
      setState({ loaded: true });
    }
  },

  addCard: (columnId, title, description, color, complexity, projectId, sprintId) => {
    const s = getState();
    const colCards = s.cards.filter((c) => c.columnId === columnId);

    // Auto-generate taskKey from project key
    let taskKey: string | undefined;
    if (projectId) {
      const proj = s.projects.find((p) => p.id === projectId);
      if (proj) {
        const projCards = s.cards.filter((c) => c.projectId === projectId && c.taskKey);
        const maxNum = projCards.reduce((max, c) => {
          const match = c.taskKey?.match(/-(\d+)$/);
          return match ? Math.max(max, parseInt(match[1], 10)) : max;
        }, 0);
        taskKey = `${proj.key}-${String(maxNum + 1).padStart(3, '0')}`;
      }
    }

    const newCard: KanbanCard = {
      id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      taskKey, title, description, columnId, order: colCards.length, color,
      complexity: complexity ?? undefined, projectId, sprintId,
      createdAt: new Date().toISOString(),
    };
    const next = { ...s, cards: [...s.cards, newCard] };
    setState({ cards: next.cards });
    persistData(next);
  },

  updateCard: (id, updates) => {
    const s = getState();
    const next = { ...s, cards: s.cards.map((c) => (c.id === id ? { ...c, ...updates } : c)) };
    setState({ cards: next.cards });
    persistData(next);
  },

  moveCard: (cardId, toColumnId, toOrder) => {
    const s = getState();
    const card = s.cards.find((c) => c.id === cardId);
    if (!card) return;
    const otherCards = s.cards.filter((c) => c.id !== cardId);
    const targetCards = otherCards.filter((c) => c.columnId === toColumnId).sort((a, b) => a.order - b.order);
    targetCards.splice(toOrder, 0, { ...card, columnId: toColumnId });
    const updatedTarget = targetCards.map((c, i) => ({ ...c, order: i }));
    let updatedSource: KanbanCard[] = [];
    if (card.columnId !== toColumnId) {
      updatedSource = otherCards.filter((c) => c.columnId === card.columnId).sort((a, b) => a.order - b.order).map((c, i) => ({ ...c, order: i }));
    }
    const touchedColumns = new Set([toColumnId, card.columnId]);
    const untouched = otherCards.filter((c) => !touchedColumns.has(c.columnId));
    const next = { ...s, cards: [...untouched, ...updatedTarget, ...updatedSource] };
    setState({ cards: next.cards });
    persistData(next);
  },

  deleteCard: (id) => {
    const s = getState();
    const next = { ...s, cards: s.cards.filter((c) => c.id !== id) };
    setState({ cards: next.cards });
    persistData(next);
  },

  addProject: (name, key, color) => {
    const s = getState();
    const newProject: KanbanProject = {
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name, key: key.toUpperCase(), color,
      createdAt: new Date().toISOString(),
    };
    const next = { ...s, projects: [...s.projects, newProject] };
    setState({ projects: next.projects });
    persistData(next);
  },

  updateProject: (id, updates) => {
    const s = getState();
    const next = { ...s, projects: s.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)) };
    setState({ projects: next.projects });
    persistData(next);
  },

  reorderProjects: (orderedIds) => {
    const s = getState();
    const next = { ...s, projects: orderedIds.map((id, i) => {
      const p = s.projects.find((pr) => pr.id === id)!;
      return { ...p, order: i };
    }).filter(Boolean) };
    setState({ projects: next.projects });
    persistData(next);
  },

  deleteProject: (id) => {
    const s = getState();
    const next = {
      ...s,
      projects: s.projects.filter((p) => p.id !== id),
      cards: s.cards.map((c) => (c.projectId === id ? { ...c, projectId: undefined, sprintId: undefined } : c)),
      sprints: s.sprints.filter((sp) => sp.projectId !== id),
    };
    setState({ projects: next.projects, cards: next.cards, sprints: next.sprints });
    persistData(next);
  },

  addSprint: (projectId, name, goal, startDate, endDate) => {
    const s = getState();
    const newSprint: KanbanSprint = {
      id: `sprint_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      projectId, name, goal, startDate, endDate,
      status: 'planned',
      createdAt: new Date().toISOString(),
    };
    const next = { ...s, sprints: [...s.sprints, newSprint] };
    setState({ sprints: next.sprints });
    persistData(next);
  },

  updateSprint: (id, updates) => {
    const s = getState();
    const next = { ...s, sprints: s.sprints.map((sp) => (sp.id === id ? { ...sp, ...updates } : sp)) };
    setState({ sprints: next.sprints });
    persistData(next);
  },

  deleteSprint: (id) => {
    const s = getState();
    const next = {
      ...s,
      sprints: s.sprints.filter((sp) => sp.id !== id),
      cards: s.cards.map((c) => (c.sprintId === id ? { ...c, sprintId: undefined } : c)),
    };
    setState({ sprints: next.sprints, cards: next.cards });
    persistData(next);
  },
}));
