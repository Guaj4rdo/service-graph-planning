'use client';

import { useState, useRef } from 'react';
import { useThemeStore } from '@/store/themeStore';
import { useNotesStore } from '@/store/notesStore';
import { useFolderStore } from '@/store/folderStore';
import { listThemes, getTheme, getSemantic } from '@/lib/palette';
import type { ThemeId } from '@/lib/palette';
import { downloadExport, parseImportFile } from '@/lib/exportImport';
import { setCachedNote, setCachedNotesList } from '@/lib/localCache';
import { set as idbSet } from 'idb-keyval';
import { isDemoMode, generateLocalId } from '@/lib/demo';

export default function SettingsPage() {
  const themeId = useThemeStore((s) => s.themeId);
  const setTheme = useThemeStore((s) => s.setTheme);
  const themes = listThemes();

  // Export/Import state
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const notes = useNotesStore((s) => s.notes);
  const fetchNotes = useNotesStore((s) => s.fetchNotes);
  const folders = useFolderStore((s) => s.folders);
  const canvasSizes = useFolderStore((s) => s.canvasSizes);
  const fetchFolders = useFolderStore((s) => s.fetchFolders);

  const handleExport = () => {
    downloadExport(notes, folders, canvasSizes, 'noted-export');
  };

  const handleImport = async (file: File) => {
    setImportError(null);
    setImportStatus(null);

    try {
      const data = await parseImportFile(file);

      // Remap IDs to avoid collisions
      const idMap = new Map<string, string>();

      // Import folders first
      const newFolders = data.folders.map((f) => {
        const newId = generateLocalId();
        idMap.set(f.id, newId);
        return { ...f, id: newId };
      });

      // Import notes with remapped folder IDs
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

      // Import canvas sizes with remapped folder IDs
      const newCanvasSizes: Record<string, { width: number; height: number }> = {};
      for (const [key, size] of Object.entries(data.canvasSizes)) {
        const newKey = key === '__root__' ? '__root__' : (idMap.get(key) ?? key);
        newCanvasSizes[newKey] = size;
      }

      // Merge with existing data
      const existingFolders = useFolderStore.getState().folders;
      const existingNotes = useNotesStore.getState().notes;
      const existingSizes = useFolderStore.getState().canvasSizes;

      const mergedFolders = [...existingFolders, ...newFolders];
      const mergedNotes = [...existingNotes, ...newNotes];
      const mergedSizes = { ...existingSizes, ...newCanvasSizes };

      // Persist folders
      await idbSet('folders:list', mergedFolders);
      await idbSet('folders:canvasSizes', mergedSizes);

      // Persist notes
      await setCachedNotesList(mergedNotes);
      for (const note of newNotes) {
        await setCachedNote(note);
      }

      // Refresh stores
      await fetchFolders();
      await fetchNotes();

      setImportStatus(`Importadas ${newNotes.length} notas y ${newFolders.length} carpetas`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Error al importar');
    }

    // Reset file input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex h-full items-start justify-center overflow-y-auto p-6">
      <div className="w-full max-w-2xl space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-primary">Settings</h1>
          <p className="text-sm text-muted/60 mt-1">Personaliza tu experiencia</p>
        </div>

        {/* Theme section */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted/80 mb-4">Tema</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {themes.map((t) => {
              const theme = getTheme(t.id);
              const sem = getSemantic(theme);
              const isActive = t.id === themeId;
              // Get a few accent colors for preview
              const colorValues = Object.values(theme.colors).slice(0, 8);

              return (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`relative rounded-xl border-2 p-3 text-left transition-all ${
                    isActive
                      ? 'border-accent ring-2 ring-accent/30 scale-[1.02]'
                      : 'border-card-border/40 hover:border-card-border hover:scale-[1.01]'
                  }`}
                  style={{ backgroundColor: sem.background }}
                >
                  {/* Active indicator */}
                  {isActive && (
                    <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-accent flex items-center justify-center">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                  )}

                  {/* Mini preview */}
                  <div className="rounded-lg overflow-hidden mb-3" style={{ backgroundColor: sem['card-bg'] }}>
                    {/* Fake topbar */}
                    <div className="h-5 flex items-center px-2 gap-1" style={{ backgroundColor: sem['topbar-bg'] }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colorValues[2] || '#ccc' }} />
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colorValues[3] || '#ccc' }} />
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colorValues[5] || '#ccc' }} />
                    </div>
                    {/* Fake canvas area */}
                    <div className="h-16 flex">
                      {/* Fake sidebar */}
                      <div className="w-8 flex flex-col gap-1 p-1" style={{ backgroundColor: sem['sidebar-bg'], borderRight: `1px solid ${sem['sidebar-border']}33` }}>
                        <div className="h-1.5 rounded-full w-full" style={{ backgroundColor: sem['sidebar-text'], opacity: 0.4 }} />
                        <div className="h-1.5 rounded-full w-3/4" style={{ backgroundColor: sem['sidebar-text'], opacity: 0.3 }} />
                        <div className="h-1.5 rounded-full w-full" style={{ backgroundColor: sem['sidebar-text'], opacity: 0.4 }} />
                      </div>
                      {/* Fake content */}
                      <div className="flex-1 flex flex-col gap-1 p-1.5" style={{ backgroundColor: sem['canvas-bg'] }}>
                        <div className="h-1 rounded-full w-2/3" style={{ backgroundColor: sem.foreground, opacity: 0.5 }} />
                        <div className="flex-1 rounded" style={{ backgroundColor: sem['canvas-bg'], border: `1px solid ${sem['card-border']}` }}>
                          {/* Fake drawing strokes */}
                          <svg width="100%" height="100%" viewBox="0 0 100 30" preserveAspectRatio="none">
                            <path d="M10 20 Q30 5 50 15 T90 10" fill="none" stroke={sem.selection} strokeWidth="1.5" opacity="0.6" />
                            <path d="M15 25 Q40 10 70 20" fill="none" stroke={sem.foreground} strokeWidth="1" opacity="0.4" />
                          </svg>
                        </div>
                      </div>
                    </div>
                    {/* Fake toolbar */}
                    <div className="h-4 flex items-center justify-center gap-1 px-2" style={{ backgroundColor: sem['toolbar-bg'] }}>
                      {theme.drawing.penColors.slice(0, 4).map((pc, i) => (
                        <span
                          key={i}
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: theme.colors[pc.color] || pc.color }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Theme name */}
                  <p className="text-sm font-semibold" style={{ color: sem.foreground }}>{theme.name}</p>

                  {/* Color swatches */}
                  <div className="flex gap-1 mt-1.5">
                    {colorValues.slice(0, 6).map((c, i) => (
                      <span
                        key={i}
                        className="w-4 h-4 rounded-full border border-black/10"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Current palette preview */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted/80 mb-4">
            Paleta actual
          </h2>
          <PalettePreview themeId={themeId} />
        </section>

        {/* Export / Import */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted/80 mb-4">
            Datos
          </h2>
          <div className="rounded-xl border-2 border-card-border/30 p-4 space-y-4" style={{ backgroundColor: 'var(--content-bg)' }}>
            {/* Export */}
            <div>
              <p className="text-sm font-medium mb-1" style={{ color: 'var(--content-text)' }} >Exportar notas</p>
              <p className="text-xs mb-3" style={{ color: 'var(--content-text-muted)' }}>
                Descarga todas tus notas, carpetas y dibujos en un archivo JSON transferible.
              </p>
              <button
                onClick={handleExport}
                className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90 transition-opacity"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                Exportar ({notes.length} notas)
              </button>
            </div>

            <div className="border-t" style={{ borderColor: 'var(--content-text-muted)' }} />

            {/* Import */}
            <div>
              <p className="text-sm font-medium mb-1" style={{ color: 'var(--content-text)' }} >Importar notas</p>
              <p className="text-xs mb-3" style={{ color: 'var(--content-text-muted)' }}>
                Carga un archivo JSON exportado desde otra instancia. Las notas se agregan sin reemplazar las existentes.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImport(file);
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 rounded-lg border-2 border-accent/40 px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/10 transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                Importar archivo
              </button>

              {importStatus && (
                <p className="mt-2 text-xs text-success font-medium">{importStatus}</p>
              )}
              {importError && (
                <p className="mt-2 text-xs text-danger font-medium">{importError}</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function PalettePreview({ themeId }: { themeId: ThemeId }) {
  const theme = getTheme(themeId);
  const sem = getSemantic(theme);

  return (
    <div className="rounded-xl border-2 border-card-border/30 overflow-hidden" style={{ backgroundColor: 'var(--content-bg)' }}>
      {/* Color grid */}
      <div className="p-4">
        <p className="text-xs font-medium mb-3" style={{ color: 'var(--content-text)' }}>Colores</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(theme.colors).map(([name, hex]) => (
            <div key={name} className="flex flex-col items-center gap-1">
              <span
                className="w-8 h-8 rounded-lg border border-black/10 shadow-sm"
                style={{ backgroundColor: hex }}
              />
              <span className="text-[10px] leading-none" style={{ color: 'var(--content-text)' }}>
                {name}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Semantic mappings */}
      <div className="border-t p-4" style={{ borderColor: 'var(--content-text-muted)', borderTopWidth: 1, opacity: 1 }}>
        <p className="text-xs font-medium mb-3" style={{ color: 'var(--content-text)' }}>Roles</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {Object.entries(sem).map(([role, hex]) => (
            <div key={role} className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded border border-black/10 flex-shrink-0"
                style={{ backgroundColor: hex }}
              />
              <span className="text-xs truncate" style={{ color: 'var(--content-text)' }}>
                {role}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
