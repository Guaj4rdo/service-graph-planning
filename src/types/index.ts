export type SyncStatus = 'saved' | 'saving' | 'offline' | 'error';

export interface Folder {
  id: string;
  nombre: string;
  order: number;
  parentId?: string | null;
}

export interface CanvasSize {
  width: number;
  height: number;
}

export interface Note {
  id: string;
  user: string;
  nombre: string;
  canvas_snapshot: Record<string, unknown> | null;
  updated_at: string;
  created?: string;
  folderId?: string | null;
}

export interface NotesState {
  notes: Note[];
  currentNote: Note | null;
  syncStatus: SyncStatus;
  isLoading: boolean;

  fetchNotes: () => Promise<void>;
  createNote: (nombre: string, folderId?: string | null) => Promise<Note | null>;
  renameNote: (id: string, nombre: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  saveCanvas: (id: string, snapshot: Record<string, unknown>) => Promise<void>;
  loadNote: (id: string) => Promise<void>;
  moveNoteToFolder: (noteId: string, folderId: string | null) => Promise<void>;
  setCurrentNote: (note: Note | null) => void;
  setSyncStatus: (status: SyncStatus) => void;
}
