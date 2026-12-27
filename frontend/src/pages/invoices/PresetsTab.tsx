import { useState, type ReactNode } from 'react';
import type { Client, Preset } from './types';
import { scheduleText, totals } from './util';

interface Props {
  presets: Preset[];
  clients: Client[];
  onNew: () => void;
  onUse: (p: Preset) => void;
  onEdit: (id: number) => void;
  onDelete: (p: Preset) => void;
  onRunRecurring: () => Promise<void>;
}

export function filterPresets(presets: Preset[], client: string, type: string, search: string): Preset[] {
  const needle = search.toLowerCase().trim();
  return presets.filter(
    (p) =>
      (!client || String(p.client_id) === client) &&
      (type === 'all' || (type === 'recurring') === Boolean(p.is_recurring)) &&
      (!needle ||
        [p.preset_name, p.client_name, p.sender_name, ...(p.items ?? []).map((i) => i.description)].some((v) =>
          (v || '').toLowerCase().includes(needle),
        )),
  );
}

const Sep = () => <span className="sep">&middot;</span>;
const joined = (parts: ReactNode[]) => parts.map((part, i) => <span key={i}>{i > 0 && <Sep />}{part}</span>);

export function PresetsTab({ presets, clients, onNew, onUse, onEdit, onDelete, onRunRecurring }: Props) {
  const [client, setClient] = useState('');
  const [type, setType] = useState('all');
  const [search, setSearch] = useState('');
  const [running, setRunning] = useState(false);
  const shown = filterPresets(presets, client, type, search);
  const recurring = presets.filter((p) => p.is_recurring).length;

  return (
    <>
      <div className="section-head">
        <h2>
          Presets & Recurring{' '}
          <span className="count-text">
            <span>{presets.length} Template{presets.length === 1 ? '' : 's'}</span> &middot; <span>{recurring} Recurring</span>
          </span>
        </h2>
        <div className="section-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            title="Trigger recurring invoice check now"
            disabled={running}
            onClick={async () => {
              setRunning(true);
              await onRunRecurring();
              setRunning(false);
            }}
          >
            {running ? 'Running...' : 'Run check now'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onNew}>+ New preset</button>
        </div>
      </div>

      <div className="flat-filters">
        <select className="form-select flat-field" aria-label="Preset client" value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">All Clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="form-select flat-field" aria-label="Preset type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">All presets</option>
          <option value="recurring">Recurring only</option>
          <option value="templates">On-demand only</option>
        </select>
        <input type="text" className="form-input flat-field grow" placeholder="Search presets" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="preset-list">
        {!shown.length && <div className="cell-empty">No presets match these filters. Click <b>+ New preset</b> to create one.</div>}
        {shown.map((p) => {
          const items = p.items ?? [];
          const { total } = totals(items, p.discount_amount, p.tax_rate);
          return (
            <div className="preset-row" key={p.id}>
              <div>
                <div className="preset-title">{p.preset_name}</div>
                <div className="preset-meta">
                  {joined([
                    ...(p.is_recurring ? [<span className="on">{scheduleText(p)}</span>, 'Creates a draft'] : ['On-demand template']),
                    `Due in ${p.default_due_days || 0} days`,
                  ])}
                </div>
                <div className="preset-meta">
                  {joined([
                    p.client_name || `Client #${p.client_id}`,
                    ...(p.sender_name ? [p.sender_name] : []),
                    ...(p.is_recurring && p.last_generated_date ? [`Last generated ${p.last_generated_date}`] : []),
                  ])}
                </div>
              </div>
              <div className="preset-lines">
                {!items.length && <div className="preset-line"><span className="qty">No line items</span></div>}
                {items.map((it, i) => (
                  <div className="preset-line" key={i}>
                    {it.description}
                    <span className="qty">{it.hours_calendar ? 'calendar hours' : it.quantity} &times; ${Number(it.unit_price).toFixed(2)}</span>
                  </div>
                ))}
              </div>
              <div className="preset-total">{items.some((i) => i.hours_calendar) ? 'varies' : `$${total.toFixed(2)}`}</div>
              <div className="preset-actions">
                <button type="button" className="btn btn-ghost btn-sm" title="Create an invoice from this preset" onClick={() => onUse(p)}>Use in builder &rarr;</button>
                <button type="button" className="icon-btn" title="Edit preset" onClick={() => onEdit(p.id)}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
                <button type="button" className="icon-btn danger" title="Delete preset" onClick={() => onDelete(p)}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
