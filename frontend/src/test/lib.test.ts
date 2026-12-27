import { describe, expect, it } from 'vitest';
import { route } from '../App';
import { hexToRgb, hsvToRgb, rgbToCmyk, rgbToHex, rgbToHsv } from '../lib/color';
import { formatBytes, formatPhone, money } from '../lib/format';
import { sanitizeHtml } from '../lib/sanitize';
import { addDays, filterQuery, hoursBuckets, niceCeil, ordinalSuffix, scheduleText, totals } from '../pages/invoices/util';
import type { Preset } from '../pages/invoices/types';
import { safeNext } from '../pages/login/LoginPage';
import { safeUrl } from '../pages/finance/Budget';
import { changeSince } from '../pages/finance/Overview';
import type { Account } from '../pages/finance/types';
import { applyOrder, categoryOf, detectPortfolio, formatCurrency, monthlyAmount, moveId, project, syncStatus } from '../pages/finance/util';
import { storageTotals } from '../pages/monitoring/MonitoringPage';
import { moveCategory, moveTask } from '../pages/todo/reorder';
import type { Task } from '../pages/todo/types';
import { safeHref } from '../pages/tutoring/TutoringPage';

describe('routing and safe links', () => {
  it('maps every page', () => {
    expect(route('/')).toEqual({ page: 'todo' });
    expect(route('/invoices/7/preview')).toEqual({ page: 'preview', invoiceId: 7 });
    expect(route('/tutoring/dashboard')).toEqual({ page: 'tutoring' });
    for (const page of ['todo', 'monitoring', 'tutoring', 'invoices', 'finance', 'privacy', 'login']) {
      expect(route(`/${page}/`)?.page).toBe(page);
    }
    expect(route('/preview')).toBeNull();
    expect(route('/toString')).toBeNull();
  });

  it('only follows same-site ?next= values', () => {
    expect(safeNext('?next=%2Ffinance')).toBe('/finance');
    for (const bad of ['', '?next=https://evil.example', '?next=//evil.example', '?next=/%5Cevil.example', '?next=/login']) {
      expect(safeNext(bad)).toBe('/todo');
    }
  });

  it('refuses script URLs', () => {
    expect(safeHref('javascript:alert(1)')).toBe('#');
    expect(safeHref('https://drive.google.com/x')).toBe('https://drive.google.com/x');
    expect(safeUrl('javascript:alert(1)')).toBe('https://alert(1)');
    expect(safeUrl('rocket.com/pay')).toBe('https://rocket.com/pay');
  });

  it('sanitizes stored HTML to the server allowlist', () => {
    const dirty = '<b onclick="x()">Hi</b><script>x()</script><img src=x onerror=x()><a href="javascript:x()">a</a>';
    expect(sanitizeHtml(dirty)).toBe('<b>Hi</b><a>a</a>');
    expect(sanitizeHtml('<div style="text-align:center"><a href="mailto:a@b.co">m</a></div>')).toContain('mailto:a@b.co');
  });
});

describe('formatting and colour', () => {
  it('formats numbers', () => {
    expect(money(1234.5)).toBe('$1,234.50');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatPhone('16195551234')).toBe('+1 (619) 555-1234');
    expect(formatPhone('12345')).toBe('12345');
    expect(formatCurrency(-5, true)).toBe('-$5.00');
    expect(formatCurrency(5, true)).toBe('+$5.00');
  });

  it('round-trips colours', () => {
    const rgb = hexToRgb('#005fa3')!;
    const hsv = rgbToHsv(rgb);
    expect(rgbToHex(hsvToRgb(hsv.h, hsv.s, hsv.v))).toBe('#005FA3');
    expect(rgbToCmyk({ r: 0, g: 0, b: 0 })).toEqual({ c: 0, m: 0, y: 0, k: 100 });
    expect(hexToRgb('#abc')).toEqual({ r: 170, g: 187, b: 204 });
    expect(hexToRgb('nope')).toBeNull();
  });
});

