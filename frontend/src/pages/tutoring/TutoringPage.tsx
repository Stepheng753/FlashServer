import { usePageStyles } from '../../lib/usePageStyles';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import sharedCss from '../../styles/shared.css?inline';
import pageCss from './tutoring.css?inline';
import { TopNav } from '../../components/TopNav';
import { apiFetch } from '../../lib/api';
import { usePageTitle } from '../../lib/usePageTitle';

interface Sheet { id?: string; name?: string; sheet_url?: string; is_pending_review?: boolean }
export interface Status {
  dates: { start_date: string; end_date: string };
  is_authenticated: boolean;
  pay_parent_folder_url: string | null;
  year_folder_url: string | null;
  current_year: string;
  current_sheet: Sheet | null;
  current_sheets: Sheet[];
  has_multiple_sheets: boolean;
}
interface Student { student?: string; name?: string; first_name?: string; hours: number | string; total: string }
interface CalcResult { total_balance?: string; sheet_title?: string; sheet_url?: string; email_status?: string; updated_students?: Student[] }
interface TextResult { is_pending_review?: boolean; sheet_title?: string; sheet_url?: string; message?: string; recent_logs?: string }

export function safeHref(url: string | null | undefined): string {
  return url && /^https?:\/\//i.test(url) ? url : '#';
}

const Code = ({ children }: { children: ReactNode }) => <code>{children}</code>;

