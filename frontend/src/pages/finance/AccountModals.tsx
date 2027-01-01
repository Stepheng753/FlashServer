import { useState, type ReactNode } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { Modal } from './Modal';
import type { Account, Notify } from './types';
import { CATEGORIES, categoryOf } from './util';

interface Fields { name: string; institution: string; type: string; balance: string; apy: string; mask: string; rewards: string; holdings: string; limit: string; sfin: string }

function useFields(initial: Fields) {
  const [values, setValues] = useState(initial);
  const bind = (key: keyof Fields) => ({
    id: `acct-${key}`,
    className: 'form-control',
    value: values[key],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })),
  });
  return { values, setValues, bind };
}

const Field = ({ label, name, children }: { label: string; name: keyof Fields; children: ReactNode }) => (
  <div className="form-group">
    <label htmlFor={`acct-${name}`}>{label}</label>
    {children}
  </div>
);
const Pair = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>{children}</div>;
const Options = () => <>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.title}</option>)}</>;

export function AddAccountModal({ notify, onClose, onSaved }: { notify: Notify; onClose: () => void; onSaved: () => Promise<void> }) {
  const { values: v, bind } = useFields({ name: '', institution: '', type: 'investment', balance: '', apy: '', mask: '', rewards: '', holdings: '', limit: '', sfin: '' });

  const save = async () => {
    const name = v.name.trim();
    if (!name) return notify('Please enter an account or asset name.', 'error');
    if (!v.balance.trim()) return notify('Please enter a current balance.', 'error');
    const payload = {
      name,
      institution: v.institution.trim() || 'Manual Asset',
      account_type: v.type,
      balance: parseFloat(v.balance) || 0,
      apy_interest: v.apy.trim(),
      account_number_mask: v.mask.trim(),
      rewards_status: v.rewards.trim(),
      holdings_summary: v.holdings.trim(),
    };
    try {
      const data = await (await apiFetch('/api/finance/accounts/add', jsonInit('POST', payload))).json();
      if (!data.success) return notify(data.error || 'Failed to create account', 'error');
      notify(`Account "${name}" created successfully!`);
      onClose();
      await onSaved();
    } catch (e) {
      notify(`Error creating account: ${(e as Error).message}`, 'error');
    }
  };

  return (
    <Modal
      id="add-account-modal"
      title="Add Manual Account / Asset"
      width={540}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => void save()}>Create Account</button>
        </>
      }
    >
      <Pair>
        <Field label="Account / Asset Name *" name="name"><input type="text" placeholder="e.g. 25k Loan Note, Beach House, Angel Fund" autoFocus {...bind('name')} /></Field>
        <Field label="Institution / Counterparty" name="institution"><input type="text" placeholder="e.g. Private Note, Self-Held, John Doe" {...bind('institution')} /></Field>
      </Pair>
      <Pair>
        <Field label="Category" name="type"><select {...bind('type')}><Options /></select></Field>
        <Field label="Current Balance ($) *" name="balance"><input type="number" step="0.01" placeholder="25000.00" {...bind('balance')} /></Field>
      </Pair>
      <Pair>
        <Field label="Interest Rate / APY / Yield" name="apy"><input type="text" placeholder="e.g. 15% or 5.25% fixed" {...bind('apy')} /></Field>
        <Field label="Identifier / Note / Address" name="mask"><input type="text" placeholder="e.g. 15% Loan, 123 Main St, Note #1" {...bind('mask')} /></Field>
      </Pair>
      <Field label="Terms / Status / Schedule" name="rewards"><input type="text" placeholder="e.g. Starting Sep 2026, 15% Annual Interest, Monthly Payout" {...bind('rewards')} /></Field>
      <Field label="Holdings / Underlying Details" name="holdings"><input type="text" placeholder="e.g. Promissory Note, Term: 24 Months" {...bind('holdings')} /></Field>
    </Modal>
  );
}

interface EditProps { account: Account; notify: Notify; onClose: () => void; onSaved: () => Promise<void>; onDelete: (a: Account) => void }

