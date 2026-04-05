'use client';

import { useEffect } from 'react';
import { useNotesStore } from '@/store/notesStore';
import { isDemoMode } from '@/lib/demo';
import { logout } from '@/lib/auth';
import { useRouter } from 'next/navigation';

interface TopBarProps {
  onToggleSidebar: () => void;
}

export default function TopBar({ onToggleSidebar }: TopBarProps) {
  const router = useRouter();
  const fetchNotes = useNotesStore((s) => s.fetchNotes);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <header
      className="flex items-center justify-between bg-topbar-bg px-3 py-1 select-none border-b"
      style={{ borderColor: 'var(--topbar-border)' }}
    >
      {/* Left: sidebar toggle */}
      <button
        onClick={onToggleSidebar}
        className="p-1 rounded text-topbar-text/70 hover:text-topbar-text hover:bg-topbar-text/10 transition-colors"
        title="Panel lateral"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Right: window dots */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={!isDemoMode() ? handleLogout : undefined}
          className="w-2.5 h-2.5 rounded-full bg-danger hover:opacity-70 transition-opacity"
          title="Cerrar sesion"
        />
        <span className="w-2.5 h-2.5 rounded-full bg-warning" />
        <span className="w-2.5 h-2.5 rounded-full bg-success" />
      </div>
    </header>
  );
}
