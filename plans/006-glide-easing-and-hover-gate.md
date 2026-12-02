# 006 — Sidebar pill and tab thumb: strong ease-in-out, shorter, hover-gated

- **Status**: DONE (applied 2026-12-01)
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: MEDIUM
- **Category**: Easing & duration, Accessibility
- **Estimated scope**: 3 files, ~10 lines

## Problem

Two elements slide across the screen between positions, which is on-screen movement,
but they use an entrance curve and a long duration:

```jsx
/* src/components/AppLayout.jsx:40 — sidebar highlight pill, current */
className="pointer-events-none absolute inset-x-0 top-0 rounded-full bg-surface transition-[transform,height] duration-300 ease-out"
/* src/components/ui.jsx:156 — Segmented thumb, current */
className="absolute top-1 bottom-1 left-0 rounded-full bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.08)] transition-[transform,width] duration-300 ease-out dark:bg-[#323236]"
```

The sidebar pill also follows the pointer on hover (`AppLayout.jsx:49`,
`onMouseEnter={() => setHover(to)}`). Hover glides fire tens of times a day, and on
touch screens a tap fires a fake hover, so the pill jumps to the tapped item before
navigation.

## Target

- Add a strong ease-in-out token: `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);`
  (Tailwind's `ease-in-out` utility then uses it).
- Sidebar pill: `duration-200 ease-in-out`.
- Segmented thumb: `duration-250 ease-in-out`.
- Pill follows hover only on devices with a fine pointer that can hover:
  `window.matchMedia('(hover: hover) and (pointer: fine)').matches`. Keyboard focus still moves it.

## Repo conventions to follow

- Easing tokens live in the `@theme` block of `src/index.css`, next to
  `--ease-out: cubic-bezier(0.22, 1, 0.36, 1);`.

## Steps

1. `src/index.css` `@theme`: add `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);` under `--ease-out`.
2. `src/components/AppLayout.jsx:40`: `duration-300 ease-out` → `duration-200 ease-in-out`.
3. `src/components/ui.jsx:156`: `duration-300 ease-out` → `duration-250 ease-in-out`.
4. `src/components/AppLayout.jsx`: above `function Sidebar`, add
   `const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;`
   and change `onMouseEnter={() => setHover(to)}` to `onMouseEnter={() => canHover && setHover(to)}`.

## Boundaries

- Do NOT change the mobile sidebar slide (`aside` `transition-transform duration-300 ease-out`); that is a drawer-style entrance.
- Do NOT change focus handling (`onFocus` / `onBlur`).

## Verification

- **Mechanical**: `npx vite build` succeeds; built CSS contains `cubic-bezier(.77,0,.175,1)`.
- **Feel check**: hover down the sidebar: the pill accelerates and settles in ~200ms
  without trailing. Click between Orders status tabs: the thumb moves in ~250ms. On a
  phone (or DevTools touch emulation), tapping an item no longer makes the pill jump first.
- **Done when**: both glides use the new curve at 200 / 250ms and touch devices skip the hover glide.
