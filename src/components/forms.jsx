// Form controls and small states used across the MS Printer screens.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check as CheckIcon, ChevronDown, CircleAlert, LoaderCircle } from 'lucide-react';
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

// A dropdown in the app's own style (the browser's list looked out of place).
// options: [[value, label], …] or ['a', 'b']. onChange gets { target: { value } } like a
// native <select>, so callers read e.target.value as before. Values come back as strings.
export function Select({ id, label, required, hint, error, className = '', options, placeholder, value, onChange, disabled, name, 'aria-label': ariaLabel }) {
  const opts = [
    ...(placeholder !== undefined ? [['', placeholder]] : []),
    ...options.map((o) => (Array.isArray(o) ? o : [o, o])),
  ].map(([v, l]) => [String(v), l]);
  const current = String(value ?? '');
  const selected = opts.find(([v]) => v === current);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const listId = `${id || 'select'}-list`;

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const want = Math.min(opts.length * 36 + 14, 380);
    const below = window.innerHeight - r.bottom - 12;
    const up = below < want && r.top > below;
    setPos({ left: r.left, width: r.width, maxHeight: Math.max(120, Math.min(want, up ? r.top - 12 : below)), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), up });
  }, [opts.length]);

  const show = () => {
    if (disabled) return;
    place();
    setActive(Math.max(0, opts.findIndex(([v]) => v === current)));
    setOpen(true);
  };
  const close = (focus = true) => { setOpen(false); if (focus) btn.current?.focus(); };
  const pick = (v) => {
    close();
    if (v !== current) onChange?.({ target: { value: v, name } });
  };

  // Follow the button while scrolling; close on a click elsewhere
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!btn.current?.contains(e.target) && !list.current?.contains(e.target)) close(false); };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  // Keep the highlighted option in view
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onKey = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(opts.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(opts.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (opts[active]) pick(opts[active][0]); }
    else if (e.key === 'Tab') close(false);
    else if (e.key.length === 1) { // type the first letters to jump
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now };
      const i = opts.findIndex(([, l]) => String(l).toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    }
  };

  return (
    <div className={className}>
      <Label id={id} label={label} required={required} hint={hint} />
      <div className="relative">
        <button ref={btn} id={id} type="button" disabled={disabled} onClick={() => (open ? close() : show())} onKeyDown={onKey}
          aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-invalid={!!error} aria-label={ariaLabel}
          className={`flex h-11 items-center pr-10 text-left disabled:cursor-not-allowed disabled:opacity-60 ${control(error)} ${open ? 'border-accent ring-[3px] ring-ring' : ''}`}>
          <span className={`truncate ${!selected || selected[0] === '' ? 'text-fg-3' : ''}`}>{selected ? selected[1] : placeholder ?? ''}</span>
        </button>
        <ChevronDown {...ICON} className={`pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-fg-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        {name && <input type="hidden" name={name} value={current} />}
      </div>
      <Err error={error} />
      {open && pos && createPortal(
        <ul ref={list} id={listId} role="listbox" aria-labelledby={id} tabIndex={-1}
          style={{ position: 'fixed', left: pos.left, minWidth: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
          className={`glass-edge material-thick z-[80] max-w-[min(24rem,calc(100vw-1.5rem))] animate-menu overflow-y-auto overscroll-contain rounded-2xl p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.14)] ${pos.up ? 'origin-bottom' : 'origin-top'}`}>
          {opts.map(([v, l], i) => {
            const isSel = v === current;
            return (
              <li key={v} data-i={i} role="option" aria-selected={isSel}
                onPointerEnter={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(v)}
                className={`flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm transition-colors duration-100 ${
                  i === active ? 'bg-raised' : ''} ${isSel ? 'font-medium text-accent' : v === '' ? 'text-fg-2' : ''}`}>
                <span className="flex-1 truncate">{l}</span>
                {isSel && <CheckIcon className="size-4 shrink-0" strokeWidth={2} />}
              </li>
            );
          })}
        </ul>,
        document.body,
      )}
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
