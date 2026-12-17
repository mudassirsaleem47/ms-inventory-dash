// Shared building blocks for every app page, so all screens use the same sizes, colors and states.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Search, X } from 'lucide-react';
import Leader from './Leader.jsx';
import { initials } from '../lib/format.js';
import { play } from '../lib/sound.js';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { SNAP, reducedMotion, useEnterChildren } from '../lib/motion.js';

// Counts a figure like "$84,254", "3.84%" or "24.6k" up from 0 when it first shows,
// and from its previous value when it changes.
const NUM_RE = /^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/;
const formatLike = (m, v) => {
  const decimals = (m[2].split('.')[1] || '').length;
  return m[1] + v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + m[3];
};

export function AnimatedValue({ value }) {
  const text = String(value);
  // Start at 0 (e.g. "$0") so the first frame doesn't flash the final value
  const [shown, setShown] = useState(() => {
    const m = text.match(NUM_RE);
    return m && !reducedMotion() ? formatLike(m, 0) : text;
  });
  const prev = useRef(0); // the value the next count starts from
  useEffect(() => {
    const m = text.match(NUM_RE);
    const target = m ? parseFloat(m[2].replace(/,/g, '')) : null;
    if (!m || prev.current === target || reducedMotion()) {
      setShown(text);
      prev.current = target ?? 0;
      return undefined;
    }
    let current = prev.current;
    const run = animate(prev.current, target, {
      duration: 0.8, ease: [0.33, 1, 0.68, 1],
      onUpdate: (v) => { current = v; setShown(formatLike(m, v)); },
      onComplete: () => { prev.current = target; },
    });
    // If interrupted, the next count continues from where this one got to
    return () => { run.stop(); if (prev.current !== target) prev.current = current; };
  }, [text]);
  return shown;
}

export function Kbd({ children }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-raised px-1.5 font-mono text-xs text-fg-3">{children}</kbd>;
}

export const ICON = { className: 'size-4 shrink-0', strokeWidth: 1.5 };

// ---------- Surfaces ----------
// Borderless surface: separated from the page by a tone step (and a whisper of shadow in light mode)
// Golden Gate surfaces: one fixed corner radius, a darkened edge and a brighter top highlight for depth
export const SURFACE = 'glass-edge rounded-3xl bg-surface';

export function Card({ className = '', flush = false, children }) {
  return <section className={`min-w-0 ${SURFACE} ${flush ? '' : 'p-6'} ${className}`}>{children}</section>;
}

export function CardHead({ title, meta, right }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-medium">{title}</h2>
        {meta && <p className="mt-1 text-sm text-fg-2">{meta}</p>}
      </div>
      {right}
    </div>
  );
}

export function PageHeader({ title, meta, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] leading-[1.15] font-medium tracking-[-0.02em]">{title}</h1>
        {meta && <p className="mt-1 text-sm text-fg-2">{meta}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

// Four numbers on one surface, split by faint hairlines. `change` is a % vs last month; `note` replaces it.
const CELL = [
  '',
  'border-l border-line',
  'border-t border-line xl:border-t-0 xl:border-l',
  'border-t border-l border-line xl:border-t-0',
];
export function StatStrip({ items }) {
  return (
    <section className={`grid grid-cols-2 overflow-hidden xl:grid-cols-4 ${SURFACE}`}>
      {items.map((k, i) => (
        <div key={k.label} className={`min-w-0 p-6 ${CELL[i] || ''}`}>
          <p className="text-sm text-fg-2">{k.label}</p>
          <p className="mt-3 truncate text-[28px] leading-none font-medium tracking-[-0.015em] tabular-nums"><AnimatedValue value={k.value} /></p>
          <motion.p className="mt-3 truncate text-xs" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.3 }}>
            {k.change != null && (
              <>
                <span className={`font-mono ${k.change >= 0 ? 'text-pos' : 'text-neg'}`}>
                  {k.change >= 0 ? '+' : '−'}{Math.abs(k.change)}%
                </span>{' '}
              </>
            )}
            <span className="text-fg-3">{k.note ?? 'vs last month'}</span>
          </motion.p>
        </div>
      ))}
    </section>
  );
}

