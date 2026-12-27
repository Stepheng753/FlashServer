import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatPhone } from '../../lib/format';
import type { Client, Preset, Sender } from './types';
import { withSender, newLine, type Form, type Line } from './useBuilder';
import { addDays, presetOptionLabel, totals } from './util';

interface Props {
  form: Form;
  senders: Sender[];
  clients: Client[];
  presetsVersion: number;
  onChange: (patch: Partial<Form>) => void;
  onForm: (update: (f: Form) => Form) => void;
  onApplyPreset: (p: Preset) => void;
  onSave: () => void;
  onReset: () => void;
  onBack: () => void;
}

const contact = (r: { email?: string; phone?: string } | undefined) =>
  r ? [r.email, formatPhone(r.phone)].filter(Boolean).join(' • ') : '';

export function BuilderTab({ form, senders, clients, presetsVersion, onChange, onForm, onApplyPreset, onSave, onReset, onBack }: Props) {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [selected, setSelected] = useState('');
  const sender = senders.find((s) => String(s.id) === form.sender);
  const client = clients.find((c) => String(c.id) === form.client);
  const { subtotal, total } = totals(
    form.lines.map((l) => ({ quantity: l.qty, unit_price: l.price })),
    parseFloat(form.discount),
    parseFloat(form.tax),
  );

  useEffect(() => {
    setSelected('');
    setPresets([]);
    if (!form.client) return;
    let current = true;
    apiFetch(`/api/invoices/presets/${form.client}`)
      .then((r) => r.json())
      .then((list) => current && setPresets(Array.isArray(list) ? list : []))
      .catch((e) => console.error('Error fetching client presets:', e));
    return () => {
      current = false;
    };
  }, [form.client, presetsVersion]);

  const apply = (id: string) => {
    const preset = presets.find((p) => String(p.id) === id);
    if (preset) onApplyPreset(preset);
  };
  const setLine = (key: number, patch: Partial<Line>) => onForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  return (
    <>
      <button type="button" className="back-link" onClick={onBack}>&larr; Invoice History</button>
      <div className="builder-grid">
        <div>
          <div className="flat-section">
            <div className="card-title">
              <span>Parties</span>
              <span className={`status-badge ${form.mode.status}`}>{form.mode.label}</span>
            </div>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="builder-sender-id">From (Company / Profile)*</label>
                <select
                  id="builder-sender-id"
                  className="form-select"
                  value={form.sender}
                  onChange={(e) => {
                    const id = e.target.value;
                    onForm((f) => withSender({ ...f, sender: id }, senders.find((s) => String(s.id) === id)));
                  }}
                >
                  {!sender && <option value="" />}
                  {senders.map((s) => <option key={s.id} value={s.id}>{s.name + (s.is_default ? ' (Default)' : '')}</option>)}
                </select>
                <div className="field-hint">{contact(sender)}</div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="builder-client-id">Bill To (Client)*</label>
                <select id="builder-client-id" className="form-select" value={form.client} onChange={(e) => onChange({ client: e.target.value })}>
                  <option value="">-- Choose saved client or type custom name below --</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <div className="field-hint">{contact(client)}</div>
              </div>
            </div>
            {client && (
              <div className="preset-bar" style={{ display: 'flex' }}>
                <div>
                  <label className="form-label">Client Preset:</label>
                  <select
                    className="form-select"
                    aria-label="Client preset"
                    value={selected}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      apply(e.target.value);
                    }}
                  >
                    <option value="">{presets.length ? 'Choose a preset...' : 'No presets saved for this client yet'}</option>
                    {presets.map((p) => <option key={p.id} value={p.id}>{presetOptionLabel(p)}</option>)}
                  </select>
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => apply(selected)}>Apply preset</button>
              </div>
            )}
          </div>

          <div className="flat-section">
            <div className="card-title">Invoice Details</div>
            <div className="form-row-3">
              <div className="form-group">
                <label className="form-label">Invoice #</label>
                <input type="text" className="form-input" placeholder="INV-2026-001" value={form.number} onChange={(e) => onChange({ number: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Issue Date</label>
                <input type="date" className="form-input" value={form.issue} onChange={(e) => onChange({ issue: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Due Date</label>
                <input type="date" className="form-input" value={form.due} onChange={(e) => onChange({ due: e.target.value })} />
                <div className="due-presets-bar">
                  {[0, 7, 14, 15, 30].map((days) => (
                    <button key={days} type="button" className="due-preset-btn" onClick={() => onForm((f) => ({ ...f, due: addDays(f.issue, days) }))}>
                      {days ? `+${days}d` : 'Receipt'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="form-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="builder-status">Status</label>
                <select id="builder-status" className="form-select" value={form.status} onChange={(e) => onChange({ status: e.target.value })}>
                  <option value="draft">Draft</option>
                  <option value="sent">Sent</option>
                  <option value="paid">Paid</option>
                  <option value="void">Void</option>
                  {form.status === 'overdue' && <option value="overdue">Overdue</option>}
                </select>
              </div>
            </div>
          </div>

          <div className="flat-section">
            <div className="card-title">
              <span>Itemized Line Items</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}>+ Add Item</button>
            </div>
            <table className="builder-items-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th style={{ width: 90, textAlign: 'right' }}>Qty/Hrs</th>
                  <th style={{ width: 110, textAlign: 'right' }}>Rate ($)</th>
                  <th style={{ width: 110, textAlign: 'right' }}>Amount ($)</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {!form.lines.length && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24, fontStyle: 'italic' }}>
                      No line items. Click <b>+ Add Item</b> to add a service or product.
                    </td>
                  </tr>
                )}
                {form.lines.map((line) => (
                  <tr key={line.key}>
                    <td><input type="text" className="form-input item-desc-input" placeholder="Item or service description..." required value={line.desc} onChange={(e) => setLine(line.key, { desc: e.target.value })} /></td>
                    <td><input type="number" className="form-input item-num-input item-qty" min="0.01" step="any" required value={line.qty} onChange={(e) => setLine(line.key, { qty: e.target.value })} /></td>
                    <td><input type="number" className="form-input item-num-input item-price" min="0" step="0.01" required value={line.price} onChange={(e) => setLine(line.key, { price: e.target.value })} /></td>
                    <td className="item-amount-display" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      ${((parseFloat(line.qty) || 0) * (parseFloat(line.price) || 0)).toFixed(2)}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button type="button" className="item-remove-btn" title="Remove line item" onClick={() => onForm((f) => ({ ...f, lines: f.lines.filter((l) => l.key !== line.key) }))}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flat-section">
            <div className="card-title">Remittance & Terms</div>
            <div className="form-group">
              <label className="form-label">Payment Instructions</label>
              <textarea className="form-textarea" rows={3} placeholder="Zelle, Venmo, Direct Deposit, or Bank Wire details..." value={form.payment} onChange={(e) => onChange({ payment: e.target.value })} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Notes & Terms</label>
              <textarea className="form-textarea" rows={2} placeholder="Thank you for your business!" value={form.notes} onChange={(e) => onChange({ notes: e.target.value })} />
            </div>
          </div>
        </div>

        <div>
          <div className="summary-col">
            <div className="card-title">Summary</div>
            <div className="summary-box">
              <div className="summary-line"><span>Subtotal:</span><span className="mono">${subtotal.toFixed(2)}</span></div>
              <div className="summary-line">
                <span>Discount ($):</span>
                <input type="number" className="form-input" aria-label="Discount" min="0" step="0.01" value={form.discount} onChange={(e) => onChange({ discount: e.target.value })} />
              </div>
              <div className="summary-line">
                <span>Tax Rate (%):</span>
                <input type="number" className="form-input" aria-label="Tax rate" min="0" step="0.1" value={form.tax} onChange={(e) => onChange({ tax: e.target.value })} />
              </div>
              <div className="summary-line grand"><span>Total</span><span className="mono">${total.toFixed(2)}</span></div>
            </div>
            <div className="summary-actions">
              <label className="check-row">
                <input type="checkbox" checked={form.downloadPdf} onChange={(e) => onChange({ downloadPdf: e.target.checked })} />
                <span>Download PDF after saving</span>
              </label>
              <button type="button" className="btn btn-primary" onClick={onSave}>Save as Draft</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>Cancel / Reset</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
