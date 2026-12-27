import { useEffect, useState } from 'react';
import './preview.css';
import { apiFetch } from '../../lib/api';
import { applyTheme } from '../../lib/theme';
import { usePageTitle } from '../../lib/usePageTitle';

interface Party { address?: string; email?: string; phone?: string; website?: string }
export interface PrintableInvoice {
  id: number;
  invoice_number: string;
  status: string;
  issue_date: string;
  due_date: string;
  sender_name_snapshot: string;
  client_name_snapshot: string;
  sender_info: Party;
  client_info: Party;
  items: { id: number; description: string; quantity: number; unit_price: number; amount: number }[];
  subtotal: number;
  discount_amount: number;
  tax_rate: number;
  total_amount: number;
  payment_instructions?: string;
  notes?: string;
}

export function formatPhone(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 ? `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : phone.trim();
}

const money = (n: number) => `$${(n || 0).toFixed(2)}`;
/** Quantities and tax rates are floats; show 3 as "3.0" as the old print view did. */
const float = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

function Lines({ text }: { text: string }) {
  return <span style={{ whiteSpace: 'pre-line' }}>{text}</span>;
}

export function InvoiceSheet({ invoice }: { invoice: PrintableInvoice }) {
  const sender = invoice.sender_info ?? {};
  const client = invoice.client_info ?? {};
  return (
    <>
      <div className="top-actions-bar">
        <div className="top-actions-left">
          <a href="/invoices" className="back-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
            </svg>
            Back to Invoices
          </a>
          <span className={`badge badge-${invoice.status}`}>{invoice.status}</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => window.print()} className="btn-action btn-secondary" title="Print Invoice">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            Print
          </button>
          <a href={`/api/invoices/${invoice.id}/pdf`} className="btn-action btn-primary" title="Download Official Vector PDF">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download PDF
          </a>
        </div>
      </div>

      <div className="invoice-sheet">
        <div className="sheet-header">
          <div className="sender-box">
            <h1>{invoice.sender_name_snapshot}</h1>
            {sender.address && <p><Lines text={sender.address} /></p>}
            {sender.email && <p>{sender.email}</p>}
            {sender.phone && <p>{formatPhone(sender.phone)}</p>}
            {sender.website && <p>{sender.website}</p>}
          </div>
          <div className="meta-box">
            <h2>INVOICE</h2>
            <div className="meta-row">Invoice #: <strong>{invoice.invoice_number}</strong></div>
            {invoice.status === 'paid' && <div className="meta-row">Status: <strong style={{ color: '#059669' }}>PAID</strong></div>}
            <div className="meta-row">Issue Date: <strong>{invoice.issue_date}</strong></div>
            <div className="meta-row">Due Date: <strong>{invoice.due_date}</strong></div>
          </div>
        </div>

        <div className="bill-to-card">
          <div className="bill-to-title">Bill To:</div>
          <div className="bill-to-name">{invoice.client_name_snapshot}</div>
          <div className="bill-to-details">
            {client.address && <div><Lines text={client.address} /></div>}
            {client.email && <div>{client.email}</div>}
            {client.phone && <div>{formatPhone(client.phone)}</div>}
          </div>
        </div>

        <table className="items-table">
          <thead>
            <tr>
              <th>Description</th>
              <th className="text-right" style={{ width: 100 }}>Qty / Hrs</th>
              <th className="text-right" style={{ width: 120 }}>Rate</th>
              <th className="text-right" style={{ width: 130 }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.id}>
                <td>{item.description}</td>
                <td className="text-right">{float(item.quantity)}</td>
                <td className="text-right">{money(item.unit_price)}</td>
                <td className="text-right">{money(item.amount)}</td>
              </tr>
            ))}
            {!invoice.items.length && (
              <tr><td colSpan={4} className="text-center" style={{ color: '#6b7280', fontStyle: 'italic' }}>No line items provided.</td></tr>
            )}
          </tbody>
        </table>

        <div className="totals-wrapper">
          <div className="totals-box">
            <div className="totals-row"><span>Subtotal:</span><span>{money(invoice.subtotal)}</span></div>
            {invoice.discount_amount > 0 && <div className="totals-row"><span>Discount:</span><span>-{money(invoice.discount_amount)}</span></div>}
            {invoice.tax_rate > 0 && (
              <div className="totals-row">
                <span>Tax ({float(invoice.tax_rate)}%):</span>
                <span>{money((invoice.subtotal - invoice.discount_amount) * (invoice.tax_rate / 100))}</span>
              </div>
            )}
            <div className="totals-row grand-total"><span>Total Due:</span><span>{money(invoice.total_amount)}</span></div>
          </div>
        </div>

        {invoice.payment_instructions && (
          <div className="info-card">
            <div className="info-card-title">Payment Instructions:</div>
            <div className="info-card-body">{invoice.payment_instructions}</div>
          </div>
        )}
        {invoice.notes && (
          <div className="info-card">
            <div className="info-card-title">Notes & Terms:</div>
            <div className="info-card-body">{invoice.notes}</div>
          </div>
        )}
        <div className="sheet-footer">Thank you for your Business!</div>
      </div>
    </>
  );
}

export default function PreviewPage({ invoiceId }: { invoiceId?: number }) {
  const [invoice, setInvoice] = useState<PrintableInvoice | null>(null);
  const [error, setError] = useState('');
  usePageTitle(invoice ? `${invoice.invoice_number} - ${invoice.client_name_snapshot}` : 'Invoice');

  useEffect(() => {
    applyTheme('light');
    apiFetch(`/api/invoices/${invoiceId}`)
      .then(async (res) => {
        if (res.ok) setInvoice(await res.json());
        else setError(res.status === 404 ? 'Invoice not found.' : 'Could not load the invoice.');
      })
      .catch(() => setError('Could not load the invoice.'));
  }, [invoiceId]);

  if (error) return <p style={{ padding: 24 }}>{error} <a href="/invoices">Back to Invoices</a></p>;
  return invoice ? <InvoiceSheet invoice={invoice} /> : null;
}
