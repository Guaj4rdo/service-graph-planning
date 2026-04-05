'use client';

import { useNotesStore } from '@/store/notesStore';

export default function SyncStatus() {
  const syncStatus = useNotesStore((s) => s.syncStatus);

  const config = {
    saved: { label: 'Guardado', color: 'bg-success' },
    saving: { label: 'Guardando...', color: 'bg-warning' },
    offline: { label: 'Sin conexion', color: 'bg-warning-soft' },
    error: { label: 'Error', color: 'bg-danger' },
  };

  const { label, color } = config[syncStatus];

  return (
    <div className="flex items-center gap-1.5 text-xs text-topbar-text/80">
      <span className={`h-2 w-2 rounded-full ${color} ${syncStatus === 'saving' ? 'animate-pulse' : ''}`} />
      {label}
    </div>
  );
}
