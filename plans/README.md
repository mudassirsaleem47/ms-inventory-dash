# Animation plans

From an animation audit of the Pulse dashboard (2026-12-01). The project is not a git
repo, so plans are stamped with the date instead of a commit.

| # | Plan | Severity | Status |
| --- | --- | --- | --- |
| 001 | [Open the command palette instantly](001-instant-command-palette.md) | HIGH | REVERTED |
| 002 | [Stop table rows re-animating on keystroke, filter and sort](002-stop-row-replay-on-search.md) | HIGH | DONE |
| 003 | [Make the per-page entrance fast and short](003-faster-page-entrance.md) | HIGH | REVERTED |
| 004 | [Stop animating data on every visit](004-calm-data-entrances.md) | HIGH | REVERTED |
| 005 | [Reduced motion: drop movement and delays, keep fades](005-gentle-reduced-motion.md) | MEDIUM | DONE |
| 006 | [Sidebar pill and tab thumb: ease-in-out, shorter, hover-gated](006-glide-easing-and-hover-gate.md) | MEDIUM | DONE |
| 007 | [Remove the stagger inside the drawer](007-drawer-without-inner-stagger.md) | MEDIUM | REVERTED |
| 008 | [Gentler theme-icon pop and standard press scale](008-gentler-pop-and-press.md) | LOW | DONE |
| 009 | [Lighter theme-switch color fade](009-lighter-theme-switch.md) | LOW | DONE |
| 010 | [Consolidate motion tokens](010-motion-tokens.md) | LOW | DONE |

## Execution order

001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → 009 → 010.

## Dependencies

- 005 lists the `.rows-in` and `.stagger` selectors and the `fade` keyframe; run it after
  002 and 003 so it matches their final shape. It still works if run earlier.
- 001–004 are independent of each other; all touch `src/index.css` in different blocks.

- 006 and 010 both edit the `@theme` motion tokens in `src/index.css`; 010 assumes the `--ease-in-out` token from 006 already exists.

## Reverted on request (2026-12-01)

The owner wants clearly visible motion, so these were rolled back after being applied:

- **001** Command palette animates again, but shorter than before: 180ms, `translateY(-6px) scale(0.97)` + fade.
- **003** Page sections rise again: 400ms, 60ms apart, up to 300ms delay.
- **004** Figures count up from 0 (800ms), bars grow over 700ms, charts draw over 800ms.
- **007** Drawer content staggers in again.

Kept from those plans: rows no longer replay on every keystroke (002, they still cascade
when status, sort or page changes), reduced-motion handling (005), and 006, 008–010.
