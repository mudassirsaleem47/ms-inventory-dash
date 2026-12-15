// Ask before something that cannot be undone: `if (!(await confirm({ ... }))) return;`
// <ConfirmDialog /> (mounted once in AppLayout) shows it and resolves true or false.
let nextId = 0;
const listeners = new Set();

export function confirm({ title, message, details = [], confirmLabel = 'Delete', cancelLabel = 'Cancel', tone = 'danger' }) {
  return new Promise((resolve) => {
    const item = { id: ++nextId, title, message, details: details.filter(Boolean), confirmLabel, cancelLabel, tone, resolve };
    if (!listeners.size) { resolve(window.confirm([title, message, ...item.details].filter(Boolean).join('\n\n'))); return; }
    listeners.forEach((fn) => fn(item));
  });
}

export function onConfirm(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
