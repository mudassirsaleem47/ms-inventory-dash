# 001 — Open the command palette instantly, with no animation

- **Status**: REVERTED on request (2026-12-01), see README
- **Commit**: not a git repo (written 2026-12-01)
- **Severity**: HIGH
- **Category**: Purpose & frequency
- **Estimated scope**: 2 files, ~6 lines

## Problem

The command palette opens with `Ctrl+K` / `⌘K` / `/`, a keyboard action people repeat
100+ times a day. Every open plays a 220ms scale-and-drop keyframe on the panel and a
200ms fade on the backdrop. Keyboard-initiated, high-frequency UI must never animate:
the animation makes the palette feel late and disconnected from the key press.

```jsx
/* src/components/CommandPalette.jsx:77 — current */
<div className="absolute inset-0 animate-fade bg-black/40" onClick={onClose} />
/* src/components/CommandPalette.jsx:80 — current */
<div className="animate-palette overflow-hidden rounded-3xl bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.22)] ring-1 ring-line">
```

```css
/* src/index.css:106 and :110-113 — current */
--animate-palette: palette 220ms var(--ease-out) both;
@keyframes palette {
  from { opacity: 0; transform: translateY(-8px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
```

## Target

The palette and its backdrop appear in the first frame after the key press. No
animation on open or close.

```jsx
<div className="absolute inset-0 bg-black/40" onClick={onClose} />
<div className="overflow-hidden rounded-3xl bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.22)] ring-1 ring-line">
```

## Repo conventions to follow

- Animations are Tailwind v4 `animate-*` utilities backed by `--animate-*` tokens and
  `@keyframes` inside the `@theme` block of `src/index.css`.
- Remove a token and its keyframe together when nothing else uses them.

## Steps

1. `src/components/CommandPalette.jsx:77`: delete the `animate-fade` class from the backdrop div.
2. `src/components/CommandPalette.jsx:80`: delete the `animate-palette` class from the panel div.
3. `src/index.css`: delete the `--animate-palette` token line and the `@keyframes palette { … }` block.
4. Search `src/` for `animate-palette`; there must be zero matches.

## Boundaries

- Do NOT remove the open/close sounds (`play('open')` / `play('close')`); they are not animation.
- Do NOT touch `animate-fade` anywhere else (drawer backdrop, tooltip, Settings "Saved").
- Do NOT change the palette's layout, keyboard handling or content.

## Verification

- **Mechanical**: `npx vite build` succeeds; `grep -r "animate-palette" src` returns nothing.
- **Feel check**: press `Ctrl+K` repeatedly. The panel is fully visible on the first
  frame every time; nothing slides, scales or fades in. In DevTools → Animations panel,
  opening the palette records no animation.
- **Done when**: no animation is recorded when opening or closing the palette.
