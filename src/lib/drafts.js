// Drafts: a form left half-filled is kept on this computer (per signed-in user) and shown as a
// bubble at the bottom right. Clicking the bubble opens the form again where it was left.
//
// A form calls useDraft({ id, kind, title, subtitle, path, value, empty }) and gets back the
// saved value to start from (or null). It saves while the form differs from `empty`, and the
// form calls discardDraft(id) once it is saved for real.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

let owner = 'anon';
let active = new Set(); // drafts whose form is open right now: no bubble for those
const listeners = new Set();
const key = () => `drafts:${owner}`;

function read() {
  try { return JSON.parse(localStorage.getItem(key())) || {}; } catch { return {}; }
}
function write(all) {
  try { localStorage.setItem(key(), JSON.stringify(all)); } catch { /* storage full or blocked */ }
  emit();
}
function emit() { listeners.forEach((fn) => fn()); }

export function setDraftOwner(id) {
  const next = id ? String(id) : 'anon';
  if (next === owner) return;
  owner = next;
  queueMicrotask(emit); // may be called while rendering
}

export const listDrafts = () => Object.values(read()).sort((a, b) => b.updatedAt - a.updatedAt);
export const getDraft = (id) => read()[id] || null;

export function saveDraft(d) {
  const all = read();
  all[d.id] = { ...all[d.id], ...d, updatedAt: Date.now() };
  write(all);
}

export function discardDraft(id) {
  const all = read();
  if (!(id in all)) return;
  delete all[id];
  write(all);
}

export function onDrafts(fn) {
  listeners.add(fn);
  const onStorage = (e) => { if (e.key === key()) fn(); }; // other tabs
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage); };
}

export function useDrafts() {
  const [, tick] = useState(0);
  useEffect(() => onDrafts(() => tick((n) => n + 1)), []);
  return listDrafts().filter((d) => !active.has(d.id));
}

export const newDraftId = (kind) => `${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// Where the clicked bubble was, so the form can grow out of it
let origin = null;
export function openFromBubble(rect) { origin = { ...rect, at: Date.now() }; }

/**
 * Keep a form as a draft while it has changes.
 * @returns the draft's saved value when it was opened from a bubble, else null
 */
export function useDraft({ id, kind, title, subtitle, path, value, empty, enabled = true }) {
  const [restored] = useState(() => (id ? getDraft(id)?.value ?? null : null));
  const emptyJson = JSON.stringify(empty);
  const meta = useRef({});
  meta.current = { kind, title, subtitle, path };

  // While the form is open, its own bubble is hidden
  useLayoutEffect(() => {
    if (!id) return undefined;
    active.add(id);
    queueMicrotask(emit);
    return () => { active.delete(id); queueMicrotask(emit); };
  }, [id]);

  // Save on every change (a drawer may close right after a keystroke); an untouched form leaves no draft
  const json = JSON.stringify(value);
  useEffect(() => {
    if (!id || !enabled) return;
    if (json === emptyJson) discardDraft(id);
    else saveDraft({ id, ...meta.current, value: JSON.parse(json) });
  }, [id, json, emptyJson, enabled]);

  return restored;
}

/** Grow an element out of the bubble it was opened from, as soon as it is on screen. */
export function useGrowFromBubble(ref) {
  const done = useRef(false);
  // No deps: the form may first show "Loading…" and appear a render later
  useLayoutEffect(() => {
    if (done.current || !origin || !ref.current) return;
    done.current = true;
    const from = origin;
    origin = null;
    const el = ref.current;
    if (Date.now() - from.at > 4000 || typeof el.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      return;
    }
    // Scale around the middle of the part that is on screen, starting at the bubble
    const box = el.getBoundingClientRect();
    const ox = box.width / 2;
    const oy = (Math.max(box.top, 0) + Math.min(box.bottom, window.innerHeight)) / 2 - box.top;
    const dx = from.x + from.width / 2 - (box.left + ox);
    const dy = from.y + from.height / 2 - (box.top + oy);
    const s = Math.max(from.width / box.width, 0.04);
    const transformOrigin = `${ox}px ${oy}px`;
    el.animate([
      { transformOrigin, transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0, borderRadius: '999px', filter: 'blur(6px)' },
      { transformOrigin, opacity: 1, offset: 0.35, filter: 'blur(0px)' },
      { transformOrigin, transform: 'none', opacity: 1, borderRadius: '0px' },
    ], { duration: 560, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  });
}
