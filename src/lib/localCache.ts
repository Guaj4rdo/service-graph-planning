import { get, set, del, keys } from 'idb-keyval';
import type { Note } from '@/types';

const NOTE_PREFIX = 'note:';
const NOTES_LIST_KEY = 'notes:list';

export async function getCachedNote(id: string): Promise<Note | null> {
  try {
    const note = await get<Note>(`${NOTE_PREFIX}${id}`);
    return note ?? null;
  } catch {
    return null;
  }
}

export async function setCachedNote(note: Note): Promise<void> {
  try {
    await set(`${NOTE_PREFIX}${note.id}`, note);
  } catch {
    // silently fail
  }
}

export async function deleteCachedNote(id: string): Promise<void> {
  try {
    await del(`${NOTE_PREFIX}${id}`);
  } catch {
    // silently fail
  }
}

export async function getCachedNotesList(): Promise<Note[]> {
  try {
    const list = await get<Note[]>(NOTES_LIST_KEY);
    return list ?? [];
  } catch {
    return [];
  }
}

export async function setCachedNotesList(notes: Note[]): Promise<void> {
  try {
    await set(NOTES_LIST_KEY, notes);
  } catch {
    // silently fail
  }
}

export async function getAllCachedNoteIds(): Promise<string[]> {
  try {
    const allKeys = await keys();
    return allKeys
      .filter((k) => typeof k === 'string' && k.startsWith(NOTE_PREFIX))
      .map((k) => (k as string).replace(NOTE_PREFIX, ''));
  } catch {
    return [];
  }
}
