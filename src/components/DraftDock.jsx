// Bubbles at the bottom right for forms left half-filled. Hover one to see what it is;
// click it and the form grows back out of the bubble, filled in where it was left.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { PencilLine, Receipt, ShoppingCart, UserPlus, X } from 'lucide-react';
import { BOUNCE, menu } from '../lib/motion.js';
import { discardDraft, openFromBubble, useDrafts } from '../lib/drafts.js';
import { confirm } from '../lib/confirm.js';
import { play } from '../lib/sound.js';

const KIND = {
  order: { icon: ShoppingCart, label: 'New order' },
  'order-edit': { icon: PencilLine, label: 'Editing order' },
  customer: { icon: UserPlus, label: 'New customer' },
  'customer-edit': { icon: PencilLine, label: 'Editing customer' },
  expense: { icon: Receipt, label: 'New expense' },
};

function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function Bubble({ d, index }) {
  const navigate = useNavigate();
  const ref = useRef(null);
  const [hover, setHover] = useState(false);
  const k = KIND[d.kind] || KIND.order;
  const Icon = k.icon;

  const open = () => {
    const r = ref.current.getBoundingClientRect();
    openFromBubble({ x: r.left, y: r.top, width: r.width, height: r.height });
    play('open');
    navigate(d.path);
  };
  const discard = async (e) => {
    e.stopPropagation();
    const ok = await confirm({ title: 'Discard this draft?', message: `${d.title || k.label} will be thrown away. This cannot be undone.`, confirmLabel: 'Discard' });
    if (ok) discardDraft(d.id);
  };

  return (
    <motion.div layout className="relative"
      initial={{ opacity: 0, scale: 0.4, rotate: -30 }} animate={{ opacity: 1, scale: 1, rotate: 0, transition: { ...BOUNCE, delay: index * 0.05 } }}
      exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.18 } }}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
      <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.92 }} transition={BOUNCE} ref={ref} type="button" onClick={open} data-sound="none" aria-label={`Continue draft: ${d.title || k.label}`}
        className="glass-edge material-thick group relative grid size-12 place-items-center rounded-full text-accent">
        <Icon className="size-5" strokeWidth={1.75} />
        <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-surface bg-gold" aria-hidden />
      </motion.button>
      <AnimatePresence>
      {hover && (
        <motion.div {...menu(true)} className="glass-edge absolute right-0 bottom-full mb-3 w-64 origin-bottom-right rounded-2xl bg-surface p-3 text-left">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-fg-3">Draft · {k.label}</p>
              <p className="mt-0.5 truncate text-sm font-medium">{d.title || k.label}</p>
              {d.subtitle && <p className="truncate text-xs text-fg-2">{d.subtitle}</p>}
              <p className="mt-1 text-xs text-fg-3">Left {ago(d.updatedAt)} · click to continue</p>
            </div>
            <button type="button" onClick={discard} className="grid size-7 shrink-0 place-items-center rounded-full text-fg-3 hover:bg-raised hover:text-neg" aria-label="Discard draft">
              <X className="size-4" strokeWidth={1.75} />
            </button>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function DraftDock() {
  const drafts = useDrafts();
  // re-render once a minute so "left 3 min ago" stays right
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const shown = drafts.slice(0, 5);
  return (
    <div className="fixed right-5 bottom-5 z-30 flex flex-row-reverse items-end gap-2" aria-label="Drafts">
      <AnimatePresence>{shown.map((d, i) => <Bubble key={d.id} d={d} index={i} />)}</AnimatePresence>
      {drafts.length > shown.length && (
        <span className="glass-edge material-thick grid size-9 place-items-center rounded-full text-xs font-medium text-fg-2">+{drafts.length - shown.length}</span>
      )}
    </div>
  );
}
