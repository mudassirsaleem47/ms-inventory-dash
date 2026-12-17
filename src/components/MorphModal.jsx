// A button that grows into a modal and shrinks back into itself (Motion shared layout).
// <MorphButton id="new-customer" open={open} onOpen={...} icon={UserPlus}>New customer</MorphButton>
// <MorphModal id="new-customer" open={open} onClose={...} title="New customer" face={...}>…</MorphModal>
// The button's face (its colour, icon and label) fades out as the sheet opens, so it reads as
// the same object changing shape rather than a new window appearing.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { ICON } from './ui.jsx';
import { SCRIM, SHEET } from '../lib/motion.js';
import { play } from '../lib/sound.js';

export const MORPH = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 };

const FACE = {
  primary: 'bg-btn font-medium text-btn-fg hover:bg-btn-hover',
  secondary: 'bg-surface text-fg shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-raised dark:bg-raised dark:shadow-none dark:hover:bg-[#2a2a2d]',
  row: 'bg-surface font-medium text-accent', // a list row (e.g. "New customer" in a dropdown)
};

export function MorphButton({ id, open, onOpen, icon: Icon, variant = 'primary', className = '', children }) {
  const ref = useRef(null);
  const [size, setSize] = useState(null);
  if (open && size) {
    // Holds the button's place while it is grown into the modal
    return <span aria-hidden style={{ width: size.width, height: size.height }} className="inline-block shrink-0" />;
  }
  return (
    <motion.button ref={ref} type="button" layoutId={id} transition={MORPH} style={{ borderRadius: 999 }} whileTap={{ scale: 0.96 }}
      onClick={() => { const r = ref.current.getBoundingClientRect(); setSize({ width: r.width, height: r.height }); onOpen(); }}
      data-sound="none"
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 px-4 text-sm ${FACE[variant]} ${className}`}>
      <motion.span layout="position" className="inline-flex items-center gap-2">{Icon && <Icon {...ICON} />}{children}</motion.span>
    </motion.button>
  );
}

// `morph={false}` opens it as a plain sheet (e.g. when reopened from a draft bubble)
export function MorphModal({ id, open, onClose, title, face, faceVariant = 'primary', morph = true, width = 'max-w-lg', children }) {
  return createPortal(
    <AnimatePresence>
      {open && <Sheet key={id} id={id} onClose={onClose} title={title} face={face} faceVariant={faceVariant} morph={morph} width={width}>{children}</Sheet>}
    </AnimatePresence>,
    document.body,
  );
}

function Sheet({ id, onClose, title, face, faceVariant, morph, width, children }) {
  useEffect(() => {
    play('open');
    const onKey = (e) => {
      if (e.key !== 'Escape' || document.querySelector('[role=listbox], [role=alertdialog]')) return; // a menu or confirm closes first
      e.stopImmediatePropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const shell = morph
    ? { layoutId: id, transition: MORPH, style: { borderRadius: 26 }, exit: { opacity: 0, scale: 0.96, transition: { duration: 0.18 } } }
    : { ...SHEET, style: { borderRadius: 26 } };

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <motion.div {...SCRIM} onClick={onClose} className="absolute inset-0 bg-black/40" />
      <motion.div role="dialog" aria-modal="true" aria-label={title} {...shell}
        className={`glass-edge relative flex max-h-[92vh] w-full ${width} flex-col overflow-hidden bg-surface`}>
        {morph && face && (
          <motion.span aria-hidden layout="position"
            className={`pointer-events-none absolute inset-0 z-10 flex items-start gap-2 text-sm ${faceVariant === 'row' ? 'justify-start px-3 pt-2.5' : 'justify-center pt-2'} ${FACE[faceVariant]}`}
            initial={{ opacity: 1 }} animate={{ opacity: 0, transition: { duration: 0.22, delay: 0.04 } }} exit={{ opacity: 1, transition: { duration: 0.16, delay: 0.08 } }}>
            {face}
          </motion.span>
        )}
        <motion.div layout="position" className="flex min-h-0 flex-1 flex-col"
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1, transition: { delay: morph ? 0.1 : 0, duration: 0.22 } }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}>
          <div className="flex h-16 shrink-0 items-center justify-between gap-3 px-6">
            <p className="truncate text-base font-medium tracking-[-0.01em]">{title}</p>
            <button type="button" onClick={onClose} aria-label="Close"
              className="grid size-8 place-items-center rounded-full bg-raised text-fg hover:bg-line-strong"><X {...ICON} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
        </motion.div>
      </motion.div>
    </div>
  );
}
