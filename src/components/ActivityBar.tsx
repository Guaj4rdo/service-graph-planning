'use client';

import { useRouter, usePathname } from 'next/navigation';

const NAV_ITEMS = [
  {
    id: 'notes',
    href: '/',
    match: (p: string) => p === '/' || p.startsWith('/nota'),
    title: 'Notas',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="16" y1="13" x2="8" y2="13"/>
        <line x1="16" y1="17" x2="8" y2="17"/>
      </svg>
    ),
  },
  {
    id: 'backlog',
    href: '/backlog',
    match: (p: string) => p === '/backlog',
    title: 'Backlog',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <line x1="8" y1="6" x2="21" y2="6"/>
        <line x1="8" y1="12" x2="21" y2="12"/>
        <line x1="8" y1="18" x2="21" y2="18"/>
        <line x1="3" y1="6" x2="3.01" y2="6"/>
        <line x1="3" y1="12" x2="3.01" y2="12"/>
        <line x1="3" y1="18" x2="3.01" y2="18"/>
      </svg>
    ),
  },
  {
    id: 'board',
    href: '/board',
    match: (p: string) => p === '/board',
    title: 'Board',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="9" rx="1"/>
        <rect x="14" y="3" width="7" height="5" rx="1"/>
        <rect x="14" y="12" width="7" height="9" rx="1"/>
        <rect x="3" y="16" width="7" height="5" rx="1"/>
      </svg>
    ),
  },
  {
    id: 'dag',
    href: '/dag',
    match: (p: string) => p === '/dag',
    title: 'DAG',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="5" cy="6" r="2.5"/>
        <circle cx="5" cy="18" r="2.5"/>
        <circle cx="19" cy="12" r="2.5"/>
        <path d="M7.5 6h4l5 6"/>
        <path d="M7.5 18h4l5-6"/>
      </svg>
    ),
  },
  {
    id: 'settings',
    href: '/settings',
    match: (p: string) => p === '/settings',
    title: 'Config',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3"/>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
      </svg>
    ),
  },
];

export default function ActivityBar() {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <div
      className="flex flex-col items-center w-10 shrink-0 bg-topbar-bg border-r py-2 gap-1"
      style={{ borderColor: 'var(--topbar-border)' }}
    >
      {NAV_ITEMS.map((item) => {
        const active = item.match(pathname);
        return (
          <button
            key={item.id}
            onClick={() => router.push(item.href)}
            className={`p-2 rounded transition-colors ${
              active
                ? 'text-sidebar-text-active bg-sidebar-text-active/15'
                : 'text-topbar-text/50 hover:text-topbar-text hover:bg-topbar-text/10'
            }`}
            title={item.title}
          >
            {item.icon}
          </button>
        );
      })}
    </div>
  );
}
