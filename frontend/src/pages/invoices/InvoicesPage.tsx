import { usePageStyles } from '../../lib/usePageStyles';
import { useCallback, useEffect, useRef, useState } from 'react';
import sharedCss from '../../styles/shared.css?inline';
import pageCss from './invoices.css?inline';
import { TopNav } from '../../components/TopNav';
import { apiFetch, jsonInit, navigation } from '../../lib/api';
import { usePageTitle } from '../../lib/usePageTitle';
import { BuilderTab } from './BuilderTab';
import { EmailModal, type EmailDraft } from './EmailModal';
import { EntitiesTab } from './EntitiesTab';
import { ClientModal, SenderModal } from './EntityModals';
import { HistoryTab, type RowActions } from './HistoryTab';
import { HoursTab } from './HoursTab';
import { PresetModal } from './PresetModal';
import { PresetsTab } from './PresetsTab';
import type { Client, Filters, Invoice, Preset, Sender, Summary, Tab, ToastType } from './types';
import { useBuilder } from './useBuilder';
import { filterQuery } from './util';

const NO_FILTERS: Filters = { status: 'all', search: '', sender: '', client: '', start: '', end: '' };
const TABS: [Tab, string][] = [
  ['tab-history', 'Invoice History'],
  ['tab-presets', 'Presets & Recurring'],
  ['tab-entities', 'Clients & Senders'],
  ['tab-hours', 'Calc Hours'],
];

interface Toast { id: number; message: string; type: ToastType; leaving: boolean }

function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const notify = useCallback((message: string, type: ToastType = 'success') => {
    const id = next.current++;
    setToasts((all) => [...all, { id, message, type, leaving: false }]);
    window.setTimeout(() => {
      setToasts((all) => all.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      window.setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 250);
    }, 3500);
  }, []);
  return [toasts, notify] as const;
}

type Editing =
  | { kind: 'sender'; record: Sender | null }
  | { kind: 'client'; record: Client | null }
  | { kind: 'preset'; record: Preset | null }
  | { kind: 'email'; id: number; draft: EmailDraft };

