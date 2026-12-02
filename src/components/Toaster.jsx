// Completion feedback: a small dark glass pill at the bottom of the screen.
// It rises from the bottom edge and leaves the same way, pauses while hovered,
// and can be flicked down to dismiss early.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { onToast } from '../lib/toast.js';
import { project, rubberband } from '../lib/spring.js';
import { useDrag } from '../lib/useDrag.js';

const LIFETIME = 3200;

function Toast({ item, onGone }) {
  const ref = useRef(null);
  const [state, setState] = useState('enter'); // enter → shown → leave
  const timer = useRef(0);

  const leave = () => setState('leave');
  const arm = () => { clearTimeout(timer.current); timer.current = setTimeout(leave, LIFETIME); };

  useEffect(() => {
    const raf = requestAnimationFrame(() => setState('shown')); // next frame, so the entry transitions
    arm();
    return () => { cancelAnimationFrame(raf); clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useDrag(ref, {
    axis: 'y',
    enabled: state === 'shown',
    onStart: () => { clearTimeout(timer.current); ref.current.style.transition = 'none'; },
    onMove: (d) => {
      // follows the finger down; resists going up
      ref.current.style.transform = `translateY(${d > 0 ? d : rubberband(d, 60)}px)`;
    },
    onEnd: (d, velocity) => {
      ref.current.style.transition = '';
      if (d + project(velocity, 0.99) > 40) {
        ref.current.style.transform = '';
        leave();
      } else {
        ref.current.style.transform = ''; // the CSS transition carries it back from where it is
        arm();
      }
    },
  });

  const Icon = item.tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <div
      ref={ref}
      role="status"
      onPointerEnter={() => clearTimeout(timer.current)}
      onPointerLeave={() => state === 'shown' && arm()}
      onTransitionEnd={(e) => e.propertyName === 'opacity' && state === 'leave' && onGone(item.id)}
      data-state={state}
      style={{ touchAction: 'none' }}
      className="toast material-dark pointer-events-auto flex h-11 cursor-grab items-center gap-2.5 rounded-full pr-5 pl-4 text-sm font-medium text-white shadow-[0_12px_32px_rgba(0,0,0,0.25)] select-none active:cursor-grabbing"
    >
      <Icon className={`size-4.5 shrink-0 ${item.tone === 'error' ? 'text-[#ff6b6b]' : 'text-[#74d6a5]'}`} strokeWidth={2} />
      {item.message}
    </div>
  );
}

export default function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => onToast((t) => setItems((list) => [...list.slice(-2), t])), []);
  const gone = (id) => setItems((list) => list.filter((t) => t.id !== id));

  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4">
      {items.map((t) => <Toast key={t.id} item={t} onGone={gone} />)}
    </div>,
    document.body,
  );
}
