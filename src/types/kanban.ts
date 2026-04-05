import type { Complexity } from './complexity';

export interface KanbanCard {
  id: string;
  taskKey?: string; // e.g. "WEB-001" — auto-generated from project key
  title: string;
  description?: string;
  columnId: string;
  order: number;
  color?: string;
  complexity?: Complexity | null;
  dependsOn?: string[];
  linkedNoteIds?: string[];
  projectId?: string;
  sprintId?: string;
  assignee?: string;
  createdAt: string;
}

export interface KanbanSprint {
  id: string;
  projectId: string;
  name: string;
  goal?: string;
  startDate?: string;
  endDate?: string;
  status: 'planned' | 'active' | 'completed';
  createdAt: string;
}

export interface KanbanProject {
  id: string;
  name: string;
  key: string; // e.g. "WEB", "API" — used as prefix for task IDs
  color: string;
  order?: number;
  createdAt: string;
}

export interface KanbanColumn {
  id: string;
  title: string;
  order: number;
}

export const DEFAULT_COLUMNS: KanbanColumn[] = [
  { id: 'backlog', title: 'Backlog', order: 0 },
  { id: 'freeze', title: 'Freeze', order: 1 },
  { id: 'in-progress', title: 'In Progress', order: 2 },
  { id: 'testing', title: 'Testing', order: 3 },
  { id: 'complete', title: 'Complete', order: 4 },
];
