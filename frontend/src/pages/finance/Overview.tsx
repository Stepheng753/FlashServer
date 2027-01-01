import type { ReactNode } from 'react';
import type { Budget, Summary } from './types';
import { formatCurrency, signClass } from './util';

/** Change since the last sync; for debts an increase is bad. */
export function changeSince(list: { balance: number; balance_change?: number; account_type?: string }[] | undefined, liability: boolean): number {
  return (list ?? []).reduce((total, a) => {
    const change = Number(a.balance_change) || 0;
    if (!liability) return total + change;
    const balance = Number(a.balance) || 0;
    // Card debt is the negative of the balance, so a credit counts against it
    if (a.account_type === 'credit') return total - change;
    return total + (Math.abs(balance) - Math.abs(balance - change));
  }, 0);
}

function ChangePill({ change, liability }: { change: number | null; liability?: boolean }) {
  if (change === null) return null;
  const tone = Math.abs(change) < 0.005 ? 'neutral' : signClass(liability ? -change : change);
  return (
    <span className={`acct-change-pill kpi-chg ${tone}`} style={{ display: 'inline-flex', marginLeft: 8 }} title="Change since last sync">
      {formatCurrency(change, true)}
    </span>
  );
}

function Card({ title, tint, icon, value, tone, children }: { title: string; tint: [string, string]; icon: string; value: string; tone?: string; children: ReactNode }) {
  return (
    <div className="metric-card">
      <div className="metric-header">
        <span className="metric-title">{title}</span>
        <div className="metric-icon" style={{ background: tint[0], color: tint[1] }}>{icon}</div>
      </div>
      <div className={`metric-value ${tone ?? ''}`}>{value}</div>
      {children}
    </div>
  );
}

const GREEN: [string, string] = ['rgba(16, 185, 129, 0.15)', '#10b981'];
const RED: [string, string] = ['rgba(239, 68, 68, 0.15)', '#ef4444'];

export function Overview({ summary: s, budget: b }: { summary: Summary | null; budget: Budget | null }) {
  const cats = s?.categories ?? {};
  const change = (key: keyof typeof cats, liability = false) => (s ? changeSince(cats[key], liability) : null);
  const show = (n: number | null | undefined) => (s ? formatCurrency(n) : '--');
  const shownBudget = (n: number | undefined) => (b ? formatCurrency(n) : '--');
  const util = s?.credit_utilization || 0;
  const flow = b?.net_monthly_cash_flow ?? 0;
  const netChange = s?.net_worth_change != null ? Number(s.net_worth_change) || 0 : null;

  return (
    <>
      <div className="net-worth-hero-card">
        <div className="net-worth-hero-title"><span>Total Estimated Net Worth</span></div>
        <div className="net-worth-hero-value-wrap">
          <div className={`net-worth-hero-value ${s ? (s.net_worth >= 0 ? 'positive' : 'negative') : ''}`}>{show(s?.net_worth)}</div>
          {netChange !== null && (
            <span className={`net-worth-change-pill ${signClass(netChange)}`} style={{ display: 'inline-flex' }} title="Net worth change since last sync">
              {formatCurrency(netChange, true)}
            </span>
          )}
        </div>
        <div className="net-worth-hero-meta">
          <span>Assets: <strong style={{ color: 'var(--positive)' }}>{formatCurrency(s?.total_assets)}</strong></span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>Liabilities: <strong style={{ color: 'var(--negative)' }}>{formatCurrency(s?.total_liabilities)}</strong></span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>Home Equity: <strong style={{ color: 'var(--primary-blue)' }}>{formatCurrency(s?.home_equity)}</strong></span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>Monthly Income: <strong style={{ color: 'var(--positive)' }}>{formatCurrency(b?.total_monthly_income_posttax)}</strong></span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>Monthly Expenses: <strong style={{ color: 'var(--negative)' }}>{formatCurrency(b?.total_monthly_expenses)}</strong></span>
        </div>
      </div>

      <div className="metrics-row metrics-row-4">
        <Card title="Liquid Cash (Operating + HYSA)" tint={GREEN} icon="💵" value={show(s?.liquid_cash)} tone="positive">
          <div className="metric-sub"><span>Checking & High-Yield Savings</span><ChangePill change={change('cash')} /></div>
        </Card>
        <Card title="Credit Card Balances" tint={['rgba(245, 158, 11, 0.15)', '#f59e0b']} icon="💳" value={formatCurrency(s?.credit_debt)}>
          <div className="metric-sub">
            <span>
              {!s ? '0.0% util • Total Limit: $0.00' : s.total_credit_limit > 0 ? `${util.toFixed(1)}% util • Limit: ${formatCurrency(s.total_credit_limit)}` : `${util.toFixed(1)}% util`}
            </span>
            <ChangePill change={change('credit', true)} liability />
          </div>
          <div className="progress-bar-wrap" title="Credit Utilization">
            <div className="progress-bar-fill" style={{ width: `${Math.max(1, Math.min(util, 100))}%`, background: util > 30 ? '#ef4444' : util > 10 ? '#f59e0b' : '#10b981' }} />
          </div>
        </Card>
        <Card title="Total Monthly Income" tint={GREEN} icon="💰" value={shownBudget(b?.total_monthly_income_posttax)} tone="positive">
          <div className="metric-sub"><span>{b ? `+ ${formatCurrency(b.total_monthly_income_pretax)}/mo pre-tax` : 'Take-home pay & cashflow'}</span></div>
        </Card>
        <Card title="Total Monthly Expenses" tint={RED} icon="💸" value={shownBudget(b?.total_monthly_expenses)} tone="negative">
          <div className="metric-sub"><span>{b ? `Net Flow: ${flow >= 0 ? '+' : ''}${formatCurrency(flow)}/mo` : 'Recurring obligations'}</span></div>
        </Card>
      </div>

      <div className="metrics-row metrics-row-3" style={{ marginBottom: 24 }}>
        <Card title="Invested Portfolio" tint={['rgba(168, 85, 247, 0.15)', '#a855f7']} icon="📈" value={show(s?.investments)} tone="neutral">
          <div className="metric-sub">
            <span>{s ? `Vested: ${formatCurrency(s.vested_investments)}` : 'Retirement & Brokerage'}</span>
            <ChangePill change={change('investments')} />
          </div>
        </Card>
        <Card title="Real Estate Asset" tint={GREEN} icon="🏡" value={s?.property_value != null ? formatCurrency(s.property_value) : '--'} tone="positive">
          <div className="metric-sub"><span>{cats.property?.[0]?.name ?? 'Primary Residence / Real Estate'}</span><ChangePill change={change('property')} /></div>
        </Card>
        <Card title="Total Loans" tint={RED} icon="🏠" value={show(s?.mortgage_debt)} tone="negative">
          <div className="metric-sub"><span>{cats.mortgage?.[0]?.name ?? 'Mortgages & Term Debt'}</span><ChangePill change={change('mortgage', true)} liability /></div>
        </Card>
      </div>
    </>
  );
}
