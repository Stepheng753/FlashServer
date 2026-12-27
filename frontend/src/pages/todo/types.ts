export interface Task {
  id: number;
  category: string;
  text: string;
  completed: boolean;
  status: string;
  display_order: number;
  archived_at: string | null;
  day_tag: string;
  size_tag: string;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  custom_status?: string;
  status_text?: string;
  display_order: number;
  tasks?: Task[];
}

export type View = 'active' | 'archived';

export const DAYS_OF_WEEK = [
  { name: 'Sunday', color: '#ef4444' },
  { name: 'Monday', color: '#f59e0b' },
  { name: 'Tuesday', color: '#10b981' },
  { name: 'Wednesday', color: '#06b6d4' },
  { name: 'Thursday', color: '#3b82f6' },
  { name: 'Friday', color: '#8b5cf6' },
  { name: 'Saturday', color: '#ec4899' },
];

export const TASK_SIZES = [
  { name: 'Small', color: '#10b981' },
  { name: 'Medium', color: '#f59e0b' },
  { name: 'Long', color: '#6366f1' },
];

export const PRESET_COLORS = [
  '#005fa3', '#55b080', '#a479b1', '#e7ba51', '#bc2b2e',
  '#f294e9', '#e0963c', '#3b82f6', '#06b6d4', '#10b981',
  '#f59e0b', '#ec4899',
];
