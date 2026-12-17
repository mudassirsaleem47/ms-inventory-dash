// Form controls and small states used across the MS Printer screens.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check as CheckIcon, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, LoaderCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ICON } from './ui.jsx';
import { SNAP, menu } from '../lib/motion.js';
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
  if (props.type === 'date') return <DateInput id={id} label={label} required={required} hint={hint} error={error} className={className} {...props} />;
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
export function Select({ id, label, required, hint, error, className = '', options, placeholder, value, onChange, disabled, name, size, 'aria-label': ariaLabel }) {
  // size="sm": a 36px pill that lines up with Segmented tabs and SearchInput in toolbars
  const sm = size === 'sm';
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
          className={`own-focus flex items-center text-left disabled:cursor-not-allowed disabled:opacity-60 ${sm
            ? `h-9 w-full rounded-full border bg-raised pr-9 pl-4 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-200 hover:bg-raised/70 focus-visible:border-accent focus-visible:bg-surface focus-visible:ring-[3px] focus-visible:ring-ring ${open ? 'border-accent bg-surface ring-[3px] ring-ring' : 'border-transparent'}`
            : `h-11 pr-10 ${control(error)} focus-visible:border-accent focus-visible:ring-[3px] ${open ? 'border-accent ring-[3px] ring-ring' : ''}`}`}>
          <span className={`truncate ${!selected || selected[0] === '' ? 'text-fg-3' : ''}`}>{selected ? selected[1] : placeholder ?? ''}</span>
        </button>
        <ChevronDown {...ICON} className={`pointer-events-none absolute top-1/2 ${sm ? 'right-3' : 'right-3.5'} size-4 -translate-y-1/2 text-fg-3 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${open ? 'rotate-180' : ''}`} />
        {name && <input type="hidden" name={name} value={current} />}
      </div>
      <Err error={error} />
      {createPortal(
        <AnimatePresence>
        {open && pos && (
        <motion.ul key="list" {...menu(pos.up)} ref={list} id={listId} role="listbox" aria-labelledby={id} tabIndex={-1}
          style={{ position: 'fixed', left: pos.left, minWidth: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
          className={`own-focus glass-edge z-[80] max-w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto bg-surface overscroll-contain rounded-2xl p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.14)] ${pos.up ? 'origin-bottom' : 'origin-top'}`}>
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
        </motion.ul>
        )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

// ---------- Date picker ----------
// Used for every <Input type="date">. Value stays 'YYYY-MM-DD' (or '') and onChange gets
// { target: { value } }, the same as the browser's date field.
const pad = (n) => String(n).padStart(2, '0');
const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function relative(d) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 60) return `in ${diff} days`;
  if (diff < -1 && diff > -60) return `${-diff} days ago`;
  return '';
}

export function DateInput({ id, label, required, hint, error, className = '', value, onChange, disabled, name, min, max, placeholder = 'Choose a date' }) {
  const selected = fromIso(value);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const minD = fromIso(min);
  const maxD = fromIso(max);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => selected || today); // month shown
  const [focus, setFocus] = useState(() => selected || today); // day under the keyboard
  const [dir, setDir] = useState(0); // slide direction when the month changes
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const pop = useRef(null);
  const popId = `${id || 'date'}-cal`;

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const h = 392;
    const w = 304;
    const up = window.innerHeight - r.bottom < h + 12 && r.top > window.innerHeight - r.bottom;
    const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
    setPos({ left, width: w, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), up });
  }, []);

  const show = () => {
    if (disabled) return;
    const start = selected || today;
    setView(start); setFocus(start); setDir(0);
    place();
    setOpen(true);
  };
  const close = (refocus = true) => { setOpen(false); if (refocus) btn.current?.focus(); };
  const blocked = (d) => (minD && d < minD) || (maxD && d > maxD);
  const pick = (d) => {
    if (d && blocked(d)) return;
    close();
    const v = d ? toIso(d) : '';
    if (v !== (value || '')) onChange?.({ target: { value: v, name } });
  };
  const moveMonth = (n) => {
    setDir(n);
    setView((v) => new Date(v.getFullYear(), v.getMonth() + n, 1));
    setFocus((f) => { const d = new Date(f.getFullYear(), f.getMonth() + n, 1); return new Date(d.getFullYear(), d.getMonth(), Math.min(f.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); });
  };
  const moveFocus = (d) => {
    setFocus(d);
    if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) {
      setDir(d > view ? 1 : -1);
      setView(new Date(d.getFullYear(), d.getMonth(), 1));
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!btn.current?.contains(e.target) && !pop.current?.contains(e.target)) close(false); };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    pop.current?.focus();
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  const onKey = (e) => {
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k];
    if (step) { e.preventDefault(); moveFocus(addDays(focus, step)); }
    else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); moveMonth(k === 'PageUp' ? -1 : 1); }
    else if (k === 'Home') { e.preventDefault(); moveFocus(addDays(focus, -focus.getDay())); }
    else if (k === 'End') { e.preventDefault(); moveFocus(addDays(focus, 6 - focus.getDay())); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(focus); }
    else if (k === 'Tab') close(false);
  };

  // Six weeks starting on the Sunday before the 1st
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const gridStart = addDays(first, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const quick = [['Today', today], ['Tomorrow', addDays(today, 1)], ['In a week', addDays(today, 7)]];
  const rel = selected ? relative(selected) : '';

  return (
    <div className={className}>
      <Label id={id} label={label} required={required} hint={hint} />
      <div className="relative">
        <button ref={btn} id={id} type="button" disabled={disabled} onClick={() => (open ? close() : show())}
          onKeyDown={(e) => { if (!open && ['ArrowDown', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); } }}
          aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popId : undefined} aria-invalid={!!error}
          className={`own-focus flex h-11 items-center gap-2.5 pr-10 text-left disabled:cursor-not-allowed disabled:opacity-60 ${control(error)} focus-visible:border-accent focus-visible:ring-[3px] ${open ? 'border-accent ring-[3px] ring-ring' : ''}`}>
          <CalendarDays className={`size-4 shrink-0 ${selected ? 'text-accent' : 'text-fg-3'}`} strokeWidth={1.75} />
          {selected ? (
            <span className="min-w-0 truncate">
              {selected.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              {rel && <span className="text-fg-3"> · {rel}</span>}
            </span>
          ) : <span className="truncate text-fg-3">{placeholder}</span>}
        </button>
        {selected && !required && !disabled ? (
          <button type="button" onClick={() => pick(null)} aria-label="Clear date"
            className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full text-fg-3 transition-colors hover:bg-raised hover:text-fg">
            <X className="size-3.5" strokeWidth={2} />
          </button>
        ) : (
          <ChevronDown {...ICON} className={`pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-fg-3 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${open ? 'rotate-180' : ''}`} />
        )}
        {name && <input type="hidden" name={name} value={value || ''} />}
      </div>
      <Err error={error} />

      {createPortal(
        <AnimatePresence>
        {open && pos && (
        <motion.div key="pop" {...menu(pos.up)} ref={pop} id={popId} role="dialog" aria-label={label || 'Choose a date'} tabIndex={-1} onKeyDown={onKey}
          style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
          className={`own-focus glass-edge z-[80] rounded-[20px] bg-surface p-3 shadow-[0_16px_40px_rgba(0,0,0,0.16)] outline-none ${pos.up ? 'origin-bottom-left' : 'origin-top-left'}`}>
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="text-sm font-semibold" aria-live="polite">{MONTHS[view.getMonth()]} {view.getFullYear()}</p>
            <div className="flex gap-1">
              <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month"
                className="grid size-8 place-items-center rounded-full text-fg-2 transition-[background-color,transform] hover:bg-raised hover:text-fg active:scale-90"><ChevronLeft className="size-4" /></button>
              <button type="button" onClick={() => moveMonth(1)} aria-label="Next month"
                className="grid size-8 place-items-center rounded-full text-fg-2 transition-[background-color,transform] hover:bg-raised hover:text-fg active:scale-90"><ChevronRight className="size-4" /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 pb-1 text-center text-[11px] font-medium text-fg-3">
            {WEEK.map((w) => <span key={w} className="py-1">{w}</span>)}
          </div>
          <motion.div key={`${view.getFullYear()}-${view.getMonth()}`} role="grid" className="grid grid-cols-7 gap-y-0.5"
            initial={dir ? { x: dir * 28, opacity: 0 } : false} animate={{ x: 0, opacity: 1 }} transition={SNAP}>
            {days.map((d) => {
              const inMonth = d.getMonth() === view.getMonth();
              const isSel = sameDay(d, selected);
              const isToday = sameDay(d, today);
              const isFocus = sameDay(d, focus);
              const off = blocked(d);
              return (
                <button key={d.getTime()} type="button" role="gridcell" tabIndex={-1} disabled={off} aria-selected={isSel}
                  aria-label={d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  onClick={() => pick(d)} onPointerEnter={() => setFocus(d)}
                  className={`relative mx-auto grid size-9 place-items-center rounded-full text-sm tabular-nums transition-[background-color,color,transform] duration-150 active:scale-90 disabled:pointer-events-none disabled:opacity-30 ${
                    isSel ? 'bg-accent font-semibold text-on-accent shadow-[0_2px_8px_rgba(214,31,38,0.35)]'
                      : isFocus ? 'bg-raised' : ''} ${!isSel && !inMonth ? 'text-fg-3/70' : ''} ${!isSel && isToday ? 'font-semibold text-accent' : ''}`}>
                  {d.getDate()}
                  {isToday && !isSel && <span className="absolute bottom-1 size-1 rounded-full bg-accent" aria-hidden />}
                </button>
              );
            })}
          </motion.div>
          <div className="mt-2 flex items-center gap-1.5 border-t border-line pt-2.5">
            {quick.map(([l, d]) => (
              <button key={l} type="button" onClick={() => pick(d)} disabled={blocked(d)}
                className={`h-7 shrink-0 whitespace-nowrap rounded-full px-2.5 text-xs transition-[background-color,color] disabled:opacity-40 ${sameDay(d, selected) ? 'bg-accent/10 font-medium text-accent' : 'bg-raised text-fg-2 hover:text-fg'}`}>{l}</button>
            ))}
            {selected && !required && (
              <button type="button" onClick={() => pick(null)} className="ml-auto h-7 shrink-0 rounded-full px-2 text-xs text-fg-3 hover:text-neg">Clear</button>
            )}
          </div>
        </motion.div>
        )}
        </AnimatePresence>,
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
      <motion.span className="grid" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}>
        <LoaderCircle className="size-4" strokeWidth={1.5} />
      </motion.span>
      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>{label}</motion.span>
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
