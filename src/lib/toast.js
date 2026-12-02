// Tiny toast store: call toast('Exported 48 orders') from anywhere; <Toaster /> shows it.
// The sound plays in the same moment the toast is created, so sight and sound arrive together.
import { play } from './sound.js';

let nextId = 0;
const listeners = new Set();

export function toast(message, { tone = 'success' } = {}) {
  const item = { id: ++nextId, message, tone };
  listeners.forEach((fn) => fn(item));
  play(tone === 'error' ? 'error' : 'success');
  return item.id;
}

export function onToast(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
