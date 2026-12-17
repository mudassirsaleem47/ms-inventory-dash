import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { Logo } from './AuthLayout.jsx';
import CommandPalette from './CommandPalette.jsx';
import Toaster from './Toaster.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import DraftDock from './DraftDock.jsx';
import { setDraftOwner } from '../lib/drafts.js';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { POP, SNAP, menu, reducedMotion, useEnterChildren } from '../lib/motion.js';
import { Avatar, ICON, Kbd } from './ui.jsx';
import { navFor } from '../lib/nav.js';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

// Hover glides only where a real pointer can hover; a tap on touch screens fires a fake hover
const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

// Wide screens show the sidebar in place; phones slide it in over the page
function useWide() {
  const q = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}
const SIDEBAR_SPRING = { type: 'spring', stiffness: 340, damping: 36 };

function Sidebar({ open, onClose }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const items = useRef({});
  const [hover, setHover] = useState(null);
  const [pill, setPill] = useState(null);
  const target = hover ?? pathname;
  const aside = useRef(null);
  const wide = useWide();
  // On phones the open sidebar follows a sideways swipe 1:1; a flick to the left closes it
  const x = useMotionValue(wide || open ? 0 : -256);
  const width = () => aside.current?.offsetWidth || 256;
  const scrimOpacity = useTransform(x, (v) => Math.max(0, 1 + Math.min(0, v) / width()));
  useEffect(() => {
    if (wide) { x.set(0); return; }
    if (reducedMotion()) { x.set(open ? 0 : -width()); return; }
    animate(x, open ? 0 : -width(), SIDEBAR_SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wide]);

  // One highlight that glides to the hovered item, and back to the current page on leave
  useLayoutEffect(() => {
    const el = items.current[target] || items.current[pathname];
    setPill(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
  }, [target, pathname]);

  return (
    <>
      {!wide && (
        <motion.div onClick={onClose} style={{ opacity: scrimOpacity }}
          className={`fixed inset-0 z-30 bg-black/40 ${open ? '' : 'pointer-events-none'}`} />
      )}
      <motion.aside ref={aside} style={{ x: wide ? 0 : x, touchAction: 'pan-y' }}
        initial={false}
        drag={!wide && open ? 'x' : false} dragDirectionLock dragConstraints={{ left: -256, right: 0 }} dragElastic={{ left: 0, right: 0.08 }} dragMomentum={false}
        onDragEnd={(_e, info) => {
          if (info.offset.x + info.velocity.x * 0.2 < -width() / 2) onClose();
          else animate(x, 0, { ...SIDEBAR_SPRING, velocity: info.velocity.x });
        }}
        className={`material-sidebar fixed inset-y-0 left-0 z-40 flex w-64 flex-col px-3 py-4 lg:sticky lg:top-0 lg:h-screen lg:w-auto`}>
        <div className="flex items-center justify-between gap-2 px-1">
          <Link to="/dashboard" aria-label="MS Printers overview" className="min-w-0"><Logo className="h-10 lg:h-12" /></Link>
          <button onClick={onClose} className="grid size-8 place-items-center rounded-[10px] text-fg-3 transition-colors duration-150 hover:bg-raised hover:text-fg lg:hidden" aria-label="Close menu">
            <X {...ICON} />
          </button>
        </div>
        <nav className="no-scrollbar relative flex-1 overflow-y-auto" onMouseLeave={() => setHover(null)}>
          {pill && (
            <motion.div aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 rounded-[10px] bg-fg/[0.07] dark:bg-fg/[0.09]"
              initial={false} animate={{ y: pill.top, height: pill.height }} transition={SNAP} />
          )}
          {navFor(user.role).map((g) => (
            <div key={g.section}>
              <p className="px-3 pt-5 pb-1.5 text-[11px] font-semibold text-fg-3">{g.section}</p>
              <div className="space-y-0.5">
                {g.items.map(({ to, icon: Icon, label, count, countLabel }) => (
                  <NavLink key={to} to={to} end ref={(el) => { items.current[to] = el; }}
                    onMouseEnter={() => canHover && setHover(to)} onFocus={() => setHover(to)} onBlur={() => setHover(null)}
                    className={({ isActive }) => `relative flex h-8 items-center gap-2.5 rounded-[10px] px-3 text-sm transition-[color,transform] duration-150 active:scale-[0.97] ${
                      isActive ? 'font-medium text-fg' : 'text-fg-2 hover:text-fg'
                    }`}>
                    {({ isActive }) => (
                      <>
                        <Icon {...ICON} className="size-4 shrink-0 text-accent" />
                        {label}
                        {count > 0 && <span className="ml-auto font-mono text-xs text-fg-3" title={countLabel}>{count}</span>}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </motion.aside>
    </>
  );
}

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, []);
  const item = 'flex h-8 w-full items-center rounded-[10px] px-3 text-sm transition-colors duration-150';
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} data-sound={open ? 'close' : 'open'}
        className="flex h-9 items-center gap-2.5 rounded-full pr-3 pl-1 transition-colors duration-150 hover:bg-surface dark:hover:bg-raised">
        <Avatar name={user.name} className="size-7 ring-1 ring-line" />
        <span className="hidden text-sm font-medium md:block">{user.name}</span>
        <motion.span className="hidden md:block" animate={{ rotate: open ? 180 : 0 }} transition={SNAP}><ChevronDown {...ICON} className="size-4 text-fg-3" /></motion.span>
      </button>
      <AnimatePresence>
      {open && (
        <motion.div {...menu()} className="glass-edge absolute top-full right-0 z-20 mt-2 w-60 origin-top-right rounded-[18px] bg-surface p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.14)]">
          <div className="px-2.5 pt-2 pb-3">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="truncate font-mono text-xs text-fg-3">{user.email}</p>
          </div>
          <div className="border-t border-line pt-1">
            <Link to="/settings" onClick={() => setOpen(false)} className={`${item} text-fg-2 hover:bg-raised hover:text-fg`}>Profile</Link>
            <Link to="/settings" onClick={() => setOpen(false)} className={`${item} text-fg-2 hover:bg-raised hover:text-fg`}>Settings</Link>
            <button onClick={onLogout} className={`${item} text-neg hover:bg-raised`}>Sign out</button>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  setDraftOwner(user?.id); // each person sees only their own drafts
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);
  // Page sections come in one after another on every page change
  const mainRef = useRef(null);
  useEnterChildren(mainRef, pathname);

  // Ctrl+K / ⌘K anywhere, or "/" when not typing, opens the command palette
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr]">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="min-w-0">
        {/* Top bar with an iOS-style progressive blur: strongest at the top edge, fading out
            below the bar, so content scrolls under it without a hard line */}
        <header className="material-bar sticky top-0 z-20 flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <div className="progressive-blur" aria-hidden><i /><i /><i /><i /><i /><i /></div>
          <button onClick={() => setMenuOpen(true)} data-sound="open" className="grid size-9 place-items-center rounded-full text-fg-2 transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-fg active:scale-[0.94] dark:hover:bg-raised lg:hidden" aria-label="Open menu">
            <Menu {...ICON} />
          </button>
          <button onClick={() => setPalette(true)} data-sound="none" aria-label="Search (Ctrl K)"
            className="hidden h-9 w-full max-w-xs items-center gap-2 rounded-full bg-surface pr-2 pl-3.5 text-sm text-fg-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-[color,box-shadow] duration-200 hover:text-fg-2 hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)] sm:flex dark:shadow-none dark:hover:bg-raised">
            <Search {...ICON} className="size-4" />
            <span className="flex-1 text-left">Search</span>
            <span className="flex gap-1"><Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd><Kbd>K</Kbd></span>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setPalette(true)} data-sound="none" className="grid size-9 place-items-center rounded-full text-fg-2 transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-fg active:scale-[0.94] dark:hover:bg-raised sm:hidden" aria-label="Search">
              <Search {...ICON} />
            </button>
            <button onClick={toggle} data-sound={dark ? 'on' : 'off'} className="grid size-9 place-items-center overflow-hidden rounded-full text-fg-2 transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-fg active:scale-[0.94] dark:hover:bg-raised" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
              <motion.span key={dark ? 'sun' : 'moon'} className="grid place-items-center" {...POP}>
                {dark ? <Sun {...ICON} /> : <Moon {...ICON} />}
              </motion.span>
            </button>
            <button className="relative grid size-9 place-items-center rounded-full text-fg-2 transition-[background-color,color,transform] duration-150 hover:bg-surface hover:text-fg active:scale-[0.94] dark:hover:bg-raised" aria-label="Notifications">
              <Bell {...ICON} />
              <span className="absolute top-2 right-2 size-1.5 rounded-full bg-neg" />
            </button>
            <UserMenu user={user} onLogout={handleLogout} />
          </div>
        </header>

        <main ref={mainRef} className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <Toaster />
      <DraftDock />
      <ConfirmDialog />
    </div>
  );
}
