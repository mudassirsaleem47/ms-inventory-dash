// Design and print files linked to an order by their path on the shop's computers.
// Clicking a file opens it in its own program through the local file helper; without the
// helper, paths can still be added and copied. The files themselves never leave the computer.
import { useEffect, useState } from 'react';
import { Check, Copy, FolderOpen, FolderSearch, Link2, X } from 'lucide-react';
import { Button, ICON } from './ui.jsx';
import FileHelperSetup from './FileHelperSetup.jsx';
import { checkFiles, fileNameOf, helperStatus, isFullPath, onHelperStatus, openFile, parsePaths, pickFiles, pingHelper } from '../lib/fileHelper.js';
import { toast } from '../lib/toast.js';

// Colors people already know these file types by
const KIND = {
  pdf: 'bg-[#e5252a]/12 text-[#d0161b] dark:text-[#ff6b6f]',
  cdr: 'bg-[#33a853]/14 text-[#1f8a3e] dark:text-[#5fd17f]',
  ai: 'bg-[#ff9a00]/16 text-[#b86a00] dark:text-[#ffb547]',
  eps: 'bg-[#ff9a00]/16 text-[#b86a00] dark:text-[#ffb547]',
  psd: 'bg-[#31a8ff]/14 text-[#0b7ad1] dark:text-[#6cc0ff]',
  indd: 'bg-[#ff3366]/12 text-[#d81b4f] dark:text-[#ff7396]',
};
const extOf = (p) => (fileNameOf(p).match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();

function useHelper() {
  const [s, setS] = useState(helperStatus());
  useEffect(() => {
    const off = onHelperStatus(setS);
    if (!helperStatus()) pingHelper();
    return off;
  }, []);
  return s;
}

function FileRow({ file, online, missing, onRemove, onNeedHelper }) {
  const [copied, setCopied] = useState(false);
  const ext = extOf(file.path);
  const open = async (reveal = false) => {
    if (!online) { onNeedHelper(); return; }
    try { await openFile(file.path, reveal); } catch (err) { if (err.offline) onNeedHelper(); else toast(err.message, { tone: 'error' }); }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(file.path);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <li className="group flex animate-rise items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors duration-150 hover:bg-raised">
      <button type="button" onClick={() => open()} title={online ? `Open ${file.name || fileNameOf(file.path)}` : file.path}
        className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className={`grid h-9 w-11 shrink-0 place-items-center rounded-[10px] font-mono text-[10px] font-semibold uppercase ${KIND[ext] || 'bg-raised text-fg-2'}`}>
          {ext || 'file'}
        </span>
        <span className="min-w-0">
          <span className={`block truncate text-sm font-medium ${missing ? 'text-fg-3 line-through' : ''}`}>{file.name || fileNameOf(file.path)}</span>
          <span className="block truncate font-mono text-[11px] text-fg-3">{missing ? 'Not found on this computer · ' : ''}{file.path}</span>
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        {(
          <button type="button" onClick={() => open(true)} className="grid size-8 place-items-center rounded-full text-fg-3 hover:bg-surface hover:text-fg" aria-label="Show in folder" title="Show in folder">
            <FolderOpen {...ICON} />
          </button>
        )}
        <button type="button" onClick={copy} className="grid size-8 place-items-center rounded-full text-fg-3 hover:bg-surface hover:text-fg" aria-label="Copy path" title="Copy path">
          {copied ? <Check {...ICON} className="size-4 text-pos" /> : <Copy {...ICON} />}
        </button>
        {onRemove && (
          <button type="button" onClick={() => onRemove(file)} className="grid size-8 place-items-center rounded-full text-fg-3 hover:bg-surface hover:text-neg" aria-label={`Unlink ${file.name}`} title="Unlink (the file stays on the computer)">
            <X {...ICON} />
          </button>
        )}
      </div>
    </li>
  );
}

export default function LinkedFiles({ files, onAdd, onRemove, emptyText = 'No files linked yet' }) {
  const helper = useHelper();
  const online = !!helper?.online;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState({});
  const [setup, setSetup] = useState(false);

  const paths = files.map((f) => f.path).join('\n');
  useEffect(() => {
    if (!online || !paths) { setMissing({}); return; }
    checkFiles(paths.split('\n')).then((found) => setMissing(Object.fromEntries(Object.entries(found).map(([p, ok]) => [p, ok === false])))).catch(() => {});
  }, [online, paths]);

  const add = async (list) => {
    const have = new Set(files.map((f) => f.path.toLowerCase()));
    const fresh = [...new Set(list)].filter((p) => !have.has(p.toLowerCase()));
    const bad = fresh.filter((p) => !isFullPath(p));
    if (bad.length) { toast(`Use the full path, like D:\\Designs\\card.cdr (${bad[0]})`, { tone: 'error' }); return false; }
    if (!fresh.length) return true;
    setBusy(true);
    try { await onAdd(fresh); return true; } catch (err) { toast(err.message, { tone: 'error' }); return false; } finally { setBusy(false); }
  };

  const browse = async () => {
    try {
      const picked = await pickFiles();
      if (picked.length) await add(picked);
    } catch (err) { if (err.offline) setSetup(true); else toast(err.message, { tone: 'error' }); }
  };
  const addTyped = async () => {
    const list = parsePaths(text);
    if (list.length && (await add(list))) setText('');
  };

  return (
    <div>
      {files.length === 0 ? <p className="py-2 text-sm text-fg-3">{emptyText}</p> : (
        <ul className="-mx-2 space-y-0.5">
          {files.map((f) => <FileRow key={f._id || f.path} file={f} online={online} missing={missing[f.path]} onRemove={onRemove} onNeedHelper={() => setSetup(true)} />)}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-raised pr-1 pl-3.5 focus-within:ring-2 focus-within:ring-ring">
          <Link2 {...ICON} className="size-4 shrink-0 text-fg-3" />
          <input value={text} onChange={(e) => setText(e.target.value)} aria-label="File path"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTyped(); } }}
            onPaste={(e) => {
              const t = e.clipboardData.getData('text');
              if (t.includes('\n')) { e.preventDefault(); add(parsePaths(t)).then((ok) => ok && setText('')); }
            }}
            placeholder="Paste a file path, e.g. D:\Designs\card.cdr"
            className="h-9 min-w-0 flex-1 bg-transparent font-mono text-xs outline-none placeholder:font-sans placeholder:text-sm placeholder:text-fg-3" />
          {text.trim() && <Button size="sm" variant="soft" onClick={addTyped} disabled={busy}>Link</Button>}
        </div>
        <Button icon={FolderSearch} onClick={online ? browse : () => setSetup(true)} disabled={busy}>Browse files</Button>
      </div>
      <p className="mt-2 text-xs text-fg-3">
        {online
          ? 'Click a file to open it in its own program. Only the path is saved; the file stays on the computer.'
          : helper
            ? <>Opening and browsing files is not set up on this computer yet. <button type="button" onClick={() => setSetup(true)} className="font-medium text-accent hover:underline">Set it up (one time)</button>. You can still paste a path: Shift + right-click a file in Windows, “Copy as path”.</>
            : 'Looking for the file helper…'}
      </p>
      <FileHelperSetup open={setup} onClose={() => setSetup(false)} />
    </div>
  );
}
