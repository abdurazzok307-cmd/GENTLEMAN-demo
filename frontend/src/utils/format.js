import { API_ORIGIN } from '../services/api';

/** 1490000 -> "1 490 000 so'm" */
export const formatPrice = (value) => `${Math.round(Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;

/** Compact money for dashboards: 98 400 000 -> "98.4 mln" */
export const formatCompact = (value) => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(2).replace(/\.?0+$/, '')} mlrd`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} mln`;
  if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3)} ming`;
  return String(n);
};

export const formatNumber = (value) => Math.round(Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const pad = (n) => String(n).padStart(2, '0');

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Backend image paths ("/uploads/...") -> full URL. Absolute URLs are returned unchanged. */
export const imageUrl = (path) => {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return `${API_ORIGIN}${path}`;
};

export const ORDER_STATUSES = ['NEW', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED', 'CANCELLED'];

// Status colours are reserved for order state and always shown together with a text label.
export const STATUS_STYLES = {
  NEW: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  CONFIRMED: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  PROCESSING: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  SHIPPED: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  COMPLETED: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  CANCELLED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

/** Next statuses an Admin may choose (forward-only workflow). */
export const nextStatuses = (status) => {
  const flow = ['NEW', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED'];
  const index = flow.indexOf(status);
  if (index === -1 || status === 'COMPLETED') return [];
  return flow.slice(index + 1);
};

export const cx = (...parts) => parts.filter(Boolean).join(' ');

/** Downloads rows as a CSV file (used by Sales Reports). */
export const downloadCsv = (filename, header, rows) => {
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map((r) => r.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
