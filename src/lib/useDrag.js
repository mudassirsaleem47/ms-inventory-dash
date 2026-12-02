// 1:1 drag along one axis with Pointer Events.
// - Waits for ~10px of movement and only takes over when the motion is along `axis`,
//   so vertical scrolling inside a horizontally draggable panel still works.
// - Captures the pointer so tracking continues outside the element.
// - Reports release velocity (px/s) from the last 100ms of movement.
// - Swallows the click that would follow a drag.
import { useEffect, useRef } from 'react';

export function useDrag(ref, { axis = 'x', enabled = true, onStart, onMove, onEnd }) {
  const handlers = useRef({});
  handlers.current = { onStart, onMove, onEnd };

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return undefined;

    const main = (e) => (axis === 'x' ? e.clientX : e.clientY);
    const cross = (e) => (axis === 'x' ? e.clientY : e.clientX);
    let start = null;
    let dragging = false;
    let dragged = false;
    let samples = [];

    const down = (e) => {
      if (e.button !== 0) return;
      start = { main: main(e), cross: cross(e), id: e.pointerId };
      dragging = false;
      dragged = false;
      samples = [{ t: e.timeStamp, p: main(e) }];
    };

    const move = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const d = main(e) - start.main;
      if (!dragging) {
        const c = cross(e) - start.cross;
        if (Math.abs(d) < 10 && Math.abs(c) < 10) return;
        if (Math.abs(c) > Math.abs(d)) { start = null; return; } // it's a scroll on the other axis
        dragging = true;
        dragged = true;
        try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        start.main = main(e); // track from here so the element doesn't jump by the threshold
        handlers.current.onStart?.();
      }
      samples.push({ t: e.timeStamp, p: main(e) });
      samples = samples.filter((s) => e.timeStamp - s.t <= 100);
      handlers.current.onMove?.(main(e) - start.main);
    };

    const up = (e) => {
      if (!start || e.pointerId !== start.id) return;
      if (dragging) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const velocity = last.t > first.t ? (last.p - first.p) / ((last.t - first.t) / 1000) : 0;
        handlers.current.onEnd?.(main(e) - start.main, velocity);
      }
      start = null;
      dragging = false;
    };

    const click = (e) => {
      if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('click', click, true);
    };
  }, [ref, axis, enabled]);
}
