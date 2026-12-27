import { useRef, useState, type FormEvent } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { Modal } from './Modal';
import { RichEditor } from './RichEditor';
import type { Client, Notify, Preset, Sender } from './types';
import { itemFields, todayIso } from './util';

interface Row { key: number; desc: string; qty: string; price: string; hours: string }

let nextKey = 1;
const newRow = (desc = '', qty: number | string = 1, price: number | string = 0, hours = ''): Row => ({
  key: nextKey++, desc, qty: String(qty), price: String(price), hours,
});

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface Props {
  preset: Preset | null;
  senders: Sender[];
  clients: Client[];
  hoursSources: string[];
  notify: Notify;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function PresetModal({ preset: p, senders, clients, hoursSources, notify, onClose, onSaved }: Props) {
  const defaultSender = senders.find((s) => s.is_default) || senders[0];
  const [sender, setSender] = useState(String((p ? p.sender_id : defaultSender?.id) || ''));
  const [client, setClient] = useState(String(p?.client_id || ''));
  const [name, setName] = useState(p?.preset_name ?? '');
  const [due, setDue] = useState(String(p?.default_due_days ?? 14));
  const [discount, setDiscount] = useState(Number(p?.discount_amount || 0).toFixed(2));
  const [tax, setTax] = useState(Number(p?.tax_rate || 0).toFixed(1));
  const [payment, setPayment] = useState(p?.payment_instructions || '');
  const [notes, setNotes] = useState(p?.notes || '');
  const [hoursRange, setHoursRange] = useState(p?.hours_range || 'last_month');
  const [rows, setRows] = useState<Row[]>(() =>
    p?.items?.length
      ? p.items.map((it) => {
          const f = itemFields(it);
          return newRow(f.description, f.quantity, f.price, it.hours_calendar || '');
        })
      : [newRow()],
  );
  const recurringPreset = Boolean(p?.is_recurring);
  const [recurring, setRecurring] = useState(recurringPreset);
  const [type, setType] = useState((recurringPreset && p?.recurrence_type) || 'monthly');
  const [monthDay, setMonthDay] = useState(recurringPreset && p?.recurrence_type === 'monthly' ? String(p.recurrence_day || 1) : '1');
  const [weekDay, setWeekDay] = useState(recurringPreset && p?.recurrence_type !== 'monthly' ? String(p?.recurrence_day ?? 4) : '4');
  const [startDate, setStartDate] = useState(recurringPreset ? p?.recurrence_start_date || '' : todayIso());
  const [email, setEmail] = useState({ to: p?.email_to || '', cc: p?.email_cc || '', subject: p?.email_subject || '' });
  const message = useRef<HTMLDivElement>(null);
  const tbody = useRef<HTMLTableSectionElement>(null);

  const update = (key: number, change: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const remove = (key: number) =>
    setRows((all) => {
      const rest = all.filter((r) => r.key !== key);
      return rest.length ? rest : [newRow()];
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sender) return notify('Please select a sender profile.', 'error');
    if (!client) return notify('Please select a client.', 'error');
    const bad = rows.findIndex((r) => !r.hours && !(parseFloat(r.qty) > 0));
    if (bad >= 0) {
      notify('Each line needs a quantity above 0, or a calendar for its hours.', 'error');
      tbody.current?.querySelectorAll<HTMLInputElement>('.modal-item-qty')[bad]?.focus();
      return;
    }
    const items = rows
      .filter((r) => r.desc.trim())
      .map((r) => ({
        description: r.desc.trim(),
        quantity: parseFloat(r.qty) || 1,
        unit_price: parseFloat(r.price) || 0,
        ...(r.hours && { hours_calendar: r.hours }),
      }));
    const payload = {
      client_id: parseInt(client),
      sender_id: parseInt(sender),
      preset_name: name.trim(),
      default_due_days: parseInt(due) || 14,
      discount_amount: parseFloat(discount) || 0,
      tax_rate: parseFloat(tax) || 0,
      payment_instructions: payment.trim(),
      notes: notes.trim(),
      items,
      is_recurring: recurring,
      recurrence_type: type,
      recurrence_day: type === 'monthly' ? parseInt(monthDay) || 1 : parseInt(weekDay) || 0,
      recurrence_start_date: startDate,
      auto_status: 'draft',
      hours_range: hoursRange,
      email_to: email.to.trim(),
      email_cc: email.cc.trim(),
      email_subject: email.subject.trim(),
      email_message: message.current?.innerHTML ?? '',
    };
    try {
      const res = await apiFetch(p ? `/api/invoices/presets/${p.id}` : '/api/invoices/presets', jsonInit(p ? 'PUT' : 'POST', payload));
      const data = await res.json();
      if (!data.success) return notify(data.error || 'Failed to save preset', 'error');
      const text = `${items.length} line item${items.length === 1 ? '' : 's'}`;
      notify(recurring ? `Recurring schedule saved for "${payload.preset_name}" (${text})!` : `Preset "${payload.preset_name}" saved with ${text}!`);
      onClose();
      await onSaved();
    } catch {
      notify('Error saving preset', 'error');
    }
  };

  const small = { padding: '4px 8px', fontSize: '0.82rem' };

  return (
    <Modal id="modal-preset" title={p ? `Edit Preset: ${p.preset_name}` : 'Create Preset / Schedule'} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <div className="form-row-2">
          <div className="form-group">
            <label className="form-label">From (Sender Profile)*</label>
            <select className="form-select" required value={sender} onChange={(e) => setSender(e.target.value)}>
              <option value="">-- Choose Sender Profile --</option>
              {senders.map((s) => <option key={s.id} value={s.id}>{s.name + (s.is_default ? ' (Default)' : '')}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Bill To (Client)*</label>
            <select className="form-select" required value={client} onChange={(e) => setClient(e.target.value)}>
              <option value="">-- Choose Client --</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Preset Name*</label>
          <input type="text" className="form-input" required placeholder="e.g. Weekly 2hr Tutoring, Standard Retainer" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="form-row-3">
          <div className="form-group">
            <label className="form-label">Default Due Days</label>
            <input type="number" className="form-input" min="0" value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Discount ($)</label>
            <input type="number" className="form-input" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Tax Rate (%)</label>
            <input type="number" className="form-input" min="0" step="0.1" value={tax} onChange={(e) => setTax(e.target.value)} />
          </div>
        </div>

        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label className="form-label" style={{ margin: 0 }}>Preset Line Items</label>
            <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '2px 8px', fontSize: '0.74rem' }} onClick={() => setRows((r) => [...r, newRow()])}>+ Add Line Item</button>
          </div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflowX: 'auto', background: 'var(--bg-hover)' }}>
            <table className="table" style={{ margin: 0, fontSize: '0.84rem' }}>
              <thead>
                <tr>
                  <th style={{ padding: '6px 10px' }}>Description</th>
                  <th style={{ width: 210, padding: '6px 8px' }}>Qty</th>
                  <th style={{ width: 95, padding: '6px 8px' }}>Rate ($)</th>
                  <th style={{ width: 85, textAlign: 'right', padding: '6px 8px' }}>Total</th>
                  <th style={{ width: 36, textAlign: 'center', padding: '6px 4px' }} />
                </tr>
              </thead>
              <tbody ref={tbody}>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <td style={{ padding: '4px 6px' }}>
                      <input type="text" className="form-input modal-item-desc" style={small} placeholder="Description..." required value={row.desc} onChange={(e) => update(row.key, { desc: e.target.value })} />
                    </td>
                    <td style={{ padding: '4px 6px' }}>
                      <div className="qty-cell">
                        <input type="number" className="form-input modal-item-qty" step="any" style={{ padding: '4px 6px', fontSize: '0.82rem', textAlign: 'center', display: row.hours ? 'none' : undefined }} value={row.qty} onChange={(e) => update(row.key, { qty: e.target.value })} />
                        {row.hours && (
                          <select className="form-select modal-item-hours" title="Quantity comes from this calendar's hours" style={{ height: 32, minWidth: 120, padding: '0 24px 0 8px', fontSize: '0.8rem' }} value={row.hours} onChange={(e) => update(row.key, { hours: e.target.value })}>
                            <option value="">Manual</option>
                            <option value="__all__">All</option>
                            {hoursSources.map((n) => <option key={n} value={n}>{n}</option>)}
                            {row.hours !== '__all__' && !hoursSources.includes(row.hours) && <option value={row.hours}>{row.hours} (not configured)</option>}
                          </select>
                        )}
                        <button type="button" className={`qty-cal-btn${row.hours ? ' active' : ''}`} title="Fill quantity from calendar hours" onClick={() => update(row.key, { hours: row.hours ? '' : hoursSources[0] || '__all__' })}>
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
                          </svg>
                        </button>
                      </div>
                    </td>
                    <td style={{ padding: '4px 6px' }}>
                      <input type="number" className="form-input modal-item-price" style={{ padding: '4px 6px', fontSize: '0.82rem', textAlign: 'right' }} min="0" step="0.01" required value={row.price} onChange={(e) => update(row.key, { price: e.target.value })} />
                    </td>
                    <td className="modal-item-total" style={{ padding: '4px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 600 }}>
                      {row.hours ? 'auto' : `$${((parseFloat(row.qty) || 0) * (parseFloat(row.price) || 0)).toFixed(2)}`}
                    </td>
                    <td style={{ padding: 4, textAlign: 'center' }}>
                      <button type="button" className="item-remove-btn modal-item-del" title="Remove" style={{ padding: 2 }} onClick={() => remove(row.key)}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.some((r) => r.hours) && (
            <div style={{ display: 'flex', marginTop: 8, alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <label className="form-label" htmlFor="modal-preset-hours-range" style={{ margin: 0, whiteSpace: 'nowrap' }}>Calendar hours period</label>
              <select id="modal-preset-hours-range" className="form-select" style={{ maxWidth: 200 }} value={hoursRange} onChange={(e) => setHoursRange(e.target.value)}>
                <option value="last_month">Last month</option>
                <option value="last_week">Last week (Mon-Sun)</option>
                <option value="month">This month</option>
                <option value="week">This week</option>
              </select>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Measured from the day the invoice is generated.</span>
            </div>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Payment Instructions (Remittance)</label>
          <textarea className="form-textarea" rows={2} placeholder="Preset remittance instructions..." value={payment} onChange={(e) => setPayment(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Notes & Terms</label>
          <textarea className="form-textarea" rows={2} placeholder="Preset notes and terms..." value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <details className="fold" open={recurringPreset || undefined}>
          <summary>Recurring schedule<span className="fold-hint">Auto-generate on a schedule</span></summary>
          <div className="fold-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <input type="checkbox" id="modal-preset-is-recurring" style={{ width: 16, height: 16, cursor: 'pointer' }} checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
              <label htmlFor="modal-preset-is-recurring" style={{ fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer', color: 'var(--text-main)' }}>
                Make Recurring Invoice (Auto-generate on schedule)
              </label>
            </div>
            {recurring && (
              <div style={{ background: 'var(--bg-hover)', padding: 12, borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
                <div className="form-row-2">
                  <div className="form-group" style={{ marginBottom: 10 }}>
                    <label className="form-label">Frequency</label>
                    <select className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
                      <option value="monthly">Monthly (e.g. 1st of every month)</option>
                      <option value="biweekly">Bi-weekly (Every other week)</option>
                      <option value="weekly">Weekly (Every week)</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 10 }}>
                    <label className="form-label">Recurrence Date / Day</label>
                    {type === 'monthly' ? (
                      <select className="form-select" value={monthDay} onChange={(e) => setMonthDay(e.target.value)}>
                        {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>Every {d}{d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'} of the month</option>
                        ))}
                        <option value={31}>Last day of the month</option>
                      </select>
                    ) : (
                      <select className="form-select" value={weekDay} onChange={(e) => setWeekDay(e.target.value)}>
                        {WEEKDAYS.map((d, i) => <option key={d} value={i}>{type === 'biweekly' ? `Every other ${d}` : `Every ${d}`}</option>)}
                      </select>
                    )}
                  </div>
                </div>
                <div className="form-row-2" style={{ marginTop: 4 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Starting Reference Date</label>
                    <input type="date" className="form-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Creates</label>
                    <div className="field-hint" style={{ marginTop: 10 }}>A draft for review. Nothing is sent automatically.</div>
                  </div>
                </div>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: '8px 0 0 0' }}>
                  The daily recurring cron check will auto-generate the invoice with sequential invoice numbering on matching schedule dates.
                </p>
              </div>
            )}
          </div>
        </details>

        <details className="fold" open={Boolean(p?.email_to || p?.email_cc || p?.email_subject || p?.email_message) || undefined}>
          <summary>Email draft<span className="fold-hint">Pre-fills the Send window</span></summary>
          <div className="fold-body">
            <div className="form-group">
              <label className="form-label">To</label>
              <input type="text" className="form-input" placeholder="Leave blank to use the client's email" value={email.to} onChange={(e) => setEmail({ ...email, to: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">CC</label>
              <input type="text" className="form-input" placeholder="Separate multiple addresses with commas" value={email.cc} onChange={(e) => setEmail({ ...email, cc: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Subject</label>
              <input type="text" className="form-input" placeholder="Invoice {invoice_number} from {sender_name}" value={email.subject} onChange={(e) => setEmail({ ...email, subject: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Message</label>
              <RichEditor editorRef={message} initialHtml={p?.email_message || ''} placeholder="Leave blank to use the default message" />
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: 0 }}>
              {'Filled in per invoice: {client_name} {sender_name} {invoice_number} {total} {issue_date} {due_date} {month} {last_month} {year}. '}
              The sender profile's email signature is added below the message.
            </p>
          </div>
        </details>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save preset</button>
        </div>
      </form>
    </Modal>
  );
}