function Modal({ title, badge, onClose, footer, children }: { title: string; badge?: ReactNode; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const backdrop = (e: MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };
  return (
    <div className="modal-overlay active" onClick={backdrop}>
      <div className="modal-content">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3>{title}</h3>
            {badge}
          </div>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-footer">{footer}</div>
      </div>
    </div>
  );
}

const linkProps = { target: '_blank', rel: 'noopener noreferrer' } as const;
const EMAIL_BADGES: Record<string, [string, string]> = {
  sent: ['Notification Sent', 'badge-nominal'],
  skipped: ['Email Skipped (Manual Run)', 'badge-blue'],
};

export default function TutoringPage() {
  usePageStyles(sharedCss, pageCss);
  usePageTitle('Flash Server - Tutoring');
  const [status, setStatus] = useState<Status | null>(null);
  const [logs, setLogs] = useState('Loading text message audit logs...');
  const [calculating, setCalculating] = useState(false);
  const [sending, setSending] = useState(false);
  const [calc, setCalc] = useState<CalcResult | null>(null);
  const [texts, setTexts] = useState<TextResult | null>(null);
  const logViewer = useRef<HTMLDivElement>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/tutoring/status?check_sheet=1');
      if (res.ok) setStatus(await res.json());
    } catch (err) {
      console.error('Failed to load status:', err);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const res = await apiFetch('/api/tutoring/text-logs');
      const text = await res.text();
      setLogs(text.trim() ? text : 'No text messages logged yet.');
    } catch {
      setLogs('Failed to load text message logs.');
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    void loadLogs();
  }, [loadStatus, loadLogs]);

  useLayoutEffect(() => {
    if (logViewer.current) logViewer.current.scrollTop = logViewer.current.scrollHeight;
  }, [logs]);

  const sheets = status?.current_sheets ?? [];
  const multiple = Boolean(status?.has_multiple_sheets && sheets.length > 1);
  const sheet = !multiple && status?.current_sheet?.id ? status.current_sheet : null;
  const period = status ? `${status.dates.start_date} — ${status.dates.end_date}` : '';
  const connected = status ? status.is_authenticated : true;

  const runCalc = async () => {
    setCalculating(true);
    try {
      const res = await apiFetch('/api/tutoring/run-calc?send_email=false', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setCalc(data);
        void loadStatus();
      } else if (res.ok && data.status === 'no_balance') {
        alert(data.message || 'No balance. No sheet generated.');
        void loadStatus();
      } else if (res.ok && data.already_approved) {
        alert(`Calculation Skipped: ${data.message || 'An approved sheet already exists for this week.'}`);
        void loadStatus();
      } else {
        alert(`Calculation Error: ${data.message || data.error || 'Unknown error occurred'}`);
      }
    } catch (err) {
      alert(`Network or Server Error: ${(err as Error).message}`);
    } finally {
      setCalculating(false);
    }
  };

  const sendTexts = async () => {
    setSending(true);
    try {
      const res = await apiFetch('/api/tutoring/run-send-texts', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setTexts(data);
        if (!data.is_pending_review) void loadLogs();
        void loadStatus();
      } else {
        alert(`Send Texts Error: ${data.message || data.error || 'Unknown error occurred'}`);
      }
    } catch (err) {
      alert(`Network or Server Error: ${(err as Error).message}`);
    } finally {
      setSending(false);
    }
  };

  const [emailText, emailClass] = EMAIL_BADGES[calc?.email_status ?? ''] ?? ['Email Skipped/Failed', 'badge-warning'];

  return (
    <>
      <div className="container">
        <TopNav active="tutoring" home="/tutoring" title="Crossroads Tutoring" subtitle="Automated Billing & Communications Console" />

        <div className="header-card">
          <div className="header-left">
            <div className="pulse-icon-box">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div className="header-headings">
              <div className="title-row">
                <h1>Billing Cycle & Operations</h1>
                <span className={`status-badge ${connected ? 'badge-nominal' : 'badge-critical'}`}>
                  {connected ? 'Google Cloud Connected' : 'Google Auth Required'}
                </span>
                <span className="status-badge badge-normal">{period}</span>
              </div>
              <p className="header-description">
                Weekly pay calculation automation, Google Calendar scraping, previous balance tracking, and Twilio SMS payment notifications.
              </p>
            </div>
          </div>
          <div className="drive-workspace-panel">
            <div className="drive-panel-title">GOOGLE DRIVE WORKSPACE</div>
            <div className="drive-panel-buttons">
              <a href={safeHref(status?.pay_parent_folder_url)} {...linkProps} className="drive-btn" title="Open Google Drive Master Pay Folder">
                Master Pay Folder
              </a>
              <a href={safeHref(status?.year_folder_url || status?.pay_parent_folder_url)} {...linkProps} className="drive-btn" title="Open Google Drive Target Year Folder">
                {`${status?.current_year ?? ''} Year Folder`.trim()}
              </a>
            </div>
          </div>
        </div>

        <div className="section-header">
          <div className="section-title">BILLING CYCLE & SPREADSHEET STATUS</div>
          <a
            href="#refresh"
            className="section-refresh"
            onClick={(e) => {
              e.preventDefault();
              void loadStatus();
            }}
          >
            <span />Refresh Status
          </a>
        </div>

        <div className="telemetry-card">
          <div className="card-top-row">
            <span className="card-label">ACTIVE BILLING PERIOD</span>
            <span className="status-badge badge-blue">{period}</span>
          </div>
          <p className="card-desc">
            Calculations populate student hours from Google Calendar, calculate unpaid balances, and prepare SMS reminders.
          </p>

          {sheet && (
            <div
              className="badge-blue"
              style={{ display: 'flex', padding: '14px 18px', borderRadius: 10, marginTop: 6, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
            >
              <div>
                <strong>Current Week Sheet:</strong>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '0.85rem', marginLeft: 6 }}>{sheet.name}</span>
                <span className={`status-badge ${sheet.is_pending_review ? 'badge-warning' : 'badge-nominal'}`} style={{ marginLeft: 8 }}>
                  {sheet.is_pending_review ? 'Pending Review (CALCULATED)' : 'Approved'}
                </span>
              </div>
              <a href={safeHref(sheet.sheet_url)} {...linkProps} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>Open Google Sheet</a>
            </div>
          )}

          {multiple && (
            <div style={{ padding: '16px 20px', borderRadius: 10, marginTop: 10, background: '#fff1f2', border: '1px solid #fecdd3', color: '#9f1239' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.95rem' }}>
                  <span>⚠️ Multiple Documents Found for Billing Period:</span>
                </div>
                <span className="status-badge badge-critical">{sheets.length} Documents Found</span>
              </div>
              <p style={{ fontSize: '0.85rem', margin: '0 0 12px 0', color: '#be123c', lineHeight: 1.45 }}>
                Multiple spreadsheets were found matching this billing period in Google Drive. <strong>"Send Text Reminders" is disabled</strong> to prevent sending notices from the wrong sheet. Please delete or rename duplicate sheets in Google Drive so only one active sheet remains.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {sheets.map((s, i) => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#ffffff', border: '1px solid #fecdd3', borderRadius: 8, flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#9f1239' }}>Document #{i + 1}:</span>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '0.85rem', color: '#0f172a', fontWeight: 600 }}>{s.name}</span>
                      <span className={`status-badge ${s.is_pending_review ? 'badge-warning' : 'badge-nominal'}`}>
                        {s.is_pending_review ? 'Pending Review (CALCULATED)' : 'Approved'}
                      </span>
                    </div>
                    <a href={safeHref(s.sheet_url)} {...linkProps} className="btn btn-primary" style={{ padding: '5px 12px', fontSize: '0.8rem' }}>Open Google Sheet</a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!connected && (
            <div style={{ padding: '14px 18px', borderRadius: 10, marginTop: 6, background: 'var(--yellow-bg)', border: '1px solid var(--yellow-border)', color: 'var(--yellow-text)' }}>
              <strong>Google Authentication Required:</strong>
              <p style={{ fontSize: '0.85rem', margin: '6px 0 10px 0' }}>Google Drive, Sheets, and Calendar access token is expired or not authorized.</p>
              <a href="/api/tutoring/oauth/login" className="btn btn-primary">Authorize Google Account</a>
            </div>
          )}
        </div>

        <div className="section-header">
          <div className="section-title">ONE-CLICK ACTIONS & AUTOMATIONS</div>
        </div>

        <div className="actions-grid">
          <div className="telemetry-card" style={{ borderTop: '4px solid var(--primary-blue)' }}>
            <div>
              <div className="card-top-row">
                <span className="card-label">STEP 1: PAY CALCULATION</span>
                <span className="status-badge badge-blue">Monday 4:00 AM</span>
              </div>
              <div className="card-title" style={{ marginBottom: 8 }}>Run Pay Calculation</div>
              <p className="card-desc">
                Clones master template into target year folder, parses Google Calendar hours, retrieves prior unpaid balances, and populates spreadsheet (email notification is sent automatically on cron runs, skipped on manual UI runs).
              </p>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 20 }}>
                Target sheet created as: <Code>MM.DD.YY - MM.DD.YY CALCULATED</Code>
              </div>
            </div>
            <button className="btn btn-primary" style={{ width: '100%', padding: '12px 18px', fontSize: '0.9rem' }} disabled={calculating} onClick={() => void runCalc()}>
              {calculating && <div className="spinner" />}
              <span>{calculating ? 'Calculating Hours & Updating Sheet...' : 'Run Weekly Pay Calculation'}</span>
            </button>
          </div>

          <div className="telemetry-card" style={{ borderTop: '4px solid #10b981' }}>
            <div>
              <div className="card-top-row">
                <span className="card-label">STEP 2: PAYMENT REMINDERS</span>
                <span className="status-badge badge-nominal">Monday 12:00 PM</span>
              </div>
              <div className="card-title" style={{ marginBottom: 8 }}>Send Text Reminders</div>
              <p className="card-desc">
                Evaluates the human approval safety gate. If <Code>CALCULATED</Code> is removed from the sheet title, sends Twilio SMS payment notices with Venmo & Zelle links and updates status to "Need to Pay".
              </p>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 20 }}>
                <strong>Safeguard:</strong> Aborts immediately if sheet title still contains <Code>CALCULATED</Code>.
              </div>
            </div>
            {multiple && (
              <div style={{ padding: '8px 12px', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 6, color: '#991b1b', fontSize: '0.8rem', marginBottom: 12, fontWeight: 600 }}>
                ⚠️ Disabled: {sheets.length} spreadsheets found for this billing period.
              </div>
            )}
            <button
              className={`btn btn-green${multiple ? ' btn-disabled-multiple' : ''}`}
              style={{
                width: '100%', padding: '12px 18px', fontSize: '0.9rem',
                ...(multiple && { opacity: 0.45, cursor: 'not-allowed', backgroundColor: '#9ca3af', borderColor: '#9ca3af' }),
              }}
              title={multiple ? 'Disabled: Multiple spreadsheets found for this billing period.' : ''}
              disabled={sending || multiple}
              onClick={() => void sendTexts()}
            >
              {sending && <div className="spinner" />}
              <span>{sending ? 'Evaluating Safeguard & Sending SMS...' : 'Run Send Text Messages'}</span>
            </button>
          </div>
        </div>

        <div className="section-header">
          <div className="section-title">TEXT MESSAGE AUDIT LOG (text_messages.log)</div>
          <a
            href="#refresh-logs"
            className="section-refresh"
            onClick={(e) => {
              e.preventDefault();
              void loadLogs();
            }}
          >
            <span />Refresh Logs
          </a>
        </div>

        <div className="telemetry-card">
          <div className="card-top-row">
            <span className="card-label">TRANSMISSION HISTORY</span>
            <span className="status-badge badge-normal">Twilio SMS Telemetry</span>
          </div>
          <p className="card-desc">Real-time audit log of dispatched Twilio payment notices, recipient phone numbers, and timestamps.</p>
          <div ref={logViewer} className="terminal-window">{logs}</div>
        </div>
      </div>

      {calc && (
        <Modal
          title="Pay Calculation Results"
          badge={<span className={`status-badge ${emailClass}`}>{emailText}</span>}
          onClose={() => setCalc(null)}
          footer={
            <>
              <a href={safeHref(calc.sheet_url)} {...linkProps} className="btn btn-primary">Open Google Sheet</a>
              <button className="btn btn-outline" onClick={() => setCalc(null)}>Close</button>
            </>
          }
        >
          <div className="stat-hero">
            <div className="stat-hero-label">Total Amount Earned</div>
            <div className="stat-hero-value">{calc.total_balance || '$0.00'}</div>
          </div>
          <div style={{ background: 'var(--yellow-bg)', border: '1px solid var(--yellow-border)', color: 'var(--yellow-text)', padding: '12px 16px', borderRadius: 8, fontSize: '0.85rem', marginBottom: 18 }}>
            <strong>Action Required (Approval Gate):</strong>
            <p style={{ marginTop: 4 }}>
              The sheet was created as <Code>{calc.sheet_title || 'Google Sheet'}</Code>. Please click the link below, review student hours, and <strong>delete <Code> CALCULATED</Code> from the sheet title</strong> to approve SMS sending!
            </p>
          </div>
          <div>
            <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>Updated Students Summary:</strong>
            <div className="table-container">
              <table>
                <thead>
                  <tr><th>Student Name</th><th>Hours</th><th>Total Due</th></tr>
                </thead>
                <tbody>
                  {calc.updated_students?.length ? (
                    calc.updated_students.map((s, i) => (
                      <tr key={i}>
                        <td><strong>{s.student || s.name || s.first_name || 'Student'}</strong></td>
                        <td>{s.hours} hrs</td>
                        <td style={{ fontWeight: 600, color: '#10b981' }}>{s.total}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No student records</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Modal>
      )}

      {texts && (
        <Modal
          title="SMS Dispatch Report"
          onClose={() => setTexts(null)}
          footer={
            <>
              <a href={safeHref(texts.sheet_url)} {...linkProps} className="btn btn-outline">Open Google Sheet</a>
              <button className="btn btn-primary" onClick={() => setTexts(null)}>Done</button>
            </>
          }
        >
          {texts.is_pending_review ? (
            <div style={{ background: 'var(--yellow-bg)', border: '1px solid var(--yellow-border)', color: 'var(--yellow-text)', padding: 16, borderRadius: 10, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1rem', marginBottom: 6 }}>
                <span>Dispatch Intercepted by Safety Gate</span>
              </div>
              <p style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
                The Google Sheet title is currently: <br /><strong style={{ fontFamily: 'monospace' }}>{texts.sheet_title}</strong>.<br /><br />
                SMS reminders are blocked until you review hours and delete <Code> CALCULATED</Code> from the sheet title.
              </p>
              <div style={{ marginTop: 12 }}>
                <a href={safeHref(texts.sheet_url)} {...linkProps} className="btn btn-primary" style={{ padding: '8px 14px' }}>Open Google Sheet to Approve</a>
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--green-bg)', border: '1px solid var(--green-border)', color: 'var(--green-text)', padding: '14px 18px', borderRadius: 10, marginBottom: 18 }}>
              <strong style={{ fontSize: '1rem' }}>Text Messages Dispatched Successfully!</strong>
              <p style={{ fontSize: '0.88rem', marginTop: 4 }}>{texts.message}</p>
            </div>
          )}
          <div>
            <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: 8, color: 'var(--text-main)' }}>Recent Transmission Log:</strong>
            <div className="terminal-window" style={{ maxHeight: 220 }}>
              {texts.is_pending_review ? 'SMS dispatch aborted by human approval safeguard.' : texts.recent_logs || 'Dispatched successfully.'}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
