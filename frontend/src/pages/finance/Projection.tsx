import type { ChartConfiguration, ChartDataset } from 'chart.js';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useDocumentTheme } from '../../lib/useDocumentTheme';
import { ChartCanvas } from './ChartCanvas';
import type { Account } from './types';
import { chartColors, detectPortfolio, formatCurrency, project, type Point } from './util';

const SCENARIOS = {
  conservative: { label: 'Conservative (7%)', stock: '7.0', property: '3.0', inflation: '3.5' },
  moderate: { label: 'Moderate (10%)', stock: '10.0', property: '4.0', inflation: '3.0' },
  aggressive: { label: 'Aggressive (12%)', stock: '12.0', property: '5.0', inflation: '2.5' },
};
type Mode = 'compare' | 'breakdown';

const monthly = (investments: number) => (investments * 0.04) / 12;

/** Every fifth year plus both ends gets a marker. */
const markers = (length: number) => (ctx: { dataIndex: number }) =>
  ctx.dataIndex === 0 || ctx.dataIndex === length - 1 || ctx.dataIndex % 5 === 0 ? 5 : 0;

function GrowthChart({ points, mode }: { points: Point[]; mode: Mode }) {
  const theme = useDocumentTheme();
  const build = useCallback(
    (ctx: CanvasRenderingContext2D): ChartConfiguration<'line'> | null => {
      if (!points.length) return null;
      const colors = chartColors(theme);
      const gradient = (rgb: string) => {
        const g = ctx.createLinearGradient(0, 0, 0, 320);
        g.addColorStop(0, `rgba(${rgb}, 0.35)`);
        g.addColorStop(1, `rgba(${rgb}, 0.01)`);
        return g;
      };
      const area = (label: string, pick: (p: Point) => number, color: string, extra: Partial<ChartDataset<'line'>>): ChartDataset<'line'> => ({
        label, data: points.map((p) => Math.round(pick(p))), borderColor: color, ...extra,
      });
      const main = { fill: true, tension: 0.35, borderWidth: 3, pointRadius: markers(points.length) };
      const part = { fill: true, tension: 0.3, borderWidth: 2, pointRadius: 0 };
      const datasets =
        mode === 'compare'
          ? [
              area('Nominal Net Worth ($)', (p) => p.netWorth, '#3b82f6', { ...main, backgroundColor: gradient('59, 130, 246'), pointBackgroundColor: '#3b82f6' }),
              area('Real Purchasing Power (Inflation-Adjusted $)', (p) => p.realNetWorth, '#10b981', { ...main, backgroundColor: gradient('16, 185, 129'), pointBackgroundColor: '#10b981' }),
            ]
          : [
              area('401(k) Portfolio', (p) => p.b401k, '#8b5cf6', { ...part, backgroundColor: 'rgba(139, 92, 246, 0.1)' }),
              area('IRAs Portfolio', (p) => p.bIra, '#06b6d4', { ...part, backgroundColor: 'rgba(6, 182, 212, 0.1)' }),
              area('Real Estate Value', (p) => p.property, '#f59e0b', { ...part, backgroundColor: 'rgba(245, 158, 11, 0.1)' }),
              area('Total Liquid Investments', (p) => p.totalInvest, '#10b981', { backgroundColor: 'transparent', borderDash: [5, 5], borderWidth: 2.5, pointRadius: 0 }),
            ];
      return {
        type: 'line' as const,
        data: { labels: points.map((p) => p.year), datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index' as const, intersect: false },
          plugins: {
            legend: { display: true, position: 'top' as const, labels: { color: colors.text, font: { family: 'Inter', size: 12, weight: 600 } } },
            tooltip: {
              backgroundColor: colors.tooltipBg, titleColor: colors.text, bodyColor: colors.text, borderColor: colors.tooltipBorder, borderWidth: 1, padding: 12,
              callbacks: {
                label: (item) => `${item.dataset.label}: ${formatCurrency(item.raw as number)}`,
                afterBody: (items) => ['----------------------------', `Real 4% Monthly Income: ${formatCurrency(monthly(points[items[0]!.dataIndex]!.realInvest))} / mo`],
              },
            },
          },
          scales: {
            x: { grid: { color: colors.grid }, ticks: { color: colors.muted, font: { family: 'Inter', size: 11 }, maxTicksLimit: 12 } },
            y: {
              grid: { color: colors.grid },
              ticks: {
                color: colors.muted,
                font: { family: 'JetBrains Mono', size: 11 },
                callback: (v) => (Number(v) >= 1e6 ? `$${(Number(v) / 1e6).toFixed(1)}M` : Number(v) >= 1000 ? `$${(Number(v) / 1000).toFixed(0)}K` : `$${v}`),
              },
            },
          },
        },
      };
    },
    [points, mode, theme],
  );
  return <ChartCanvas build={build} />;
}

