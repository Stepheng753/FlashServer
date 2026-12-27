import type { Filters, Preset, PresetItem } from './types';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ordinalSuffix(n: number): string {
  if (n > 3 && n < 21) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10 < 4 ? n % 10 : 0]!;
}

/** Schedule wording for a recurring preset, e.g. "Monthly on the 1st". */
export function scheduleText(p: Preset): string {
  if (p.recurrence_type === 'monthly') {
    const day = Number(p.recurrence_day) || 1;
    return day === 31 ? 'Monthly on last day' : `Monthly on the ${day}${ordinalSuffix(day)}`;
  }
  const name = DAY_NAMES[p.recurrence_day] || 'Fri';
  if (p.recurrence_type === 'biweekly') return `Every other ${name}`;
  return p.recurrence_type === 'weekly' ? `Weekly on ${name}` : '';
}

export function presetOptionLabel(p: Preset): string {
  let badge = '';
  if (p.is_recurring) {
    if (p.recurrence_type === 'monthly') {
      const day = Number(p.recurrence_day) || 1;
      badge = day === 31 ? ' [🔁 Monthly Last Day]' : ` [🔁 Monthly on the ${day}${ordinalSuffix(day)}]`;
    } else if (p.recurrence_type === 'biweekly') badge = ` [🔁 Every Other ${DAY_NAMES[p.recurrence_day] || 'Fri'}]`;
    else if (p.recurrence_type === 'weekly') badge = ` [🔁 Every ${DAY_NAMES[p.recurrence_day] || 'Fri'}]`;
  }
  const count = p.items?.length ?? 0;
  return `${p.preset_name}${badge} (${count} item${count === 1 ? '' : 's'})`;
}

export function totals(items: { quantity?: number | string; unit_price?: number | string }[], discount: number, taxRate: number) {
  const subtotal = items.reduce((n, it) => n + (parseFloat(String(it.quantity)) || 0) * (parseFloat(String(it.unit_price)) || 0), 0);
  const discounted = Math.max(0, subtotal - Math.max(0, discount || 0));
  return { subtotal, total: discounted + discounted * (Math.max(0, taxRate || 0) / 100) };
}

export function itemFields(it: PresetItem) {
  return {
    description: it.description || it.desc || '',
    quantity: it.quantity ?? it.qty ?? 1,
    price: it.unit_price ?? it.price ?? 0,
  };
}

/** `yyyy-mm-dd` that is `days` after `issueDate` (or today when empty), in local time. */
export function addDays(issueDate: string, days: number): string {
  const date = issueDate ? new Date(`${issueDate}T00:00:00`) : new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const todayIso = () => new Date().toISOString().split('T')[0]!;

export function filterQuery(f: Filters): string {
  const params = new URLSearchParams();
  if (f.status !== 'all') params.append('status', f.status);
  if (f.search.trim()) params.append('search', f.search.trim());
  if (f.sender) params.append('sender_id', f.sender);
  if (f.client) params.append('client_id', f.client);
  if (f.start) params.append('start_date', f.start);
  if (f.end) params.append('end_date', f.end);
  return params.toString();
}

export interface Bucket { key: string; label: string; title: string }

/** One bucket per day, or per month once the range is longer than 62 days. */
export function hoursBuckets(range: { start: string; end: string }): { buckets: Bucket[]; monthly: boolean } {
  const start = new Date(`${range.start}T00:00:00Z`);
  const end = new Date(`${range.end}T00:00:00Z`);
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  const monthly = days > 62;
  const buckets: Bucket[] = [];
  const format = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
  if (monthly) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    while (d <= end) {
      buckets.push({ key: d.toISOString().slice(0, 7), label: format(d, { month: 'short' }), title: format(d, { month: 'long', year: 'numeric' }) });
      d.setUTCMonth(d.getUTCMonth() + 1);
    }
  } else {
    const d = new Date(start);
    while (d <= end) {
      buckets.push({
        key: d.toISOString().slice(0, 10),
        label: days <= 7 ? format(d, { weekday: 'short', day: 'numeric' }) : String(d.getUTCDate()),
        title: format(d, { weekday: 'short', month: 'short', day: 'numeric' }),
      });
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }
  return { buckets, monthly };
}

export function niceCeil(max: number): number {
  if (max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * pow >= max) ?? 10;
  return step * pow;
}
