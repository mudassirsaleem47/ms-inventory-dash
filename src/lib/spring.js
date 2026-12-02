// Apple-style motion helpers (from "Designing Fluid Interfaces", WWDC 2018).

// A spring described by damping ratio (1 = no overshoot, <1 = bounce) and response
// (seconds to reach the target). It always starts from the current value and velocity,
// so it can be interrupted and re-targeted mid-flight without a jump.
export function spring({ from, to, velocity = 0, damping = 1, response = 0.35, onUpdate, onDone }) {
  const stiffness = (2 * Math.PI / response) ** 2;
  const friction = (4 * Math.PI * damping) / response;
  let x = from;
  let v = velocity; // px per second
  let last = performance.now();
  let id = 0;
  let stopped = false;

  const tick = (now) => {
    if (stopped) return;
    const dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    // small sub-steps keep the integration stable on slow frames
    const steps = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -stiffness * (x - to) - friction * v;
      v += a * h;
      x += v * h;
    }
    if (Math.abs(v) < 4 && Math.abs(x - to) < 0.5) {
      x = to;
      onUpdate(to);
      onDone?.();
      return;
    }
    onUpdate(x);
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);

  return {
    stop() { stopped = true; cancelAnimationFrame(id); },
    get value() { return x; },
    get velocity() { return v; },
  };
}

// Where a flick would come to rest, like scroll deceleration. 0.998 = normal, 0.99 = snappier.
export function project(velocity, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Soft boundary: the further past the edge, the less the element follows.
export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
