// Every animation in the app runs on Motion (motion.dev, formerly Framer Motion): springs
// that move only transform and opacity, so they stay smooth. These are the shared presets,
// plus a hook that brings a container's children in one after another.
import { useLayoutEffect } from 'react';
import { animate } from 'motion';

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Springs: SOFT for things settling into place, SNAP for small controls, BOUNCE for a playful pop
export const SOFT = { type: 'spring', stiffness: 260, damping: 28, mass: 0.9 };
export const SNAP = { type: 'spring', stiffness: 520, damping: 36 };
export const BOUNCE = { type: 'spring', stiffness: 420, damping: 15 };

// Spread onto a motion element: <motion.div {...RISE}>
export const RISE = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: SOFT };
export const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2 } };
export const POP = { initial: { opacity: 0, scale: 0.6, rotate: -25 }, animate: { opacity: 1, scale: 1, rotate: 0 }, transition: BOUNCE };
export const ROW = { initial: { opacity: 0, y: 6, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, scale: 0.97, transition: { duration: 0.15 } }, transition: SOFT };

// Menus and popovers: drop from their anchor (or rise, when opened upwards)
export const menu = (up = false) => ({
  initial: { opacity: 0, y: up ? 6 : -6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: SNAP },
  exit: { opacity: 0, y: up ? 4 : -4, scale: 0.98, transition: { duration: 0.12 } },
});

// A centred sheet over a dimmed page (confirm, bill, setup)
export const SHEET = {
  initial: { opacity: 0, scale: 0.9, y: 20 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 420, damping: 30, opacity: { duration: 0.15 } } },
  exit: { opacity: 0, scale: 0.94, y: 10, transition: { duration: 0.16, ease: [0.4, 0, 1, 1] } },
};
export const SCRIM = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.22 } };

// Bring elements in, one after another (a gap apart, capped so long lists don't drag on)
export function enter(elements, { y = 8, gap = 0.06, max = 6, scale } = {}) {
  const list = [...elements].filter((el) => el instanceof Element && !el.hasAttribute('data-no-enter'));
  if (!list.length || reducedMotion()) return;
  const from = { opacity: [0, 1], y: [y, 0], ...(scale ? { scale: [scale, 1] } : {}) };
  list.forEach((el, i) => {
    animate(el, from, { ...SOFT, delay: Math.min(i, max) * gap });
  });
}

// Children of `ref` come in one after another when `key` changes, and so does anything
// added to it later (content that arrives after loading).
export function useEnterChildren(ref, key, opts) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    enter(el.children, opts);
    const seen = new MutationObserver((records) => {
      const added = records.flatMap((r) => [...r.addedNodes]);
      if (added.length) enter(added, opts);
    });
    seen.observe(el, { childList: true });
    return () => seen.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

// The small entrance classes used across pages (animate-rise, animate-fade, animate-pop…)
// are played by Motion too: whenever such an element appears, it springs in. A Tailwind
// [animation-delay:…] or style animationDelay on it still sets its delay.
const CLASS_ANIMS = {
  'animate-rise': { from: { opacity: [0, 1], y: [8, 0] }, t: SOFT },
  'animate-fade': { from: { opacity: [0, 1] }, t: { duration: 0.25 } },
  'animate-pop': { from: { opacity: [0, 1], scale: [0.6, 1], rotate: [-25, 0] }, t: BOUNCE },
  'animate-menu': { from: { opacity: [0, 1], y: [-6, 0], scale: [0.97, 1] }, t: SNAP },
  'animate-palette': { from: { opacity: [0, 1], y: [-8, 0], scale: [0.96, 1] }, t: SNAP },
  'animate-grow': { from: { scaleX: [0, 1] }, t: { type: 'spring', stiffness: 120, damping: 22 } },
  'animate-print': { from: { clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'], y: [-12, 0] }, t: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } },
  'animate-draw': { from: { strokeDashoffset: [1, 0] }, t: { duration: 1.4, ease: [0.22, 1, 0.36, 1] } },
};
const SELECTOR = [...Object.keys(CLASS_ANIMS).map((c) => `.${c}`), '.stagger > *'].join(',');

function playClass(el, index = 0) {
  if (el.__motionPlayed) return;
  el.__motionPlayed = true;
  const name = [...el.classList].find((c) => CLASS_ANIMS[c]);
  const spec = name ? CLASS_ANIMS[name] : { from: { opacity: [0, 1], y: [8, 0] }, t: SOFT }; // .stagger child
  const cssDelay = parseFloat(getComputedStyle(el).animationDelay) || 0; // seconds
  const delay = cssDelay + (name ? 0 : Math.min(index, 5) * 0.06);
  if (reducedMotion()) {
    if (name === 'animate-grow' || name === 'animate-draw') return;
    animate(el, { opacity: [0, 1] }, { duration: 0.15, delay });
    return;
  }
  if (spec.from.opacity) el.style.opacity = '0'; // hidden until its delay is up
  if (spec.from.scaleX) el.style.transform = 'scaleX(0)';
  animate(el, spec.from, { ...spec.t, delay });
}

function scan(node) {
  if (!(node instanceof Element)) return;
  if (node.matches(SELECTOR)) playClass(node, node.parentElement ? [...node.parentElement.children].indexOf(node) : 0);
  node.querySelectorAll(SELECTOR).forEach((el) => playClass(el, [...el.parentElement.children].indexOf(el)));
}

let watching = false;
export function startClassAnimations() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  scan(document.body);
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach(scan);
  }).observe(document.body, { childList: true, subtree: true });
}
