import { useCallback, useEffect, useState } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { Modal } from './Modal';
import type { Notify } from './types';

export function SettingsModal({ notify, onClose, onConnected }: { notify: Notify; onClose: () => void; onConnected: () => void }) {
  const [token, setToken] = useState('');
  const [status, setStatus] = useState<{ connected: boolean; masked_url?: string } | null>(null);

  const check = useCallback(async () => {
    try {
      setStatus(await (await apiFetch('/api/finance/settings')).json());
    } catch {
      /* keep "Checking..." */
    }
  }, []);
  useEffect(() => void check(), [check]);

  const connect = async () => {
    const value = token.trim();
    if (!value) return notify('Please enter a claim token or access URL', 'error');
    notify('Contacting SimpleFIN Bridge...', 'info');
    try {
      const payload = value.startsWith('http') && value.includes('@') ? { access_url: value } : { claim_token: value };
      const data = await (await apiFetch('/api/finance/claim', jsonInit('POST', payload))).json();
      if (!data.success) return notify(data.error || 'Failed to claim access token', 'error');
      notify(data.message || 'Connected successfully!');
      onClose();
      onConnected();
    } catch (e) {
      notify(`Claim error: ${(e as Error).message}`, 'error');
    }
  };

  const disconnect = async () => {
    if (!confirm('Are you sure you want to disconnect SimpleFIN Bridge?')) return;
    try {
      const data = await (await apiFetch('/api/finance/disconnect', { method: 'POST' })).json();
      if (data.success) {
        notify('Disconnected from SimpleFIN.', 'info');
        onClose();
      }
    } catch (e) {
      notify(`Error: ${(e as Error).message}`, 'error');
    }
  };

  return (
    <Modal
      id="settings-modal"
      title="SimpleFIN Bridge Connection"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-outline" onClick={() => void disconnect()}>Disconnect</button>
          <button className="btn btn-primary" onClick={() => void connect()}>Save & Connect</button>
        </>
      }
    >
      <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 0 }}>SimpleFIN Bridge connects to banks via MX Open Banking. To connect live:</p>
      <ol style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', paddingLeft: 20, lineHeight: 1.6 }}>
        <li>Visit <a href="https://bridge.simplefin.org/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-blue)' }}>bridge.simplefin.org</a> and link your financial institutions.</li>
        <li>Generate a <strong>Claim Token</strong> or copy your permanent <strong>Access URL</strong>.</li>
        <li>Paste below to link directly to this server.</li>
      </ol>
      <div className="form-group" style={{ marginTop: 18 }}>
        <label htmlFor="claim-token-input">SimpleFIN Claim Token or Access URL</label>
        <input type="password" id="claim-token-input" className="form-control" autoComplete="off" placeholder="Paste claim token (base64) or https://user:pass@beta-bridge..." value={token} onChange={(e) => setToken(e.target.value)} />
        <div className="form-help">The Access URL is stored on the server and only ever sent to SimpleFIN.</div>
      </div>
      <div style={{ marginTop: 14, padding: 12, borderRadius: 'var(--radius)', background: 'var(--secondary)', fontSize: '0.82rem' }}>
        <strong>Status:</strong>{' '}
        <span style={status ? { color: status.connected ? '#10b981' : '#f59e0b' } : undefined}>
          {!status ? 'Checking...' : status.connected ? 'Connected to SimpleFIN Bridge' : 'Not Connected (Using local baseline)'}
        </span>
        <br />
        <span style={{ color: 'var(--text-muted)' }}>
          {!status ? '' : status.connected ? `Access URL: ${status.masked_url || 'Configured'}` : 'Paste your claim token or access URL above to connect.'}
        </span>
      </div>
    </Modal>
  );
}