async function getJson<T>(url: string): Promise<T> {
  const res = await apiFetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

export default function InvoicesPage() {
  usePageStyles(sharedCss, pageCss);
  usePageTitle('Flash Server - Invoices');
  const [toasts, notify] = useToasts();
  const [tab, setTab] = useState<Tab>('tab-history');
  const [senders, setSenders] = useState<Sender[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [presetsVersion, setPresetsVersion] = useState(0);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [hoursSources, setHoursSources] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const builder = useBuilder(notify);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const sendersRef = useRef(senders);
  sendersRef.current = senders;
  const searchTimer = useRef<number>(undefined);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await getJson(`/api/invoices/summary?${filterQuery(filtersRef.current)}`));
    } catch (err) {
      console.error('Failed to load invoice summary:', err);
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    try {
      setInvoices(await getJson(`/api/invoices?${filterQuery(filtersRef.current)}`));
      await loadSummary();
    } catch (err) {
      console.error('Failed to load invoices:', err);
    }
  }, [loadSummary]);

  const loadSenders = useCallback(async () => {
    try {
      const list = await getJson<Sender[]>('/api/invoices/senders');
      sendersRef.current = list;
      setSenders(list);
      builder.sendersLoaded(list);
    } catch (err) {
      console.error('Failed to load senders:', err);
    }
  }, [builder.sendersLoaded]);

  const loadClients = useCallback(async () => {
    try {
      setClients(await getJson('/api/invoices/clients'));
    } catch (err) {
      console.error('Failed to load clients:', err);
    }
  }, []);

  const loadPresets = useCallback(async () => {
    try {
      setPresets(await getJson('/api/invoices/presets'));
      setPresetsVersion((v) => v + 1);
    } catch (err) {
      console.error('Error loading presets:', err);
    }
  }, []);

  const initialised = useRef(false);
  useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;
    void (async () => {
      await loadSenders();
      await loadClients();
      try {
        setHoursSources(await getJson('/api/invoices/hours/sources'));
      } catch {
        setHoursSources([]);
      }
      await loadPresets();
      await loadInvoices();
      await builder.reset(sendersRef.current);
    })();
  }, [loadSenders, loadClients, loadPresets, loadInvoices, builder.reset]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setEditing(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const changeFilters = (change: Partial<Filters>) => {
    filtersRef.current = { ...filtersRef.current, ...change };
    setFilters(filtersRef.current);
    window.clearTimeout(searchTimer.current);
    if ('search' in change) searchTimer.current = window.setTimeout(() => void loadInvoices(), 250);
    else void loadInvoices();
  };

  const switchTab = (next: Tab) => {
    setTab(next);
    if (next === 'tab-presets') void loadPresets();
  };

  const newInvoice = () => {
    void builder.reset(senders);
    switchTab('tab-builder');
  };

  const setStatus = async (id: number, status: string) => {
    try {
      const result = await (await apiFetch(`/api/invoices/${id}/status`, jsonInit('PATCH', { status }))).json();
      if (result.success) {
        notify(`Invoice updated to ${status}`);
        void loadInvoices();
      } else notify(result.error || 'Failed to update status', 'error');
    } catch {
      notify('Error updating status', 'error');
    }
  };

  const editInvoice = async (id: number) => {
    try {
      const inv = await getJson<Invoice>(`/api/invoices/${id}`);
      builder.loadInvoice(inv, sendersRef.current);
      switchTab('tab-builder');
    } catch (e) {
      console.error('Error opening invoice for edit:', e);
      notify('Error opening invoice for edit', 'error');
    }
  };

  /** A confirm-then-request action that reports its outcome. */
  const remove = async (url: string, question: string, success: string, failure: string, after: () => unknown) => {
    if (!confirm(question)) return;
    try {
      const result = await (await apiFetch(url, { method: 'DELETE' })).json();
      if (result.success) {
        notify(success);
        await after();
      } else notify(result.error || failure, 'error');
    } catch {
      notify(failure.replace('Failed to', 'Error:'), 'error');
    }
  };

  const actions: RowActions = {
    email: async (id) => {
      try {
        const res = await apiFetch(`/api/invoices/${id}/email`);
        const draft = await res.json();
        if (!res.ok) notify(draft.error || 'Failed to load email draft', 'error');
        else setEditing({ kind: 'email', id, draft });
      } catch {
        notify('Error loading email draft', 'error');
      }
    },
    edit: (id) => void editInvoice(id),
    duplicate: async (id) => {
      if (!confirm('Duplicate this invoice into a new draft?')) return;
      try {
        const result = await (await apiFetch(`/api/invoices/${id}/duplicate`, { method: 'POST' })).json();
        if (result.success) {
          notify(`Duplicated into draft #${result.invoice_number}!`);
          await loadInvoices();
          await editInvoice(result.invoice_id);
        } else notify(result.error || 'Failed to duplicate invoice', 'error');
      } catch {
        notify('Error duplicating invoice', 'error');
      }
    },
    setStatus: (id, status) => void setStatus(id, status),
    remove: (id) =>
      void remove(`/api/invoices/${id}`, 'Are you sure you want to permanently delete this invoice record? This action cannot be undone.',
        'Invoice deleted successfully', 'Failed to delete invoice', loadInvoices),
  };

  const save = async () => {
    const f = builder.form;
    const client = clients.find((c) => String(c.id) === f.client);
    if (!client) return notify('Choose an existing client. Add new clients in Clients & Senders.', 'error');
    const items = f.lines
      .filter((l) => l.desc.trim())
      .map((l) => ({ description: l.desc.trim(), quantity: parseFloat(l.qty) || 0, unit_price: parseFloat(l.price) || 0 }));
    if (!items.length) return notify('Please add at least one line item with a description.', 'error');
    const payload = {
      invoice_number: f.number.trim(),
      sender_id: f.sender || null,
      client_id: f.client || null,
      client_name: client.name,
      issue_date: f.issue,
      due_date: f.due,
      status: f.editingId ? f.status : 'draft',
      discount_amount: parseFloat(f.discount) || 0,
      tax_rate: parseFloat(f.tax) || 0,
      payment_instructions: f.payment,
      notes: f.notes,
      items,
    };
    try {
      const res = await apiFetch(f.editingId ? `/api/invoices/${f.editingId}` : '/api/invoices', jsonInit(f.editingId ? 'PUT' : 'POST', payload));
      const data = await res.json();
      if (!data.success) return notify(data.error || 'Failed to save invoice', 'error');
      notify(`Invoice #${payload.invoice_number} saved successfully!`);
      await loadInvoices();
      if (f.downloadPdf) navigation.go(`/api/invoices/${f.editingId || data.invoice_id}/pdf`);
      void builder.reset(senders);
      switchTab('tab-history');
    } catch (e) {
      console.error('Error saving invoice:', e);
      notify('Error saving invoice', 'error');
    }
  };

  const runRecurring = async (fromPresets: boolean) => {
    try {
      const data = await (await apiFetch('/api/invoices/recurring/run', { method: 'POST' })).json();
      if (!data.success) return notify(data.error || 'Failed to execute recurring check', 'error');
      if (data.created_count > 0) {
        notify(fromPresets ? `Generated ${data.created_count} recurring invoice(s)!` : `Generated ${data.created_count} recurring invoice(s) for ${data.date}!`);
        await loadInvoices();
      } else {
        notify(fromPresets
          ? 'Recurring check ran: No invoices due today.'
          : `Recurring check ran for ${data.date}: No scheduled invoices due (${data.active_recurring_presets} active templates).`);
      }
      if (fromPresets) await loadPresets();
    } catch {
      notify(fromPresets ? 'Error executing recurring check' : 'Error executing recurring invoices check', 'error');
    }
  };

  const usePreset = async (p: Preset) => {
    await builder.reset(senders);
    switchTab('tab-builder');
    await builder.applyPreset(p, senders, clients);
    notify(`Loaded preset "${p.preset_name}" into invoice builder!`);
  };

  const editPreset = async (id: number) => {
    try {
      setEditing({ kind: 'preset', record: await getJson<Preset>(`/api/invoices/presets/detail/${id}`) });
    } catch {
      notify('Failed to load preset details', 'error');
    }
  };

  const pane = (id: Tab) => ({ id, className: 'tab-pane', style: { display: tab === id ? 'block' : 'none' } });
  const close = () => setEditing(null);

  return (
    <>
      <div className="container">
        <TopNav active="invoices" home="/invoices" title="Invoice Generator" subtitle="Billing Console & History" />

        <div className="page-header">
          <div className="header-left">
            <div className="pulse-icon-box">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <div className="header-headings">
              <h1>Invoices</h1>
              <p>Create, send and track what you're owed.</p>
            </div>
          </div>
          <button className="btn btn-primary" onClick={newInvoice}>+ New Invoice</button>
        </div>

        <div className="main-tabs-bar">
          {TABS.map(([id, label]) => (
            <button key={id} className={`tab-btn${tab === id ? ' active' : ''}`} onClick={() => switchTab(id)}>{label}</button>
          ))}
        </div>

        <div {...pane('tab-history')}>
          <HistoryTab
            invoices={invoices}
            summary={summary}
            senders={senders}
            clients={clients}
            filters={filters}
            onFilters={changeFilters}
            onReset={() => changeFilters({ ...NO_FILTERS, status: 'all' })}
            onRunRecurring={() => runRecurring(false)}
            actions={actions}
          />
        </div>

        <div {...pane('tab-builder')}>
          <BuilderTab
            form={builder.form}
            senders={senders}
            clients={clients}
            presetsVersion={presetsVersion}
            onChange={builder.change}
            onForm={builder.setForm}
            onApplyPreset={(p) => void builder.applyPreset(p, senders, clients)}
            onSave={() => void save()}
            onReset={() => void builder.reset(senders)}
            onBack={() => switchTab('tab-history')}
          />
        </div>

        <div {...pane('tab-presets')}>
          <PresetsTab
            presets={presets}
            clients={clients}
            onNew={() => setEditing({ kind: 'preset', record: null })}
            onUse={(p) => void usePreset(p)}
            onEdit={(id) => void editPreset(id)}
            onDelete={(p) =>
              void remove(`/api/invoices/presets/${p.id}`, `Are you sure you want to delete preset "${p.preset_name}"?`,
                `Preset "${p.preset_name}" deleted.`, 'Failed to delete preset', loadPresets)
            }
            onRunRecurring={() => runRecurring(true)}
          />
        </div>

        <div {...pane('tab-hours')}>
          <HoursTab visible={tab === 'tab-hours'} />
        </div>

        <div {...pane('tab-entities')}>
          <EntitiesTab
            senders={senders}
            clients={clients}
            onAddSender={() => setEditing({ kind: 'sender', record: null })}
            onEditSender={(s) => setEditing({ kind: 'sender', record: s })}
            onDefaultSender={async (s) => {
              try {
                const data = await (await apiFetch(`/api/invoices/senders/${s.id}/default`, { method: 'PATCH' })).json();
                if (data.success) {
                  notify('Default sender updated');
                  await loadSenders();
                }
              } catch {
                notify('Error setting default sender', 'error');
              }
            }}
            onDeleteSender={(s) =>
              void remove(`/api/invoices/senders/${s.id}`, 'Are you sure you want to delete this sender profile?',
                'Sender profile deleted', 'Failed to delete sender', loadSenders)
            }
            onAddClient={() => setEditing({ kind: 'client', record: null })}
            onEditClient={(c) => setEditing({ kind: 'client', record: c })}
            onDeleteClient={(c) =>
              void remove(`/api/invoices/clients/${c.id}`, 'Are you sure you want to delete this client and all their presets? Past invoices for this client will be preserved.',
                'Client deleted', 'Failed to delete client', async () => {
                  await loadClients();
                  await loadSummary();
                  await loadPresets();
                })
            }
          />
        </div>
      </div>

      {editing?.kind === 'sender' && <SenderModal record={editing.record} notify={notify} onClose={close} onSaved={loadSenders} />}
      {editing?.kind === 'client' && (
        <ClientModal record={editing.record} notify={notify} onClose={close} onSaved={async () => {
          await loadClients();
          await loadSummary();
        }} />
      )}
      {editing?.kind === 'preset' && (
        <PresetModal preset={editing.record} senders={senders} clients={clients} hoursSources={hoursSources} notify={notify} onClose={close} onSaved={loadPresets} />
      )}
      {editing?.kind === 'email' && (
        <EmailModal
          invoiceId={editing.id}
          number={invoices?.find((i) => i.id === editing.id)?.invoice_number}
          draft={editing.draft}
          notify={notify}
          onClose={close}
          onSent={() => void loadInvoices()}
          onMarkSent={() => {
            close();
            void setStatus(editing.id, 'sent');
          }}
        />
      )}

      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`} style={t.leaving ? { opacity: 0, transform: 'translateY(10px)', transition: 'all 0.25s ease' } : undefined}>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </>
  );
}
