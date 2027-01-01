import { PageHeader } from '../../components/PageHeader';
import { usePageStyles } from '../../lib/usePageStyles';
import { useCallback, useEffect, useRef, useState } from 'react';
import sharedCss from '../../styles/shared.css?inline';
import pageCss from './finance.css?inline';
import { TopNav } from '../../components/TopNav';
import { apiFetch, jsonInit } from '../../lib/api';
import { usePageTitle } from '../../lib/usePageTitle';
import { AddAccountModal, EditAccountModal } from './AccountModals';
import { Accounts } from './Accounts';
import { BudgetSection } from './Budget';
import { HistoryChart } from './HistoryChart';
import { Overview } from './Overview';
import { ProjectionSection } from './Projection';
import { SettingsModal } from './SettingsModal';
import { TransactionsModal } from './TransactionsModal';
import type { Account, Budget, Summary, ToastType } from './types';

interface Toast { id: number; message: string; type: ToastType; leaving: boolean }

export default function FinancePage() {
  usePageStyles(sharedCss, pageCss);
  usePageTitle('Flash Server - Finance');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [version, setVersion] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [modal, setModal] = useState<'add' | 'settings' | { account: Account } | { history: Account } | null>(null);
  const [escape, setEscape] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const notify = useCallback((message: string, type: ToastType = 'success') => {
    const id = ++toastId.current;
    setToasts((all) => [...all, { id, message, type, leaving: false }]);
    window.setTimeout(() => {
      setToasts((all) => all.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      window.setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 250);
    }, 3500);
  }, []);

  /** Summary, accounts and (through `version`) the history chart. */
  const loadAccounts = useCallback(async () => {
    try {
      const json = await (await apiFetch('/api/finance/summary')).json();
      if (json.status !== 'success') return;
      setSummary(json.data);
      const list = await (await apiFetch('/api/finance/accounts')).json();
      if (list.status === 'success') setAccounts(list.accounts);
      setVersion((v) => v + 1);
    } catch (err) {
      console.error('Error loading finance summary:', err);
    }
  }, []);

  const loadBudget = useCallback(async () => {
    try {
      const json = await (await apiFetch('/api/finance/budget')).json();
      if (json.status === 'success') setBudget(json.data);
    } catch (e) {
      console.error('Error loading budget data:', e);
    }
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      const data = await (await apiFetch('/api/finance/sync', { method: 'POST' })).json();
      if (data.success) {
        notify(data.message || 'Accounts synced successfully!');
        void loadAccounts();
      } else notify(data.error || 'Failed to sync SimpleFIN', 'error');
    } catch (e) {
      notify(`Sync request error: ${(e as Error).message}`, 'error');
    } finally {
      window.setTimeout(() => setSyncing(false), 500);
    }
  }, [loadAccounts, notify]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void loadAccounts();
    void loadBudget();
    void sync(); // Sync automatically when the page opens
  }, [loadAccounts, loadBudget, sync]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setModal(null);
      setEscape((n) => n + 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const remove = async (account: Account) => {
    const name = account.name || account.id;
    if (!confirm(`Are you sure you want to delete the account "${name}"? This will remove the account and its historical records.`)) return;
    try {
      const data = await (await apiFetch(`/api/finance/account/${encodeURIComponent(account.id)}`, { method: 'DELETE' })).json();
      if (!data.success) return notify(data.error || 'Failed to delete account', 'error');
      notify(`Account "${name}" deleted!`);
      setModal(null);
      await loadAccounts();
    } catch (e) {
      notify(`Delete error: ${(e as Error).message}`, 'error');
    }
  };

  const setCredit = async (account: Account, isCredit: boolean) => {
    try {
      const url = `/api/finance/account/${encodeURIComponent(account.id)}/credit`;
      const data = await (await apiFetch(url, jsonInit('POST', { is_credit: isCredit }))).json();
      if (!data.success) return notify(data.error || 'Failed to update balance', 'error');
      await loadAccounts();
    } catch (e) {
      notify(`Update error: ${(e as Error).message}`, 'error');
    }
  };

  const synced = summary?.last_sync ? new Date(summary.last_sync) : null;
  const close = () => setModal(null);

  return (
    <>
      <div className="container">
        <TopNav active="finance" home="/finance" title="Financial Dashboard" subtitle="Financial Dashboard & Portfolio" />

        <PageHeader
          accent="#eab308"
          title="Financial Dashboard &amp; Portfolio"
          description={
            <>
              <span>{synced
                  ? `SimpleFIN Bridge • Last synced: ${synced.toLocaleDateString()} ${synced.toLocaleTimeString()}`
                  : 'SimpleFIN Bridge Integration • Real-Time Institutional Balances & Growth'}</span>
              <span>Balances, budgets, portfolio history and retirement projections.</span>
            </>
          }
          icon={
            <>
              <line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </>
          }
        >
          <div className="header-actions">
            <button className="btn btn-outline" onClick={() => setModal('settings')}>SimpleFIN Settings</button>
            <button className="btn btn-primary" disabled={syncing} onClick={() => void sync()}>
              <svg className={syncing ? 'spin' : ''} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </PageHeader>

        <Overview summary={summary} budget={budget} />
        <HistoryChart accounts={accounts} version={version} />
        <BudgetSection budget={budget} notify={notify} reload={loadBudget} escape={escape} />
        <Accounts accounts={accounts} onAdd={() => setModal('add')} onEdit={(account) => setModal({ account })} onDelete={(a) => void remove(a)} onHistory={(history) => setModal({ history })} onCredit={(a, c) => void setCredit(a, c)} />
        <ProjectionSection accounts={accounts} />
      </div>

      {modal === 'add' && <AddAccountModal notify={notify} onClose={close} onSaved={loadAccounts} />}
      {modal === 'settings' && <SettingsModal notify={notify} onClose={close} onConnected={() => void loadAccounts()} />}
      {modal && typeof modal === 'object' && 'history' in modal && <TransactionsModal account={modal.history} onClose={close} />}
      {modal && typeof modal === 'object' && 'account' in modal && (
        <EditAccountModal account={modal.account} notify={notify} onClose={close} onSaved={loadAccounts} onDelete={(a) => void remove(a)} />
      )}

      <div id="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`} style={t.leaving ? { opacity: 0 } : undefined}>{t.message}</div>
        ))}
      </div>
    </>
  );
}
