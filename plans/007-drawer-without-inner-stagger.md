# 007 — Remove the staggered entrance inside the drawer

- **Status**: REVERTED on request (2026-12-01), see README
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: MEDIUM
- **Category**: Cohesion, Duration
- **Estimated scope**: 1 file, 1 line

## Problem

The order/customer drawer slides in over 300ms (`animate-drawer`), and its body also
has the `stagger` class, so each block of content then rises in again (200ms + up to
80ms delay). Two layered entrances make the content settle late and feel busy; the
panel's own slide already explains where the content came from.

```jsx
/* src/components/ui.jsx:301 — current */
<div className="stagger flex-1 overflow-y-auto px-6 pb-6">
```

## Target

```jsx
<div className="flex-1 overflow-y-auto px-6 pb-6">
```

## Repo conventions to follow

- `stagger` is a plain CSS class in `src/index.css`; removing the class is the whole change.

## Steps

1. `src/components/ui.jsx:301`: remove `stagger ` from the drawer body's className.

## Boundaries

- Do NOT change `animate-drawer` or `animate-fade` on the drawer panel and backdrop.
- Do NOT remove the `.stagger` CSS (pages and login forms use it).

## Verification

- **Mechanical**: `npx vite build` succeeds; `grep -n "stagger" src/components/ui.jsx` returns nothing.
- **Feel check**: click an order. The panel slides in once and all its content arrives with it, nothing rises separately afterwards.
- **Done when**: the drawer runs a single entrance animation.
