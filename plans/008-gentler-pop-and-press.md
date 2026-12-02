# 008 — Gentler theme-icon pop and standard press scale

- **Status**: DONE (applied 2026-12-01)
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: LOW
- **Category**: Physicality & origin
- **Estimated scope**: 2 files, ~4 lines

## Problem

The theme toggle icon (`src/components/AppLayout.jsx:162`, `animate-pop`) enters from
`scale(0.6)` rotated −60°, which reads as appearing from almost nothing, over 300ms.
The insight pager buttons press to `scale(0.94)`, outside the 0.95–0.98 range.

```css
/* src/index.css — current */
--animate-pop: pop 300ms var(--ease-out) both;
@keyframes pop {
  from { opacity: 0; transform: rotate(-60deg) scale(0.6); }
  to { opacity: 1; transform: none; }
}
```

```jsx
/* src/components/InsightCard.jsx:96 and :99 — current (excerpt) */
… hover:bg-raised hover:text-fg active:scale-[0.94]
```

## Target

```css
--animate-pop: pop 200ms var(--ease-out) both;
@keyframes pop {
  from { opacity: 0; transform: rotate(-30deg) scale(0.9); }
  to { opacity: 1; transform: none; }
}
```

```jsx
… hover:bg-raised hover:text-fg active:scale-[0.97]
```

## Repo conventions to follow

- Press feedback elsewhere uses `active:scale-[0.96]`–`[0.97]` (e.g. `Button` in `src/components/ui.jsx`).

## Steps

1. `src/index.css`: change the `--animate-pop` token and `@keyframes pop` to the Target.
2. `src/components/InsightCard.jsx:96,99`: `active:scale-[0.94]` → `active:scale-[0.97]` (both buttons).

## Boundaries

- The login chart's end dot also uses `animate-pop` (`src/components/AuthLayout.jsx:35`); the gentler pop is intended there too. Do not change its delay.

## Verification

- **Mechanical**: `npx vite build` succeeds; `grep -rn "scale-\[0.94\]" src` returns nothing.
- **Feel check**: toggle the theme: the sun/moon turns in slightly and settles in ~200ms
  instead of spinning up from a dot. Press the insight arrows: a subtle press.
- **Done when**: no entrance starts below `scale(0.9)` and no press goes below `0.96`.
