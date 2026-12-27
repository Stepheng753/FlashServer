import type { Account, CategoryKey } from './types';

export function formatCurrency(num: number | string | null | undefined, showSign = false): string {
  const value = parseFloat(String(num)) || 0;
  const formatted = Math.abs(value).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (value < 0) return `-${formatted}`;
  return showSign ? `+${formatted}` : formatted;
}

export const signClass = (n: number) => (n > 0 ? 'positive' : n < 0 ? 'negative' : 'neutral');

export const CATEGORIES: { key: CategoryKey; title: string; icon: string; color: string; types: string[] }[] = [
  { key: 'cash', title: 'Cash & Liquid Savings', icon: '💵', color: '#06b6d4', types: ['cash', 'checking', 'savings'] },
  { key: 'credit', title: 'Credit Cards & Revolving Credit', icon: '💳', color: '#ef4444', types: ['credit', 'credit_card'] },
  { key: 'investment', title: 'Investments & Retirement Portfolio', icon: '📈', color: '#a855f7', types: ['investment', 'investments', 'retirement'] },
  { key: 'property_mortgage', title: 'Real Estate & Mortgages', icon: '🏡', color: '#f59e0b', types: ['property', 'real_estate', 'mortgage', 'loan'] },
];

export function categoryOf(type: string | null | undefined): CategoryKey {
  const lower = (type || '').toLowerCase();
  if (lower === 'property_mortgage') return 'property_mortgage';
  return CATEGORIES.find((c) => c.types.includes(lower))?.key ?? 'investment';
}

export type Orders = Partial<Record<CategoryKey, string[]>>;

export function loadOrders(): Orders {
  const orders: Orders = {};
  for (const { key } of CATEGORIES) {
    try {
      const raw = localStorage.getItem(`finance_order_${key}`);
      if (raw) orders[key] = JSON.parse(raw);
    } catch {
      /* ignore a corrupt entry */
    }
  }
  return orders;
}

/** Saved ids first, in their saved order; unknown accounts keep their original order after them. */
export function applyOrder(accounts: Account[], order: string[] | undefined): Account[] {
  if (!order?.length) return accounts;
  const rank = (a: Account) => {
    const i = order.indexOf(a.id);
    return i === -1 ? order.length : i;
  };
  return [...accounts].sort((a, b) => rank(a) - rank(b));
}

export function moveId(ids: string[], id: string, beforeId: string | null): string[] {
  if (id === beforeId) return ids;
  const rest = ids.filter((x) => x !== id);
  const at = beforeId === null ? rest.length : rest.indexOf(beforeId);
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}

export interface SyncStatus { badge: 'manual' | 'never' | 'stale' | null; text: string; title: string; stale: boolean; relative: string; full: string }

export function syncStatus(account: Account, now = new Date()): SyncStatus {
  const base = { relative: '', full: '', stale: false };
  if (account.is_manual) return { ...base, badge: 'manual', text: 'Manual Tracking', title: 'Manually tracked account / asset' };
  if (!account.last_synced) return { ...base, badge: 'never', text: 'Never synced', title: 'No sync recorded', stale: true };
  const date = new Date(account.last_synced);
  const ms = now.getTime() - date.getTime();
  const hours = ms / 3_600_000;
  const full = `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  const relative =
    hours < 1 ? `${Math.max(1, Math.round(ms / 60_000))}m ago` : hours < 24 ? `${Math.round(hours)}h ago` : `${Math.round(hours / 24)}d ago`;
  // Stale once SimpleFIN has not refreshed from the bank for more than 3 days
  return hours > 72
    ? { badge: 'stale', text: `${relative} (${full})`, title: `SimpleFIN last polled bank: ${full}`, stale: true, relative, full }
    : { badge: null, text: `${relative} • ${full}`, title: `SimpleFIN last pulled data from bank API: ${full}`, stale: false, relative, full };
}

export function monthlyAmount(raw: string, frequency: string): number {
  const value = parseFloat(raw) || 0;
  if (frequency === 'biweekly') return (value * 26) / 12;
  if (frequency === 'weekly') return (value * 52) / 12;
  if (frequency === 'annual') return value / 12;
  return value;
}

export interface Portfolio {
  has401k: boolean; b401k: number; hasIra: boolean; bIra: number; hasProperty: boolean; bProperty: number;
  bBrokerage: number; bMortgage: number;
}

/** Sorts account balances into the buckets the retirement projection starts from. */
export function detectPortfolio(accounts: Account[]): Portfolio {
  const p: Portfolio = { has401k: false, b401k: 0, hasIra: false, bIra: 0, hasProperty: false, bProperty: 0, bBrokerage: 0, bMortgage: 0 };
  for (const account of accounts) {
    const balance = Number(account.balance) || 0;
    const name = (account.name || '').toLowerCase();
    const type = account.account_type;
    if (name.includes('401k') || name.includes('401(k)') || (type === 'retirement' && name.includes('401'))) {
      p.b401k += balance;
      p.has401k = true;
    } else if (name.includes('ira') || type === 'retirement') {
      p.bIra += balance;
      p.hasIra = true;
    } else if (type === 'property' || type === 'real_estate') {
      p.bProperty += balance;
      p.hasProperty = true;
    } else if (type === 'investment') p.bBrokerage += balance;
    else if (type === 'mortgage' || type === 'loan') p.bMortgage += Math.abs(balance);
  }
  return p;
}

export interface Point {
  year: number; horizon: number; b401k: number; bIra: number; totalInvest: number; property: number; mortgage: number;
  netWorth: number; realInvest: number; realProperty: number; realNetWorth: number; cumDeposits: number; compoundEarned: number; discount: number;
}

export interface Assumptions { years: number; currentYear: number; stockRate: number; propertyRate: number; inflation: number; contrib401k: number; contribIra: number }

/** Year-by-year compounding; the mortgage is paid down evenly over about 27 years. */
export function project(p: Portfolio, a: Assumptions): Point[] {
  let [k, ira, brokerage, property, mortgage] = [p.b401k, p.bIra, p.bBrokerage, p.bProperty, p.bMortgage];
  const start = k + ira + brokerage;
  const paydown = mortgage > 0 ? mortgage / 27 : 0;
  let deposits = 0;
  const points: Point[] = [];
  for (let y = 0; y <= a.years; y++) {
    if (y > 0) {
      const c401k = p.has401k ? a.contrib401k : 0;
      const cIra = p.hasIra ? a.contribIra : 0;
      k = k * (1 + a.stockRate) + c401k;
      ira = ira * (1 + a.stockRate) + cIra;
      brokerage *= 1 + a.stockRate;
      property *= 1 + a.propertyRate;
      mortgage = Math.max(0, mortgage - paydown);
      deposits += c401k + cIra;
    }
    const total = k + ira + brokerage;
    const netWorth = total + property - mortgage;
    const discount = Math.pow(1 + a.inflation, y);
    points.push({
      year: a.currentYear + y, horizon: y, b401k: k, bIra: ira, totalInvest: total, property, mortgage, netWorth,
      realInvest: total / discount, realProperty: property / discount, realNetWorth: netWorth / discount,
      cumDeposits: deposits, compoundEarned: y ? Math.max(0, total - start - deposits) : 0, discount,
    });
  }
  return points;
}

export function chartColors(theme: string) {
  const dark = theme === 'dark';
  return {
    text: dark ? '#f3f4f6' : '#111827',
    muted: dark ? '#9ca3af' : '#6b7280',
    grid: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
    tooltipBg: dark ? '#1f2937' : '#ffffff',
    tooltipBorder: dark ? '#374151' : '#e5e7eb',
  };
}
