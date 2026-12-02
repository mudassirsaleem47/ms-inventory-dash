# 004 — Stop animating data on every visit; keep chart and bar motion short

- **Status**: REVERTED on request (2026-12-01), see README
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: HIGH
- **Category**: Purpose & frequency
- **Estimated scope**: 6 files, ~20 lines

## Problem

Every time a page opens, its figures are hidden behind motion:

- Stat figures count up from 0 for 700ms through a `requestAnimationFrame` loop that
  calls `setState` every frame (`src/components/ui.jsx:13-38`, used at `ui.jsx:91`).
  The real number isn't readable for 0.7s on each visit.
- Bars grow over 700ms with delays up to ~360ms (`--animate-grow` in `src/index.css:118`;
  `ui.jsx:337` BarList `animationDelay: ${150 + i * 70}ms`; `pages/Analytics.jsx:83`
  funnel `animationDelay: ${150 + i * 90}ms`; `[animation-delay:200ms]` on
  `pages/Analytics.jsx:119` and `pages/Products.jsx:44`).
- Recharts draws lines and bars over 500–600ms: `animationDuration={500}` at
  `pages/Overview.jsx:33,35,138` and `pages/Analytics.jsx:68,70`,
  `animationDuration={600}` at `components/InsightCard.jsx:131`.

```jsx
/* src/components/ui.jsx:14-38 — current (excerpt) */
const [shown, setShown] = useState(text);
const prev = useRef(0);
useEffect(() => {
  const m = text.match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/);
  if (!m || reducedMotion()) { setShown(text); return undefined; }
  …
  const from = prev.current;
  …
  const dur = 700;
```

## Target

- **Count-up only when a value changes** while the component stays mounted, never on
  first show; duration 300ms.
- **Bars**: 300ms grow, delays `i * 30ms`, no fixed 200ms delays.
- **Recharts**: `animationDuration={300}` and `animationEasing="ease-out"` on every
  `Area`, `Line` and `Bar`.

```jsx
/* AnimatedValue target */
const prev = useRef(null);            // null = first render, show the value as is
useEffect(() => {
  const m = text.match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/);
  const target = m ? parseFloat(m[2].replace(/,/g, '')) : null;
  if (!m || prev.current === null || reducedMotion()) {
    setShown(text);
    prev.current = target;
    return undefined;
  }
  … // existing tween, with const dur = 300;
```

```css
--animate-grow: grow 300ms var(--ease-out) both;
```

## Repo conventions to follow

- Animation tokens live in the `@theme` block of `src/index.css`.
- Recharts series props are written inline on `<Area>`, `<Line>`, `<Bar>`, e.g.
  `animationDuration={500}` at `pages/Overview.jsx:33`.

## Steps

1. `src/components/ui.jsx` `AnimatedValue`: change `useRef(0)` to `useRef(null)`; at the
   top of the effect compute `target` as in Target and return early (setting `shown`
   and `prev.current`) when there is no match, it is the first run, or reduced motion is
   on; move the `const [, pre, raw, post] = m;` line below that guard and reuse `target`;
   change `const dur = 700;` to `const dur = 300;`.
2. `src/index.css`: change `--animate-grow` to `grow 300ms var(--ease-out) both`.
3. `src/components/ui.jsx` BarList: `animationDelay: \`${150 + i * 70}ms\`` → `\`${i * 30}ms\``.
4. `src/pages/Analytics.jsx` funnel bar: `\`${150 + i * 90}ms\`` → `\`${i * 30}ms\``.
5. Remove `[animation-delay:200ms]` from `pages/Analytics.jsx` (devices bar) and `pages/Products.jsx` (revenue mix bar).
6. Replace `animationDuration={500}` / `{600}` with `animationDuration={300} animationEasing="ease-out"` in
   `pages/Overview.jsx`, `pages/Analytics.jsx` and `components/InsightCard.jsx`.

## Boundaries

- Do NOT touch the login page animations (`animate-draw`, `animate-print`, `animate-pop`
  in `components/AuthLayout.jsx`); that page is seen rarely, so its delight is allowed.
- Do NOT change chart data, colors or layout.

## Verification

- **Mechanical**: `npx vite build` succeeds; `grep -rn "animationDuration={[56]00}" src` returns nothing.
- **Feel check**: open Overview. Stat figures show their final values immediately (no
  counting). Bars and chart lines finish drawing within ~0.3s. On Overview, switch the
  revenue range: the chart redraws in 300ms.
- **Done when**: no number counts up on page load and no data motion exceeds 300ms plus
  a short per-row offset.

## Applied notes

- Also removed `animate-fade [animation-delay:500ms]` from the stat change line in
  `StatStrip` (`src/components/ui.jsx`). That delay only existed to wait for the
  count-up, which no longer runs on first show.
