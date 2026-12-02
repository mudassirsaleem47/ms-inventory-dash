# 002 — Stop table rows re-animating on every keystroke, filter and sort

- **Status**: DONE (applied 2026-12-01)
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: HIGH
- **Category**: Purpose & frequency
- **Estimated scope**: 6 files, ~25 lines

## Problem

`Table` remounts its `<tbody>` whenever `animKey` changes, which replays a staggered
row entrance (320ms rise, up to 200ms of delay). Pages build `animKey` from the search
text, filter and sort, so **every character typed in a search box** replays the whole
table animation. Filtering and searching happen tens of times a day; the rows should
just update.

```jsx
/* src/components/ui.jsx:219 — current */
<tbody key={animKey} className="rows-in">{children}</tbody>
/* src/pages/Orders.jsx:116 — current (Customers.jsx:117, Invoices.jsx:63 similar) */
<Table animKey={`${status}|${q}|${sort.key}${sort.dir}|${page}`} head={<>
/* src/pages/Transactions.jsx:54 — current */
<Table animKey={`${type}|${q}|${page}`} head={…}>
/* src/pages/Products.jsx:63 — current */
<Table animKey={`${status}|${sort.key}${sort.dir}`} head={<>
```

```css
/* src/index.css:180-191 — current */
.rows-in > tr { animation: rise-sm 320ms var(--ease-out) both; }
.rows-in > tr:nth-child(2) { animation-delay: 25ms; }
/* … through nth-child(n + 9) { animation-delay: 200ms; } */
```

## Target

- Rows only animate when the **page** changes (Previous / Next), as a short 150ms
  opacity fade with no movement and no stagger, so the swap of ten rows doesn't flash.
- Typing, filtering and sorting update rows instantly.

```jsx
/* Orders, Customers, Invoices, Transactions */
<Table animKey={page} head={…}>
/* Products (no pages) */
<Table head={…}>
```

```css
/* Table rows fade when a new page of results arrives */
.rows-in > tr {
  animation: fade 150ms var(--ease-out) both;
}
```

## Repo conventions to follow

- `@keyframes fade` already exists in `src/index.css` (`from { opacity: 0 } to { opacity: 1 }`); reuse it.
- `--ease-out` is `cubic-bezier(0.22, 1, 0.36, 1)` in `src/index.css`.

## Steps

1. `src/index.css`: replace the whole `.rows-in` block (the rule and the eight
   `nth-child` delay rules) with the single rule in Target, and update its comment to
   "Table rows fade when a new page of results arrives".
2. `src/pages/Orders.jsx`, `Customers.jsx`, `Invoices.jsx`, `Transactions.jsx`: change
   the `animKey={…}` prop on `<Table>` to `animKey={page}`.
3. `src/pages/Products.jsx`: remove the `animKey={…}` prop from `<Table>`.
4. Leave `src/components/ui.jsx:219` as is (it already keys `<tbody>` by `animKey`).

## Boundaries

- Do NOT remove the `Table` `animKey` prop support.
- Do NOT change filtering, sorting or pagination logic.

## Verification

- **Mechanical**: `npx vite build` succeeds; `grep -n "animKey" src/pages` shows `animKey={page}` on four pages and none on Products.
- **Feel check**: on Orders, type "sara" in the search box. Rows narrow down with no
  rise, fade or stagger. Switch status tabs and click a sortable header: rows update
  instantly. Click Next: the new rows fade in over ~150ms without moving.
- **Done when**: only Previous / Next triggers a row animation.