// ---------- Controls ----------
const BTN = {
  primary: 'bg-btn font-medium text-btn-fg hover:bg-btn-hover',
  secondary: 'bg-surface text-fg shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-raised dark:bg-raised dark:shadow-none dark:hover:bg-[#2a2a2d]',
  ghost: 'text-fg-2 hover:bg-raised hover:text-fg',
  danger: 'bg-surface text-neg shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-raised dark:bg-raised dark:shadow-none',
  soft: 'bg-raised text-fg hover:bg-line-strong',
  destructive: 'bg-neg font-medium text-white hover:brightness-110',
};
const BTN_SIZE = { md: 'h-9 px-4 text-sm', sm: 'h-8 px-3.5 text-xs', icon: 'size-8' };

export function Button({ variant = 'secondary', size = 'md', icon: Icon, className = '', children, ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full transition-[background-color,color,transform,box-shadow] duration-150 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 ${BTN[variant]} ${BTN_SIZE[size]} ${className}`}
      {...props}
    >
      {Icon && <Icon {...ICON} />}
      {children}
    </button>
  );
}

// Tabs with a thumb that slides to the selected option
export function Segmented({ options, value, onChange, label }) {
  const ref = useRef(null);
  const [thumb, setThumb] = useState(null);
  const key = options.map((o) => o.join(':')).join('|');

  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector('[aria-selected="true"]');
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [value, key]);

  return (
    <div ref={ref} role="tablist" aria-label={label} className="relative inline-flex max-w-full overflow-x-auto rounded-full bg-raised p-1 [scrollbar-width:none]">
      {thumb && (
        <motion.span aria-hidden className="absolute top-1 bottom-1 left-0 rounded-full bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.08)] dark:bg-[#323236]"
          initial={false} animate={{ x: thumb.left, width: thumb.width }} transition={SNAP} />
      )}
      {options.map(([v, l, count]) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} onClick={() => onChange(v)}
          className={`relative flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs transition-[color,transform] duration-150 active:scale-[0.95] ${
            value === v ? 'text-fg' : 'text-fg-2 hover:text-fg'
          }`}>
          {l}
          {count != null && <span className="font-mono text-fg-3">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search', className = '', label }) {
  return (
    <div className={`relative ${className}`}>
      <Search {...ICON} className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label || placeholder}
        className="h-9 w-full rounded-full border border-transparent bg-raised pr-4 pl-9 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-200 placeholder:text-fg-3 focus:border-accent focus:bg-surface focus:ring-[3px] focus:ring-ring" />
    </div>
  );
}

export function Switch({ checked, onChange, id, label }) {
  return (
    <button id={id} type="button" role="switch" aria-checked={checked} aria-label={label} data-sound="none"
      onClick={() => { play(checked ? 'off' : 'on'); onChange(!checked); }}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 ${checked ? 'bg-accent' : 'bg-line-strong'}`}>
      <span className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-transform duration-150 ${checked ? 'translate-x-4' : ''}`} />
    </button>
  );
}

// ---------- Data display ----------
export function Avatar({ name, className = 'size-7' }) {
  return (
    <div className={`grid shrink-0 place-items-center rounded-full bg-raised text-xs font-medium text-fg-2 ${className}`}>
      {initials(name)}
    </div>
  );
}

const DOT = {
  Paid: 'bg-pos', Active: 'bg-pos', Succeeded: 'bg-pos',
  Pending: 'bg-warn', Open: 'bg-warn', 'In transit': 'bg-warn',
  Refunded: 'bg-fg-3', Void: 'bg-fg-3', Archived: 'bg-fg-3', Inactive: 'bg-fg-3',
  Failed: 'bg-neg', Overdue: 'bg-neg',
};
export function Status({ value }) {
  return (
    <span className="inline-flex items-center gap-2 text-fg-2">
      <span className={`size-1.5 rounded-full ${DOT[value] || 'bg-fg-3'}`} />{value}
    </span>
  );
}

export const TD = 'px-3 whitespace-nowrap first:pl-6 last:pr-6';
export const TR = 'h-14 border-b border-line/70 transition-colors duration-150 last:border-0 hover:bg-raised/60';

// `animKey` re-plays the row entrance when filters, sorting or the page change
export function Table({ head, children, animKey }) {
  const body = useRef(null);
  useEnterChildren(body, animKey, { y: 4, gap: 0.03, max: 7 });
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-line">{head}</tr></thead>
        <tbody ref={body}>{children}</tbody>
      </table>
    </div>
  );
}

// A header cell; pass `sortKey` + `sort` + `onSort` to make it sortable
export function Th({ children, align = 'left', sortKey, sort, onSort }) {
  const active = sort && sort.key === sortKey;
  const cls = `px-3 py-2 text-xs font-normal text-fg-3 first:pl-6 last:pr-6 ${align === 'right' ? 'text-right' : 'text-left'}`;
  if (!onSort) return <th className={cls}>{children}</th>;
  return (
    <th className={cls} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 transition-colors duration-150 hover:text-fg ${active ? 'text-fg' : ''}`}>
        {children}
        {active && (sort.dir === 'asc' ? <ArrowUp className="size-3" strokeWidth={1.5} /> : <ArrowDown className="size-3" strokeWidth={1.5} />)}
      </button>
    </th>
  );
}

