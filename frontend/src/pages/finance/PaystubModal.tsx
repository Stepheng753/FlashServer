import type { ReactNode } from 'react';
import { Modal } from './Modal';
import type { Paystub } from './types';
import { formatCurrency } from './util';

const heading = { margin: '14px 0 6px 0', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' } as const;
const headingTotal = { fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 700 };
const box = { background: 'var(--bg-page)', border: '1px solid var(--card-border)', padding: 10, borderRadius: 6 };
const boxLabel = { fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' } as const;
const boxValue = { fontSize: '1.15rem', fontWeight: 700, fontFamily: 'var(--font-mono)' };

const TAXES: [string, string][] = [
  ['federal_income_tax', 'Federal Income Tax'], ['social_security', 'Social Security Tax (OASDI)'], ['ca_state_tax', 'State Income Tax'],
  ['medicare', 'Medicare'], ['ca_disability_sdi', 'State Disability (SDI)'],
];
const BENEFITS: [string, string][] = [
  ['medical_pretax', 'Medical Health Coverage (Pre-tax)'], ['dental_pretax', 'Dental Coverage (Pre-tax)'],
  ['vision_pretax', 'Vision Coverage (Pre-tax)'], ['gtl_posttax', 'Group Term Life (GTL)'],
];

function Table({ columns, rows }: { columns: [string, string]; rows: [ReactNode, number][] }) {
  return (
    <table className="paystub-table">
      <tbody>
        <tr><th>{columns[0]}</th><th style={{ textAlign: 'right' }}>{columns[1]}</th></tr>
        {rows.map(([label, value], i) => (
          <tr key={i}><td>{label}</td><td className="amount">{formatCurrency(value)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

export function PaystubModal({ details: d, onClose }: { details: Paystub; onClose: () => void }) {
  const roth = d.deductions_breakdown?.['401k_roth'] || 0;
  const match = d.employer_contributions?.['401k_match'] || 0;
  const benefits = BENEFITS.map(([k, label]) => [label, d.deductions_breakdown?.[k] || 0] as [string, number]);
  const benefitTotal = benefits.reduce((n, [, v]) => n + v, 0);
  const taxes = d.taxes_breakdown;
  return (
    <Modal
      id="paystub-modal"
      width={620}
      onClose={onClose}
      title={
        <div>
          <h3 style={{ margin: 0 }}>American Specialty Health (ASHI) Pay Statement</h3>
          <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Software Eng in Test II • Biweekly Earnings & Deductions</p>
        </div>
      }
      footer={<button className="btn btn-outline" onClick={onClose}>Close</button>}
    >
      <div style={{ background: 'var(--secondary)', padding: '12px 16px', borderRadius: 'var(--radius-sm)', marginBottom: 16, fontSize: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <strong>{d.employer || 'Income Statement'}</strong>
          <span className="acct-badge badge-checking">{d.pay_frequency || 'Pay Period'}</span>
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
          {d.title || ''}{d.department ? ` • ${d.department}` : ''}
          {Boolean(d.pay_rate_hourly || d.hours_per_period) && (
            <>
              <br />
              {d.pay_rate_hourly ? <>Rate: <strong>${d.pay_rate_hourly.toFixed(4)}/hr</strong></> : null}
              {d.hours_per_period ? <> • Hours: <strong>{d.hours_per_period} hrs</strong></> : null}
            </>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 16, textAlign: 'center' }}>
        <div style={box}><div style={boxLabel}>Gross Pay</div><div style={boxValue}>{formatCurrency(d.gross_pay_period)}</div></div>
        <div style={box}><div style={boxLabel}>Take-Home Pay</div><div style={{ ...boxValue, color: 'var(--positive)' }}>{formatCurrency(d.biweekly_net_pay)}</div></div>
        <div style={{ ...box, background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
          <div style={{ ...boxLabel, color: '#10b981', fontWeight: 600 }}>Monthly Take-Home</div>
          <div style={{ ...boxValue, fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>{formatCurrency(d.monthly_net_pay)}</div>
        </div>
      </div>

      <h4 style={{ ...heading, color: '#a855f7' }}>
        <span>📈 401(k) Roth Retirement Savings</span>
        <span style={headingTotal}>{formatCurrency(roth + match)} / period</span>
      </h4>
      <table className="paystub-table">
        <tbody>
          <tr><th>Contribution Type</th><th style={{ textAlign: 'right' }}>Amount</th></tr>
          <tr style={{ background: 'rgba(168, 85, 247, 0.06)' }}>
            <td><strong>Employee 401(k) Roth Contribution</strong></td>
            <td className="amount" style={{ color: '#a855f7', fontWeight: 700 }}>{formatCurrency(roth)}</td>
          </tr>
          {match > 0 && <tr><td>Employer 401(k) Match</td><td className="amount" style={{ color: '#10b981' }}>+{formatCurrency(match)}</td></tr>}
        </tbody>
      </table>

      {taxes && (
        <>
          <h4 style={heading}><span>🏛️ Taxes Withheld</span><span style={headingTotal}>{formatCurrency(taxes.total_taxes)}</span></h4>
          <Table columns={['Tax Category', 'Amount']} rows={TAXES.filter(([k]) => taxes[k]).map(([k, label]) => [label, taxes[k]!])} />
        </>
      )}

      {benefitTotal > 0 && (
        <>
          <h4 style={heading}><span>🩺 Pre-Tax Benefits & Insurance Deductions</span><span style={headingTotal}>{formatCurrency(benefitTotal)}</span></h4>
          <Table columns={['Benefit Item', 'Employee Amount']} rows={benefits.filter(([, v]) => v > 0)} />
        </>
      )}
    </Modal>
  );
}
