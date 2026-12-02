# 005 — Reduced motion: drop movement and delays, keep short fades

- **Status**: DONE (applied 2026-12-01)
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 1 file, ~30 lines

## Problem

The reduced-motion rule shortens every animation and transition to 1ms but leaves
`animation-delay` in place. Because the keyframes use `fill-mode: both`, elements stay
invisible for the whole delay: up to 80ms on pages (stagger), 400–1500ms on the login
preview (`[animation-delay:400ms|700ms|1100ms|1500ms]` in `components/AuthLayout.jsx`).
It also removes opacity fades that help comprehension, which reduced motion should keep.

```css
/* src/index.css:212-217 — current */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 1ms !important;
    transition-duration: 1ms !important;
  }
}
```

## Target

- No delays. No transform/position motion (entrances, slides, glides, grows, draws).
- Entrances become a 150ms opacity fade. Color, background, border and opacity
  transitions stay.

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-delay: 0ms !important;
    transition-delay: 0ms !important;
    /* keep color and opacity feedback, drop movement */
    transition-property: color, background-color, border-color, opacity, box-shadow !important;
  }
  /* entrances become a short fade, without movement */
  .stagger > *,
  .rows-in > tr,
  .animate-rise,
  .animate-drawer,
  .animate-slide,
  .animate-menu,
  .animate-print,
  .animate-pop {
    animation: fade 150ms var(--ease-out) both !important;
  }
  /* decorative growth and line drawing: show the final state */
  .animate-grow,
  .animate-draw,
  .animate-spin {
    animation: none !important;
  }
}
```

## Repo conventions to follow

- `@keyframes fade` and `--ease-out` already exist in `src/index.css`.
- JS motion already checks the media query: `reducedMotion()` in `components/ui.jsx`
  (count-up) and `context/ThemeContext.jsx` (theme fade). No JS change needed.

## Steps

1. `src/index.css`: replace the `@media (prefers-reduced-motion: reduce) { … }` block at
   the end of the file with the Target block.

## Boundaries

- Do NOT add reduced-motion code to individual components.
- Do NOT touch the non-reduced animations.

## Verification

- **Mechanical**: `npx vite build` succeeds.
- **Feel check**: in DevTools → Rendering, set "Emulate CSS prefers-reduced-motion" to
  `reduce`, then:
  - Navigate between pages: sections fade in place, nothing rises.
  - Open the login page: the chart line and receipt are visible at once, with no delay.
  - Hover the sidebar: the highlight jumps between items instead of gliding.
  - Open an order: the drawer fades in without sliding.
  - Button hover colors still change smoothly.
- **Done when**: with reduced motion on, nothing moves and nothing waits on a delay,
  while fades and color feedback remain.
