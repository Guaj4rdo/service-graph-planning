import { create } from 'zustand';
import type { Folder, CanvasSize } from '@/types';
import { get as idbGet, set as idbSet } from 'idb-keyval';

const FOLDERS_KEY = 'folders:list';
const CANVAS_SIZES_KEY = 'folders:canvasSizes';
const ROOT_FOLDER_KEY = '__root__';

interface FolderState {
  folders: Folder[];
  expandedFolders: Set<string>;
  canvasSizes: Record<string, CanvasSize>;
  fetchFolders: () => Promise<void>;
  createFolder: (nombre: string, parentId?: string | null) => Promise<Folder>;
  renameFolder: (id: string, nombre: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  moveFolderToFolder: (folderId: string, parentId: string | null) => Promise<void>;
  toggleFolder: (id: string) => void;
  getCanvasSize: (folderId: string | null | undefined) => CanvasSize | null;
  setCanvasSize: (folderId: string | null | undefined, size: CanvasSize | null) => void;
}

function generateFolderId(): string {
  return `folder_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function persistFolders(folders: Folder[]) {
  try {
    await idbSet(FOLDERS_KEY, folders);
  } catch {
    // silently fail
  }
}

async function persistCanvasSizes(sizes: Record<string, CanvasSize>) {
  try {
    await idbSet(CANVAS_SIZES_KEY, sizes);
  } catch {
    // silently fail
  }
}

export const useFolderStore = create<FolderState>((set, get) => ({
  folders: [],
  expandedFolders: new Set<string>(),
  canvasSizes: {},

  fetchFolders: async () => {
    try {
      const cached = await idbGet<Folder[]>(FOLDERS_KEY);
      if (cached) set({ folders: cached });
    } catch {
      // silently fail
    }
    try {
      const sizes = await idbGet<Record<string, CanvasSize>>(CANVAS_SIZES_KEY);
      if (sizes) set({ canvasSizes: sizes });
    } catch {
      // silently fail
    }
  },

  createFolder: async (nombre: string, parentId?: string | null) => {
    const folder: Folder = {
      id: generateFolderId(),
      nombre,
      order: get().folders.length,
      parentId: parentId ?? null,
    };
    const folders = [...get().folders, folder];
    set({ folders, expandedFolders: new Set([...get().expandedFolders, folder.id]) });
    await persistFolders(folders);
    return folder;
  },

  renameFolder: async (id: string, nombre: string) => {
    const folders = get().folders.map((f) =>
      f.id === id ? { ...f, nombre } : f
    );
    set({ folders });
    await persistFolders(folders);
  },

  deleteFolder: async (id: string) => {
    const folders = get().folders.filter((f) => f.id !== id);
    const canvasSizes = { ...get().canvasSizes };
    delete canvasSizes[id];
    set({ folders, canvasSizes });
    await persistFolders(folders);
    await persistCanvasSizes(canvasSizes);
  },

  moveFolderToFolder: async (folderId: string, parentId: string | null) => {
    // Prevent moving a folder into itself or its own descendants
    const isDescendant = (id: string, ancestorId: string): boolean => {
      const f = get().folders.find((f) => f.id === id);
      if (!f || !f.parentId) return false;
      if (f.parentId === ancestorId) return true;
      return isDescendant(f.parentId, ancestorId);
    };
    if (folderId === parentId) return;
    if (parentId && isDescendant(parentId, folderId)) return;

    const folders = get().folders.map((f) =>
      f.id === folderId ? { ...f, parentId } : f
    );
    set({ folders });
    await persistFolders(folders);
  },

  toggleFolder: (id: string) => {
    const expanded = new Set(get().expandedFolders);
    if (expanded.has(id)) {
      expanded.delete(id);
    } else {
      expanded.add(id);
    }
    set({ expandedFolders: expanded });
  },

  getCanvasSize: (folderId: string | null | undefined) => {
    const key = folderId ?? ROOT_FOLDER_KEY;
    return get().canvasSizes[key] ?? null;
  },

  setCanvasSize: (folderId: string | null | undefined, size: CanvasSize | null) => {
    const key = folderId ?? ROOT_FOLDER_KEY;
    const canvasSizes = { ...get().canvasSizes };
    if (size) {
      canvasSizes[key] = size;
    } else {
      delete canvasSizes[key];
    }
    set({ canvasSizes });
    persistCanvasSizes(canvasSizes);
  },
}));
