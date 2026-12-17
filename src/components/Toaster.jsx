// Completion feedback: a small dark glass pill at the bottom of the screen.
// It rises from the bottom edge on a spring and leaves the same way, pauses while hovered,
// and can be flicked down to dismiss early (Motion drag).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { onToast } from '../lib/toast.js';

const LIFETIME = 3200;

function Toast({ item, onGone }) {
  const timer = useRef(0);
  const arm = () => { clearTimeout(timer.current); timer.current = setTimeout(() => onGone(item.id), LIFETIME); };

  useEffect(() => {
    arm();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Icon = item.tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <motion.div
      layout
      role="status"
      initial={{ y: 80, opacity: 0, scale: 0.9 }}
      animate={{ y: 0, opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 26 } }}
      exit={{ y: 80, opacity: 0, transition: { type: 'spring', stiffness: 420, damping: 36, opacity: { duration: 0.2 } } }}
      drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.1, bottom: 1 }}
      onDragStart={() => clearTimeout(timer.current)}
      onDragEnd={(_e, info) => (info.offset.y + info.velocity.y * 0.2 > 40 ? onGone(item.id) : arm())}
      onPointerEnter={() => clearTimeout(timer.current)}
      onPointerLeave={arm}
      style={{ touchAction: 'none' }}
      className="material-dark pointer-events-auto flex h-11 cursor-grab items-center gap-2.5 rounded-full pr-5 pl-4 text-sm font-medium text-white shadow-[0_12px_32px_rgba(0,0,0,0.25)] select-none active:cursor-grabbing"
    >
      <Icon className={`size-4.5 shrink-0 ${item.tone === 'error' ? 'text-[#ff6b6b]' : 'text-[#74d6a5]'}`} strokeWidth={2} />
      {item.message}
    </motion.div>
  );
}

export default function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => onToast((t) => setItems((list) => [...list.slice(-2), t])), []);
  const gone = (id) => setItems((list) => list.filter((t) => t.id !== id));

  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4">
      <AnimatePresence initial={false}>
        {items.map((t) => <Toast key={t.id} item={t} onGone={gone} />)}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
