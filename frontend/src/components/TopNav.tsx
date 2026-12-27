import type { ReactNode } from 'react';
import { logout } from '../lib/api';
import { useTheme } from '../lib/theme';

export type NavPage = 'todo' | 'monitoring' | 'tutoring' | 'invoices' | 'finance';

const LINKS: { page: NavPage | 'docs'; href: string; label: string; title: string }[] = [
  { page: 'todo', href: '/todo', label: 'To Do', title: 'Crossroads To-Do Board' },
  { page: 'monitoring', href: '/monitoring', label: 'System Monitor', title: 'Flash Server Monitoring' },
  { page: 'tutoring', href: '/tutoring', label: 'Tutoring Calc', title: 'Open Tutoring Calculator Console' },
  { page: 'invoices', href: '/invoices', label: 'Invoices', title: 'Invoice Generator & History' },
  { page: 'finance', href: '/finance', label: 'Finance', title: 'Financial Dashboard & SimpleFIN' },
  { page: 'docs', href: '/api/docs', label: 'Docs', title: 'View Swagger API Documentation' },
];

export function NavButtons({ active }: { active: NavPage }) {
  const [, toggle] = useTheme();
  return (
    <div className="nav-actions">
      {LINKS.map((link) => (
        <a key={link.page} href={link.href} className={`nav-btn${link.page === active ? ' active' : ''}`} title={link.title}>
          {link.label}
        </a>
      ))}
      <button className="nav-btn" style={{ cursor: 'pointer' }} title="Sign out" onClick={() => void logout()}>
        Log out
      </button>
      <button id="theme-toggle" className="nav-btn" style={{ cursor: 'pointer' }} aria-label="Toggle Theme" title="Toggle Theme" onClick={toggle}>
        <img src="/static/day-and-night.svg" alt="Theme" className="theme-icon" />
      </button>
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
