import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { hoursBuckets, niceCeil } from './util';

interface HoursEvent { date: string; start: string; end: string; title: string; minutes: number }
interface Calendar { name: string; color: string | null; hours: number; event_count: number; events: HoursEvent[]; error?: string }
export interface HoursData { range: { start: string; end: string }; calendars: Calendar[]; total_hours: number }

const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];
const RANGES = [['week', 'This Week'], ['month', 'This Month'], ['last_month', 'Last Month'], ['year', 'This Year'], ['custom', 'Custom']] as const;

// A calendar's configured color wins; otherwise the theme palette by position
const color = (c: Calendar, i: number) => c.color || SERIES[i % SERIES.length]!;
const Dot = ({ c, i }: { c: Calendar; i: number }) => <span className="series-dot" style={{ background: color(c, i) }} />;
const day = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, opts);

interface Tip { x: number; y: number; title: string; values: number[]; total: number }

function Chart({ data }: { data: HoursData }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const shown = data.calendars.map((c, i) => ({ c, i })).filter((x) => !x.c.error);
  const { buckets, monthly } = hoursBuckets(data.range);
  const byKey = new Map(buckets.map((b) => [b.key, shown.map(() => 0)]));
  shown.forEach(({ c }, series) =>
    c.events.forEach((e) => {
      const values = byKey.get(monthly ? e.date.slice(0, 7) : e.date);
      if (values) values[series]! += e.minutes / 60;
    }),
  );
  const sums = buckets.map((b) => byKey.get(b.key)!.reduce((a, v) => a + v, 0));
  const max = Math.max(0, ...sums);
  const top = niceCeil(max);
  const step = Math.max(1, Math.ceil(buckets.length / 16));

  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el || !tip) return;
    const width = el.offsetWidth;
    el.style.left = `${tip.x + 16 + width > window.innerWidth ? tip.x - width - 16 : tip.x + 16}px`;
    el.style.top = `${tip.y + 12}px`;
  }, [tip]);

  return (
    <div className="form-card hours-chart-card">
      <div className="card-title" style={{ flexWrap: 'wrap', gap: 12 }}>
        <span>{monthly ? 'Hours per Month' : 'Hours per Day'}</span>
        <div className="hours-legend">
          {shown.map(({ c, i }) => <span key={c.name}><Dot c={c} i={i} />{c.name}</span>)}
        </div>
      </div>
      <div className="hours-chart">
        {max === 0 ? (
          <div className="hours-empty">No busy events in this range.</div>
        ) : (
          <>
            <div className="hours-y">
              {[0, 1, 2, 3, 4].map((t) => <span key={t} style={{ bottom: `${t * 25}%` }}>{+((top * t) / 4).toFixed(2)}</span>)}
            </div>
            <div className="hours-plot">
              {[1, 2, 3, 4].map((t) => <div key={t} className="hours-gridline" style={{ bottom: `${t * 25}%` }} />)}
              {buckets.map((b, bi) => {
                const values = byKey.get(b.key)!;
                const last = values.reduce((found, v, i) => (v > 0 ? i : found), -1);
                return (
                  <div
                    key={b.key}
                    className="hours-col"
                    onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, title: b.title, values, total: sums[bi]! })}
                    onMouseLeave={() => setTip(null)}
                  >
                    {values.map((v, si) =>
                      v > 0 ? (
                        <div key={si} className={`hours-seg${si === last ? ' top' : ''}`} style={{ height: `${(v / top) * 100}%`, background: color(shown[si]!.c, shown[si]!.i) }} />
                      ) : null,
                    )}
                  </div>
                );
              })}
            </div>
            <div className="hours-x">{buckets.map((b, bi) => <span key={b.key}>{bi % step === 0 ? b.label : ''}</span>)}</div>
          </>
        )}
      </div>
      {tip && (
        <div ref={tipRef} className="hours-tooltip" style={{ display: 'block' }}>
          <div className="tt-title">{tip.title}</div>
          {shown.map(({ c, i }, si) => (
            <div className="tt-row" key={c.name}>
              <span className="tt-name"><Dot c={c} i={i} />{c.name}</span>
              <span className="tt-val">{tip.values[si]!.toFixed(2)}</span>
            </div>
          ))}
          <div className="tt-row tt-total"><span>Total</span><span className="tt-val">{tip.total.toFixed(2)}</span></div>
        </div>
      )}
    </div>
  );
}

