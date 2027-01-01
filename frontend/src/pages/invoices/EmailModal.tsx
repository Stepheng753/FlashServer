import { useRef, useState, type FormEvent } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { Modal } from './Modal';
import { RichEditor } from './RichEditor';
import type { Notify } from './types';

export interface EmailDraft { to: string; cc: string; subject: string; message: string; attachment: string; preset_name?: string | null }

interface Props {
  invoiceId: number;
  number?: string;
  draft: EmailDraft;
  notify: Notify;
  onClose: () => void;
  onSent: () => void;
  onMarkSent: () => void;
}

export function EmailModal({ invoiceId, number, draft, notify, onClose, onSent, onMarkSent }: Props) {
  const [to, setTo] = useState(draft.to || '');
  const [cc, setCc] = useState(draft.cc || '');
  const [subject, setSubject] = useState(draft.subject || '');
  const [sending, setSending] = useState(false);
  const message = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const deliver = async (asDraft: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      const url = `/api/invoices/${invoiceId}/email${asDraft ? '/draft' : ''}`;
      const res = await apiFetch(url, jsonInit('POST', { to, cc, subject, message: message.current?.innerHTML ?? '' }));
      const data = await res.json();
      if (data.success) {
        notify(asDraft ? 'Saved to Gmail drafts' : 'Invoice emailed');
        onClose();
        if (!asDraft) onSent();
      } else notify(data.error || (asDraft ? 'Failed to save draft' : 'Failed to send email'), 'error');
    } catch {
      notify(asDraft ? 'Error saving draft. Check your Gmail drafts before retrying.' : 'Error sending email. Check your Gmail Sent folder before retrying.', 'error');
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void deliver(false);
  };

  return (
    <Modal id="modal-email" title={number ? `Send ${number}` : 'Send Invoice'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-group">
          <label className="form-label">To*</label>
          <input type="text" className="form-input" required placeholder="client@example.com" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">CC</label>
          <input type="text" className="form-input" placeholder="Separate multiple addresses with commas" value={cc} onChange={(e) => setCc(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Subject*</label>
          <input type="text" className="form-input" required value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Message</label>
          <RichEditor editorRef={message} initialHtml={draft.message || ''} />
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
          Attached: <a target="_blank" href={`/api/invoices/${invoiceId}/pdf`} style={{ color: 'var(--primary-blue)' }}>{draft.attachment}</a>
        </p>
        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', margin: '6px 0 0 0' }}>
          {draft.preset_name ? `Pre-filled from preset "${draft.preset_name}".` : ''}
        </p>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ marginRight: 'auto' }} title="Update the status without emailing" onClick={onMarkSent}>Mark Sent Only</button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-secondary" disabled={sending} title="Save to Gmail drafts to schedule it there" onClick={(e) => e.currentTarget.form?.reportValidity() && void deliver(true)}>Save as draft</button>
          <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? 'Working...' : 'Send'}</button>
        </div>
      </form>
    </Modal>
  );
}
