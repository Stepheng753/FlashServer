import { useRef, useState, type FormEvent } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { Modal } from './Modal';
import { RichEditor } from './RichEditor';
import type { Client, Notify, Sender } from './types';

interface Props<T> { record: T | null; notify: Notify; onClose: () => void; onSaved: () => Promise<void> }

/** POSTs a new record or PUTs an existing one, then reports the outcome. */
async function save(base: string, id: number | undefined, payload: unknown, label: string, noun: string, { notify, onClose, onSaved }: Omit<Props<unknown>, 'record'>) {
  try {
    const res = await apiFetch(id ? `${base}/${id}` : base, jsonInit(id ? 'PUT' : 'POST', payload));
    const data = await res.json();
    if (data.success) {
      notify(label);
      onClose();
      await onSaved();
    } else notify(data.error || `Failed to save ${noun}`, 'error');
  } catch {
    notify(`Error saving ${noun}`, 'error');
  }
}

/** Controlled string fields for a form. */
function useFields<K extends string>(initial: Record<K, string>) {
  const [values, setValues] = useState(initial);
  const field = (name: K) => ({
    value: values[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  const trimmed = () => Object.fromEntries(Object.entries<string>(values).map(([k, v]) => [k, v.trim()]));
  return [field, trimmed] as const;
}

export function SenderModal(props: Props<Sender>) {
  const s = props.record;
  const [field, values] = useFields({
    name: s?.name ?? '', email: s?.email ?? '', phone: s?.phone ?? '', address: s?.address ?? '',
    website: s?.website ?? '', payment_instructions: s?.payment_instructions ?? '', default_notes: s?.default_notes ?? '',
  });
  const [isDefault, setDefault] = useState(Boolean(s?.is_default));
  const signature = useRef<HTMLDivElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...values(), email_signature: signature.current?.innerHTML ?? '', is_default: isDefault ? 1 : 0 };
    void save('/api/invoices/senders', s?.id, payload, 'Sender profile saved!', 'sender', props);
  };

  return (
    <Modal id="modal-sender" title={s ? 'Edit Sender Profile' : 'Add Sender Profile'} onClose={props.onClose}>
      <form onSubmit={submit}>
        <div className="form-group">
          <label className="form-label">Entity / Business Name*</label>
          <input type="text" className="form-input" required placeholder="Stephen Giang / Crossroads Tutoring" {...field('name')} />
        </div>
        <div className="form-row-2">
          <div className="form-group">
            <label className="form-label">Email</label>
            <input type="email" className="form-input" placeholder="stepheng753@gmail.com" {...field('email')} />
          </div>
          <div className="form-group">
            <label className="form-label">Phone</label>
            <input type="text" className="form-input" placeholder="(555) 123-4567" {...field('phone')} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Mailing / Physical Address</label>
          <textarea className="form-textarea" rows={2} placeholder={'123 Business St\nCity, ST 12345'} {...field('address')} />
        </div>
        <div className="form-group">
          <label className="form-label">Website</label>
          <input type="text" className="form-input" placeholder="https://example.com" {...field('website')} />
        </div>
        <div className="form-group">
          <label className="form-label">Default Payment Instructions</label>
          <textarea className="form-textarea" rows={2} placeholder={'Zelle: stepheng753@gmail.com\nVenmo: @Stephen-Giang'} {...field('payment_instructions')} />
        </div>
        <div className="form-group">
          <label className="form-label">Default Notes & Terms</label>
          <textarea className="form-textarea" rows={2} placeholder="Thank you for your business!" {...field('default_notes')} />
        </div>
        <div className="form-group">
          <label className="form-label">Email Signature</label>
          <RichEditor editorRef={signature} initialHtml={s?.email_signature ?? ''} className="compact" placeholder="Added below invoice emails. You can paste your Gmail signature here." />
        </div>
        <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" id="modal-sender-is-default" checked={isDefault} onChange={(e) => setDefault(e.target.checked)} />
          <label htmlFor="modal-sender-is-default" style={{ fontSize: '0.88rem', cursor: 'pointer' }}>Set as default sender profile</label>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Profile</button>
        </div>
      </form>
    </Modal>
  );
}

export function ClientModal(props: Props<Client>) {
  const c = props.record;
  const [field, values] = useFields({
    name: c?.name ?? '', email: c?.email ?? '', phone: c?.phone ?? '', address: c?.address ?? '', notes: c?.notes ?? '',
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save('/api/invoices/clients', c?.id, values(), 'Client saved!', 'client', props);
  };
  return (
    <Modal id="modal-client" title={c ? 'Edit Client' : 'Add Client'} onClose={props.onClose}>
      <form onSubmit={submit}>
        <div className="form-group">
          <label className="form-label">Client / Company Name*</label>
          <input type="text" className="form-input" required placeholder="John Smith / Acme Corp" {...field('name')} />
        </div>
        <div className="form-row-2">
          <div className="form-group">
            <label className="form-label">Email</label>
            <input type="email" className="form-input" placeholder="client@example.com" {...field('email')} />
          </div>
          <div className="form-group">
            <label className="form-label">Phone</label>
            <input type="text" className="form-input" placeholder="(555) 987-6543" {...field('phone')} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Billing Address</label>
          <textarea className="form-textarea" rows={2} placeholder={'456 Client Rd\nSan Diego, CA 92101'} {...field('address')} />
        </div>
        <div className="form-group">
          <label className="form-label">Internal Notes</label>
          <textarea className="form-textarea" rows={2} placeholder="Student name, recurring hourly rate, etc." {...field('notes')} />
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={props.onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Client</button>
        </div>
      </form>
    </Modal>
  );
}
