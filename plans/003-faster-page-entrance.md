# 003 — Make the per-page entrance fast and short

- **Status**: REVERTED on request (2026-12-01), see README
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: HIGH
- **Category**: Purpose & frequency, Easing & duration
- **Estimated scope**: 1 file, ~8 lines

## Problem

`<main key={pathname} className="stagger …">` (`src/components/AppLayout.jsx:174`)
remounts on every route change, and each direct child rises over 450ms with delays of
50–250ms. The last section settles ~700ms after a click, and until then it is partly
transparent. Page navigation happens tens of times a day, so this is far over the
300ms UI budget and gets in the way of reading.

```css
/* src/index.css:170-178 — current */
/* Page sections rise in one after another, 50ms apart, at most six steps */
.stagger > * {
  animation: rise 450ms var(--ease-out) both;
}
.stagger > *:nth-child(2) { animation-delay: 50ms; }
.stagger > *:nth-child(3) { animation-delay: 100ms; }
.stagger > *:nth-child(4) { animation-delay: 150ms; }
.stagger > *:nth-child(5) { animation-delay: 200ms; }
.stagger > *:nth-child(n + 6) { animation-delay: 250ms; }
```

## Target

Three steps at most, 200ms each, a 4px rise, everything settled by 280ms.

```css
/* Page sections settle in quickly: 200ms, three steps 40ms apart */
.stagger > * {
  animation: rise-sm 200ms var(--ease-out) both;
}
.stagger > *:nth-child(2) { animation-delay: 40ms; }
.stagger > *:nth-child(n + 3) { animation-delay: 80ms; }
```

## Repo conventions to follow

- `@keyframes rise-sm` already exists in `src/index.css`
  (`from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none }`).
- `--ease-out` is `cubic-bezier(0.22, 1, 0.36, 1)`.

## Steps

1. `src/index.css`: replace the `.stagger` block (comment, rule and five delay rules)
   with the Target block.

## Boundaries

- Do NOT remove `key={pathname}` or the `stagger` class from `AppLayout.jsx`.
- Do NOT change `@keyframes rise` (the login page's `animate-rise` still uses it).
- `.stagger` is also used on the drawer body and the Login/Signup forms; the faster
  values are intended there too.

## Verification

- **Mechanical**: `npx vite build` succeeds.
- **Feel check**: click between Overview, Orders and Customers in the sidebar. Content
  is readable almost at once; the cascade is barely noticeable. With DevTools
  Animations playback at 10%, the third and later sections start together at 80ms and
  every animation ends by 280ms.
- **Done when**: no page entrance animation lasts longer than 280ms including delays.
