import { useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import Leader from './Leader.jsx';

// The MS Printers logo (public/logo.webp, transparent). Its "Printers" is ink-black, so on a
// dark background it sits on a white plate: always in the sidebar, and in dark mode elsewhere.
export function Logo({ onDark = false, className = 'h-9' }) {
  const plate = onDark ? 'rounded-xl bg-white px-2.5 py-1.5' : 'dark:rounded-xl dark:bg-white dark:px-2.5 dark:py-1.5';
  return (
    <span className={`inline-flex ${plate}`}>
      <img src="/logo.webp" alt="MS Printers: Print, Design, Deliver" width="1640" height="389" className={`w-auto ${className}`} draggable="false" />
    </span>
  );
}

// An illustrative week of collections, only for the sign-in screen
const PREVIEW_WEEK = [18200, 24500, 21000, 30800, 27400, 35600, 41000];

function MiniChart() {
  const w = 320;
  const h = 88;
  const vals = PREVIEW_WEEK;
  const min = Math.min(...vals) * 0.92;
  const max = Math.max(...vals) * 1.04;
  const pts = vals.map((v, i) => [(i * w) / (vals.length - 1), h - ((v - min) / (max - min)) * h]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} className="h-auto w-full" aria-hidden>
      <defs>
        <linearGradient id="mini-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--accent)', stopOpacity: 0.16 }} />
          <stop offset="1" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${h} L0 ${h} Z`} fill="url(#mini-fill)" className="animate-fade [animation-delay:1100ms] [animation-duration:600ms]" />
      <path d={line} pathLength="1" strokeDasharray="1" className="animate-draw fill-none stroke-accent [animation-delay:400ms]" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="4" className="origin-center animate-pop fill-accent stroke-surface [animation-delay:1500ms] [transform-box:fill-box]" strokeWidth="2" />
    </svg>
  );
}

// A sample wedding-card order slip, only for the sign-in screen
function Receipt() {
  return (
    <div className="receipt w-60 rotate-[-2deg] bg-[#f6f4ef] px-5 pt-5 pb-8 font-mono text-xs text-[#1f1b16] shadow-[0_12px_32px_rgba(0,0,0,0.14)]">
      <div className="flex items-center justify-between">
        <span className="font-sans text-sm font-semibold">MS Printers</span>
        <span className="text-[#6b6459]">Sample</span>
      </div>
      <div className="mt-4 space-y-1.5 text-[#4a443b]">
        <Leader label="Wedding card" value="WC-1001" />
        <Leader label="Quantity" value="400" />
        <Leader label="Barat" value="19 Dec" />
      </div>
      <div className="my-3 border-t border-dashed border-[#1f1b16]/25" />
      <Leader label="Total" value="Rs 34,000" className="font-medium" />
      <Leader label="Advance" value="Rs 20,000" />
      <p className="mt-4 flex items-center gap-1.5 text-[#2f7d5b]">
        <Check className="size-3.5" strokeWidth={2} /> Proof approved
      </p>
    </div>
  );
}

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="m-3 hidden flex-col rounded-[32px] bg-deep px-12 py-10 lg:flex">
        <Logo />
        <div className="flex flex-1 flex-col justify-center py-12">
          <h2 className="max-w-lg text-[40px] leading-[1.1] font-medium tracking-[-0.02em]">
            Every print job, from the counter to delivery
          </h2>
          <p className="mt-4 max-w-md text-base text-fg-2">
            Wedding cards, shields, mugs and everything else: orders with their details, stock, payments and the shop's accounts in one place
          </p>

          <div className="mt-12 max-w-md">
            <div className="animate-rise rounded-3xl bg-surface p-6 pb-8 shadow-[0_12px_32px_rgba(0,0,0,0.07)] [animation-delay:150ms]">
              <div className="flex items-baseline justify-between">
                <p className="text-sm text-fg-2">Collected this week</p>
                <p className="font-mono text-xs text-fg-3">Example</p>
              </div>
              <p className="mt-3 text-[28px] leading-none font-medium tabular-nums">Rs 198,500</p>
              <p className="mt-2 text-xs text-fg-3">From advances and balances paid at the counter</p>
              <div className="mt-4"><MiniChart /></div>
            </div>
            <div className="relative -mt-4 -mr-6 ml-auto w-fit animate-print [animation-delay:700ms]"><Receipt /></div>
          </div>
        </div>
      </aside>

      <main className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm animate-rise">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <h1 className="text-[28px] leading-[1.15] font-medium tracking-[-0.02em]">{title}</h1>
          <p className="mt-2 mb-8 text-sm text-fg-2">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

export function Field({ label, error, type = 'text', right, ...props }) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={props.id} className="text-sm font-medium">{label}</label>
        {right}
      </div>
      <div className="relative">
        <input
          type={isPassword && show ? 'text' : type}
          className={`h-11 w-full rounded-2xl border bg-surface px-4 text-sm text-fg outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-fg-3 focus:ring-[3px] ${
            error ? 'border-neg focus:ring-neg/15' : 'border-line-strong focus:border-accent focus:ring-ring'
          } ${isPassword ? 'pr-10' : ''}`}
          aria-invalid={!!error}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-full text-fg-3 transition-colors duration-150 hover:text-fg"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <EyeOff className="size-4" strokeWidth={1.5} /> : <Eye className="size-4" strokeWidth={1.5} />}
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-neg">{error}</p>}
    </div>
  );
}

export function SubmitButton({ loading, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-btn px-4 text-sm font-medium text-btn-fg transition-[background-color,transform] duration-150 hover:bg-btn-hover active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70" />}
      {children}
    </button>
  );
}

export function Notice({ children }) {
  if (!children) return null;
  return (
    <div className="mb-4 animate-rise rounded-2xl bg-raised px-4 py-3 text-sm text-fg-2">
      {children}
    </div>
  );
}

export function Checkbox({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-2">
      <input type="checkbox" checked={checked} onChange={onChange} className="mt-0.5 size-4 accent-accent" />
      <span>{children}</span>
    </label>
  );
}
