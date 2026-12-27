import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { Modal } from './Modal';
import { PaystubModal } from './PaystubModal';
import type { Budget, BudgetItem, Notify, Paystub } from './types';
import { formatCurrency, monthlyAmount, moveId } from './util';

/** Portal links open only as web or mail addresses, never javascript: or data: URLs. */
export const safeUrl = (url: string) => (/^(https?:|mailto:)/i.test(url) ? url : `https://${url.replace(/^[a-z][a-z0-9+.-]*:/i, '')}`);

const svg = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

interface RowActions { edit: (item: BudgetItem) => void; toggle: (id: number) => void; remove: (id: number) => void; paystub: (p: Paystub) => void }

function Row({ item, actions, dragging, onDragStart, onDragEnd }: { item: BudgetItem; actions: RowActions; dragging: boolean; onDragStart: (e: DragEvent) => void; onDragEnd: () => void }) {
  const income = item.category === 'income';
  const noun = income ? 'Income' : 'Expense';
  const [draggable, setDraggable] = useState(false);
  return (
    <div
      className={`budget-item-row${item.is_active ? '' : ' inactive'}${dragging ? ' dragging' : ''}`}
      data-id={item.id}
      draggable={draggable}
      // Only start a drag from the handle, which keeps links and text selection working
      onMouseDown={(e) => setDraggable(Boolean((e.target as HTMLElement).closest('.drag-handle')))}
      onDragStart={onDragStart}
      onDragEnd={() => {
        setDraggable(false);
        onDragEnd();
      }}
    >
      <span className="drag-handle" title="Drag to reorder">
        <svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden="true">
          {[3, 9, 15].flatMap((cy) => [3, 9].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" />))}
        </svg>
      </span>
      <div className="budget-item-left">
        <div className="budget-item-name-row">
          {!income && item.portal_url ? (
            <a href={safeUrl(item.portal_url)} target="_blank" rel="noopener noreferrer" className="budget-item-name link-title" title={`Open ${item.name} portal in new tab`}>
              {item.name}
              <svg {...svg} width="12" height="12" strokeWidth={2.5} style={{ opacity: 0.6, marginLeft: 2 }}>
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </a>
          ) : (
            <span className="budget-item-name">{item.name}</span>
          )}
        </div>
        {income ? (
          <div className="budget-item-tags-row">
            <span className={`acct-badge ${item.tax_status === 'pre-tax' ? 'badge-retirement' : 'badge-savings'}`} style={{ fontSize: '0.68rem', padding: '2px 6px' }}>
              {item.tax_status === 'pre-tax' ? 'Pre-Tax' : 'Take-Home'}
            </span>
            {item.frequency && <span className="acct-mask" style={{ fontSize: '0.7rem', textTransform: 'capitalize' }}>{item.frequency}</span>}
            {item.details != null && (
              <button className="icon-btn" style={{ width: 'auto', height: 24, padding: '0 8px', fontSize: '0.72rem', fontWeight: 600, gap: 4 }} title="View Pay Statement Breakdown" onClick={() => actions.paystub(item.details!)}>
                <svg {...svg} width="12" height="12">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" />
                </svg>{' '}
                Paystub Details
              </button>
            )}
          </div>
        ) : (
          item.due_date && (
            <div className="budget-item-tags-row">
              <span className="acct-badge badge-checking" style={{ fontSize: '0.68rem', padding: '2px 6px' }}>📅 Due: {item.due_date}</span>
            </div>
          )
        )}
        {item.notes && <div className="budget-item-notes">{item.notes}</div>}
      </div>
      <div className="budget-item-right">
        <div>
          <div className={`budget-item-amount ${income ? 'positive' : 'negative'}`}>{income ? '+' : '-'}{formatCurrency(item.amount)}</div>
          <div className="budget-item-period">/ month</div>
        </div>
        <div className="budget-item-actions">
          <button type="button" className="icon-btn" title={`Edit ${noun}`} onClick={() => actions.edit(item)}>
            <svg {...svg}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
          </button>
          <button type="button" className="icon-btn warning" title={`${item.is_active ? 'Disable' : 'Enable'} ${noun}`} onClick={() => actions.toggle(item.id)}>
            {item.is_active ? (
              <svg {...svg}><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>
            ) : (
              <svg {...svg} stroke="#10b981"><polygon points="5 3 19 12 5 21 5 3" /></svg>
            )}
          </button>
          <button type="button" className="icon-btn danger" title={`Delete ${noun}`} onClick={() => actions.remove(item.id)}>
            <svg {...svg}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

/** A list whose rows can be dragged into a new order. */
function List({ items, empty, actions, onReorder }: { items: BudgetItem[]; empty: string; actions: RowActions; onReorder: (ids: number[]) => void }) {
  const [order, setOrder] = useState<string[]>(() => items.map((i) => String(i.id)));
  const [dragging, setDragging] = useState<string | null>(null);
  useEffect(() => setOrder(items.map((i) => String(i.id))), [items]);
  const sorted = order.map((id) => items.find((i) => String(i.id) === id)).filter((i): i is BudgetItem => Boolean(i));
  const shown = sorted.length === items.length ? sorted : items;

  return (
    <div
      className="budget-items-list"
      onDragOver={(e) => {
        if (!dragging) return;
        e.preventDefault();
        const after = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.budget-item-row')).find((row) => {
          const box = row.getBoundingClientRect();
          return row.dataset.id !== dragging && e.clientY < box.top + box.height / 2;
        });
        setOrder((o) => {
          const next = moveId(o, dragging, after?.dataset.id ?? null);
          return next.join() === o.join() ? o : next;
        });
      }}
      onDrop={(e) => e.preventDefault()}
    >
      {!items.length && <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)', fontSize: '0.85rem' }}>{empty}</div>}
      {shown.map((item) => (
        <Row
          key={item.id}
          item={item}
          actions={actions}
          dragging={dragging === String(item.id)}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(item.id));
            window.setTimeout(() => setDragging(String(item.id)), 0);
          }}
          onDragEnd={() => {
            setDragging(null);
            onReorder(order.map(Number));
          }}
        />
      ))}
    </div>
  );
}

