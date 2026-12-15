// Formatting and small browser helpers shared by every page. Money is Pakistani rupees.

export const money = (n) => `${n < 0 ? '−' : ''}Rs ${Math.abs(Math.round(n || 0)).toLocaleString('en-US')}`;
export const cents = (n) =>
  `${n < 0 ? '−' : ''}Rs ${Math.abs(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const num = (n) => (n || 0).toLocaleString('en-US');
export const compact = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d) =>
  (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const isoDate = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

// "today", "tomorrow", "in 3 days", "2 days late"
export function dueLabel(d) {
  if (!d) return '';
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date(d)) - start(new Date())) / 864e5);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff > 1) return `in ${diff} days`;
  return diff === -1 ? '1 day late' : `${-diff} days late`;
}

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export function download(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCSV(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
}

// Plain-text receipt with dotted leaders, the same signature as the screen
export function receiptText(title, lines) {
  const width = 44;
  const body = lines.map((line) => {
    if (!line) return '-'.repeat(width);
    const [label, value] = line;
    const v = String(value);
    return `${label} ${'.'.repeat(Math.max(2, width - label.length - v.length - 2))} ${v}`;
  });
  return [title, '', ...body, ''].join('\n');
}

/** "2026-12" → "December 2026" */
export const monthName = (m) => (m ? new Date(`${m}-01T00:00:00`).toLocaleString('en', { month: 'long', year: 'numeric' }) : '');
