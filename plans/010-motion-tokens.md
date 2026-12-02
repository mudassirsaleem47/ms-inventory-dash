# 010 — Consolidate motion tokens

- **Status**: DONE (applied 2026-12-01)
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: LOW
- **Category**: Cohesion & tokens
- **Estimated scope**: 1 file, ~8 lines

## Problem

Motion values in the `@theme` block of `src/index.css` have drifted:

```css
/* src/index.css — current */
--ease-out: cubic-bezier(0.22, 1, 0.36, 1);
--animate-rise: rise 400ms var(--ease-out) both;
--animate-menu: menu 180ms var(--ease-out) both;
--animate-drawer: drawer 300ms var(--ease-out) both;
```

- `--ease-out` is a near-copy of the reference strong ease-out.
- UI durations are 150, 180, 200, 250, 300 and 400ms with no stated scale.
- The drawer uses the generic ease-out instead of a drawer curve.

## Target

- `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);` (strong ease-out for UI)
- `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);` (iOS-like drawer curve)
- Durations on a 150 / 200 / 300ms scale for UI:
  - `--animate-menu: menu 200ms var(--ease-out) both;`
  - `--animate-rise: rise 300ms var(--ease-out) both;`
  - `--animate-drawer: drawer 300ms var(--ease-drawer) both;`
- A comment above the tokens documenting the scale. Login-only delight animations
  (`draw` 1400ms, `print` 900ms) are exempt and stay.

```css
/* Motion scale: 150ms feedback, 200ms small UI (menus, fades, pops), 300ms panels and
   entrances. Longer values are reserved for the rarely seen login preview. */
```

## Steps

1. `src/index.css` `@theme`: set `--ease-out` to `cubic-bezier(0.23, 1, 0.32, 1)`, add
   `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);`, and add the comment above them.
2. Change `--animate-menu` to 200ms, `--animate-rise` to 300ms, and `--animate-drawer` to use `var(--ease-drawer)`.

## Boundaries

- Do NOT change `--animate-draw` or `--animate-print`.
- Do NOT add new animations.

## Verification

- **Mechanical**: `npx vite build` succeeds; built CSS contains `cubic-bezier(.23,1,.32,1)` and `cubic-bezier(.32,.72,0,1)`.
- **Feel check**: open the user menu (200ms), open a drawer (slides with the drawer curve:
  quick start, long soft settle), click "Forgot password?" on login (notice rises in 300ms).
- **Done when**: every UI animation token is 150, 200 or 300ms and uses a named curve.
