import type { ChartConfiguration, ChartDataset } from 'chart.js';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { apiFetch } from '../../lib/api';
import { useDocumentTheme } from '../../lib/useDocumentTheme';
import { ChartCanvas } from './ChartCanvas';
import type { Account, CategoryKey, History } from './types';
import { CATEGORIES, chartColors, formatCurrency } from './util';

const TIMEFRAMES = ['1m', '3m', '6m', '1y', 'all'];

/** Net worth, one account group, or one account over time. `version` changes when balances do. */
export function HistoryChart({ accounts, version }: { accounts: Account[]; version: number }) {
  const [timeframe, setTimeframe] = useState('all');
  const [account, setAccount] = useState('');
  const [group, setGroup] = useState<CategoryKey | ''>('');
  const [history, setHistory] = useState<History | null>(null);
  const theme = useDocumentTheme();
  const selected = accounts.some((a) => a.id === account) ? account : '';

  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ timeframe });
    if (selected) params.set('account_id', selected);
    if (group) params.set('groups', group);
    apiFetch(`/api/finance/history?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => current && json.status === 'success' && setHistory(json.data))
      .catch((e) => console.error('Error fetching historical growth data:', e));
    return () => {
      current = false;
    };
  }, [timeframe, selected, group, version]);

  const build = useCallback(
    (ctx: CanvasRenderingContext2D): ChartConfiguration<'line'> | null => {
      if (!history?.labels) return null;
      const colors = chartColors(theme);
      let datasets: ChartDataset<'line'>[];
      // The response says what it holds: a `series` map for account groups, one line otherwise
      const [key, data] = Object.entries(history.series ?? {})[0] ?? [];
      const category = CATEGORIES.find((c) => c.key === key);
      if (category && data) {
        datasets = [{ label: `${category.title} ($)`, data, borderColor: category.color, backgroundColor: `${category.color}1a`, fill: false, tension: 0.35, borderWidth: 2.5, pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: category.color }];
      } else {
        const gradient = ctx.createLinearGradient(0, 0, 0, 360);
        gradient.addColorStop(0, 'rgba(59, 130, 246, 0.35)');
        gradient.addColorStop(1, 'rgba(59, 130, 246, 0.01)');
        datasets = [{ label: selected ? 'Account Balance ($)' : 'Estimated Net Worth ($)', data: history.net_worth, borderColor: '#3b82f6', backgroundColor: gradient, fill: true, tension: 0.35, borderWidth: 3, pointRadius: 4, pointHoverRadius: 7, pointBackgroundColor: '#3b82f6' }];
      }
      return {
        type: 'line' as const,
        data: { labels: history.labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index' as const, intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: colors.tooltipBg, titleColor: colors.text, bodyColor: colors.text, borderColor: colors.tooltipBorder,
              borderWidth: 1, padding: 12, boxPadding: 6, usePointStyle: true,
              callbacks: { label: (item) => ` ${item.dataset.label}: ${formatCurrency(item.parsed.y)}` },
            },
          },
          scales: {
            x: { grid: { color: colors.grid }, ticks: { color: colors.muted, font: { family: 'JetBrains Mono', size: 11 } } },
            y: { grid: { color: colors.grid }, ticks: { color: colors.muted, font: { family: 'JetBrains Mono', size: 11 }, callback: (v) => `${(Number(v) / 1000).toFixed(0)}k` } },
          },
        },
      };
    },
    [history, theme, selected],
  );

  return (
    <div className="chart-section">
      <div className="chart-header">
        <div className="chart-titles">
          <h2>Portfolio History</h2>
          <p>Interactive SQLite historical snapshots showing asset growth, debt amortization, and net worth progress</p>
        </div>
        <div className="chart-controls">
          <div className="chart-tf">
            {TIMEFRAMES.map((tf) => (
              <button key={tf} className={timeframe === tf ? 'active' : ''} onClick={() => setTimeframe(tf)}>{tf.toUpperCase()}</button>
            ))}
          </div>
          <select
            aria-label="Chart account"
            value={selected}
            onChange={(e) => {
              setAccount(e.target.value);
              if (e.target.value) setGroup('');
            }}
            style={{ width: 220, maxWidth: '100%', textOverflow: 'ellipsis', padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color,#d1d5db)', background: 'var(--card-bg,transparent)', color: 'inherit', font: 'inherit', fontSize: 13 }}
          >
            <option value="">All Accounts</option>
            {accounts.map((a) => {
              const full = `${a.institution ? `${a.institution} - ` : ''}${a.name}`;
              return <option key={a.id} value={a.id} title={full}>{full.length > 50 ? `${full.slice(0, 49).trimEnd()}…` : full}</option>;
            })}
          </select>
        </div>
      </div>
      <div className="chart-wrapper">
        <ChartCanvas build={build} />
      </div>
      <div className="chart-filters">
        <button
          className={!group && !selected ? 'active' : ''}
          style={{ '--gc': '#3b82f6' } as CSSProperties}
          onClick={() => {
            setGroup('');
            setAccount('');
          }}
        >
          <span className="mark" />Net Worth
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            className={group === c.key ? 'active' : ''}
            style={{ '--gc': c.color } as CSSProperties}
            onClick={() => {
              // One view at a time; clicking the active one returns to Net Worth
              setGroup(group === c.key ? '' : c.key);
              if (group !== c.key) setAccount('');
            }}
          >
            <span className="mark" />{c.title}
          </button>
        ))}
      </div>
    </div>
  );
}
