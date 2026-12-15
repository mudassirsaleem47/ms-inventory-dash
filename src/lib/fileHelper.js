// Talks to the MS Printers file helper running on this computer (public/file-helper/ms-printers-file-helper.ps1).
// A web page cannot open local files itself; the helper opens them in their own programs
// (Acrobat, CorelDRAW, Illustrator…) and shows the Windows file picker.
const BASE = 'http://localhost:47321'; // the helper accepts only this host name

let status = null; // null = not asked yet, then { online, platform }
const listeners = new Set();

async function call(path, body, timeout = 4000) {
  const ctrl = new AbortController();
  const t = timeout ? setTimeout(() => ctrl.abort(), timeout) : 0;
  let res;
  try {
    res = await fetch(BASE + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    // Not answering: it was closed, or never set up on this computer
    clearTimeout(t);
    setStatus({ online: false });
    throw Object.assign(new Error('The file helper is not running on this computer'), { offline: true });
  }
  try {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'The file helper could not do that');
    return data;
  } finally {
    clearTimeout(t);
  }
}

const setStatus = (s) => { status = s; listeners.forEach((fn) => fn(s)); };

export async function pingHelper() {
  try {
    const r = await call('/ping', undefined, 1500);
    setStatus({ online: true, platform: r.platform });
  } catch {
    setStatus({ online: false });
  }
  return status;
}

export const helperStatus = () => status;
export function onHelperStatus(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// The picker waits for the person, so no time limit
export const pickFiles = () => call('/pick', {}, 0).then((r) => r.paths || []);
export const openFile = (path, reveal = false) => call('/open', { path, reveal }, 12000);
// { path: true | false | null }; null means the location did not answer in time
export const checkFiles = (paths) => call('/check', { paths }, 8000).then((r) => r.found || {});

// "Copy as path" in Windows wraps the path in quotes; several paths may be pasted at once
export const parsePaths = (text) => text.split(/\r?\n/)
  .map((s) => s.trim().replace(/^"(.*)"$/, '$1').trim())
  .filter(Boolean);

export const isFullPath = (p) => /^([a-zA-Z]:[\\/]|\\\\[^\\]+\\|\/)/.test(p);
export const fileNameOf = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;
