import { useState, type DragEvent } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import type { Account, CategoryKey } from './types';
import { applyOrder, CATEGORIES, formatCurrency, loadOrders, moveId, signClass, syncStatus, type Orders } from './util';

const BADGES: Record<string, [string, string]> = {
  mortgage: ['badge-mortgage', 'Mortgage'], credit: ['badge-credit', 'Credit'], retirement: ['badge-retirement', 'Retirement'],
  investment: ['badge-retirement', 'Investment'], investments: ['badge-retirement', 'Investment'],
  property: ['badge-property', 'Property'], real_estate: ['badge-property', 'Property'],
};

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="acct-meta-item">
      <span className="acct-meta-key">{label}</span>
      <span className="acct-meta-val">{value}</span>
    </div>
  );
}

function SyncBadge({ account }: { account: Account }) {
  const s = syncStatus(account);
  const red = { background: 'rgba(239, 68, 68, 0.15)', color: 'var(--negative)', fontSize: '0.68rem' };
  if (s.badge === 'manual') return <span className="acct-mask" style={{ fontSize: '0.68rem', color: 'var(--text-muted)', background: 'var(--border-light)' }}>Manual Asset</span>;
  if (s.badge === 'never') return <span className="acct-badge" style={red}>Not Synced</span>;
  if (s.badge === 'stale') return <span className="acct-badge" style={red} title={`Bank API connection may be stale. SimpleFIN last polled bank on: ${s.full}`}>⚠️ Sync Stale ({s.relative})</span>;
  return null;
}

interface CardProps {
  account: Account;
  dragging: boolean;
  onDragStart: (e: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onHistory: () => void;
  onCredit: (isCredit: boolean) => void;
}

export function AccountCard({ account: acc, dragging, onDragStart, onDragEnd, onEdit, onDelete, onHistory, onCredit }: CardProps) {
  const isCard = ['credit', 'credit_card'].includes((acc.account_type || '').toLowerCase());
  // A card above zero is a credit the bank owes you
  const balanceClass = isCard ? (acc.balance >= 0 ? 'positive' : 'negative') : !acc.is_asset && acc.balance !== 0 ? 'negative' : 'positive';
  const sync = syncStatus(acc);
  const change = acc.balance_change != null ? Number(acc.balance_change) || 0 : null;
  const [badgeClass, badgeLabel] = BADGES[(acc.account_type || '').toLowerCase()] ?? ['badge-savings', 'Cash'];
  const vested = Number(acc.vested_balance) || 0;
  return (
    <div className={`account-card${dragging ? ' dragging' : ''}`} draggable data-id={acc.id} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div>
        <div className="acct-top">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="acct-brand">
              <span className={`acct-badge ${badgeClass}`}>{badgeLabel}</span>
              {acc.account_number_mask && <span className="acct-mask">{acc.account_number_mask}</span>}
              <SyncBadge account={acc} />
            </div>
            <h3 className="acct-name" style={{ marginTop: 6 }} title={acc.name}>{acc.name}</h3>
            <div className="acct-inst">{acc.institution}</div>
          </div>
          <div className="acct-drag-handle" title="Drag to rearrange order within this category">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {[9, 15].flatMap((cx) => [5, 12, 19].map((cy) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.5" />))}
            </svg>
          </div>
        </div>
        <div className="acct-balance-row">
          <div className={`acct-bal ${balanceClass}`}>{formatCurrency(acc.balance)}</div>
          {change !== null && (
            <span className={`acct-change-pill ${signClass(change)}`} title={`Change since last sync: ${formatCurrency(change, true)}`}>{formatCurrency(change, true)}</span>
          )}
        </div>
        <div className="acct-meta-list">
          {acc.apy_interest && <Meta label="Rate / APY" value={acc.apy_interest} />}
          {acc.rewards_status && <Meta label="Status / Rewards" value={acc.rewards_status} />}
          {Number(acc.credit_limit) > 0 && <Meta label="Credit Limit" value={formatCurrency(acc.credit_limit)} />}
          {vested > 0 && vested !== acc.balance && (
            <Meta label={acc.account_type === 'retirement' || acc.account_type === 'investment' ? 'Vested Amount' : 'Available Balance'} value={formatCurrency(vested)} />
          )}
          {acc.holdings_summary && <Meta label="Holdings" value={acc.holdings_summary} />}
          <div className="acct-meta-item">
            <span className="acct-meta-key">Bank API Sync</span>
            <span className="acct-meta-val" title={sync.title} style={sync.stale ? { color: 'var(--negative)', fontWeight: 600 } : { color: 'var(--text-muted)', fontSize: '0.76rem' }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 3, verticalAlign: -1, opacity: 0.7 }}>
                <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
              </svg>
              {sync.text}
            </span>
          </div>
        </div>
      </div>
      <div className="card-actions" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
        {Boolean(acc.is_manual) && (
          <button className="btn btn-outline" style={{ padding: '4px 8px', fontSize: '0.72rem', color: 'var(--negative)', borderColor: 'rgba(239,68,68,0.3)' }} title="Delete Manual Account" onClick={onDelete}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: -1 }}>
              <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
            Delete
          </button>
        )}
        {isCard && acc.balance < 0 && acc.credit_flip == null && (
          <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem' }} title="The bank owes you this amount; you don't owe it" onClick={() => onCredit(true)}>This is a credit</button>
        )}
        {isCard && acc.credit_flip != null && (
          <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={() => onCredit(false)}>Undo credit</button>
        )}
        <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={onHistory}>History</button>
        <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={onEdit}>Edit Details</button>
      </div>
    </div>
  );
}

interface Props { accounts: Account[]; onAdd: () => void; onEdit: (a: Account) => void; onDelete: (a: Account) => void; onHistory: (a: Account) => void; onCredit: (a: Account, isCredit: boolean) => void }

export function Accounts({ accounts, onAdd, onEdit, onDelete, onHistory, onCredit }: Props) {
  const [filter, setFilter] = useState<CategoryKey | 'all'>('all');
  const [orders, setOrders] = useState<Orders>(loadOrders);
  const [drag, setDrag] = useState<{ id: string; category: CategoryKey } | null>(null);

  const groups = CATEGORIES.filter((c) => filter === 'all' || c.key === filter)
    .map((c) => ({ ...c, items: applyOrder(accounts.filter((a) => c.types.includes((a.account_type || '').toLowerCase())), orders[c.key]) }))
    .filter((c) => c.items.length);

  // Cards only move within their own section
  const dragOver = (e: DragEvent<HTMLDivElement>, category: CategoryKey, ids: string[]) => {
    if (!drag || drag.category !== category) {
      e.dataTransfer.dropEffect = 'none';
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const after = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.account-card')).find((card) => {
      const box = card.getBoundingClientRect();
      return card.dataset.id !== drag.id && e.clientX < box.left + box.width / 2;
    });
    const next = moveId(ids, drag.id, after?.dataset.id ?? null);
    if (next.join() !== ids.join()) setOrders((o) => ({ ...o, [category]: next }));
  };

