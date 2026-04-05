'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useNotesStore } from '@/store/notesStore';

export default function HomePage() {
  const router = useRouter();
  const notes = useNotesStore((s) => s.notes);
  const isLoading = useNotesStore((s) => s.isLoading);
  const createNote = useNotesStore((s) => s.createNote);

  useEffect(() => {
    if (!isLoading && notes.length > 0) {
      router.replace(`/nota/${notes[0].id}`);
    }
  }, [notes, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm text-muted/60">Cargando notas...</span>
      </div>
    );
  }

  const handleCreate = async () => {
    const note = await createNote('Nueva nota');
    if (note) {
      router.push(`/nota/${note.id}`);
    }
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <div className="rounded-2xl border-2 border-dashed border-card-border bg-card-bg/50 px-12 py-10 text-center">
        <p className="text-primary/70 font-medium text-lg mb-2">No hay notas todavia</p>
        <p className="text-muted/60 text-sm mb-4">
          Crea tu primera nota para empezar a dibujar
        </p>
        <button
          onClick={handleCreate}
          className="rounded-lg bg-success px-4 py-2 text-sm font-semibold text-primary hover:bg-shadow-color transition-colors"
        >
          + Nueva nota
        </button>
      </div>
    </div>
  );
}
