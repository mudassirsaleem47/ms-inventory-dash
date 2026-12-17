// "Took more": the customer came back for more of the same. The button itself grows into
// this sheet in the middle of the screen (a shared layout animation), asks only how many,
// and shrinks back into the button when closed. They're added to the order at
// the same rate and details, as their own line with today's date. Motion springs move only
// transform and opacity (no blur on anything that moves), so it stays smooth.
import { useEffect, useRef, useState } from 'react';
export const tookMoreId = (orderId) => `took-more-${orderId}`;
export const MORPH = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 };
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Minus, PackagePlus, Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { money, num } from '../lib/format.js';
import { play } from '../lib/sound.js';
import { toast } from '../lib/toast.js';
import { Button } from './ui.jsx';

const label = (it) => `${it.productName}${it.inventoryCode ? ` ${it.inventoryCode}` : ''}`;

export default function TookMoreDialog({ order, onClose, onDone }) {
  // One choice per distinct thing on the order (same product, design and rate)
  const choices = order.items.filter((it, i, list) => list.findIndex((x) => label(x) === label(it) && x.unitPrice === it.unitPrice) === i);
  const [pick, setPick] = useState(0);
  const [qty, setQty] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const input = useRef(null);
  const item = choices[pick];
  const n = Math.max(0, Math.floor(Number(qty) || 0));
  const unit = item.productType?.unit || '';

  useEffect(() => {
    play('open');
    const t = setTimeout(() => input.current?.focus(), 320);
    return () => clearTimeout(t);
  }, []);

  const close = (done) => {
    if (!done) play('close');
    onClose();
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation(); // keep the order panel open
      e.preventDefault();
      close();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (e) => {
    e.preventDefault();
    if (!n) { setError('How many did they take?'); play('error'); input.current?.focus(); return; }
    setSaving(true);
    setError('');
    try {
      await api(`/orders/${order._id}/add-items`, { method: 'POST', body: { items: [{
        productType: item.productType?._id || item.productType,
        inventoryCode: item.inventoryCode || undefined,
        quantity: n,
        unitPrice: item.unitPrice,
        description: item.description || undefined,
        specs: item.specs || {},
      }] } });
      toast(`${num(n)} more ${item.productName} added to ${order.orderNo}`);
      onDone();
      close(true);
      return;
    } catch (err) {
      setError(err.message);
      play('error');
      setSaving(false);
    }
  };

  const step = (d) => { setQty(String(Math.max(1, n + d))); setError(''); };

  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <motion.div onClick={() => close()} className="absolute inset-0 bg-black/40"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
      <motion.form layoutId={tookMoreId(order._id)} transition={MORPH} onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="took-more-title"
        style={{ borderRadius: 26 }}
        className="glass-edge relative w-full max-w-sm overflow-hidden bg-surface text-center">
        {/* The button's face, fading out as the sheet opens (and back in as it closes) */}
        <motion.span aria-hidden layout="position" className="pointer-events-none absolute inset-x-0 top-0 flex h-9 items-center justify-center gap-2 text-sm"
          initial={{ opacity: 1 }} animate={{ opacity: 0, transition: { duration: 0.12 } }} exit={{ opacity: 1, transition: { duration: 0.15, delay: 0.1 } }}>
          <PackagePlus className="size-4" strokeWidth={1.5} /> Took more
        </motion.span>
        <motion.div layout="position" className="p-6"
          initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1, transition: { delay: 0.1, duration: 0.22 } }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}>
        <motion.span className="mx-auto grid size-12 place-items-center rounded-full bg-gold/15 text-gold-ink"
          initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.12 }}>
          <PackagePlus className="size-5.5" strokeWidth={1.75} />
        </motion.span>
        <h2 id="took-more-title" className="mt-4 text-[17px] font-semibold tracking-[-0.01em]">How many more did they take?</h2>
        <p className="mt-1 text-sm text-fg-2">Order {order.orderNo} · same rate, added with today's date</p>

        {choices.length > 1 && (
          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            {choices.map((c, i) => (
              <button key={c._id} type="button" aria-pressed={pick === i} onClick={() => { setPick(i); input.current?.focus(); }}
                className={`h-8 rounded-full px-3 text-xs transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                  pick === i ? 'bg-accent text-on-accent' : 'bg-raised text-fg-2 hover:text-fg'}`}>
                {label(c)}
              </button>
            ))}
          </div>
        )}

        <div className="mt-5 flex items-center justify-center gap-3">
          <Button size="icon" variant="soft" aria-label="One less" onClick={() => step(-1)} disabled={n <= 1}><Minus className="size-4" strokeWidth={2} /></Button>
          <input ref={input} id="took-more-qty" type="number" inputMode="numeric" min="1" placeholder="0" value={qty} aria-label="How many more"
            onChange={(e) => { setQty(e.target.value); setError(''); }}
            className="own-focus h-16 w-32 rounded-2xl bg-raised text-center text-[32px] font-medium tabular-nums outline-none focus:ring-2 focus:ring-accent/40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
          <Button size="icon" variant="soft" aria-label="One more" onClick={() => step(1)}><Plus className="size-4" strokeWidth={2} /></Button>
        </div>
        <p className="mt-3 text-sm text-fg-2">
          {label(item)} · {money(item.unitPrice)}{unit ? ` per ${unit}` : ''}
        </p>
        <p className="mt-1 text-sm">
          {n ? <>{num(n)} × {money(item.unitPrice)} = <motion.span key={n} className="inline-block font-medium" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>{money(n * item.unitPrice)}</motion.span></> : <span className="text-fg-3">Already took {num(item.quantity)}</span>}
        </p>
        {error && <p className="mt-2 text-xs text-neg">{error}</p>}

        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => close()} className="w-full justify-center">Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving} className="w-full justify-center" data-sound="none">{saving ? 'Adding…' : 'Add to order'}</Button>
        </div>
        </motion.div>
      </motion.form>
    </div>,
    document.body,
  );
}
