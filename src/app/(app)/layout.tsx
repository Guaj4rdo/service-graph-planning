'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { isDemoMode } from '@/lib/demo';
import { isAuthenticated } from '@/lib/auth';
import TopBar from '@/components/TopBar';
import ActivityBar from '@/components/ActivityBar';
import Sidebar from '@/components/Sidebar';
import ProjectSidebar from '@/components/ProjectSidebar';

const PROJECT_ROUTES = ['/board', '/backlog', '/dag'];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const toggleSidebar = useCallback(() => setSidebarCollapsed((v) => !v), []);

  useEffect(() => {
    if (isDemoMode() || isAuthenticated()) {
      setReady(true);
      return;
    }

    router.replace('/login');
  }, [router]);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-base">
        <span className="text-sm text-muted">Cargando...</span>
      </div>
    );
  }

  const isProjectView = PROJECT_ROUTES.some((r) => pathname === r || pathname.startsWith(r + '/'));

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-base">
      <TopBar onToggleSidebar={toggleSidebar} />
      <div className="flex flex-1 overflow-hidden">
        <ActivityBar />
        {isProjectView ? (
          <ProjectSidebar collapsed={sidebarCollapsed} />
        ) : (
          <Sidebar collapsed={sidebarCollapsed} />
        )}
        <main className="flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