function ItemModal({ item, type, notify, onClose, onSaved }: { item: BudgetItem | null; type: string; notify: Notify; onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState({
    category: (item?.category ?? type) as string,
    tax: item?.tax_status || 'post-tax',
    name: item?.name ?? '',
    frequency: item?.frequency || 'monthly',
    raw: item ? String(item.raw_amount || item.amount) : '',
    due: item ? item.due_date || '' : type === 'expense' ? '1st of month' : '',
    portal: item?.portal_url || '',
    notes: item?.notes || '',
  });
  const bind = (key: keyof typeof values) => ({
    id: `bgt-${key}`,
    className: 'form-control',
    value: values[key],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })),
  });
  const monthly = monthlyAmount(values.raw, values.frequency);

  const save = async () => {
    const name = values.name.trim();
    if (!name) return notify('Please provide a name', 'error');
    if (Number.isNaN(parseFloat(values.raw))) return notify('Please enter a valid amount', 'error');
    const payload = {
      id: item?.id ?? null,
      category: values.category,
      tax_status: values.tax,
      name,
      amount: parseFloat(monthly.toFixed(2)),
      frequency: values.frequency,
      raw_amount: parseFloat(values.raw),
      due_date: values.category === 'expense' ? values.due.trim() : '',
      portal_url: values.portal.trim(),
      notes: values.notes.trim(),
    };
    try {
      const data = await (await apiFetch('/api/finance/budget/item', jsonInit('POST', payload))).json();
      if (!data.success) return notify(data.error || 'Failed to save item', 'error');
      notify('Budget item saved!');
      onClose();
      onSaved();
    } catch (e) {
      notify(`Save error: ${(e as Error).message}`, 'error');
    }
  };

  const field = (label: string, key: keyof typeof values, control: ReactNode, help?: ReactNode) => (
    <div className="form-group">
      <label htmlFor={`bgt-${key}`}>{label}</label>
      {control}
      {help}
    </div>
  );
  const pair = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 };

  return (
    <Modal
      id="budget-modal"
      title={item ? `Edit: ${item.name}` : type === 'income' ? 'Add Income Stream' : 'Add Recurring Expense'}
      width={540}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => void save()}>Save Item</button>
        </>
      }
    >
      <div style={pair}>
        {field('Category', 'category', <select {...bind('category')}><option value="income">Income Stream</option><option value="expense">Expense / Recurring Bill</option></select>)}
        {field('Tax Status', 'tax', <select {...bind('tax')}><option value="post-tax">Post-Tax (Take-Home)</option><option value="pre-tax">Pre-Tax (Gross)</option></select>)}
      </div>
      {field('Item / Source Name *', 'name', <input type="text" placeholder="e.g. ASH, Rocket Mortgage, SDG&E" {...bind('name')} />)}
      <div style={pair}>
        {field('Amount per Payment ($) *', 'raw', <input type="number" step="0.01" placeholder="2048.27" {...bind('raw')} />, (
          <div className="form-help">
            Monthly equivalent: <strong>${monthly.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          </div>
        ))}
        {field('Frequency / Schedule', 'frequency', (
          <select {...bind('frequency')}>
            <option value="monthly">Monthly</option><option value="biweekly">Biweekly (Every 2 wks)</option>
            <option value="weekly">Weekly</option><option value="annual">Annual</option>
          </select>
        ))}
      </div>
      {values.category === 'expense' && field('Due Date', 'due', <input type="text" placeholder="e.g. 1st of month, 9th" {...bind('due')} />)}
      {field('Payment Portal / Login URL', 'portal', <input type="url" placeholder="https://rocket.com/mortgage/servicing" {...bind('portal')} />)}
      {field('Notes & Details', 'notes', <input type="text" placeholder="Notes, account number, or breakdown summary" {...bind('notes')} />)}
    </Modal>
  );
}

