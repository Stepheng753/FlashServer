import type { ReactNode } from 'react';

/** The title card under the top bar. Every page uses it, so they share one look and one height. */
export function PageHeader(props: { accent: string; icon: ReactNode; title: string; badges?: ReactNode; description: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head" style={{ borderLeftColor: props.accent }}>
      <div className="page-head-icon">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {props.icon}
        </svg>
      </div>
      <div className="page-head-text">
        <div className="page-head-title">
          <h1>{props.title}</h1>
          {props.badges}
        </div>
        <div className="page-head-description">{props.description}</div>
      </div>
      {props.children && <div className="page-head-side">{props.children}</div>}
    </header>
  );
}