export function EmptyRow({ cols, children }) {
  return <tr><td colSpan={cols} className="px-5 py-12 text-center text-fg-2">{children}</td></tr>;
}

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-4">
      <span className="font-mono text-xs text-fg-3">{from}–{to} of {total}</span>
      <div className="flex gap-2">
        <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

// Toggle a sort key: same key flips direction, a new key starts descending
export const nextSort = (sort, key) => (sort.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' });
export const sortRows = (rows, { key, dir }) =>
  [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    const r = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return dir === 'asc' ? r : -r;
  });

// ---------- Drawer ----------
// A side panel that behaves like a physical sheet (Motion):
// - slides in and out of the right edge on a spring
// - follows the pointer 1:1 when dragged sideways, with rubber-band resistance past the open edge
// - a flick to the right (projected past half its width) dismisses it, carrying the flick's velocity
// - the dimmed page behind fades with how far the panel is out
export function Drawer({ open, onClose, title, meta, children, footer }) {
  // Keep showing the last content while the panel slides out
  const last = useRef({ title, meta, children, footer });
  if (open) last.current = { title, meta, children, footer };

  const was = useRef(false);
  useEffect(() => {
    if (was.current !== open) play(open ? 'open' : 'close');
    was.current = open;
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>{open && <DrawerPanel key="drawer" onClose={onClose} {...last.current} />}</AnimatePresence>,
    document.body,
  );
}

const DRAWER_SPRING = { type: 'spring', stiffness: 330, damping: 34, mass: 0.9 };

function DrawerPanel({ onClose, title, meta, children, footer }) {
  const panel = useRef(null);
  const body = useRef(null);
  const x = useMotionValue(0);
  const width = () => (panel.current?.offsetWidth || 448) + 24;
  const scrim = useTransform(x, (v) => Math.max(0, Math.min(1, 1 - v / width())));
  const reduced = reducedMotion();
  useEnterChildren(body, 'open', { gap: 0.05 });

  return (
    <div className="fixed inset-0 z-50">
      <motion.div className="absolute inset-0 bg-black/40" style={{ opacity: reduced ? undefined : scrim }}
        initial={reduced ? { opacity: 0 } : false} animate={reduced ? { opacity: 1 } : undefined} exit={reduced ? { opacity: 0 } : undefined}
        onClick={onClose} />
      <motion.aside ref={panel} role="dialog" aria-modal="true" aria-label={title}
        style={{ x, touchAction: 'pan-y' }}
        initial={reduced ? { opacity: 0 } : { x: '105%' }}
        animate={reduced ? { opacity: 1 } : { x: 0, transition: DRAWER_SPRING }}
        exit={reduced ? { opacity: 0 } : { x: '105%', transition: { ...DRAWER_SPRING, stiffness: 380, damping: 40 } }}
        drag={reduced ? false : 'x'} dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0.06, right: 1 }}
        dragMomentum={false}
        onDragEnd={(_e, info) => {
          if (info.offset.x + info.velocity.x * 0.2 > width() / 2) onClose();
          else animate(x, 0, { ...DRAWER_SPRING, velocity: info.velocity.x });
        }}
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col overflow-hidden bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.18)] sm:inset-y-3 sm:right-3 sm:rounded-3xl">
        <div className="flex h-16 shrink-0 cursor-grab items-center justify-between gap-3 px-6 active:cursor-grabbing">
          <div className="min-w-0">
            <p className="truncate text-base font-medium tracking-[-0.01em]">{title}</p>
          </div>
          <Button variant="soft" size="icon" onClick={onClose} aria-label="Close" autoFocus><X {...ICON} /></Button>
        </div>
        <div ref={body} className="flex-1 overflow-y-auto px-6 pb-6">
          {meta}
          {children}
        </div>
        {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 px-6 pt-2 pb-6">{footer}</div>}
      </motion.aside>
    </div>
  );
}