export function EditAccountModal({ account: acc, notify, onClose, onSaved, onDelete }: EditProps) {
  const { values: v, setValues, bind } = useFields({
    name: acc.name || '', institution: acc.institution || '', type: categoryOf(acc.account_type), balance: String(acc.balance),
    apy: acc.apy_interest || '', mask: acc.account_number_mask || '', rewards: acc.rewards_status || '', holdings: acc.holdings_summary || '',
    limit: String(acc.credit_limit || 0), sfin: acc.simplefin_id || '',
  });
  const [unlinked, setUnlinked] = useState(false);
  const flipped = acc.credit_flip != null;
  const [isCredit, setIsCredit] = useState(flipped);

  const save = async () => {
    const payload = {
      name: v.name.trim(),
      institution: v.institution.trim(),
      account_type: v.type,
      account_number_mask: v.mask.trim(),
      balance: parseFloat(v.balance) || 0,
      apy_interest: v.apy.trim(),
      rewards_status: v.rewards.trim(),
      holdings_summary: v.holdings.trim(),
      credit_limit: parseFloat(v.limit) || 0,
      simplefin_id: v.sfin.trim(),
    };
    try {
      const data = await (await apiFetch(`/api/finance/account/${encodeURIComponent(acc.id)}`, jsonInit('POST', payload))).json();
      if (!data.success) return notify(data.error || 'Failed to save', 'error');
      // Applied after the save, which writes the balance field as it was
      let problem = '';
      if (v.type === 'credit' && isCredit !== flipped) {
        const url = `/api/finance/account/${encodeURIComponent(acc.id)}/credit`;
        const result = await (await apiFetch(url, jsonInit('POST', { is_credit: isCredit }))).json();
        if (!result.success) problem = result.error || 'Failed to change the credit setting';
      }
      if (problem) notify(problem, 'error');
      else notify('Account details saved!');
      onClose();
      await onSaved();
    } catch (e) {
      notify(`Save error: ${(e as Error).message}`, 'error');
    }
  };

  return (
    <Modal
      id="edit-account-modal"
      title={`Edit: ${acc.institution || 'Account'} - ${acc.name}`}
      width={540}
      onClose={onClose}
      footerStyle={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      footer={
        <>
          <button className="btn btn-outline" style={{ color: 'var(--negative)', borderColor: 'rgba(239,68,68,0.3)', display: 'inline-flex' }} onClick={() => onDelete(acc)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: -1, marginRight: 4 }}>
              <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
            Delete Account
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={() => void save()}>Save Changes</button>
          </div>
        </>
      }
    >
      <div className="form-group" style={{ marginBottom: 14, padding: '10px 12px', background: 'var(--secondary)', borderRadius: 'var(--radius)', border: '1px solid var(--card-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <label htmlFor="acct-sfin" style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>SimpleFIN Bank Bridge Link</label>
          <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>
            {unlinked ? (
              <span style={{ color: 'var(--text-muted)' }}>Unlinked (Will save on submit)</span>
            ) : acc.simplefin_id ? (
              <span style={{ color: '#10b981' }}>🔗 Linked: {acc.simplefin_id.substring(0, 14)}...</span>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>Unlinked / Manual</span>
            )}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="text" style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }} placeholder="SimpleFIN ID (e.g. ACT-...)" {...bind('sfin')} />
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '4px 10px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
            onClick={() => {
              setValues((x) => ({ ...x, sfin: '' }));
              setUnlinked(true);
              notify('SimpleFIN ID cleared for this account. Click Save to apply.', 'info');
            }}
          >
            Unlink
          </button>
        </div>
      </div>
      <Pair>
        <Field label="Account / Asset Name" name="name"><input type="text" {...bind('name')} /></Field>
        <Field label="Institution / Counterparty" name="institution"><input type="text" {...bind('institution')} /></Field>
      </Pair>
      <Pair>
        <Field label="Category" name="type"><select {...bind('type')}><Options /></select></Field>
        <Field label="Identifier / Mask / Address" name="mask"><input type="text" {...bind('mask')} /></Field>
      </Pair>
      <Pair>
        <Field label="Current Balance ($)" name="balance"><input type="number" step="0.01" {...bind('balance')} /></Field>
        <Field label="APY / Interest Rate" name="apy"><input type="text" {...bind('apy')} /></Field>
      </Pair>
      <Field label="Rewards & Status Details / Terms" name="rewards"><input type="text" {...bind('rewards')} /></Field>
      <Field label="Holdings / Underlying Note" name="holdings"><input type="text" {...bind('holdings')} /></Field>
      <Field label="Credit Limit ($) (if credit card)" name="limit"><input type="number" step="0.01" {...bind('limit')} /></Field>
      {v.type === 'credit' && (
        <div className="form-group">
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={isCredit} disabled={!flipped && acc.balance >= 0} onChange={(e) => setIsCredit(e.target.checked)} />
            This is a credit (the bank owes me)
          </label>
          <p style={{ margin: '4px 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            {flipped || acc.balance < 0
              ? 'Use this when the bank sends a credit as a negative balance.'
              : acc.balance > 0 ? 'This card already shows a credit.' : 'Nothing to change while the balance is $0.00.'}
          </p>
        </div>
      )}
    </Modal>
  );
}
