import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { Modal } from './Modal';
import type { Account, Transaction } from './types';
import { formatCurrency } from './util';

const day = (t: Transaction) => (t.posted ? new Date(t.posted * 1000).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : '');

export function TransactionsModal({ account, onClose }: { account: Account; onClose: () => void }) {
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const data = await (await apiFetch(`/api/finance/account/${encodeURIComponent(account.id)}/transactions`)).json();
        if (data.success) setRows(data.transactions);
        else setError(data.error || 'Failed to load transactions');
      } catch {
        setError('Error loading transactions');
      }
    })();
  }, [account.id]);

  const term = search.trim().toLowerCase();
  const shown = rows?.filter((t) => `${t.description} ${day(t)} ${t.amount.toFixed(2)}`.toLowerCase().includes(term)) ?? [];
  const oldest = rows?.[rows.length - 1];
  const hasBalance = rows?.some((t) => t.balance !== null);

  let empty = '';
  if (error) empty = error;
  else if (!rows) empty = 'Loading transactions...';
  else if (!rows.length) empty = account.is_manual ? 'Manual accounts have no bank transactions.' : 'No transactions yet. Press Sync Now to fetch them.';
  else if (!shown.length) empty = 'Nothing matches that search.';

  return (
    <Modal id="modal-transactions" title={`${account.name} history`} width={720} onClose={onClose}
      footer={<button className="btn btn-outline" onClick={onClose}>Close</button>}>
      {Boolean(rows?.length) && (
        <>
          <input type="text" className="ctrl-input txn-search" placeholder="Search description, date or amount" value={search} onChange={(e) => setSearch(e.target.value)} />
          <p className="txn-count">{rows!.length} transactions since {day(oldest!)}</p>
        </>
      )}
      {empty ? <p className="txn-count">{empty}</p> : (
        <div className="txn-list">
          <div className="txn-row txn-head">
            <span className="txn-date">Date</span>
            <span className="txn-desc">Description</span>
            <span className="txn-amount">Amount</span>
            {hasBalance && <span className="txn-amount">Balance</span>}
          </div>
          {shown.map((t) => (
            <div className="txn-row" key={t.id}>
              <span className="txn-date">{day(t)}</span>
              <span className="txn-desc">{t.description}{t.pending ? <em> (pending)</em> : null}</span>
              <span className={`txn-amount ${t.amount > 0 ? 'positive' : ''}`}>{formatCurrency(t.amount, t.amount > 0)}</span>
              {hasBalance && <span className="txn-amount txn-balance">{t.balance === null ? '—' : formatCurrency(t.balance)}</span>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
