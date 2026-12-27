import { usePageStyles } from '../../lib/usePageStyles';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import sharedCss from '../../styles/shared.css?inline';
import pageCss from './monitoring.css?inline';
import { TopNav } from '../../components/TopNav';
import { apiFetch } from '../../lib/api';
import { formatBytes } from '../../lib/format';
import { usePageTitle } from '../../lib/usePageTitle';

interface SystemData {
  environment?: string;
  is_wsl: boolean;
  os: string;
  hostname: string;
  kernel: string;
  uptime_formatted: string;
  tailscale_ip: string;
  cpu: { load_percent?: number; cores_physical?: number; cores_logical?: number; load_avg_1m: number; load_avg_5m: number; load_avg_15m: number; temperature_c?: number | null };
  memory: { percent?: number; used_formatted: string; total_formatted: string; available_formatted: string; swap_formatted?: string };
}
interface Proc { pid: number; name: string; user?: string; username?: string; rss_formatted?: string; ram_rss_formatted?: string; ram_percent?: number; memory_percent?: number; cpu_percent?: number; cmdline?: string }
interface Disk { device: string; model?: string; mount_point: string; fstype?: string; total_bytes?: number; used_bytes?: number; free_bytes?: number; total_formatted: string; used_formatted: string; free_formatted: string; percent: number; status: string; status_class?: string }
interface Service { id: string; name: string; type: string; status: string; status_class: string; latency_ms: number | null; description?: string; note?: string; port: number | null; public_url?: string }

const REFRESH_MS = 10_000;

export function storageTotals(disks: Disk[]) {
  const mounted = disks.filter((d) => typeof d.total_bytes === 'number');
  const sum = (key: 'total_bytes' | 'used_bytes' | 'free_bytes') => mounted.reduce((n, d) => n + (d[key] || 0), 0);
  const total = sum('total_bytes');
  if (!mounted.length || total <= 0) return null;
  const used = sum('used_bytes');
  return { total, used, free: sum('free_bytes'), count: mounted.length, percent: Math.round((used / total) * 1000) / 10 };
}

function Meta({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="card-meta-item">
      <span className="key">{label}</span>
      <span className="val" style={small ? { fontSize: '0.72rem' } : undefined}>{value}</span>
    </div>
  );
}

function Gauge({ label, value, percent, fill, children }: { label: string; value: string; percent: number; fill: string; children: ReactNode }) {
  return (
    <div className="telemetry-card">
      <div>
        <div className="card-top-row">
          <span className="card-label">{label}</span>
          <span className="card-metric-val">{value}</span>
        </div>
        <div className="progress-track">
          <div className={`progress-fill ${fill}`} style={{ width: `${Math.min(percent, 100)}%` }} />
        </div>
      </div>
      <div className="card-meta-list">{children}</div>
    </div>
  );
}

