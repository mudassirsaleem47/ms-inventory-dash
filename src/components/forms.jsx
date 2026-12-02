// Form controls and small states used across the MS Printer screens.
import { ChevronDown, CircleAlert, LoaderCircle } from 'lucide-react';
import { ICON } from './ui.jsx';
import { STATUS } from '../lib/shop.js';

const control = (error) =>
  `w-full rounded-2xl border bg-surface px-4 text-sm text-fg outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-fg-3 focus:ring-[3px] ${
    error ? 'border-neg focus:ring-neg/15' : 'border-line-strong focus:border-accent focus:ring-ring'
  }`;

function Label({ id, label, required, hint }) {
  if (!label) return null;
  return (
    <div className="mb-2 flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}{required && <span className="text-neg"> *</span>}
      </label>
      {hint && <span className="text-xs text-fg-3">{hint}</span>}
    </div>
  );
}

const Err = ({ error }) => (error ? <p className="mt-1.5 text-xs text-neg">{error}</p> : null);

export function Input({ id, label, required, hint, error, className = '', ...props }) {
  return (
    <div className={className}>
      <Label id={id} label={label} required={required} hint={hint} />
      <input id={id} className={`h-11 ${control(error)}`} aria-invalid={!!error} {...props} />
      <Err error={error} />
    </div>
  );
}

export function Textarea({ id, label, required, hint, error, className = '', rows = 3, ...props }) {
  return (
    <div className={className}>
      <Label id={id} label={label} required={required} hint={hint} />
      <textarea id={id} rows={rows} className={`py-3 ${control(error)}`} aria-invalid={!!error} {...props} />
      <Err error={error} />
    </div>
  );
}

// options: [[value, label], …] or ['a', 'b']
export function Select({ id, label, required, hint, error, className = '', options, placeholder, ...props }) {
  const opts = options.map((o) => (Array.isArray(o) ? o : [o, o]));
  return (
    <div className={className}>
      <Label id={id} label={label} required={required} hint={hint} />
      <div className="relative">
        <select id={id} className={`h-11 appearance-none pr-10 ${control(error)}`} aria-invalid={!!error} {...props}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <ChevronDown {...ICON} className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-fg-3" />
      </div>
      <Err error={error} />
    </div>
  );
}

export function Check({ id, label, checked, onChange, className = '' }) {
  return (
    <label htmlFor={id} className={`flex h-11 cursor-pointer items-center gap-2.5 text-sm ${className}`}>
      <input id={id} type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-accent" />
      {label}
    </label>
  );
}

// Pill toggles for choosing several options
export function MultiPick({ id, label, required, error, options, value = [], onChange, className = '' }) {
  const toggle = (o) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <div className={className} role="group" aria-labelledby={`${id}-label`}>
      <div className="mb-2 text-sm font-medium" id={`${id}-label`}>{label}{required && <span className="text-neg"> *</span>}</div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button key={o} type="button" onClick={() => toggle(o)} aria-pressed={on}
              className={`h-9 rounded-full px-4 text-sm transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                on ? 'bg-accent text-on-accent' : 'bg-raised text-fg-2 hover:text-fg'
              }`}>
              {o}
            </button>
          );
        })}
      </div>
      <Err error={error} />
    </div>
  );
}

const TONE_DOT = { neutral: 'bg-fg-3', warn: 'bg-warn', accent: 'bg-accent', pos: 'bg-pos', neg: 'bg-neg' };

export function OrderStatus({ status }) {
  const s = STATUS[status] || { label: status, tone: 'neutral' };
  return (
    <span className="inline-flex items-center gap-2 text-fg-2">
      <span className={`size-1.5 rounded-full ${TONE_DOT[s.tone]}`} />{s.label}
    </span>
  );
}

export function Loading({ label = 'Loading' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-fg-3">
      <LoaderCircle className="size-4 animate-spin" strokeWidth={1.5} /> {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 py-14 text-center">
      <CircleAlert className="size-5 text-neg" strokeWidth={1.5} />
      <p className="max-w-sm text-sm text-fg-2">{error?.message || 'Something went wrong'}</p>
      {onRetry && <button type="button" onClick={onRetry} className="text-sm font-medium text-accent-ink hover:underline">Try again</button>}
    </div>
  );
}
