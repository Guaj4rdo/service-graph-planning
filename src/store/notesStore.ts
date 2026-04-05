import { create } from 'zustand';
import type { Note, NotesState } from '@/types';
import { getPocketBase } from '@/lib/pocketbase';
import { isDemoMode, generateLocalId } from '@/lib/demo';
import {
  getCachedNote,
  setCachedNote,
  deleteCachedNote,
  getCachedNotesList,
  setCachedNotesList,
} from '@/lib/localCache';

const demo = isDemoMode();

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: [],
  currentNote: null,
  syncStatus: 'saved',
  isLoading: false,

  setSyncStatus: (status) => set({ syncStatus: status }),
  setCurrentNote: (note) => set({ currentNote: note }),

  fetchNotes: async () => {
    set({ isLoading: true });

    if (demo) {
      const cached = await getCachedNotesList();
      set({ notes: cached, isLoading: false });
      return;
    }

    const pb = getPocketBase();
    try {
      const userId = pb.authStore.record?.id;
      if (!userId) return;

      const records = await pb.collection('notas').getFullList<Note>({
        filter: `user = "${userId}"`,
        sort: '-updated_at',
      });

      const notes: Note[] = records.map((r) => ({
        id: r.id,
        user: r.user,
        nombre: r.nombre,
        canvas_snapshot: r.canvas_snapshot,
        updated_at: r.updated_at,
        created: r.created,
      }));

      set({ notes, isLoading: false });
      await setCachedNotesList(notes);
    } catch {
      const cached = await getCachedNotesList();
      set({ notes: cached, isLoading: false, syncStatus: 'offline' });
    }
  },

  createNote: async (nombre: string, folderId?: string | null) => {
    if (demo) {
      const now = new Date().toISOString();
      const note: Note = {
        id: generateLocalId(),
        user: 'demo',
        nombre,
        canvas_snapshot: null,
        updated_at: now,
        created: now,
        folderId: folderId ?? null,
      };
      const notes = [note, ...get().notes];
      set({ notes });
      await setCachedNotesList(notes);
      await setCachedNote(note);
      return note;
    }

    const pb = getPocketBase();
    const userId = pb.authStore.record?.id;
    if (!userId) return null;

    try {
      const record = await pb.collection('notas').create<Note>({
        user: userId,
        nombre,
        canvas_snapshot: null,
        updated_at: new Date().toISOString(),
      });

      const note: Note = {
        id: record.id,
        user: record.user,
        nombre: record.nombre,
        canvas_snapshot: record.canvas_snapshot,
        updated_at: record.updated_at,
        created: record.created,
      };

      const notes = [note, ...get().notes];
      set({ notes });
      await setCachedNotesList(notes);
      await setCachedNote(note);
      return note;
    } catch {
      set({ syncStatus: 'offline' });
      return null;
    }
  },

  renameNote: async (id: string, nombre: string) => {
    const notes = get().notes.map((n) =>
      n.id === id ? { ...n, nombre } : n
    );
    set({ notes });

    const currentNote = get().currentNote;
    if (currentNote?.id === id) {
      set({ currentNote: { ...currentNote, nombre } });
    }

    await setCachedNotesList(notes);

    if (demo) return;

    const pb = getPocketBase();
    try {
      await pb.collection('notas').update(id, { nombre });
    } catch {
      set({ syncStatus: 'offline' });
    }
  },

  deleteNote: async (id: string) => {
    const notes = get().notes.filter((n) => n.id !== id);
    set({ notes });

    if (get().currentNote?.id === id) {
      set({ currentNote: null });
    }

    await setCachedNotesList(notes);
    await deleteCachedNote(id);

    if (demo) return;

    const pb = getPocketBase();
    try {
      await pb.collection('notas').delete(id);
    } catch {
      set({ syncStatus: 'offline' });
    }
  },

  saveCanvas: async (id: string, snapshot: Record<string, unknown>) => {
    set({ syncStatus: 'saving' });

    const updatedAt = new Date().toISOString();
    const notes = get().notes.map((n) =>
      n.id === id ? { ...n, canvas_snapshot: snapshot, updated_at: updatedAt } : n
    );
    set({ notes });

    const note = notes.find((n) => n.id === id);
    if (note) {
      await setCachedNote(note);
      await setCachedNotesList(notes);
    }

    if (demo) {
      set({ syncStatus: 'saved' });
      return;
    }

    const pb = getPocketBase();
    try {
      await pb.collection('notas').update(id, {
        canvas_snapshot: snapshot,
        updated_at: updatedAt,
      });
      set({ syncStatus: 'saved' });
    } catch {
      set({ syncStatus: 'offline' });
    }
  },

  moveNoteToFolder: async (noteId: string, folderId: string | null) => {
    const notes = get().notes.map((n) =>
      n.id === noteId ? { ...n, folderId } : n
    );
    set({ notes });

    const currentNote = get().currentNote;
    if (currentNote?.id === noteId) {
      set({ currentNote: { ...currentNote, folderId } });
    }

    await setCachedNotesList(notes);

    if (demo) return;

    const pb = getPocketBase();
    try {
      await pb.collection('notas').update(noteId, { folderId });
    } catch {
      set({ syncStatus: 'offline' });
    }
  },

  loadNote: async (id: string) => {
    set({ isLoading: true });

    if (demo) {
      const cached = await getCachedNote(id);
      if (cached) {
        set({ currentNote: cached, isLoading: false, syncStatus: 'saved' });
      } else {
        const note = get().notes.find((n) => n.id === id) ?? null;
        set({ currentNote: note, isLoading: false });
      }
      return;
    }

    const pb = getPocketBase();
    try {
      const record = await pb.collection('notas').getOne<Note>(id);
      const note: Note = {
        id: record.id,
        user: record.user,
        nombre: record.nombre,
        canvas_snapshot: record.canvas_snapshot,
        updated_at: record.updated_at,
        created: record.created,
      };
      set({ currentNote: note, isLoading: false, syncStatus: 'saved' });
      await setCachedNote(note);
    } catch {
      const cached = await getCachedNote(id);
      if (cached) {
        set({ currentNote: cached, isLoading: false, syncStatus: 'offline' });
      } else {
        set({ currentNote: null, isLoading: false, syncStatus: 'error' });
      }
    }
  },
}));