export default function MonitoringPage() {
  usePageStyles(sharedCss, pageCss);
  usePageTitle('Flash Server - System Monitor');
  const [sort, setSort] = useState<'ram' | 'cpu'>('ram');
  const [system, setSystem] = useState<SystemData | null>(null);
  const [audited, setAudited] = useState('--:--:-- --');
  const [procs, setProcs] = useState<{ processes: Proc[]; ram_in_use_formatted?: string } | null>(null);
  const [disks, setDisks] = useState<Disk[] | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const sortRef = useRef(sort);
  sortRef.current = sort;

  const get = useCallback(async <T,>(url: string, set: (data: T) => void, what: string) => {
    try {
      const res = await apiFetch(url);
      if (res.ok) set(await res.json());
    } catch (e) {
      console.error(`${what} fetch error:`, e);
    }
  }, []);

  const fetchSystem = useCallback(
    () =>
      get<SystemData>('/api/monitoring/system', (data) => {
        setSystem(data);
        setAudited(new Date().toLocaleTimeString());
      }, 'System telemetry'),
    [get],
  );
  const fetchProcesses = useCallback(
    () => get(`/api/monitoring/processes?sort=${sortRef.current}&limit=10`, setProcs, 'Processes'),
    [get],
  );

  useEffect(() => {
    void fetchProcesses();
  }, [sort, fetchProcesses]);

  useEffect(() => {
    const refresh = () => {
      void fetchSystem();
      void get('/api/monitoring/storage', setDisks, 'Storage');
      void get('/api/monitoring/services', setServices, 'Services');
    };
    refresh();
    const timer = window.setInterval(() => {
      refresh();
      void fetchProcesses();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [get, fetchSystem, fetchProcesses]);

  const cpu = system?.cpu;
  const mem = system?.memory;
  const cpuPct = cpu?.load_percent || 0;
  const memPct = mem?.percent || 0;
  const totals = disks && storageTotals(disks);
  const storageStatus = totals ? (totals.percent >= 95 ? 'Near Full' : totals.percent >= 90 ? 'High Usage' : 'Healthy') : '';
  const warnings = disks?.filter((d) => d.percent >= 90).length ?? 0;
  const online = services?.filter((s) => s.status === 'online').length ?? 0;

  return (
    <div className="container">
      <TopNav active="monitoring" home="/monitoring" title="Flash Server Monitoring" subtitle="Telemetry & Diagnostics Console" />

      <div className="header-card">
        <div className="header-left">
          <div className="pulse-icon-box">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </div>
          <div className="header-headings">
            <div className="title-row">
              <h1>System Health & Operational Telemetry</h1>
              <span className={`status-badge ${system && !system.is_wsl ? 'badge-healthy' : 'badge-normal'}`}>
                {system ? system.environment || 'System Active' : 'Detecting...'}
              </span>
            </div>
            <p className="header-description">
              Live hardware telemetry, daemon process matrix, disk storage audits, and network mesh. Auto-refreshes every 10 seconds.
            </p>
          </div>
        </div>
        <div className="header-right">
          <div className="audit-time">Audited: <span>{audited}</span></div>
        </div>
      </div>

      <div className="section-header">
        <div className="section-title">HARDWARE & OPERATING SYSTEM</div>
        <a
          href="#refresh"
          className="section-refresh"
          onClick={(e) => {
            e.preventDefault();
            void fetchSystem();
          }}
        >
          <span className="refresh-hw-icon" />Refresh
        </a>
      </div>

      <div className="hw-grid">
        <Gauge label="CPU LOAD" value={`${Number(cpuPct).toFixed(1)}%`} percent={cpuPct} fill={cpuPct > 85 ? 'fill-crit' : cpuPct > 60 ? 'fill-warn' : ''}>
          <Meta label="Cores:" value={cpu ? `${cpu.cores_physical || 4} Cores / ${cpu.cores_logical || 4} Threads` : '-- Cores'} />
          <Meta label="Load Avg:" value={cpu ? `${cpu.load_avg_1m} / ${cpu.load_avg_5m} / ${cpu.load_avg_15m}` : '0.00 / 0.00 / 0.00'} />
          <Meta label="Package Temp:" value={cpu ? (cpu.temperature_c ? `~${cpu.temperature_c}°C` : 'Normal') : '--°C'} />
        </Gauge>
        <Gauge label="MEMORY (RAM)" value={system ? `${memPct}%` : '0.0%'} percent={memPct} fill={memPct > 85 ? 'fill-crit' : memPct > 70 ? 'fill-warn' : ''}>
          <Meta label="Used / Total:" value={mem ? `${mem.used_formatted} / ${mem.total_formatted}` : '-- / --'} />
          <Meta label="Available:" value={mem ? `${mem.available_formatted} Free` : '-- Free'} />
          <Meta label="Swap:" value={mem?.swap_formatted || '0 B'} />
        </Gauge>
        <Gauge label="TOTAL STORAGE" value={`${totals ? totals.percent : '0.0'}%`} percent={totals?.percent ?? 0} fill={totals && totals.percent > 90 ? 'fill-crit' : totals && totals.percent > 75 ? 'fill-darkred' : ''}>
          <Meta label="Capacity:" value={totals ? `${formatBytes(totals.used)} / ${formatBytes(totals.total)}` : '-- / --'} />
          <Meta label="Free Space:" value={totals ? `${formatBytes(totals.free)} Free` : '-- Free'} />
          <Meta label="Status:" value={totals ? `${storageStatus} (${totals.count} ${totals.count === 1 ? 'drive' : 'drives'})` : 'Normal'} />
        </Gauge>
        <div className="telemetry-card">
          <div>
            <div className="card-top-row">
              <span className="card-label">HOST & KERNEL</span>
              <span className="status-badge badge-ubuntu">{system?.os.includes('Ubuntu') ? 'Ubuntu' : 'Linux'}</span>
            </div>
          </div>
          <div className="card-meta-list" style={{ marginTop: 8 }}>
            <Meta label="Hostname:" value={system ? system.hostname || 'flash-server' : '--'} />
            <Meta label="Kernel:" value={system ? system.kernel || 'Linux 6.x' : '--'} small />
            <Meta label="System Uptime:" value={system?.uptime_formatted || '--'} />
            <Meta label="Tailscale IP:" value={system?.tailscale_ip || '--'} small />
          </div>
        </div>
      </div>

      <div className="table-card">
        <div className="table-top-bar">
          <div className="table-title-group">
            <h2>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10M12 20V4M6 20v-6" /></svg>
              TOP 10 PROCESSES BY {sort.toUpperCase()} UTILIZATION
            </h2>
            <p>Live resident set memory (RSS) footprints & resource consumption</p>
          </div>
          <div className="table-actions">
            <div className="toggle-group">
              {(['ram', 'cpu'] as const).map((key) => (
                <button key={key} className={`toggle-btn${sort === key ? ' active' : ''}`} onClick={() => setSort(key)}>
                  Sort by {key.toUpperCase()}
                </button>
              ))}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              RAM In Use: <strong style={{ color: 'var(--text-main)' }}>{procs?.ram_in_use_formatted || '--'}</strong>
            </div>
          </div>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 38 }}>#</th>
                <th style={{ width: 80 }}>PID</th>
                <th style={{ width: 110 }}>USER</th>
                <th>PROCESS</th>
                <th>RAM (RSS)</th>
                <th>% MEMORY</th>
                <th title="Share of total machine CPU (all cores), comparable to the CPU Load card">% CPU</th>
                <th>COMMAND</th>
              </tr>
            </thead>
            <tbody>
              {!procs && (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 30 }}>Loading process telemetry...</td></tr>
              )}
              {procs && !procs.processes?.length && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 20 }}>No processes found.</td></tr>
              )}
              {procs?.processes?.map((p, i) => {
                const user = p.user || p.username || 'system';
                const userClass = user === 'root' ? 'root' : user.toLowerCase().includes('flash') ? 'flash' : '';
                const ram = p.ram_percent ?? p.memory_percent ?? 0;
                const load = p.cpu_percent ?? 0;
                const cmd = p.cmdline || p.name || 'Unknown';
                const bar = (value: number, scale: number) => (
                  <div className="mini-bar-cell">
                    <span>{value}%</span>
                    <div className="mini-bar"><div className="mini-bar-fill" style={{ width: `${Math.min(value * scale, 100)}%` }} /></div>
                  </div>
                );
                return (
                  <tr key={p.pid}>
                    <td style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>#{i + 1}</td>
                    <td className="mono-pid">{p.pid}</td>
                    <td><span className={`user-pill ${userClass}`}>{user}</span></td>
                    <td className="process-name">{p.name}</td>
                    <td style={{ fontWeight: 600 }}>{p.ram_rss_formatted || p.rss_formatted || '--'}</td>
                    <td>{bar(ram, 2.5)}</td>
                    <td>{bar(load, 4)}</td>
                    <td><span className="cmd-snippet" title={cmd}>{cmd}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="table-card">
        <div className="table-top-bar">
          <div className="table-title-group">
            <h2>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="2" width="20" height="8" rx="2" ry="2" /><rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
                <line x1="6" y1="6" x2="6.01" y2="6" /><line x1="6" y1="18" x2="6.01" y2="18" />
              </svg>
              STORAGE DEVICES & MOUNTS (/etc/fstab)
            </h2>
            <p>Hardware storage partitions, NTFS network media shares, and capacity limits</p>
          </div>
          <div className="table-actions">
            {warnings > 0 && <span className="status-badge badge-warning" style={{ display: 'inline-flex' }}>{warnings} Disks High Usage</span>}
          </div>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>DEVICE</th><th>MODEL / DESCRIPTION</th><th>MOUNT POINT</th><th>FS</th><th>CAPACITY</th><th>USED</th><th>FREE</th>
                <th style={{ width: 140 }}>USE %</th><th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!disks && (
                <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 24 }}>Scanning storage mounts...</td></tr>
              )}
              {disks?.map((d) => (
                <tr key={d.mount_point}>
                  <td style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>{d.device}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{d.model || ''}</td>
                  <td style={{ fontWeight: 600, color: 'var(--primary-blue)' }}>{d.mount_point}</td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>{d.fstype || ''}</td>
                  <td>{d.total_formatted}</td>
                  <td style={{ fontWeight: 600 }}>{d.used_formatted}</td>
                  <td style={{ color: 'var(--green-text)', fontWeight: 600 }}>{d.free_formatted}</td>
                  <td>
                    <div className="mini-bar-cell">
                      <span style={{ minWidth: 38, fontWeight: 600 }}>{d.percent}%</span>
                      <div className="mini-bar" style={{ width: 70 }}>
                        <div className={`mini-bar-fill ${d.percent >= 95 ? 'fill-crit' : d.percent >= 90 ? 'fill-warn' : ''}`} style={{ width: `${d.percent}%` }} />
                      </div>
                    </div>
                  </td>
                  <td><span className={`status-badge ${d.status_class || 'badge-normal'}`}>{d.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="table-card">
        <div className="table-top-bar">
          <div className="table-title-group">
            <h2>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" />
                {[9, 15].flatMap((x) => [<line key={`t${x}`} x1={x} y1="1" x2={x} y2="4" />, <line key={`b${x}`} x1={x} y1="20" x2={x} y2="23" />])}
                {[9, 14].flatMap((y) => [<line key={`r${y}`} x1="20" y1={y} x2="23" y2={y} />, <line key={`l${y}`} x1="1" y1={y} x2="4" y2={y} />])}
              </svg>
              SERVICES & APPLICATION MATRIX
            </h2>
            <p>Real-time operational status for Immich, Jellyfin, Docker engines, PM2, and system daemons</p>
          </div>
          <div className="table-actions">
            <span className={`status-badge ${!services || online === services.length ? 'badge-healthy' : 'badge-warning'}`}>
              {services ? `${online} / ${services.length} Online` : 'Checking...'}
            </span>
          </div>
        </div>
        <div className="services-grid">
          {services?.map((s) => (
            <div className="service-card" key={s.id}>
              <div>
                <div className="svc-header">
                  <span className="svc-title">{s.name}</span>
                  <span className={`status-badge ${s.status_class}`}>{s.status === 'online' ? 'Online' : 'Standby'}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, margin: '6px 0' }}>
                  <span className="svc-type-badge">{s.type}</span>
                  {s.latency_ms ? <span style={{ fontSize: '0.68rem', color: 'var(--green-text)', fontWeight: 600 }}>{s.latency_ms}ms</span> : null}
                </div>
                <p className="svc-desc">{s.description || s.note || ''}</p>
              </div>
              <div className="svc-footer">
                <span className="svc-port">{s.port ? `Port :${s.port}` : 'Systemd'}</span>
                {s.public_url && /^(https?|smb):/i.test(s.public_url) && (
                  <a href={s.public_url} target="_blank" rel="noopener noreferrer" className="svc-link">Launch</a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
