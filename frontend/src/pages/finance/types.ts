export interface Account {
  id: string; name: string; institution: string; account_type: string; balance: number; is_asset: number; is_manual: number;
  account_number_mask?: string | null; apy_interest?: string | null; rewards_status?: string | null; holdings_summary?: string | null;
  credit_limit?: number; vested_balance?: number; last_synced?: string | null; balance_change?: number | null; simplefin_id?: string | null; credit_flip?: number | null;
}
export interface Transaction { id: string; posted: number; amount: number; description: string; pending: number; balance: number | null }
interface Named { name: string; balance: number; balance_change?: number; account_type?: string }
export interface Summary {
  net_worth: number; net_worth_change?: number | null; total_assets: number; total_liabilities: number; home_equity: number;
  liquid_cash: number; investments: number; vested_investments: number; mortgage_debt: number; property_value: number | null;
  credit_debt: number; total_credit_limit: number; credit_utilization: number; last_sync?: string | null;
  categories?: Partial<Record<'cash' | 'credit' | 'investments' | 'property' | 'mortgage', Named[]>>;
}
export interface BudgetItem {
  id: number; category: 'income' | 'expense'; name: string; amount: number; raw_amount?: number | null; frequency?: string | null;
  tax_status?: string | null; due_date?: string | null; portal_url?: string | null; notes?: string | null; is_active: number;
  details?: Paystub | null;
}
export interface Budget {
  total_monthly_income_posttax: number; total_monthly_income_pretax: number; total_monthly_expenses: number;
  net_monthly_cash_flow: number; incomes: BudgetItem[]; expenses: BudgetItem[];
}
export interface Paystub {
  employer?: string; pay_frequency?: string; title?: string; department?: string; pay_rate_hourly?: number; hours_per_period?: number;
  gross_pay_period?: number; biweekly_net_pay?: number; monthly_net_pay?: number;
  deductions_breakdown?: Record<string, number>; employer_contributions?: Record<string, number>; taxes_breakdown?: Record<string, number>;
}
export interface History {
  labels: string[]; net_worth: number[]; series?: Record<string, number[]>;
}
export type ToastType = 'success' | 'error' | 'info';
export type Notify = (message: string, type?: ToastType) => void;
export type CategoryKey = 'cash' | 'credit' | 'investment' | 'property_mortgage';