describe('to-do ordering', () => {
  const task = (id: number, category: string) => ({ id, category }) as Task;
  const tasks = [task(1, 'A'), task(2, 'A'), task(3, 'B')];

  it('moves within and across columns', () => {
    expect(moveTask(tasks, 2, 'A', 1).map((t) => t.id)).toEqual([2, 1, 3]);
    const moved = moveTask(tasks, 1, 'B', 3);
    expect(moved.map((t) => [t.id, t.category])).toEqual([[2, 'A'], [1, 'B'], [3, 'B']]);
  });

  it('returns the same array when nothing changes, so drag events do not loop', () => {
    expect(moveTask(tasks, 1, 'A', 2)).toBe(tasks);
    expect(moveTask(tasks, 1, 'A', 1)).toBe(tasks);
    const categories = [{ name: 'A' }, { name: 'B' }];
    expect(moveCategory(categories, 'A', 'B', true)).toBe(categories);
    expect(moveCategory(categories, 'A', 'B', false).map((c) => c.name)).toEqual(['B', 'A']);
  });
});

describe('invoices', () => {
  it('totals with discount and tax, never below zero', () => {
    expect(totals([{ quantity: '2', unit_price: '50' }], 10, 10)).toEqual({ subtotal: 100, total: 99 });
    expect(totals([{ quantity: 1, unit_price: 5 }], 50, 0).total).toBe(0);
  });

  it('describes schedules', () => {
    const preset = (recurrence_type: string, recurrence_day: number) => ({ recurrence_type, recurrence_day }) as Preset;
    expect(scheduleText(preset('monthly', 22))).toBe('Monthly on the 22nd');
    expect(scheduleText(preset('monthly', 31))).toBe('Monthly on last day');
    expect(scheduleText(preset('biweekly', 4))).toBe('Every other Fri');
    expect([1, 2, 3, 11, 13].map(ordinalSuffix)).toEqual(['st', 'nd', 'rd', 'th', 'th']);
  });

  it('builds dates, filters and chart buckets', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02');
    expect(filterQuery({ status: 'all', search: ' a ', sender: '', client: '3', start: '', end: '' })).toBe('search=a&client_id=3');
    expect(hoursBuckets({ start: '2026-01-01', end: '2026-01-07' }).buckets).toHaveLength(7);
    expect(hoursBuckets({ start: '2026-01-01', end: '2026-12-31' })).toMatchObject({ monthly: true });
    expect(niceCeil(13)).toBe(20);
  });
});

describe('finance', () => {
  const account = (id: string, account_type: string, balance: number, name = id) => ({ id, account_type, balance, name }) as Account;

  it('buckets accounts and projects growth', () => {
    const portfolio = detectPortfolio([
      account('a', 'retirement', 100, 'Work 401k'), account('b', 'investment', 50, 'Roth IRA'),
      account('c', 'mortgage', -270), account('d', 'property', 500),
    ]);
    expect(portfolio).toMatchObject({ b401k: 100, bIra: 50, bMortgage: 270, bProperty: 500, bBrokerage: 0 });
    const points = project(portfolio, { years: 2, currentYear: 2026, stockRate: 0.1, propertyRate: 0, inflation: 0, contrib401k: 10, contribIra: 0 });
    expect(points.map((p) => p.year)).toEqual([2026, 2027, 2028]);
    expect(points[1]!.b401k).toBeCloseTo(120);
    expect(points[1]!.mortgage).toBeCloseTo(260);
    expect(points[2]!.cumDeposits).toBe(20);
  });

  it('orders accounts and normalises amounts', () => {
    const list = [account('a', 'cash', 1), account('b', 'cash', 2), account('c', 'cash', 3)];
    expect(applyOrder(list, ['c', 'a']).map((a) => a.id)).toEqual(['c', 'a', 'b']);
    expect(moveId(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(categoryOf('checking')).toBe('cash');
    expect(categoryOf('loan')).toBe('property_mortgage');
    expect(monthlyAmount('120', 'annual')).toBe(10);
    expect(monthlyAmount('60', 'biweekly')).toBe(130);
  });

  it('flags stale syncs and counts debt changes by size', () => {
    const now = new Date('2026-06-10T12:00:00Z');
    const synced = (last_synced: string) => ({ last_synced, is_manual: 0 }) as Account;
    expect(syncStatus(synced('2026-06-01T12:00:00Z'), now)).toMatchObject({ badge: 'stale', relative: '9d ago' });
    expect(syncStatus(synced('2026-06-10T10:00:00Z'), now)).toMatchObject({ badge: null, relative: '2h ago' });
    expect(changeSince([{ balance: -900, balance_change: 100 }], true)).toBe(-100);
  });

  it('totals only mounted drives', () => {
    const disk = { total_bytes: 100, used_bytes: 25, free_bytes: 75 };
    expect(storageTotals([disk, {}] as never)).toMatchObject({ count: 1, percent: 25 });
    expect(storageTotals([])).toBeNull();
  });
});
