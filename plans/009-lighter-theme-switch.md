# 009 — Lighter theme-switch color fade

- **Status**: DONE (applied 2026-12-01)
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: LOW
- **Category**: Performance, Duration
- **Estimated scope**: 2 files, ~8 lines

## Problem

While the theme switches, `.theme-anim` puts six `!important` transitions (350ms) on
every element and every `::before` / `::after`. On large pages (tables) that is a heavy
style recalculation, and 350ms is over the 300ms UI budget. `fill`, `stroke` and
`box-shadow` don't need to fade for the switch to read smoothly.

```css
/* src/index.css — current */
.theme-anim,
.theme-anim *,
.theme-anim *::before,
.theme-anim *::after {
  transition: background-color 350ms var(--ease-out), border-color 350ms var(--ease-out), color 350ms var(--ease-out),
    fill 350ms var(--ease-out), stroke 350ms var(--ease-out), box-shadow 350ms var(--ease-out) !important;
}
```

```js
/* src/context/ThemeContext.jsx:35 — current */
setTimeout(() => root.classList.remove('theme-anim'), 400);
```

## Target

```css
.theme-anim,
.theme-anim * {
  transition: background-color 200ms var(--ease-out), border-color 200ms var(--ease-out),
    color 200ms var(--ease-out) !important;
}
```

```js
setTimeout(() => root.classList.remove('theme-anim'), 250);
```

## Steps

1. `src/index.css`: replace the `.theme-anim` rule with the Target and update its comment to "class is added for ~250ms".
2. `src/context/ThemeContext.jsx:35`: `400` → `250`.

## Boundaries

- Do NOT remove the reduced-motion check in `ThemeContext.jsx`.

## Verification

- **Mechanical**: `npx vite build` succeeds.
- **Feel check**: on Orders (biggest page), toggle the theme a few times: colors cross
  over in ~200ms with no stutter; nothing stays half-switched.
- **Done when**: the theme switch transitions only 3 color properties for 200ms.
