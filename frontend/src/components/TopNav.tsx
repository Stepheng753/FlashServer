import { useEffect, useRef, type ReactNode } from 'react';
import { logout } from '../lib/api';
import { useTheme } from '../lib/theme';

export type NavPage = 'todo' | 'monitoring' | 'tutoring' | 'invoices' | 'finance';

const LINKS: { page: NavPage; href: string; label: string; title: string }[] = [
  { page: 'todo', href: '/todo', label: 'To Do', title: 'Crossroads To-Do Board' },
  { page: 'monitoring', href: '/monitoring', label: 'System Monitor', title: 'Flash Server Monitoring' },
  { page: 'tutoring', href: '/tutoring', label: 'Tutoring Calc', title: 'Open Tutoring Calculator Console' },
  { page: 'invoices', href: '/invoices', label: 'Invoices', title: 'Invoice Generator & History' },
  { page: 'finance', href: '/finance', label: 'Finance', title: 'Financial Dashboard & SimpleFIN' },
];

export function NavButtons({ active }: { active: NavPage }) {
  const [, toggle] = useTheme();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>('.nav-btn.active');
    if (tab && row.current) row.current.scrollLeft = tab.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - tab.offsetWidth) / 2;
  }, [active]);
  return (
    <div className="nav-actions" ref={row}>
      {LINKS.map((link) => (
        <a key={link.page} href={link.href} className={`nav-btn${link.page === active ? ' active' : ''}`} title={link.title}>
          {link.label}
        </a>
      ))}
      <div className="nav-utilities">
        <button id="theme-toggle" className="nav-icon-btn" aria-label="Toggle Theme" title="Toggle Theme" onClick={toggle}>
          <img src="/static/day-and-night.svg" alt="" />
        </button>
        <button className="nav-icon-btn" aria-label="Log out" title="Log out" onClick={() => void logout()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function TopNav(props: { active: NavPage; home: string; title: string; subtitle: ReactNode }) {
  return (
    <nav className="top-nav">
      <a href={props.home} className="brand-left">
        <img src="/static/flash.png" alt="Flash Logo" />
        <div>
          <div className="brand-title">{props.title}</div>
          <div className="brand-subtitle">{props.subtitle}</div>
        </div>
      </a>
      <NavButtons active={props.active} />
    </nav>
  );
}