// ---------- Charts ----------
// Recharts draws SVG attributes, which cannot read CSS variables, so chart colors follow the theme here.
export const chartColors = (dark) => (dark
  ? { accent: '#ff4a50', neutral: '#85858b', bar: '#2e2e31', grid: 'rgba(237,237,237,0.06)', surface: '#1a1a1c', steps: ['#ff4a50', '#ffad33', '#6e6e73', '#38383c'] }
  : { accent: '#d61f26', neutral: '#a3a3a3', bar: '#e4e4e7', grid: 'rgba(23,23,23,0.06)', surface: '#ffffff', steps: ['#d61f26', '#fe9903', '#c7c7cc', '#e4e4e7'] });

export const tick = (fill) => ({ fill, fontSize: 11, fontFamily: 'Geist Mono, ui-monospace, monospace' });

export function ChartTooltip({ active, payload, label, format = (v) => v.toLocaleString('en-US') }) {
  if (!active || !payload?.length) return null;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.15 }} className="min-w-36 rounded-2xl bg-surface px-3.5 py-2.5 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.12)] ring-1 ring-line">
      <p className="mb-1.5 font-mono text-fg-3">{label}</p>
      {payload.map((p) => (
        <Leader key={p.dataKey} label={<span className="capitalize text-fg-2">{p.dataKey}</span>}
          value={format(p.value, p.dataKey)} valueClassName="font-mono text-fg" />
      ))}
    </motion.div>
  );
}

// A ranked list with thin bars; the top row carries the accent
export function BarList({ items, format = (v) => `${v}%`, max }) {
  const top = max ?? Math.max(...items.map((i) => i.value));
  return (
    <ul className="space-y-5">
      {items.map((t, i) => (
        <li key={t.name}>
          <Leader label={<span className="text-fg-2">{t.name}</span>} value={format(t.value)} className="text-sm" valueClassName="font-mono text-fg" />
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
            <motion.div className={`h-full origin-left rounded-full ${i === 0 ? 'bg-accent' : 'bg-fg-3/40'}`}
              style={{ width: `${(t.value / top) * 100}%` }}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 22, delay: 0.15 + i * 0.07 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
