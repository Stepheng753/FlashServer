import { useCallback, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { Client, Invoice, Notify, Preset, Sender } from './types';
import { addDays, itemFields, todayIso } from './util';

export interface Line { key: number; desc: string; qty: string; price: string }

export interface Form {
  editingId: number | null;
  mode: { label: string; status: string };
  number: string;
  sender: string;
  client: string;
  issue: string;
  due: string;
  status: string;
  discount: string;
  tax: string;
  payment: string;
  notes: string;
  lines: Line[];
  downloadPdf: boolean;
}

let nextKey = 1;
export const newLine = (desc = '', qty: number | string = 1, price: number | string = 0): Line => ({
  key: nextKey++, desc, qty: String(qty), price: String(price),
});

const EMPTY: Form = {
  editingId: null, mode: { label: 'New Invoice', status: 'draft' }, number: '', sender: '', client: '', issue: '', due: '',
  status: 'draft', discount: '0.00', tax: '0.0', payment: '', notes: '', lines: [], downloadPdf: false,
};

/** A new invoice takes its remittance and terms from the sending profile. */
export function withSender(form: Form, sender: Sender | undefined): Form {
  if (!sender || form.editingId) return form;
  return { ...form, payment: sender.payment_instructions || '', notes: sender.default_notes || '' };
}

export function keepSender(current: string, senders: Sender[]): string {
  if (current && senders.some((s) => String(s.id) === current)) return current;
  const fallback = senders.find((s) => s.is_default) || senders[0];
  return fallback ? String(fallback.id) : '';
}

export function useBuilder(notify: Notify) {
  const [form, setForm] = useState<Form>(EMPTY);
  const formRef = useRef(form);
  formRef.current = form;
  const change = useCallback((patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch })), []);

  const sendersLoaded = useCallback((senders: Sender[]) => {
    setForm((f) => {
      const sender = keepSender(f.sender, senders);
      return withSender({ ...f, sender }, senders.find((s) => String(s.id) === sender));
    });
  }, []);

  const reset = useCallback(async (senders: Sender[]): Promise<Form> => {
    let number = 'INV-2026-001';
    try {
      number = (await (await apiFetch('/api/invoices/next-number')).json()).next_number;
    } catch {
      /* keep the placeholder */
    }
    const issue = todayIso();
    const sender = keepSender(formRef.current.sender, senders);
    const next = withSender(
      { ...EMPTY, number, sender, issue, due: addDays(issue, 14), lines: [newLine('Tutoring Session', 1, 60)] },
      senders.find((s) => String(s.id) === sender),
    );
    formRef.current = next;
    setForm(next);
    return next;
  }, []);

  const loadInvoice = useCallback((inv: Invoice, senders: Sender[]) => {
    const sender = senders.some((s) => String(s.id) === String(inv.sender_id)) ? String(inv.sender_id) : '';
    setForm({
      editingId: inv.id,
      mode: { label: `Editing #${inv.invoice_number}`, status: inv.status },
      number: inv.invoice_number,
      sender,
      client: String(inv.client_id || ''),
      issue: inv.issue_date,
      due: inv.due_date,
      status: inv.status,
      discount: (inv.discount_amount || 0).toFixed(2),
      tax: (inv.tax_rate || 0).toFixed(1),
      payment: inv.payment_instructions || '',
      notes: inv.notes || '',
      lines: inv.items?.length ? inv.items.map((it) => newLine(it.description, it.quantity, it.unit_price)) : [newLine()],
      downloadPdf: false,
    });
  }, []);

  /** Overrides the line items and terms with a preset's, filling calendar-linked quantities. */
  const applyPreset = useCallback(
    async (p: Preset, senders: Sender[], clients: Client[]) => {
      let hours: Record<string, number> | null = null;
      if (p.items?.some((it) => it.hours_calendar)) {
        try {
          const res = await apiFetch(`/api/invoices/hours?range=${encodeURIComponent(p.hours_range || 'last_month')}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to load hours');
          hours = { __all__: data.total_hours };
          for (const c of data.calendars as { name: string; hours: number; error?: string }[]) if (!c.error) hours[c.name] = c.hours;
        } catch (err) {
          notify(`Calendar hours not applied: ${(err as Error).message}`, 'error');
        }
      }
      const lines = p.items?.length
        ? p.items.map((it) => {
            const f = itemFields(it);
            return newLine(f.description, (it.hours_calendar ? hours?.[it.hours_calendar] : undefined) ?? f.quantity, f.price);
          })
        : [newLine()];
      setForm((f) => ({
        ...f,
        client: clients.some((c) => c.id === p.client_id) ? String(p.client_id) : f.client,
        due: p.default_due_days != null ? addDays(f.issue, p.default_due_days) : f.due,
        discount: p.discount_amount != null ? Number(p.discount_amount).toFixed(2) : f.discount,
        tax: p.tax_rate != null ? Number(p.tax_rate).toFixed(1) : f.tax,
        sender: senders.some((s) => s.id === p.sender_id) ? String(p.sender_id) : f.sender,
        payment: p.payment_instructions ?? f.payment,
        notes: p.notes ?? f.notes,
        lines,
      }));
      const count = p.items?.length ?? 0;
      notify(`Applied preset "${p.preset_name}" (${count} line item${count === 1 ? '' : 's'})!`);
    },
    [notify],
  );

  return { form, change, setForm, reset, loadInvoice, applyPreset, sendersLoaded };
}