  const drop = (e: DragEvent, category: CategoryKey, ids: string[]) => {
    e.preventDefault();
    if (!drag || drag.category !== category) return;
    try {
      localStorage.setItem(`finance_order_${category}`, JSON.stringify(ids));
    } catch (err) {
      console.error('Failed to save order to localStorage:', err);
    }
    apiFetch('/api/finance/settings/order', jsonInit('POST', { category, order: ids })).catch(() => {});
  };

  return (
    <div className="accounts-section">
      <div className="accounts-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2>Institutional Accounts (<span>{accounts.length}</span>)</h2>
          <button className="btn btn-outline" style={{ fontSize: '0.78rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={onAdd}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            Add Manual Account
          </button>
        </div>
        <div className="tabs-bar">
          <button className={`tab-btn${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>All Accounts</button>
          {CATEGORIES.map((c) => (
            <button key={c.key} className={`tab-btn${filter === c.key ? ' active' : ''}`} onClick={() => setFilter(c.key)}>{c.title}</button>
          ))}
        </div>
      </div>
      <div>
        {!groups.length && <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No accounts found in this category.</div>}
        {groups.map((group) => {
          const total = group.items.reduce((n, a) => n + (Number(a.balance) || 0), 0);
          const ids = group.items.map((a) => a.id);
          return (
            <div className="category-group" key={group.key}>
              <div className="category-row-header">
                <div className="category-row-title">
                  <span>{group.icon}</span>
                  <span>{group.title}</span>
                  <span className="acct-mask" style={{ marginLeft: 6, fontSize: '0.72rem' }}>{group.items.length}</span>
                </div>
                <div className={`category-row-total ${total >= 0 ? 'positive' : 'negative'}`}>Total: {formatCurrency(total)}</div>
              </div>
              <div
                className={`accounts-grid${drag ? (drag.category === group.key ? ' drag-valid-target' : ' drag-invalid-target') : ''}`}
                data-category={group.key}
                onDragOver={(e) => dragOver(e, group.key, ids)}
                onDrop={(e) => drop(e, group.key, ids)}
              >
                {group.items.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    account={acc}
                    dragging={drag?.id === acc.id}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', acc.id);
                      setDrag({ id: acc.id, category: group.key });
                    }}
                    onDragEnd={() => setDrag(null)}
                    onEdit={() => onEdit(acc)}
                    onDelete={() => onDelete(acc)}
                    onHistory={() => onHistory(acc)}
                    onCredit={(isCredit) => onCredit(acc, isCredit)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
