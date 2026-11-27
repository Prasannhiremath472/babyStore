// Client-side CSV export used by the admin Export / Download buttons.

const escapeCell = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  // Stop spreadsheet apps from running cell contents that start like a formula
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadCsv(filename: string, rows: Record<string, unknown>[]): boolean {
  if (!rows.length) return false;
  const headers = Object.keys(rows[0]);
  const lines = [headers.map(escapeCell).join(',')];
  for (const row of rows) lines.push(headers.map(h => escapeCell(row[h])).join(','));
  // BOM so Excel opens UTF-8 (₹, accents) correctly
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

export const stamp = () => new Date().toISOString().slice(0, 10);