function NumberControl({ id, label, value, onChange, prefix, unit, step, max }: { id: string; label: string; value: string; onChange: (v: string) => void; prefix?: string; unit: string; step: string; max?: number }) {
  return (
    <div className="ctrl-group" style={{ display: 'flex' }}>
      <div className="ctrl-label-row"><label htmlFor={id}>{label}</label></div>
      <div className={`input-with-symbol${prefix ? '' : ' has-unit-only'}`}>
        {prefix && <span className="input-symbol">{prefix}</span>}
        <input type="number" id={id} className="form-input ctrl-input" step={step} min="0" max={max} value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="input-unit">{unit}</span>
      </div>
    </div>
  );
}

const Sub = ({ label, children, className = 'sub-val', highlight }: { label: string; children: ReactNode; className?: string; highlight?: boolean }) => (
  <div className={`proj-sub-row${highlight ? ' highlight-row' : ''}`}>
    <span className="sub-key">{label}</span>
    <span className={className}>{children}</span>
  </div>
);

export function ProjectionSection({ accounts }: { accounts: Account[] }) {
  const [target, setTarget] = useState('2065');
  const [k401, setK401] = useState('24500');
  const [ira, setIra] = useState('7500');
  const [stock, setStock] = useState('10.0');
  const [property, setProperty] = useState('4.0');
  const [inflation, setInflation] = useState('3.0');
  const [scenario, setScenario] = useState('moderate');
  const [mode, setMode] = useState<Mode>('compare');

  const currentYear = new Date().getFullYear();
  const targetYear = Math.max(currentYear + 1, parseInt(target) || 2065);
  const years = targetYear - currentYear;
  const inflationRate = (parseFloat(inflation) || 3) / 100;
  const portfolio = useMemo(() => detectPortfolio(accounts), [accounts]);
  const points = useMemo(
    () =>
      accounts.length
        ? project(portfolio, {
            // A half-typed year such as 20650 must not build an enormous series
            years: Math.min(years, 200),
            currentYear,
            stockRate: (parseFloat(stock) || 10) / 100,
            propertyRate: parseFloat(property || '4') / 100,
            inflation: inflationRate,
            contrib401k: parseFloat(k401) || 0,
            contribIra: parseFloat(ira) || 0,
          })
        : [],
    [accounts, portfolio, years, currentYear, stock, property, inflationRate, k401, ira],
  );
  const last = points[points.length - 1];
  const money = (n: number | undefined) => formatCurrency(n ?? 0);
  const milestones = last ? [...points.filter((p) => p.horizon > 0 && p.horizon <= 35 && p.horizon % 5 === 0 && p.year < targetYear), last] : [];

  const pills: [boolean, string, ReactNode][] = [
    [portfolio.has401k, '💼 401(k): ', formatCurrency(portfolio.b401k)],
    [portfolio.hasIra, '📈 IRAs: ', formatCurrency(portfolio.bIra)],
    [portfolio.bBrokerage > 0, '📊 Brokerage: ', formatCurrency(portfolio.bBrokerage)],
    [portfolio.hasProperty, '🏠 Real Estate: ', formatCurrency(portfolio.bProperty)],
    [portfolio.bMortgage > 0, '🏦 Mortgage Note: ', <span style={{ color: 'var(--negative)' }}>{formatCurrency(-portfolio.bMortgage)}</span>],
  ];

  return (
    <div className="projection-section" id="retirement-projection-section">
      <div className="projection-header">
        <div className="projection-header-left">
          <div className="section-badge" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', borderColor: 'rgba(99, 102, 241, 0.3)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
            <span>Retirement & Wealth Simulator</span>
          </div>
          <h2>Retirement & Wealth Projection Calculator</h2>
          <p className="section-subtext">Simulate your compounding wealth trajectory, dynamic contributions, and inflation-adjusted purchasing power through retirement.</p>
        </div>
        <div className="projection-header-right">
          <div className="preset-buttons-wrap">
            <span className="preset-label">Scenarios:</span>
            {Object.entries(SCENARIOS).map(([key, s]) => (
              <button
                key={key}
                className={`btn-preset${scenario === key ? ' active' : ''}`}
                onClick={() => {
                  setScenario(key);
                  setStock(s.stock);
                  setProperty(s.property);
                  setInflation(s.inflation);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="detected-accounts-bar">
        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginRight: accounts.length ? 4 : 0 }}>
          {accounts.length ? 'Detected Starting Portfolio:' : 'Scanning Linked Accounts...'}
        </span>
        {pills.filter(([show]) => show).map(([, label, value]) => (
          <div className="detected-pill" key={label}>{label}<span className="pill-val">{value}</span></div>
        ))}
      </div>

      <div className="projection-controls-card">
        <div className="projection-controls-row">
          <div className="ctrl-group">
            <div className="ctrl-label-row">
              <label htmlFor="ret-target-year">Target Retirement Year</label>
              <span className="ctrl-val-badge">{targetYear} ({years} yrs)</span>
            </div>
            <input type="number" id="ret-target-year" className="form-input ctrl-input" min={currentYear + 1} max="2100" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          {portfolio.has401k && <NumberControl id="ret-contrib-401k" label="401(k) Annual Contribution" prefix="$" unit="/ yr" step="500" value={k401} onChange={setK401} />}
          {portfolio.hasIra && <NumberControl id="ret-contrib-ira" label="IRA Annual Contribution" prefix="$" unit="/ yr" step="500" value={ira} onChange={setIra} />}
        </div>
        <div className="projection-controls-row">
          <NumberControl id="ret-stock-rate" label="Stock Market Annual Return" unit="% / yr" step="0.1" max={30} value={stock} onChange={setStock} />
          {portfolio.hasProperty && <NumberControl id="ret-prop-rate" label="Property Appreciation Rate" unit="% / yr" step="0.1" max={20} value={property} onChange={setProperty} />}
          <NumberControl id="ret-inf-rate" label="Annual Inflation Rate" unit="% / yr" step="0.1" max={15} value={inflation} onChange={setInflation} />
        </div>
      </div>

      <div className="projection-comparison-grid">
        <div className="proj-card nominal-card">
          <div className="proj-card-tagline"><span className="dot-indicator blue" /><span>Nominal Value (Future <span className="proj-target-yr-text">{targetYear}</span> Dollars)</span></div>
          <div className="proj-main-metric">
            <div className="proj-main-label">Projected Total Net Worth</div>
            <div className="proj-main-val text-blue">{money(last?.netWorth)}</div>
          </div>
          <div className="proj-submetrics-list">
            <Sub label="📈 Invested Portfolio (401k + IRAs + Brokerage):">{money(last?.totalInvest)}</Sub>
            <Sub label="🏠 Real Estate Asset Value:">{money(last?.property)}</Sub>
            <Sub label="🏦 Remaining Mortgage Debt:" className="sub-val text-muted">{!last || last.mortgage <= 1 ? '$0.00 (Fully Paid Off)' : formatCurrency(last.mortgage)}</Sub>
            <div className="proj-sub-divider" />
            <Sub label="🌴 4% Safe Monthly Withdrawal:" className="sub-val text-emerald" highlight>{money(last && monthly(last.totalInvest))} / mo</Sub>
          </div>
        </div>
        <div className="proj-card real-card">
          <div className="proj-card-tagline"><span className="dot-indicator green" /><span>Real Purchasing Power (Today's {currentYear} Dollars — <span>{(inflationRate * 100).toFixed(1)}% Inflation</span>)</span></div>
          <div className="proj-main-metric">
            <div className="proj-main-label">Inflation-Adjusted Net Worth</div>
            <div className="proj-main-val text-emerald">{money(last?.realNetWorth)}</div>
          </div>
          <div className="proj-submetrics-list">
            <Sub label="📈 Real Invested Portfolio:">{money(last?.realInvest)}</Sub>
            <Sub label="🏠 Real Real Estate Value:">{money(last?.realProperty)}</Sub>
            <Sub label="📉 Purchasing Power Factor:" className="sub-val text-orange">÷ {(last?.discount || 1).toFixed(2)}x</Sub>
            <div className="proj-sub-divider" />
            <Sub label="🛒 Real Monthly Purchasing Power:" className="sub-val text-emerald" highlight>{money(last && monthly(last.realInvest))} / mo</Sub>
          </div>
        </div>
      </div>

      <div className="proj-chart-card">
        <div className="proj-chart-header">
          <div className="chart-header-left">
            <h3>Compounding Growth Trajectory</h3>
            <p className="chart-sub">Year-by-year compounding progression to target retirement horizon</p>
          </div>
          <div className="chart-controls">
            <div className="btn-group">
              <button className={`btn btn-secondary${mode === 'compare' ? ' active' : ''}`} onClick={() => setMode('compare')}>Nominal vs Real</button>
              <button className={`btn btn-secondary${mode === 'breakdown' ? ' active' : ''}`} onClick={() => setMode('breakdown')}>Asset Breakdown</button>
            </div>
          </div>
        </div>
        <div className="proj-chart-wrapper">
          <GrowthChart points={points} mode={mode} />
        </div>
      </div>

      <div className="proj-milestones-card">
        <div className="proj-milestones-header">
          <div>
            <h3>Growth Milestones & Horizon Checkpoints</h3>
            <p className="milestones-sub">5-year compounding steps towards <span className="proj-target-yr-text">{targetYear}</span></p>
          </div>
        </div>
        <div className="table-responsive">
          <table className="milestones-table">
            <thead>
              <tr>
                <th>Year</th><th>Horizon</th><th>Cumulative Deposits</th><th>Compound Growth</th><th>Investments (Nominal)</th>
                <th>Real Estate (Nominal)</th><th>Net Worth (Nominal)</th><th>Real Net Worth (Today's $)</th><th>4% Mo. Income (Real)</th>
              </tr>
            </thead>
            <tbody>
              {milestones.map((m) => {
                const isTarget = m === last;
                const green = { color: '#10b981', fontWeight: 800 };
                return (
                  <tr key={m.year} className={isTarget ? 'milestone-target' : ''}>
                    <td><strong>{m.year}</strong></td>
                    <td><span className="badge" style={{ fontSize: '0.72rem', padding: '2px 6px' }}>+{m.horizon} yrs</span> {isTarget ? '🎯 Target' : ''}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatCurrency(m.cumDeposits)}</td>
                    <td style={{ color: '#3b82f6' }}>{formatCurrency(m.compoundEarned)}</td>
                    <td style={{ color: 'var(--text-main)', fontWeight: 700 }}>{formatCurrency(m.totalInvest)}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatCurrency(m.property)}</td>
                    <td style={{ color: '#3b82f6', fontWeight: 800 }}>{formatCurrency(m.netWorth)}</td>
                    <td style={green}>{formatCurrency(m.realNetWorth)}</td>
                    <td style={green}>{formatCurrency(monthly(m.realInvest))}/mo</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
