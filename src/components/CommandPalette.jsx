// Ctrl+K / ⌘K command palette: jump to a page, an order or a customer, or run an action.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, LogOut, Moon, Search, ShoppingCart, Sun, User, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { ICON, Kbd } from './ui.jsx';
import { pagesFor } from '../lib/nav.js';
import { api, useDebounced } from '../lib/api.js';
import { money } from '../lib/format.js';
import { play, setSoundsOn, soundsOn } from '../lib/sound.js';

const match = (term, ...fields) => fields.some((f) => f.toLowerCase().includes(term));

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();
  const { logout, user } = useAuth();
  const [results, setResults] = useState({ orders: [], customers: [] });
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQ('');
    setActive(0);
    play('open');
    return () => play('close');
  }, [open]);

  // Search orders and customers on the server as you type
  const term = useDebounced(q.trim(), 200);
  useEffect(() => {
    if (!open || term.length < 2) { setResults({ orders: [], customers: [] }); return undefined; }
    let alive = true;
    Promise.all([
      api('/orders', { query: { q: term, limit: 5 } }).catch(() => ({ orders: [] })),
      api('/customers', { query: { q: term, limit: 4 } }).catch(() => ({ customers: [] })),
    ]).then(([o, c]) => alive && setResults({ orders: o.orders || [], customers: c.customers || [] }));
    return () => { alive = false; };
  }, [term, open]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const go = (to) => () => navigate(to);
    const pages = pagesFor(user?.role).filter((p) => !term || match(term, p.label))
      .map((p) => ({ id: p.to, icon: p.icon, label: p.label, meta: 'Page', run: go(p.to) }));
    const actions = [
      { id: 'theme', icon: dark ? Sun : Moon, label: dark ? 'Switch to light theme' : 'Switch to dark theme', run: toggle },
      { id: 'sound', icon: soundsOn() ? VolumeX : Volume2, label: soundsOn() ? 'Turn interface sounds off' : 'Turn interface sounds on', run: () => setSoundsOn(!soundsOn()) },
      { id: 'logout', icon: LogOut, label: 'Sign out', run: () => { logout(); navigate('/login', { replace: true }); } },
    ].filter((a) => !term || match(term, a.label));
    const found = results.orders.map((o) => ({ id: o._id, icon: ShoppingCart, label: `${o.orderNo} · ${o.customer?.name || ''}`, meta: money(o.total), run: go(`/orders?open=${o.orderNo}`) }));
    const people = results.customers.map((c) => ({ id: c._id, icon: User, label: c.name, meta: c.phone || c.organization || '', run: go(`/customers?open=${c._id}`) }));
    return [['Pages', pages], ['Orders', found], ['Customers', people], ['Actions', actions]].filter(([, items]) => items.length);
  }, [q, dark, toggle, logout, navigate, results, user]);

  const flat = groups.flatMap(([, items]) => items);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const run = (item) => {
    onClose();
    item.run();
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % Math.max(flat.length, 1)); play('tap'); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i - 1 + flat.length) % Math.max(flat.length, 1)); play('tap'); }
    else if (e.key === 'Enter' && flat[active]) { e.preventDefault(); run(flat[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let index = -1;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-fade bg-black/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Command menu"
        className="absolute top-[12vh] left-1/2 w-[min(640px,calc(100%-32px))] -translate-x-1/2">
        <div className="material animate-palette origin-top overflow-hidden rounded-3xl shadow-[0_24px_64px_rgba(0,0,0,0.22)] ring-1 ring-line">
          <div className="flex h-14 items-center gap-3 border-b border-line px-5">
            <Search {...ICON} className="size-4 text-fg-3" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
              placeholder="Search pages, orders and customers" aria-label="Search" role="combobox" aria-expanded="true"
              aria-controls="palette-list" aria-activedescendant={flat[active] ? `opt-${flat[active].id}` : undefined}
              className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-fg-3" />
            <Kbd>Esc</Kbd>
          </div>
          <div ref={listRef} id="palette-list" role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
            {flat.length === 0 && <p className="px-3 py-10 text-center text-sm text-fg-2">No results for “{q}”</p>}
            {groups.map(([name, items]) => (
              <div key={name}>
                <p className="px-3 pt-3 pb-1 text-xs text-fg-3">{name}</p>
                {items.map((item) => {
                  index += 1;
                  const i = index;
                  const Icon = item.icon;
                  const selected = i === active;
                  return (
                    <div key={item.id} id={`opt-${item.id}`} role="option" aria-selected={selected} data-sound="tap"
                      onMouseMove={() => active !== i && setActive(i)} onClick={() => run(item)}
                      className={`flex h-10 cursor-pointer items-center gap-3 rounded-2xl px-3 text-sm transition-colors duration-100 ${selected ? 'bg-raised text-fg' : 'text-fg-2'}`}>
                      <Icon {...ICON} className={`size-4 shrink-0 ${selected ? 'text-fg' : 'text-fg-3'}`} />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.meta && <span className="shrink-0 font-mono text-xs text-fg-3">{item.meta}</span>}
                      {selected && <CornerDownLeft className="size-3.5 shrink-0 text-fg-3" strokeWidth={1.5} />}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 border-t border-line px-5 py-3 text-xs text-fg-3">
            <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
            <span className="flex items-center gap-1.5"><Kbd>Enter</Kbd> to open</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
