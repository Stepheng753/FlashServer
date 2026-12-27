import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { apiFetch, navigation } from '../lib/api';
import FinancePage from '../pages/finance/FinancePage';
import InvoicesPage from '../pages/invoices/InvoicesPage';
import LoginPage from '../pages/login/LoginPage';
import MonitoringPage from '../pages/monitoring/MonitoringPage';
import { InvoiceSheet, type PrintableInvoice } from '../pages/preview/PreviewPage';
import PrivacyPage from '../pages/privacy/PrivacyPage';
import TodoPage from '../pages/todo/TodoPage';
import TutoringPage from '../pages/tutoring/TutoringPage';
import { mockApi } from './mockApi';

const task = { id: 1, category: 'Work', text: 'Write <b>report</b>', completed: false, status: 'active', display_order: 1, archived_at: null, day_tag: '', size_tag: '' };
const todoRoutes = {
  'GET /api/todo/items': { categories: [{ id: 5, name: 'Work', color: '#005fa3', custom_status: '', display_order: 1 }], tasks: [task] },
  'GET /api/todo/categories/archived-summary': { archived_categories: [] },
  'POST /api/todo/items': { success: true },
  'PATCH /api/todo/items/1': { success: true },
  'PATCH /api/todo/categories/status': { success: true },
  'POST /api/todo/reorder': { success: true },
};

describe('session handling', () => {
  it('sends a signed-out browser to the login page', async () => {
    const go = vi.spyOn(navigation, 'go').mockImplementation(() => {});
    mockApi({ 'GET /x': new Response('{"error":"Could not verify!"}', { status: 401 }) });
    await apiFetch('/x');
    expect(go).toHaveBeenCalledWith(expect.stringContaining('/login?next='));
    go.mockClear();
    // A missing Google authorization is not a missing site login
    mockApi({ 'GET /y': new Response('{"status":"unauthenticated"}', { status: 401 }) });
    await apiFetch('/y');
    expect(go).not.toHaveBeenCalled();
    go.mockRestore();
  });

  it('logs in and shows the server error otherwise', async () => {
    const go = vi.spyOn(navigation, 'go').mockImplementation(() => {});
    const calls = mockApi({
      'POST /api/auth/login': (body: unknown) =>
        (body as { password: string }).password === 'right' ? { success: true } : new Response('{"error":"Invalid username or password."}', { status: 401 }),
    });
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText('Username'), 'me');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid username or password.');
    await userEvent.clear(screen.getByLabelText('Password'));
    await userEvent.type(screen.getByLabelText('Password'), 'right');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/todo'));
    expect(calls).toHaveLength(2);
    go.mockRestore();
  });
});

describe('To-Do board', () => {
  it('renders task text as text, adds tasks and tags them from the context menu', async () => {
    const calls = mockApi(todoRoutes);
    const { container } = render(<TodoPage />);
    const text = await screen.findByText('Write <b>report</b>');
    expect(container.querySelector('.task-text b')).toBeNull();
    expect(screen.getByText('1 Active (0 crossed out)')).toBeTruthy();

    await userEvent.type(screen.getByPlaceholderText('+ Add a task to Work...'), 'Call bank{Enter}');
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/api/todo/items', body: { text: 'Call bank', category: 'Work' } }));

    fireEvent.contextMenu(text);
    const menu = container.querySelector<HTMLElement>('#todo-context-menu')!;
    expect(menu.className).toContain('active');
    await userEvent.click(within(menu).getByText('Friday'));
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/api/todo/items/1', body: { day_tag: 'Friday' } }));
  });

  it('edits the category status on double click and crosses a task out', async () => {
    const calls = mockApi(todoRoutes);
    render(<TodoPage />);
    await userEvent.dblClick(await screen.findByText('No status set'));
    await userEvent.type(screen.getByPlaceholderText('Set category status...'), 'Busy{Enter}');
    await waitFor(() => expect(calls).toContainEqual({ method: 'PATCH', url: '/api/todo/categories/status', body: { category: 'Work', status: 'Busy' } }));
    await userEvent.click(screen.getByTitle('Cross out task'));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/api/todo/reorder', body: { items: [{ id: 1, display_order: 1, category: 'Work' }] } }));
  });

  it('opens the category modal with the live preview', async () => {
    mockApi(todoRoutes);
    render(<TodoPage />);
    await screen.findByText('Work');
    await userEvent.click(screen.getByRole('button', { name: 'New Category' }));
    await userEvent.type(screen.getByLabelText('Category Name'), 'Home');
    expect(screen.getByText('Home')).toBeTruthy();
    await userEvent.click(screen.getByText('Advanced'));
    expect(screen.getByTitle('Direct Hex code entry')).toBeTruthy();
  });
});

