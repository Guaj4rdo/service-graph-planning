import type { Note, Folder, CanvasSize } from '@/types';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';

export interface NotedExport {
  format: 'noted-export';
  version: 1;
  exportedAt: string;
  notes: Note[];
  folders: Folder[];
  canvasSizes: Record<string, CanvasSize>;
}

/** Build the export payload for a single note */
function buildSingleExport(note: Note): NotedExport {
  return {
    format: 'noted-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: [note],
    folders: [],
    canvasSizes: {},
  };
}

/** Build the export payload from current app state */
export function buildExport(
  notes: Note[],
  folders: Folder[],
  canvasSizes: Record<string, CanvasSize>,
): NotedExport {
  return {
    format: 'noted-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    notes,
    folders,
    canvasSizes,
  };
}

/** Sanitize a filename */
function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'nota';
}

/** Download a single note as JSON */
export function downloadNoteJson(note: Note) {
  const data = buildSingleExport(note);
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitize(note.nombre)}.noted.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Download multiple notes as a ZIP */
export function downloadZip(
  notes: Note[],
  folders: Folder[],
  canvasSizes: Record<string, CanvasSize>,
  zipName: string,
) {
  const files: Record<string, Uint8Array> = {};

  // Each note as its own JSON file inside the zip
  for (const note of notes) {
    const data = buildSingleExport(note);
    const json = JSON.stringify(data, null, 2);
    const fileName = `${sanitize(note.nombre)}.noted.json`;
    files[fileName] = strToU8(json);
  }

  // Manifest with full structure (folders, sizes) for bulk re-import
  const manifest = buildExport(notes, folders, canvasSizes);
  files['_manifest.noted.json'] = strToU8(JSON.stringify(manifest, null, 2));

  const zipped = zipSync(files);
  const blob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitize(zipName)}-${new Date().toISOString().slice(0, 10)}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Smart export: single note → JSON, multiple → ZIP */
export function downloadExport(
  notes: Note[],
  folders: Folder[],
  canvasSizes: Record<string, CanvasSize>,
  name?: string,
) {
  if (notes.length === 1 && folders.length === 0) {
    downloadNoteJson(notes[0]);
  } else {
    downloadZip(notes, folders, canvasSizes, name ?? 'noted-export');
  }
}

/** Validate and parse an import file (JSON or ZIP) */
export async function parseImportFile(file: File): Promise<NotedExport> {
  if (file.name.endsWith('.zip')) {
    return parseZipImport(file);
  }
  const text = await readFileAsText(file);
  return parseImport(text);
}

/** Parse a ZIP import — reads the _manifest if present, otherwise merges all JSONs */
async function parseZipImport(file: File): Promise<NotedExport> {
  const buffer = await file.arrayBuffer();
  const unzipped = unzipSync(new Uint8Array(buffer));

  // Prefer manifest for full import
  if (unzipped['_manifest.noted.json']) {
    const json = strFromU8(unzipped['_manifest.noted.json']);
    return parseImport(json);
  }

  // Fallback: merge all .noted.json files
  const allNotes: Note[] = [];
  const allFolders: Folder[] = [];
  const allSizes: Record<string, CanvasSize> = {};

  for (const [name, data] of Object.entries(unzipped)) {
    if (!name.endsWith('.noted.json')) continue;
    try {
      const parsed = parseImport(strFromU8(data));
      allNotes.push(...parsed.notes);
      allFolders.push(...parsed.folders);
      Object.assign(allSizes, parsed.canvasSizes);
    } catch {
      // Skip invalid files
    }
  }

  if (allNotes.length === 0) {
    throw new Error('El ZIP no contiene archivos .noted.json validos.');
  }

  return {
    format: 'noted-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: allNotes,
    folders: allFolders,
    canvasSizes: allSizes,
  };
}

/** Validate and parse a JSON string */
export function parseImport(json: string): NotedExport {
  const data = JSON.parse(json);

  if (data.format !== 'noted-export') {
    throw new Error('Formato no reconocido. El archivo debe ser una exportacion de Noted.');
  }
  if (data.version !== 1) {
    throw new Error(`Version ${data.version} no soportada. Se esperaba version 1.`);
  }
  if (!Array.isArray(data.notes)) {
    throw new Error('El archivo no contiene notas validas.');
  }

  return data as NotedExport;
}

/** Read a File as text */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Error al leer el archivo'));
    reader.readAsText(file);
  });
}
