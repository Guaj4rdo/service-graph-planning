'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useNotesStore } from '@/store/notesStore';
import { useFolderStore } from '@/store/folderStore';
import { isDemoMode, generateLocalId } from '@/lib/demo';
import { downloadExport, parseImportFile } from '@/lib/exportImport';
import { setCachedNote, setCachedNotesList } from '@/lib/localCache';
import { set as idbSet } from 'idb-keyval';
import SyncStatus from './SyncStatus';

interface SidebarProps {
  collapsed: boolean;
}

type SelectionItem = { type: 'note'; id: string } | { type: 'folder'; id: string };

function selKey(item: SelectionItem): string {
  return `${item.type}:${item.id}`;
}

export default function Sidebar({ collapsed }: SidebarProps) {
  const router = useRouter();

  const notes = useNotesStore((s) => s.notes);
  const currentNote = useNotesStore((s) => s.currentNote);
  const createNote = useNotesStore((s) => s.createNote);
  const deleteNote = useNotesStore((s) => s.deleteNote);
  const renameNote = useNotesStore((s) => s.renameNote);
  const moveNoteToFolder = useNotesStore((s) => s.moveNoteToFolder);
  const syncStatus = useNotesStore((s) => s.syncStatus);

  const folders = useFolderStore((s) => s.folders);
  const expandedFolders = useFolderStore((s) => s.expandedFolders);
  const fetchFolders = useFolderStore((s) => s.fetchFolders);
  const createFolder = useFolderStore((s) => s.createFolder);
  const renameFolderAction = useFolderStore((s) => s.renameFolder);
  const deleteFolderAction = useFolderStore((s) => s.deleteFolder);
  const moveFolderToFolder = useFolderStore((s) => s.moveFolderToFolder);
  const toggleFolder = useFolderStore((s) => s.toggleFolder);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [creatingSubfolderId, setCreatingSubfolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  // Multi-selection
  const [selected, setSelected] = useState<Map<string, SelectionItem>>(new Map());
  const lastSelectedRef = useRef<string | null>(null);

  // File drop import state
  const [dropActive, setDropActive] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  // Delete confirmation
  const [confirmDelete, setConfirmDelete] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const dropCounterRef = useRef(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const newFolderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { fetchFolders(); }, [fetchFolders]);
  useEffect(() => { if (editingNoteId && inputRef.current) { inputRef.current.focus(); inputRef.current.select(); } }, [editingNoteId]);
  useEffect(() => { if (editingFolderId && folderInputRef.current) { folderInputRef.current.focus(); folderInputRef.current.select(); } }, [editingFolderId]);
  useEffect(() => { if (creatingFolder && newFolderInputRef.current) { newFolderInputRef.current.focus(); } }, [creatingFolder]);

  // Delete key shortcut
  useEffect(() => {
    if (selected.size === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      // Don't trigger if editing an input
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      e.preventDefault();
      if (selected.size === 1) {
        const item = [...selected.values()][0];
        if (item.type === 'note') {
          const name = notes.find((n) => n.id === item.id)?.nombre ?? 'esta nota';
          setConfirmDelete({ message: `Eliminar "${name}"?`, onConfirm: () => { handleDeleteNote(item.id); clearSelection(); } });
        } else {
          const name = folders.find((f) => f.id === item.id)?.nombre ?? 'esta carpeta';
          setConfirmDelete({ message: `Eliminar "${name}" y mover sus notas a la raiz?`, onConfirm: () => { handleDeleteFolder(item.id); clearSelection(); } });
        }
      } else {
        setConfirmDelete({ message: `Eliminar ${selected.size} elementos seleccionados?`, onConfirm: () => { handleBulkDelete(); } });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selected, notes, folders]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close context menu on click outside
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [contextMenu]);

  // Build flat ordered list of visible items for shift-select (recursive)
  const flatItems = useMemo((): SelectionItem[] => {
    const list: SelectionItem[] = [];
    const addFolder = (parentId: string | null | undefined) => {
      const children = folders.filter((f) => (f.parentId ?? null) === (parentId ?? null));
      for (const folder of children) {
        list.push({ type: 'folder', id: folder.id });
        if (expandedFolders.has(folder.id)) {
          for (const n of notes.filter((n) => n.folderId === folder.id)) {
            list.push({ type: 'note', id: n.id });
          }
          addFolder(folder.id); // recurse into child folders
        }
      }
    };
    addFolder(null);
    for (const n of notes.filter((n) => !n.folderId)) {
      list.push({ type: 'note', id: n.id });
    }
    return list;
  }, [folders, notes, expandedFolders]);

  // --- Selection helpers ---
  const isSelected = useCallback((type: 'note' | 'folder', id: string) => {
    return selected.has(selKey({ type, id }));
  }, [selected]);

  const handleSelect = useCallback((item: SelectionItem, e: React.MouseEvent) => {
    const key = selKey(item);

    if (e.shiftKey) {
      // Range select from last selected (or first item) to current
      const anchorKey = lastSelectedRef.current ?? (flatItems.length > 0 ? selKey(flatItems[0]) : null);
      if (anchorKey) {
        const lastIdx = flatItems.findIndex((fi) => selKey(fi) === anchorKey);
        const curIdx = flatItems.findIndex((fi) => selKey(fi) === key);
        if (lastIdx >= 0 && curIdx >= 0) {
          const start = Math.min(lastIdx, curIdx);
          const end = Math.max(lastIdx, curIdx);
          const next = new Map<string, SelectionItem>();
          for (let i = start; i <= end; i++) {
            next.set(selKey(flatItems[i]), flatItems[i]);
          }
          setSelected(next);
          // Don't update lastSelectedRef on shift — keep the anchor
          return;
        }
      }
    }

    if (e.ctrlKey || e.metaKey) {
      // Toggle item in selection
      setSelected((prev) => {
        const next = new Map(prev);
        if (next.has(key)) next.delete(key);
        else next.set(key, item);
        return next;
      });
    } else {
      setSelected(new Map([[key, item]]));
    }
    lastSelectedRef.current = key;
  }, [flatItems]);

  const clearSelection = useCallback(() => {
    setSelected(new Map());
  }, []);

  const selectedNoteIds = [...selected.values()].filter((s) => s.type === 'note').map((s) => s.id);
  const selectedFolderIds = [...selected.values()].filter((s) => s.type === 'folder').map((s) => s.id);
  const selectionCount = selected.size;
  const hasMultiSelection = selectionCount > 1;

  // --- Actions ---
  const handleCreateNote = async (folderId?: string | null) => {
    const note = await createNote('Nueva nota', folderId);
    if (note) router.push(`/nota/${note.id}`);
  };

  const handleRenameNote = async (id: string) => {
    if (editValue.trim() && editValue.trim() !== notes.find((n) => n.id === id)?.nombre) {
      await renameNote(id, editValue.trim());
    }
    setEditingNoteId(null);
  };

  const handleDeleteNote = async (id: string) => {
    await deleteNote(id);
    if (currentNote?.id === id) {
      const remaining = notes.filter((n) => n.id !== id);
      router.push(remaining.length > 0 ? `/nota/${remaining[0].id}` : '/');
    }
  };

  const handleCreateFolder = async (parentId?: string | null) => {
    if (newFolderName.trim()) await createFolder(newFolderName.trim(), parentId);
    setCreatingFolder(false);
    setCreatingSubfolderId(null);
    setNewFolderName('');
  };

  const handleRenameFolder = async (id: string) => {
    if (editValue.trim()) await renameFolderAction(id, editValue.trim());
    setEditingFolderId(null);
  };

  const handleDeleteFolder = async (id: string) => {
    const folderNotes = notes.filter((n) => n.folderId === id);
    for (const note of folderNotes) await moveNoteToFolder(note.id, null);
    await deleteFolderAction(id);
  };

  // --- File drop import ---
  const handleFileDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    dropCounterRef.current = 0;

    const files = Array.from(e.dataTransfer.files).filter(
      (f) => f.name.endsWith('.json') || f.name.endsWith('.zip')
    );
    if (files.length === 0) return;

    let totalNotes = 0;
    let totalFolders = 0;

    for (const file of files) {
      try {
        const data = await parseImportFile(file);

        const idMap = new Map<string, string>();
        const newFolders = data.folders.map((f) => {
          const newId = generateLocalId();
          idMap.set(f.id, newId);
          return { ...f, id: newId };
        });
        const newNotes = data.notes.map((n) => {
          const newId = generateLocalId();
          idMap.set(n.id, newId);
          return {
            ...n,
            id: newId,
            user: isDemoMode() ? 'demo' : n.user,
            folderId: n.folderId ? (idMap.get(n.folderId) ?? n.folderId) : null,
          };
        });
        const newSizes: Record<string, { width: number; height: number }> = {};
        for (const [key, size] of Object.entries(data.canvasSizes)) {
          const newKey = key === '__root__' ? '__root__' : (idMap.get(key) ?? key);
          newSizes[newKey] = size;
        }

        // Merge with existing
        const existingFolders = useFolderStore.getState().folders;
        const existingNotes = useNotesStore.getState().notes;
        const existingSizes = useFolderStore.getState().canvasSizes;

        const mergedFolders = [...existingFolders, ...newFolders];
        const mergedNotes = [...existingNotes, ...newNotes];
        const mergedSizes = { ...existingSizes, ...newSizes };

        await idbSet('folders:list', mergedFolders);
        await idbSet('folders:canvasSizes', mergedSizes);
        await setCachedNotesList(mergedNotes);
        for (const note of newNotes) await setCachedNote(note);

        totalNotes += newNotes.length;
        totalFolders += newFolders.length;
      } catch {
        // Skip invalid files silently
      }
    }

    if (totalNotes > 0 || totalFolders > 0) {
      await fetchFolders();
      await useNotesStore.getState().fetchNotes();
      setImportStatus(`+${totalNotes} notas, +${totalFolders} carpetas`);
      setTimeout(() => setImportStatus(null), 3000);
    }
  };

  const handleDragEnterFile = (e: React.DragEvent) => {
    e.preventDefault();
    dropCounterRef.current++;
    if (e.dataTransfer.types.includes('Files')) setDropActive(true);
  };
  const handleDragLeaveFile = (e: React.DragEvent) => {
    e.preventDefault();
    dropCounterRef.current--;
    if (dropCounterRef.current <= 0) { setDropActive(false); dropCounterRef.current = 0; }
  };
  const handleDragOverFile = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) e.dataTransfer.dropEffect = 'copy';
  };

  // Bulk actions
  const handleBulkExport = () => {
    const expNotes = notes.filter((n) => selectedNoteIds.includes(n.id));
    // Also include notes inside selected folders
    const folderNotesList = notes.filter((n) => n.folderId && selectedFolderIds.includes(n.folderId));
    const allNotes = [...new Map([...expNotes, ...folderNotesList].map((n) => [n.id, n])).values()];
    const expFolders = folders.filter((f) => selectedFolderIds.includes(f.id));
    const sizes = useFolderStore.getState().canvasSizes;
    const expSizes: Record<string, { width: number; height: number }> = {};
    for (const fid of selectedFolderIds) {
      if (sizes[fid]) expSizes[fid] = sizes[fid];
    }
    downloadExport(allNotes, expFolders, expSizes, 'noted-seleccion');
    clearSelection();
  };

  const handleBulkDelete = async () => {
    // Delete folders first (moves their notes to root)
    for (const fid of selectedFolderIds) {
      await handleDeleteFolder(fid);
    }
    // Delete selected notes
    for (const nid of selectedNoteIds) {
      await handleDeleteNote(nid);
    }
    clearSelection();
  };

  // Single item actions
  const handleExportNote = (noteId: string) => {
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    downloadExport([note], [], {}, note.nombre);
  };

  const handleExportFolder = (folderId: string) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    const folderNotes = notes.filter((n) => n.folderId === folderId);
    const sizes = useFolderStore.getState().canvasSizes;
    const folderSize = sizes[folderId] ? { [folderId]: sizes[folderId] } : {};
    downloadExport(folderNotes, [folder], folderSize, folder.nombre);
  };

  // Context menu
  const handleContextMenu = (e: React.MouseEvent, type: 'note' | 'folder', id: string) => {
    e.preventDefault();
    const key = selKey({ type, id });
    // If right-clicking an item not in selection, select only that item
    if (!selected.has(key)) {
      setSelected(new Map([[key, { type, id }]]));
    }
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  // Drag — supports single note or multi-selection
  const handleDragStart = (type: 'note' | 'folder', id: string, e: React.DragEvent) => {
    const key = selKey({ type, id });
    // If dragging an item not in selection, select only that item
    if (!selected.has(key)) {
      setSelected(new Map([[key, { type, id }]]));
      lastSelectedRef.current = key;
    }
    setDraggedNoteId(id); // visual indicator
    e.dataTransfer.effectAllowed = 'move';
    // Show drag count
    const count = Math.max(selected.size, 1);
    if (count > 1) {
      const ghost = document.createElement('div');
      ghost.textContent = `${count} elementos`;
      ghost.style.cssText = 'position:fixed;top:-100px;padding:2px 8px;font-size:11px;background:#525FB8;color:#fff;border-radius:6px;';
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 0, 0);
      setTimeout(() => ghost.remove(), 0);
    }
  };
  const handleDragOver = (e: React.DragEvent, folderId: string | null) => {
    if (e.dataTransfer.types.includes('Files')) return;
    e.preventDefault(); setDragOverFolderId(folderId);
  };
  const handleDrop = async (e: React.DragEvent, folderId: string | null) => {
    if (e.dataTransfer.types.includes('Files')) return;
    const selItems = [...selected.values()];
    const selNoteIds = new Set(selItems.filter((s) => s.type === 'note').map((s) => s.id));
    const selFolderIds = selItems.filter((s) => s.type === 'folder').map((s) => s.id);

    // Move selected folders (skip if dropping into itself)
    for (const fid of selFolderIds) {
      if (fid === folderId) continue;
      await moveFolderToFolder(fid, folderId);
    }

    // Move selected notes (not inside moved folders, they travel with the folder)
    const movedFolderSet = new Set(selFolderIds);
    for (const nid of selNoteIds) {
      const note = notes.find((n) => n.id === nid);
      // Skip notes already inside a folder that was moved
      if (note?.folderId && movedFolderSet.has(note.folderId)) continue;
      await moveNoteToFolder(nid, folderId);
    }

    // Fallback for single unselected drag
    if (selItems.length === 0 && draggedNoteId) {
      await moveNoteToFolder(draggedNoteId, folderId);
    }

    setDraggedNoteId(null);
    setDragOverFolderId(null);
    clearSelection();
  };
  const handleDragEnd = () => { setDraggedNoteId(null); setDragOverFolderId(null); };

  const rootNotes = notes.filter((n) => !n.folderId);

  const getSyncLabel = () => {
    if (syncStatus === 'saved') return 'saved';
    if (syncStatus === 'saving') return 'saving...';
    return '';
  };

  // --- Render ---
  const renderNote = (note: typeof notes[0], depth: number) => {
    const isSel = isSelected('note', note.id);
    const pl = 8 + depth * 16; // indentation in px
    return (
      <div
        key={note.id}
        draggable
        onDragStart={(e) => handleDragStart('note', note.id, e)}
        onDragEnd={handleDragEnd}
        onContextMenu={(e) => handleContextMenu(e, 'note', note.id)}
        className={`group flex items-center py-0.5 cursor-pointer transition-colors pr-1 ${
          isSel
            ? 'bg-accent/15 text-sidebar-text-active font-semibold'
            : currentNote?.id === note.id
              ? 'text-sidebar-text-active font-semibold'
              : 'text-sidebar-text-muted hover:bg-sidebar-hover/5'
        } ${draggedNoteId && isSel ? 'opacity-40' : ''}`}
        style={{
          paddingLeft: currentNote?.id === note.id && !isSel ? pl - 3 : pl,
          borderLeft: currentNote?.id === note.id && !isSel ? '3px solid var(--accent)' : undefined,
          backgroundColor: currentNote?.id === note.id && !isSel ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : undefined,
        }}
        onClick={(e) => {
          if (editingNoteId) return;
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            handleSelect({ type: 'note', id: note.id }, e);
          } else {
            clearSelection();
            lastSelectedRef.current = selKey({ type: 'note', id: note.id });
            router.push(`/nota/${note.id}`);
          }
        }}
      >
        {depth > 0 && (
          <span className="text-sidebar-text-muted/30 mr-1 text-xs select-none">├</span>
        )}

        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-1.5 flex-shrink-0 text-sidebar-text-muted/40">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>

        {editingNoteId === note.id ? (
          <input
            ref={inputRef}
            type="text"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={() => handleRenameNote(note.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRenameNote(note.id);
              if (e.key === 'Escape') setEditingNoteId(null);
            }}
            className="flex-1 bg-sidebar-hover/5 px-1 py-0 text-xs text-sidebar-text rounded outline-none min-w-0 border border-sidebar-border/20"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="flex-1 truncate text-xs font-mono">
            {note.nombre}
          </span>
        )}

        {currentNote?.id === note.id && (
          <span className="text-[9px] ml-1 flex-shrink-0" style={{ color: 'var(--accent)', opacity: 0.6 }}>●</span>
        )}
      </div>
    );
  };

  const renderFolder = (folder: typeof folders[0], depth: number): React.ReactNode => {
    const isExpanded = expandedFolders.has(folder.id);
    const folderNotes = notes.filter((n) => n.folderId === folder.id);
    const childFolders = folders.filter((f) => (f.parentId ?? null) === folder.id);
    const isDragTarget = dragOverFolderId === folder.id;
    const isFolderSel = isSelected('folder', folder.id);
    const pl = 8 + depth * 16;
    const hasChildren = folderNotes.length > 0 || childFolders.length > 0;

    return (
      <div key={folder.id}>
        <div
          draggable
          className={`group flex items-center py-0.5 pr-1 cursor-pointer transition-colors ${
            isFolderSel
              ? 'bg-accent/15 text-sidebar-text-active'
              : isDragTarget ? 'bg-sidebar-hover/10' : 'hover:bg-sidebar-hover/5'
          } ${draggedNoteId && isFolderSel ? 'opacity-40' : ''}`}
          style={{ paddingLeft: pl }}
          onDragStart={(e) => handleDragStart('folder', folder.id, e)}
          onDragEnd={handleDragEnd}
          onClick={(e) => {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
              handleSelect({ type: 'folder', id: folder.id }, e);
            } else {
              clearSelection();
              lastSelectedRef.current = selKey({ type: 'folder', id: folder.id });
              toggleFolder(folder.id);
            }
          }}
          onContextMenu={(e) => handleContextMenu(e, 'folder', folder.id)}
          onDragOver={(e) => handleDragOver(e, folder.id)}
          onDragLeave={() => setDragOverFolderId(null)}
          onDrop={(e) => handleDrop(e, folder.id)}
        >
          <span className="text-sidebar-text-muted/40 mr-0.5 text-[10px] w-3 text-center select-none flex-shrink-0">
            {isExpanded ? '▼' : '▶'}
          </span>

          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="mr-1.5 flex-shrink-0 text-sidebar-text-muted/50">
            <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h16Z" />
          </svg>

          {editingFolderId === folder.id ? (
            <input
              ref={folderInputRef}
              type="text"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={() => handleRenameFolder(folder.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRenameFolder(folder.id);
                if (e.key === 'Escape') setEditingFolderId(null);
              }}
              onClick={(e) => e.stopPropagation()}
              className="flex-1 bg-sidebar-hover/5 px-1 py-0 text-xs text-sidebar-text rounded outline-none min-w-0 border border-sidebar-border/20"
            />
          ) : (
            <span className="flex-1 truncate text-xs font-mono font-semibold text-sidebar-text">
              {folder.nombre}
            </span>
          )}

          <button
            className="text-sidebar-text-muted/30 hover:text-sidebar-text ml-1 flex-shrink-0 p-0.5 rounded hover:bg-sidebar-hover/10 transition-colors opacity-0 group-hover:opacity-100"
            title="Nueva nota en esta carpeta"
            onClick={(e) => { e.stopPropagation(); handleCreateNote(folder.id); }}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>

        {isExpanded && (
          <div>
            {creatingSubfolderId === folder.id && (
              <div className="px-1 py-1" style={{ paddingLeft: pl + 16 }}>
                <input
                  autoFocus
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onBlur={() => handleCreateFolder(folder.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateFolder(folder.id);
                    if (e.key === 'Escape') { setCreatingSubfolderId(null); setNewFolderName(''); }
                  }}
                  placeholder="Nombre carpeta..."
                  className="w-full bg-sidebar-hover/5 px-2 py-0.5 text-xs text-sidebar-text rounded outline-none placeholder-sidebar-text-muted/30 border border-sidebar-border/20"
                />
              </div>
            )}
            {!hasChildren && creatingSubfolderId !== folder.id && (
              <div className="py-0.5 text-[10px] text-sidebar-text-muted/25 italic font-mono" style={{ paddingLeft: pl + 20 }}>vacio</div>
            )}
            {childFolders.map((cf) => renderFolder(cf, depth + 1))}
            {folderNotes.map((n) => renderNote(n, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  // Determine context menu content based on selection
  const renderContextMenu = () => {
    if (!contextMenu) return null;

    // Multi-selection menu
    if (hasMultiSelection) {
      return (
        <div
          className="fixed z-50 rounded shadow-xl overflow-hidden"
          style={{ left: contextMenu.x, top: contextMenu.y, backgroundColor: 'var(--muted)', border: '1px solid var(--sidebar-border)' }}
        >
          <div className="px-2 py-1 text-[10px] uppercase tracking-wider" style={{ color: 'var(--sidebar-text)', opacity: 0.5, borderBottom: '1px solid var(--sidebar-border)' }}>
            {selectionCount} seleccionados
          </div>
          <button
            className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
            style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
            onClick={() => { handleBulkExport(); setContextMenu(null); }}
          >
            Exportar seleccion
          </button>
          <button
            className="w-full text-left px-2 py-1 text-[11px] text-danger hover:bg-danger/10 transition-colors"
            onClick={() => {
              setContextMenu(null);
              setConfirmDelete({
                message: `Eliminar ${selectionCount} elementos seleccionados?`,
                onConfirm: () => { handleBulkDelete(); },
              });
            }}
          >
            Eliminar seleccion
          </button>
        </div>
      );
    }

    // Single selection menu
    const item = [...selected.values()][0];
    if (!item) return null;

    if (item.type === 'note') {
      return (
        <div
          className="fixed z-50 rounded shadow-xl overflow-hidden"
          style={{ left: contextMenu.x, top: contextMenu.y, backgroundColor: 'var(--muted)', border: '1px solid var(--sidebar-border)' }}
        >
          <button
            className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
            style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
            onClick={() => {
              const note = notes.find((n) => n.id === item.id);
              if (note) { setEditingNoteId(note.id); setEditValue(note.nombre); }
              setContextMenu(null);
            }}
          >
            Renombrar
          </button>
          <button
            className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
            style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
            onClick={() => { handleExportNote(item.id); setContextMenu(null); }}
          >
            Exportar
          </button>
          <button
            className="w-full text-left px-2 py-1 text-[11px] text-danger hover:bg-danger/10 transition-colors"
            onClick={() => {
              const noteName = notes.find((n) => n.id === item.id)?.nombre ?? 'esta nota';
              setContextMenu(null);
              setConfirmDelete({
                message: `Eliminar "${noteName}"?`,
                onConfirm: () => { handleDeleteNote(item.id); clearSelection(); },
              });
            }}
          >
            Eliminar
          </button>
        </div>
      );
    }

    // Folder
    return (
      <div
        className="fixed z-50 rounded shadow-xl overflow-hidden"
        style={{ left: contextMenu.x, top: contextMenu.y, backgroundColor: 'var(--muted)', border: '1px solid var(--sidebar-border)' }}
      >
        <button
          className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
          style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
          onClick={() => { handleCreateNote(item.id); setContextMenu(null); }}
        >
          Nueva nota aqui
        </button>
        <button
          className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
          style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
          onClick={() => {
            setCreatingSubfolderId(item.id);
            setNewFolderName('');
            if (!expandedFolders.has(item.id)) toggleFolder(item.id);
            setContextMenu(null);
          }}
        >
          Nueva carpeta aqui
        </button>
        <button
          className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
          style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
          onClick={() => {
            const folder = folders.find((f) => f.id === item.id);
            if (folder) { setEditingFolderId(folder.id); setEditValue(folder.nombre); }
            setContextMenu(null);
          }}
        >
          Renombrar
        </button>
        <button
          className="w-full text-left px-2 py-1 text-[11px] hover:bg-white/10 transition-colors"
          style={{ color: 'var(--sidebar-text)', borderBottom: '1px solid var(--sidebar-border)' }}
          onClick={() => { handleExportFolder(item.id); setContextMenu(null); }}
        >
          Exportar carpeta
        </button>
        <button
          className="w-full text-left px-2 py-1 text-[11px] text-danger hover:bg-danger/10 transition-colors"
          onClick={() => {
            const folderName = folders.find((f) => f.id === item.id)?.nombre ?? 'esta carpeta';
            setContextMenu(null);
            setConfirmDelete({
              message: `Eliminar "${folderName}" y mover sus notas a la raiz?`,
              onConfirm: () => { handleDeleteFolder(item.id); clearSelection(); },
            });
          }}
        >
          Eliminar
        </button>
      </div>
    );
  };

  return (
    <div
      className={`relative flex flex-col bg-sidebar-bg text-sidebar-text border-r-2 transition-all duration-200 select-none ${
        collapsed ? 'w-0 min-w-0 overflow-hidden border-r-0' : 'w-56 min-w-[14rem]'
      }`}
      style={{ borderColor: 'var(--sidebar-border)' }}
      onDragEnter={handleDragEnterFile}
      onDragOver={handleDragOverFile}
      onDragLeave={handleDragLeaveFile}
      onDrop={handleFileDrop}
    >
      {/* File drop overlay */}
      {dropActive && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-accent/10 border-2 border-dashed border-accent rounded-lg pointer-events-none">
          <span className="text-xs font-semibold text-accent">Soltar para importar</span>
        </div>
      )}

      {/* Import status toast */}
      {importStatus && (
        <div className="absolute top-2 left-2 right-2 z-40 bg-success/90 text-white text-[10px] font-medium px-2 py-1 rounded shadow">
          {importStatus}
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
        <span className="text-[10px] font-bold uppercase tracking-widest text-sidebar-text-muted">Note Space</span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setCreatingFolder(true)}
            className="p-1 rounded text-sidebar-text-muted/40 hover:text-sidebar-text hover:bg-sidebar-hover/10 transition-colors"
            title="Nueva carpeta"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h16Z" />
              <line x1="12" y1="10" x2="12" y2="16" />
              <line x1="9" y1="13" x2="15" y2="13" />
            </svg>
          </button>
          <button
            onClick={() => handleCreateNote(null)}
            className="p-1 rounded text-sidebar-text-muted/40 hover:text-sidebar-text hover:bg-sidebar-hover/10 transition-colors"
            title="Nueva nota"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
      </div>

      {/* Folder creation input */}
      {creatingFolder && (
        <div className="px-2 py-1.5 border-b border-sidebar-border/25">
          <input
            ref={newFolderInputRef}
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onBlur={() => handleCreateFolder()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateFolder();
              if (e.key === 'Escape') { setCreatingFolder(false); setNewFolderName(''); }
            }}
            placeholder="Nombre carpeta..."
            className="w-full bg-sidebar-hover/5 px-2 py-1 text-xs text-sidebar-text rounded outline-none placeholder-sidebar-text-muted/30 border border-sidebar-border/20"
          />
        </div>
      )}

      {/* Selection bar */}
      {selectionCount > 0 && (
        <div className="flex items-center justify-between px-3 py-1 bg-accent/10 border-b border-accent/20">
          <span className="text-[10px] text-accent font-medium">{selectionCount} seleccionados</span>
          <button onClick={clearSelection} className="text-[10px] text-sidebar-text-muted/50 hover:text-sidebar-text transition-colors">
            Limpiar
          </button>
        </div>
      )}

      {/* Tree content */}
      <div
        className="flex-1 overflow-y-auto py-1"
        onClick={(e) => {
          // Click on empty area clears selection (unless ctrl)
          if (e.target === e.currentTarget && !e.ctrlKey && !e.metaKey) clearSelection();
        }}
      >
        {/* Folders (recursive) */}
        {folders.filter((f) => !f.parentId).map((folder) => renderFolder(folder, 0))}

        {/* Root notes (sin carpeta) */}
        {rootNotes.length > 0 && (
          <div className="mt-1 border-t border-sidebar-border/25 pt-1">
            <div className="px-2 pb-0.5 text-[9px] uppercase tracking-wider text-sidebar-text-muted/35 font-semibold">Sin carpeta</div>
            {rootNotes.map((n) => renderNote(n, 0))}
          </div>
        )}

        {/* Drop zone — drag here to move to root */}
        <div
          onDragOver={(e) => handleDragOver(e, null)}
          onDragLeave={() => setDragOverFolderId(null)}
          onDrop={(e) => handleDrop(e, null)}
          className={`flex-1 min-h-[40px] transition-colors ${
            dragOverFolderId === null && draggedNoteId
              ? 'bg-accent/10 border-2 border-dashed border-accent/30 rounded mx-1 my-1 flex items-center justify-center'
              : ''
          }`}
        >
          {dragOverFolderId === null && draggedNoteId && (
            <span className="text-[10px] text-accent/60">Soltar aqui (raiz)</span>
          )}
        </div>

        {notes.length === 0 && folders.length === 0 && (
          <p className="px-3 py-4 text-center text-[11px] text-sidebar-text-muted/40 font-mono">
            Sin notas
          </p>
        )}
      </div>

      {/* Bottom bar */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-sidebar-bg border-t" style={{ borderColor: 'var(--sidebar-border)' }}>
        <span className="text-[10px] font-mono text-sidebar-text-muted/80 truncate flex-1">
          {isDemoMode() ? 'demo' : 'usuario'}
        </span>
        <SyncStatus />
      </div>

      {/* Context menu */}
      {renderContextMenu()}

      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
          <div className="bg-card-bg rounded-xl shadow-xl border border-sidebar-border/15 p-4 max-w-[260px] w-full mx-4">
            <p className="text-sm text-primary font-medium mb-4">{confirmDelete.message}</p>
            <div className="flex justify-end gap-2">
              <button
                className="px-3 py-1.5 text-xs font-medium text-sidebar-text-muted rounded-lg hover:bg-sidebar-hover/10 transition-colors"
                onClick={() => setConfirmDelete(null)}
              >
                Cancelar
              </button>
              <button
                className="px-3 py-1.5 text-xs font-medium text-white bg-danger rounded-lg hover:opacity-90 transition-opacity"
                onClick={() => {
                  confirmDelete.onConfirm();
                  setConfirmDelete(null);
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
