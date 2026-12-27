import { formatPhone } from '../../lib/format';
import type { Client, Sender } from './types';

interface Props {
  senders: Sender[];
  clients: Client[];
  onAddSender: () => void;
  onEditSender: (s: Sender) => void;
  onDefaultSender: (s: Sender) => void;
  onDeleteSender: (s: Sender) => void;
  onAddClient: () => void;
  onEditClient: (c: Client) => void;
  onDeleteClient: (c: Client) => void;
}

const card = { background: 'var(--muted)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } as const;
const name = { fontSize: '0.95rem', color: 'var(--text-main)' };
const line = { fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 };
const address = { fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4, whiteSpace: 'pre-line' } as const;
const none = { color: 'var(--text-muted)', fontSize: '0.88rem' };
const intro = { fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: -8, marginBottom: 16 };

function Actions({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <button type="button" className="icon-btn" title={`Edit ${label}`} onClick={onEdit}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      </button>
      <button type="button" className="icon-btn danger" title={`Delete ${label}`} onClick={onDelete}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </button>
    </>
  );
}

export function EntitiesTab(p: Props) {
  return (
    <div className="entities-grid">
      <div>
        <div className="form-card">
          <div className="card-title">
            <span>Sender Profiles (Companies / Entities)</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={p.onAddSender}>+ Add Profile</button>
          </div>
          <p style={intro}>
            Manage business entities (e.g. Stephen Giang personal, Crossroads Tutoring, or consulting companies) with distinct contact details and remittance instructions.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!p.senders.length && <div style={none}>No sender profiles defined yet.</div>}
            {p.senders.map((s) => (
              <div key={s.id} style={card}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={name}>{s.name}</strong>
                    {Boolean(s.is_default) && <span className="status-badge paid" style={{ fontSize: '0.68rem' }}>Default</span>}
                  </div>
                  <div style={line}>{[s.email, formatPhone(s.phone), s.website].filter(Boolean).join(' • ')}</div>
                  {s.address && <div style={address}>{s.address}</div>}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {!s.is_default && (
                    <button type="button" className="btn btn-secondary btn-sm" title="Set as default sender" onClick={() => p.onDefaultSender(s)}>Make Default</button>
                  )}
                  <Actions label="Profile" onEdit={() => p.onEditSender(s)} onDelete={() => p.onDeleteSender(s)} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div>
        <div className="form-card">
          <div className="card-title">
            <span>Saved Clients</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={p.onAddClient}>+ Add Client</button>
          </div>
          <p style={intro}>Manage clients, addresses, and reusable recurring invoice presets.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!p.clients.length && <div style={none}>No clients saved yet.</div>}
            {p.clients.map((c) => (
              <div key={c.id} style={card}>
                <div>
                  <strong style={name}>{c.name}</strong>
                  <div style={line}>{[c.email, formatPhone(c.phone)].filter(Boolean).join(' • ')}</div>
                  {c.address && <div style={address}>{c.address}</div>}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Actions label="Client" onEdit={() => p.onEditClient(c)} onDelete={() => p.onDeleteClient(c)} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
