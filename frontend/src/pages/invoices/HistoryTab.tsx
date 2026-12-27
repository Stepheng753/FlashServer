import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { money } from '../../lib/format';
import type { Client, Filters, Invoice, Sender, Summary } from './types';

export interface RowActions {
  email: (id: number) => void;
  edit: (id: number) => void;
  duplicate: (id: number) => void;
  setStatus: (id: number, status: string) => void;
  remove: (id: number) => void;
}

interface Props {
  invoices: Invoice[] | null;
  summary: Summary | null;
  senders: Sender[];
  clients: Client[];
  filters: Filters;
  onFilters: (change: Partial<Filters>) => void;
  onReset: () => void;
  onRunRecurring: () => Promise<void>;
  actions: RowActions;
}

const STATUSES = ['all', 'draft', 'sent', 'paid', 'overdue', 'void'];

interface MenuState { id: number; status: string; anchor: DOMRect }

/** A single floating menu, so the table never clips it. */
function RowMenu({ menu, actions, onClose }: { menu: MenuState; actions: RowActions; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const r = menu.anchor;
    const top = r.bottom + 4 + el.offsetHeight > window.innerHeight ? r.top - el.offsetHeight - 4 : r.bottom + 4;
    el.style.top = `${Math.max(8, top)}px`;
    el.style.left = `${Math.max(8, r.right - el.offsetWidth)}px`;
  }, [menu]);
  useEffect(() => {
    document.addEventListener('click', onClose);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('click', onClose);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);
  return (
    <div ref={ref} id="row-menu" className="row-menu">
      <a href={`/invoices/${menu.id}/preview`} target="_blank">Preview</a>
      <a href={`/api/invoices/${menu.id}/pdf`}>Download PDF</a>
      <button type="button" onClick={() => actions.edit(menu.id)}>Edit</button>
      <button type="button" onClick={() => actions.duplicate(menu.id)}>Duplicate as draft</button>
      {menu.status !== 'paid' && <button type="button" onClick={() => actions.setStatus(menu.id, 'paid')}>Mark as paid</button>}
      <div className="menu-sep" />
      <button type="button" className="danger" onClick={() => actions.remove(menu.id)}>Delete</button>
    </div>
  );
}

function Metric({ title, value, footer, color }: { title: string; value: string; footer: string; color?: string }) {
  return (
    <div className="metric-card">
      <div className="metric-title">{title}</div>
      <div className="metric-value" style={color ? { color } : undefined}>{value}</div>
      <div className="metric-footer">{footer}</div>
    </div>
  );
}

export function HistoryTab({ invoices, summary, senders, clients, filters, onFilters, onReset, onRunRecurring, actions }: Props) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [checking, setChecking] = useState(false);
  const closeMenu = useRef(() => setMenu(null)).current;

  return (
    <>
      <div className="metrics-grid">
        <Metric title="Total Invoiced" value={money(summary?.total_invoiced)} footer="All time" />
        <Metric title="Outstanding Balance" value={money(summary?.outstanding)} footer="Sent and overdue" color="#ef4444" />
        <Metric title="Total Collected" value={money(summary?.paid)} footer="Paid invoices" color="#10b981" />
        <Metric title="Total Clients" value={String(summary?.total_clients ?? 0)} footer="Saved clients" />
      </div>

      <div className="filter-card">
        <div className="filter-row">
          <div className="search-box">
            <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input type="text" className="search-input flat-field" placeholder="Search invoice #, client, company or notes" value={filters.search} onChange={(e) => onFilters({ search: e.target.value })} />
          </div>
          <div className="status-chips">
            {STATUSES.map((s) => (
              <button key={s} className={`chip-btn${filters.status === s ? ' active' : ''}`} onClick={() => onFilters({ status: s })}>
                {s[0]!.toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <select className="filter-select flat-field" aria-label="Sender" value={filters.sender} onChange={(e) => onFilters({ sender: e.target.value })}>
            <option value="">All Senders / Companies</option>
            {senders.map((s) => <option key={s.id} value={s.id}>{s.name + (s.is_default ? ' (Default)' : '')}</option>)}
          </select>
          <select className="filter-select flat-field" aria-label="Client" value={filters.client} onChange={(e) => onFilters({ client: e.target.value })}>
            <option value="">All Clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input type="date" className="filter-select flat-field" title="Issued from" value={filters.start} onChange={(e) => onFilters({ start: e.target.value })} />
          <input type="date" className="filter-select flat-field" title="Issued to" value={filters.end} onChange={(e) => onFilters({ end: e.target.value })} />
          <button className="btn btn-ghost btn-sm" title="Clear all filters" onClick={onReset}>Reset</button>
          <span className="filter-spacer" />
          <button
            className="btn btn-ghost btn-sm"
            title="Check & generate recurring invoices due today"
            disabled={checking}
            onClick={async () => {
              setChecking(true);
              await onRunRecurring();
              setChecking(false);
            }}
          >
            {checking ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 1s linear infinite' }}>
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>{' '}
                Checking...
              </>
            ) : 'Run recurring check'}
          </button>
        </div>
      </div>

      <div className="table-card">
        <table className="data-table">
          <thead>
            <tr>
              <th>Invoice #</th><th>From</th><th>Client</th><th>Issue Date</th><th>Due Date</th>
              <th style={{ textAlign: 'right' }}>Total</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!invoices && <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 32 }}>Loading invoice records...</td></tr>}
            {invoices && !invoices.length && <tr><td colSpan={8} className="cell-empty">No invoices match these filters. Click <b>+ New Invoice</b> to create one.</td></tr>}
            {invoices?.map((inv) => (
              <tr key={inv.id}>
                <td className="cell-mono"><a className="inv-link" href={`/invoices/${inv.id}/preview`} target="_blank">{inv.invoice_number}</a></td>
                <td className="cell-muted">{inv.sender_name_snapshot}</td>
                <td className="cell-strong">{inv.client_name_snapshot}</td>
                <td className="cell-muted">{inv.issue_date}</td>
                <td className="cell-muted">{inv.due_date}</td>
                <td className="cell-mono cell-strong" style={{ textAlign: 'right' }}>{money(inv.total_amount)}</td>
                <td><span className={`status-badge ${inv.status}`}>{inv.status}</span></td>
                <td>
                  <div className="action-icons">
                    <button type="button" className="icon-btn" title="Email invoice" onClick={() => actions.email(inv.id)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="More actions"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenu(menu?.id === inv.id ? null : { id: inv.id, status: inv.status, anchor: e.currentTarget.getBoundingClientRect() });
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {menu && <RowMenu menu={menu} actions={actions} onClose={closeMenu} />}
    </>
  );
}