function Events({ data }: { data: HoursData }) {
  return (
    <>
      {data.calendars.map((c, i) => (
        <details className="hours-details" key={c.name}>
          <summary>
            <Dot c={c} i={i} />
            <span>{c.name}</span>
            <span className="sum-meta">{c.error ? 'error' : `${c.event_count} events - ${c.hours.toFixed(2)} h`}</span>
          </summary>
          {c.error ? (
            <div className="hours-events-empty hours-error">{c.error}</div>
          ) : !c.events.length ? (
            <div className="hours-events-empty">No busy events in this range.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr><th>Date</th><th>Time</th><th>Title</th><th style={{ textAlign: 'right' }}>Hours</th></tr>
              </thead>
              <tbody>
                {[...c.events].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map((e, n) => (
                  <tr key={n}>
                    <td>{day(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                    <td>{e.start} - {e.end}</td>
                    <td>{e.title}</td>
                    <td style={{ textAlign: 'right' }}>{(e.minutes / 60).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
      ))}
    </>
  );
}

export function HoursTab({ visible }: { visible: boolean }) {
  const [range, setRange] = useState<string>('month');
  const [custom, setCustom] = useState({ start: '', end: '' });
  const [data, setData] = useState<HoursData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const customRef = useRef(custom);
  customRef.current = custom;

  const load = useCallback(async (key: string) => {
    const params = new URLSearchParams({ range: key, ...(key === 'custom' && customRef.current) });
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(`/api/invoices/hours?${params.toString()}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Failed to load hours');
      setData(body);
    } catch (err) {
      setData(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const rangeRef = useRef(range);
  rangeRef.current = range;
  useEffect(() => {
    if (visible) void load(rangeRef.current);
  }, [visible, load]);

  const events = data?.calendars.reduce((n, c) => n + c.event_count, 0) ?? 0;
  const label = data
    ? `${day(data.range.start, { month: 'short', day: 'numeric' })} - ${day(data.range.end, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : '';

  return (
    <>
      <div className="hours-toolbar">
        <div className="seg-group" role="group" aria-label="Date range">
          {RANGES.map(([key, text]) => (
            <button
              key={key}
              type="button"
              className={`seg-btn${range === key ? ' active' : ''}`}
              onClick={() => {
                setRange(key);
                if (key !== 'custom') void load(key);
              }}
            >
              {text}
            </button>
          ))}
        </div>
        <div className={`hours-custom${range === 'custom' ? ' open' : ''}`}>
          <input type="date" className="filter-select" title="Start date" value={custom.start} onChange={(e) => setCustom({ ...custom, start: e.target.value })} />
          <span style={{ color: 'var(--text-muted)' }}>to</span>
          <input type="date" className="filter-select" title="End date" value={custom.end} onChange={(e) => setCustom({ ...custom, end: e.target.value })} />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void load(range)}>Apply</button>
        </div>
        <div className="hours-range-label">{label}</div>
      </div>

      <div className="metrics-grid">
        {loading && <div className="metric-footer">Loading...</div>}
        {!loading && error && <div className="hours-error">{error}</div>}
        {!loading && data && (
          <>
            <div className="metric-card">
              <div className="metric-title">Total Hours</div>
              <div className="metric-value">{data.total_hours.toFixed(2)}</div>
              <div className="metric-footer">{events} busy events</div>
            </div>
            {!data.calendars.length && (
              <div className="hours-error">No calendars configured. Add HOURS_CALENDARS to config/app.json (IDs are listed at /api/invoices/hours/calendars).</div>
            )}
            {data.calendars.map((c, i) => {
              const share = data.total_hours > 0 ? (c.hours / data.total_hours) * 100 : 0;
              return (
                <div className="metric-card" key={c.name}>
                  <div className="metric-title hours-metric-title"><Dot c={c} i={i} /><span>{c.name}</span></div>
                  {c.error ? (
                    <div className="hours-error">{c.error}</div>
                  ) : (
                    <>
                      <div className="metric-value">{c.hours.toFixed(2)}</div>
                      <div className="metric-footer">{c.event_count} events - {share.toFixed(0)}% of total</div>
                      <div className="share-track"><div className="share-fill" style={{ width: `${share}%`, background: color(c, i) }} /></div>
                    </>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      {data && <Chart data={data} />}
      <div className="form-card">
        <div className="card-title">Events</div>
        <div>{data && <Events data={data} />}</div>
      </div>
    </>
  );
}
