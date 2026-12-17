// The delete confirmation: a small glass sheet that pops in over a dimmed page.
// Cancel is focused first, so a stray Enter never deletes anything. Escape or a click
// outside cancels; Escape is caught here so an open drawer underneath stays open.
// Motion springs move only transform and opacity, so the pop stays smooth.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Trash2, TriangleAlert } from 'lucide-react';
import { onConfirm } from '../lib/confirm.js';
import { play } from '../lib/sound.js';
import { Button } from './ui.jsx';

export default function ConfirmDialog() {
  const [item, setItem] = useState(null);
  const cancelRef = useRef(null);
  const answered = useRef(false);

  useEffect(() => onConfirm((next) => {
    answered.current = false;
    setItem(next);
    play('open');
  }), []);

  useEffect(() => {
    if (!item) return undefined;
    const raf = requestAnimationFrame(() => cancelRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [item]);

  const answer = (ok) => {
    if (!item || answered.current) return;
    answered.current = true;
    item.resolve(ok);
    if (!ok) play('close');
    setItem(null);
  };

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      answer(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const danger = item?.tone === 'danger';
  const Icon = danger ? Trash2 : TriangleAlert;

  return createPortal(
    <AnimatePresence>
    {item && (
    <div key={item.id ?? 'confirm'} className="fixed inset-0 z-[60] grid place-items-center p-4">
      <motion.div onClick={() => answer(false)} className="absolute inset-0 bg-black/40"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
      <motion.div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body"
        className="glass-edge relative w-full max-w-sm rounded-[26px] bg-surface p-6 text-center will-change-transform"
        initial={{ scale: 0.82, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1, transition: { type: 'spring', stiffness: 420, damping: 28, opacity: { duration: 0.15 } } }}
        exit={{ scale: 0.92, y: 12, opacity: 0, transition: { duration: 0.16, ease: [0.4, 0, 1, 1] } }}>
        <motion.span className={`mx-auto grid size-12 place-items-center rounded-full ${danger ? 'bg-neg/12 text-neg' : 'bg-warn/15 text-warn'}`}
          initial={{ scale: 0.4, rotate: -18 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 13, delay: 0.06 }}>
          <Icon className="size-5.5" strokeWidth={1.75} />
        </motion.span>
        <h2 id="confirm-title" className="mt-4 text-[17px] font-semibold tracking-[-0.01em]">{item.title}</h2>
        <div id="confirm-body" className="mt-1.5 space-y-2 text-sm text-fg-2">
          {item.message && <p>{item.message}</p>}
          {item.details.length > 0 && (
            <ul className="space-y-1.5 rounded-2xl bg-raised px-4 py-3 text-left">
              {item.details.map((d) => (
                <li key={d} className="flex gap-2"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-fg-3" />{d}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button ref={cancelRef} onClick={() => answer(false)} className="w-full justify-center">{item.cancelLabel}</Button>
          <Button variant={danger ? 'destructive' : 'primary'} onClick={() => answer(true)} className="w-full justify-center">{item.confirmLabel}</Button>
        </div>
      </motion.div>
    </div>
    )}
    </AnimatePresence>,
    document.body,
  );
}