describe('invoices', () => {
  const sender = { id: 1, name: 'Acme', is_default: 1, payment_instructions: 'Zelle me', default_notes: 'Thanks' };
  const routes = {
    'GET /api/invoices/senders': [sender],
    'GET /api/invoices/clients': [{ id: 2, name: 'Pat', email: 'pat@example.com' }],
    'GET /api/invoices/presets': [],
    'GET /api/invoices/presets/2': [],
    'GET /api/invoices/hours/sources': [],
    'GET /api/invoices': [],
    'GET /api/invoices/summary': { total_invoiced: 10, outstanding: 5, paid: 5, total_clients: 1 },
    'GET /api/invoices/next-number': { next_number: 'INV-2026-009' },
    'POST /api/invoices': { success: true, invoice_id: 3 },
  };

  it('pre-fills the builder from the sender, totals the lines and saves a draft', async () => {
    const calls = mockApi(routes);
    render(<InvoicesPage />);
    await waitFor(() => expect(screen.getByDisplayValue('INV-2026-009')).toBeTruthy());
    expect(screen.getByDisplayValue('Zelle me')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '+ New Invoice' }));
    await waitFor(() => expect(screen.getByDisplayValue('Tutoring Session')).toBeTruthy());
    await userEvent.selectOptions(screen.getByLabelText('Bill To (Client)*'), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Save as Draft' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.url === '/api/invoices')?.body).toMatchObject({
      client_id: '2', client_name: 'Pat', status: 'draft', invoice_number: 'INV-2026-009',
      items: [{ description: 'Tutoring Session', quantity: 1, unit_price: 60 }],
    }));
  });

  it('requires an existing client', async () => {
    const calls = mockApi(routes);
    render(<InvoicesPage />);
    await waitFor(() => expect(screen.getByDisplayValue('Tutoring Session')).toBeTruthy());
    await userEvent.click(screen.getByText('Save as Draft'));
    expect(await screen.findByText(/Choose an existing client/)).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('renders the printable sheet', () => {
    const invoice: PrintableInvoice = {
      id: 4, invoice_number: 'INV-1', status: 'paid', issue_date: '2026-01-01', due_date: '2026-01-15', sender_name_snapshot: 'Acme',
      client_name_snapshot: 'Pat', sender_info: { phone: '6195551234' }, client_info: {}, subtotal: 100, discount_amount: 10, tax_rate: 10,
      total_amount: 99, items: [{ id: 1, description: 'Work', quantity: 2, unit_price: 50, amount: 100 }],
    };
    const { container } = render(<InvoiceSheet invoice={invoice} />);
    expect(container.textContent).toContain('+1 (619) 555-1234');
    expect(container.textContent).toContain('Tax (10.0%):$9.00');
    expect(screen.getByText('PAID')).toBeTruthy();
    expect(screen.getByTitle('Download Official Vector PDF').getAttribute('href')).toBe('/api/invoices/4/pdf');
  });
});

describe('other pages', () => {
  it('monitoring shows telemetry and re-queries when the sort changes', async () => {
    const calls = mockApi({
      'GET /api/monitoring/processes': { processes: [{ pid: 1, name: 'init', user: 'root', cpu_percent: 1, ram_percent: 2 }] },
      'GET /api/monitoring/storage': [],
      'GET /api/monitoring/services': [{ id: 'a', name: 'Traefik', type: 'Docker', status: 'online', status_class: 'badge-healthy', port: null, latency_ms: 2 }],
      'GET /api/monitoring/system': { is_wsl: false, environment: 'Production', os: 'Ubuntu', cpu: {}, memory: {} },
    });
    render(<MonitoringPage />);
    expect(await screen.findByText('Traefik')).toBeTruthy();
    expect(screen.getByText('1 / 1 Online')).toBeTruthy();
    await userEvent.click(screen.getByText('Sort by CPU'));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/monitoring/processes?sort=cpu&limit=10')).toBe(true));
  });

  it('tutoring disables texting when several sheets match', async () => {
    mockApi({
      'GET /api/tutoring/status': {
        dates: { start_date: '10.05.26', end_date: '10.11.26' }, is_authenticated: true, current_year: '2026', has_multiple_sheets: true,
        current_sheets: [{ id: '1', name: 'one' }, { id: '2', name: 'two' }], current_sheet: null,
      },
      'GET /api/tutoring/text-logs': 'log line',
    });
    render(<TutoringPage />);
    expect(await screen.findByText('2 Documents Found')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Run Send Text Messages' })).toHaveProperty('disabled', true);
    expect(screen.getByText('log line')).toBeTruthy();
  });

  it('finance syncs on load and lists accounts and budget', async () => {
    const calls = mockApi({
      'GET /api/finance/summary': { status: 'success', data: { net_worth: 100, total_assets: 100, total_liabilities: 0 } },
      'GET /api/finance/accounts': { status: 'success', accounts: [{ id: 'a', name: 'Checking', institution: 'Bank', account_type: 'checking', balance: 100, is_asset: 1, is_manual: 1 }] },
      'GET /api/finance/budget': { status: 'success', data: { incomes: [], expenses: [{ id: 1, category: 'expense', name: 'Rent', amount: 10, is_active: 1 }], net_monthly_cash_flow: -10 } },
      'GET /api/finance/history': { status: 'success', data: { labels: [], net_worth: [] } },
      'POST /api/finance/sync': { success: true, message: 'Synced' },
    });
    render(<FinancePage />);
    expect((await screen.findAllByText('Checking')).length).toBeGreaterThan(0);
    expect(screen.getByText('Rent')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/finance/sync')).toBe(true);
    await userEvent.click(screen.getByText('SimpleFIN Settings'));
    expect(screen.getByText('SimpleFIN Bridge Connection')).toBeTruthy();
  });

  it('privacy lists the Google scopes', () => {
    render(<PrivacyPage />);
    expect(screen.getByText('https://www.googleapis.com/auth/gmail.send')).toBeTruthy();
  });
});
