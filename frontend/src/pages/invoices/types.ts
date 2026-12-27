export interface Sender {
  id: number; name: string; email?: string; phone?: string; address?: string; website?: string;
  payment_instructions?: string; default_notes?: string; email_signature?: string; is_default: number;
}
export interface Client { id: number; name: string; email?: string; phone?: string; address?: string; notes?: string }
export interface PresetItem {
  description?: string; desc?: string; quantity?: number; qty?: number; unit_price?: number; price?: number; hours_calendar?: string;
}
export interface Preset {
  id: number; client_id: number; sender_id: number | null; preset_name: string; client_name?: string; sender_name?: string;
  default_due_days: number | null; discount_amount: number; tax_rate: number; payment_instructions: string | null; notes: string | null;
  items: PresetItem[]; is_recurring: number; recurrence_type: string; recurrence_day: number; recurrence_start_date: string;
  last_generated_date?: string; hours_range?: string;
  email_to?: string; email_cc?: string; email_subject?: string; email_message?: string;
}
export interface Invoice {
  id: number; invoice_number: string; sender_id: number | null; client_id: number | null;
  sender_name_snapshot: string; client_name_snapshot: string; issue_date: string; due_date: string;
  total_amount: number; status: string; discount_amount?: number; tax_rate?: number;
  payment_instructions?: string; notes?: string;
  items?: { description: string; quantity: number; unit_price: number }[];
}
export interface Summary { total_invoiced: number; outstanding: number; paid: number; total_clients: number }
export interface Filters { status: string; search: string; sender: string; client: string; start: string; end: string }
export type ToastType = 'success' | 'error';
export type Notify = (message: string, type?: ToastType) => void;
export type Tab = 'tab-history' | 'tab-builder' | 'tab-presets' | 'tab-entities' | 'tab-hours';