interface Props { budget: Budget | null; notify: Notify; reload: () => Promise<void>; escape: number }

export function BudgetSection({ budget, notify, reload, escape }: Props) {
  const [editing, setEditing] = useState<{ item: BudgetItem | null; type: string } | null>(null);
  const [paystub, setPaystub] = useState<Paystub | null>(null);
  useEffect(() => {
    setEditing(null);
    setPaystub(null);
  }, [escape]);

  const actions: RowActions = {
    edit: (item) => setEditing({ item, type: item.category }),
    paystub: setPaystub,
    toggle: async (id) => {
      try {
        const data = await (await apiFetch(`/api/finance/budget/toggle/${id}`, { method: 'POST' })).json();
        if (data.success) await reload();
      } catch {
        /* the next load shows the real state */
      }
    },
    remove: async (id) => {
      if (!confirm('Are you sure you want to delete this budget item?')) return;
      try {
        const data = await (await apiFetch(`/api/finance/budget/item/${id}`, { method: 'DELETE' })).json();
        if (!data.success) return notify(data.error || 'Failed to delete', 'error');
        notify('Budget item deleted', 'info');
        await reload();
      } catch (e) {
        notify(`Delete error: ${(e as Error).message}`, 'error');
      }
    },
  };

  const reorder = async (ids: number[]) => {
    try {
      const data = await (await apiFetch('/api/finance/budget/reorder', jsonInit('POST', { ids }))).json();
      if (!data.success) throw new Error(data.error || 'Failed to save order');
    } catch (err) {
      notify(`Could not save order: ${(err as Error).message}`, 'error');
      await reload();
    }
  };

  const incomes = budget?.incomes ?? [];
  const expenses = budget?.expenses ?? [];
  const flow = budget?.net_monthly_cash_flow ?? 0;

  return (
    <div className="budget-section">
      <div className="budget-header">
        <div>
          <h2>Monthly Cash Flow & Budget Planning</h2>
          <p>Normalized take-home income streams, biweekly paystub breakdowns, and recurring obligations</p>
        </div>
        <div className="budget-actions">
          <button className="btn btn-outline" onClick={() => setEditing({ item: null, type: 'income' })}>+ Add Income</button>
          <button className="btn btn-primary" onClick={() => setEditing({ item: null, type: 'expense' })}>+ Add Expense</button>
        </div>
      </div>
      <div className="budget-kpis-grid">
        <div className="budget-kpi-card">
          <div className="budget-kpi-label">Take-Home Monthly Income</div>
          <div className="budget-kpi-val positive">{formatCurrency(budget?.total_monthly_income_posttax)}</div>
          <div className="budget-kpi-sub">+ {formatCurrency(budget?.total_monthly_income_pretax)}/mo pre-tax</div>
        </div>
        <div className="budget-kpi-card">
          <div className="budget-kpi-label">Total Monthly Expenses</div>
          <div className="budget-kpi-val negative">{formatCurrency(budget?.total_monthly_expenses)}</div>
          <div className="budget-kpi-sub">{expenses.length} recurring obligations</div>
        </div>
        <div className="budget-kpi-card highlight">
          <div className="budget-kpi-label">Net Monthly Cash Flow</div>
          <div className={`budget-kpi-val ${budget ? (flow >= 0 ? 'positive' : 'negative') : ''}`}>{budget ? formatCurrency(flow, true) : '$0.00'}</div>
          <div className="budget-kpi-sub">Take-Home Income − Monthly Expenses</div>
        </div>
      </div>
      <div className="budget-columns-grid">
        <div className="budget-column-card">
          <div className="budget-col-header">
            <div className="budget-col-title"><span>💰 Monthly Income Streams</span><span className="acct-mask">{incomes.length}</span></div>
          </div>
          <List items={incomes} empty="No income streams added yet." actions={actions} onReorder={(ids) => void reorder(ids)} />
        </div>
        <div className="budget-column-card">
          <div className="budget-col-header">
            <div className="budget-col-title"><span>🧾 Recurring Expenses & Bills</span><span className="acct-mask">{expenses.length}</span></div>
          </div>
          <List items={expenses} empty="No recurring expenses added yet." actions={actions} onReorder={(ids) => void reorder(ids)} />
        </div>
      </div>
      {editing && <ItemModal item={editing.item} type={editing.type} notify={notify} onClose={() => setEditing(null)} onSaved={() => void reload()} />}
      {paystub && <PaystubModal details={paystub} onClose={() => setPaystub(null)} />}
    </div>
  );
}
