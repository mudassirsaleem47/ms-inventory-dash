// One-time setup of the file helper on this computer, explained and done from inside the portal.
// The portal cannot install anything by itself, so it gives a command to paste in PowerShell;
// the window then watches for the helper and turns green when it answers.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CircleCheck, Copy, FolderOpen, Loader2, ShieldCheck, X } from 'lucide-react';
import { Button, ICON } from './ui.jsx';
import { pingHelper } from '../lib/fileHelper.js';
import { play } from '../lib/sound.js';

const isWindows = typeof navigator !== 'undefined' && /Win/.test(navigator.platform || navigator.userAgent);

// Downloads install.ps1 from this portal and runs it; the bytes are decoded so it works whatever
// content type the server sends for .ps1 files
const command = (remove = false) => {
  const origin = window.location.origin;
  return `$portal='${origin}';${remove ? ' $remove=$true;' : ''} iex ([Text.Encoding]::UTF8.GetString((iwr "$portal/file-helper/install.ps1" -UseBasicParsing).RawContentStream.ToArray()))`;
};

function CopyBox({ text, label }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    play('success');
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="flex items-start gap-2 rounded-2xl bg-raised p-2 pl-3.5">
      <code className="max-h-24 min-w-0 flex-1 overflow-auto py-1.5 font-mono text-[11px] leading-relaxed break-all text-fg-2">{text}</code>
      <Button size="sm" variant={copied ? 'secondary' : 'primary'} icon={copied ? Check : Copy} onClick={copy} aria-label={label}>
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

export default function FileHelperSetup({ open, onClose }) {
  const [state, setState] = useState('enter');
  const [ready, setReady] = useState(false);
  const [showRemove, setShowRemove] = useState(false);
  const closeRef = useRef(null);

  // While open, look for the helper every 2 seconds
  useEffect(() => {
    if (!open) return undefined;
    setReady(false);
    setShowRemove(false);
    play('open');
    const raf = requestAnimationFrame(() => setState('shown'));
    let alive = true;
    const tick = async () => {
      const s = await pingHelper();
      if (!alive) return;
      if (s.online) { setReady(true); play('success'); } else timer = setTimeout(tick, 2000);
    };
    let timer = setTimeout(tick, 600);
    return () => { alive = false; clearTimeout(timer); cancelAnimationFrame(raf); setState('enter'); };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;
  const shown = state === 'shown';

  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto p-4">
      <div onClick={onClose} className={`absolute inset-0 bg-black/35 backdrop-blur-[2px] transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`} />
      <div role="dialog" aria-modal="true" aria-labelledby="fh-title"
        className={`glass-edge material-thick relative w-full max-w-lg rounded-[26px] p-6 transition-[opacity,transform] duration-200 ease-out ${shown ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}>
        <button ref={closeRef} type="button" onClick={onClose} className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-fg-3 hover:bg-raised hover:text-fg" aria-label="Close">
          <X {...ICON} />
        </button>

        <span className="grid size-11 place-items-center rounded-2xl bg-accent/10 text-accent"><FolderOpen className="size-5" strokeWidth={1.75} /></span>
        <h2 id="fh-title" className="mt-4 text-[17px] font-semibold tracking-[-0.01em]">Open linked files on this computer</h2>
        <p className="mt-1.5 text-sm text-fg-2">
          A website cannot open files on a computer by itself. A small helper does it for the portal: it opens a
          linked file in its own program (Acrobat, CorelDRAW, Illustrator…) and shows the Windows file picker.
        </p>

        <ul className="mt-4 space-y-1.5 text-sm text-fg-2">
          <li className="flex gap-2"><ShieldCheck {...ICON} className="mt-0.5 size-4 shrink-0 text-pos" /><span>It works only on this computer and answers only this portal.</span></li>
          <li className="flex gap-2"><ShieldCheck {...ICON} className="mt-0.5 size-4 shrink-0 text-pos" /><span>It never runs programs or scripts, uploads nothing and changes no files.</span></li>
          <li className="flex gap-2"><ShieldCheck {...ICON} className="mt-0.5 size-4 shrink-0 text-pos" /><span>Set it up <b className="font-medium text-fg">once</b> per computer. After that it starts by itself with Windows.</span></li>
        </ul>

        {ready ? (
          <div className="mt-6 flex animate-rise items-center gap-3 rounded-2xl bg-pos/10 px-4 py-3 text-sm text-pos">
            <CircleCheck className="size-5 shrink-0" strokeWidth={1.75} />
            <span className="flex-1">Ready. Linked files now open on this computer.</span>
            <Button size="sm" variant="primary" onClick={onClose}>Done</Button>
          </div>
        ) : !isWindows ? (
          <p className="mt-6 rounded-2xl bg-warn/10 px-4 py-3 text-sm text-warn">The helper is for Windows computers. On this computer you can still copy a file’s path.</p>
        ) : (
          <>
            <ol className="mt-6 space-y-4 text-sm">
              <li>
                <p className="mb-2"><span className="mr-2 font-mono text-xs text-fg-3">1</span>Copy this setup command</p>
                <CopyBox text={command()} label="Copy setup command" />
              </li>
              <li><span className="mr-2 font-mono text-xs text-fg-3">2</span>Open the Start menu, type <b className="font-medium">PowerShell</b> and press Enter</li>
              <li><span className="mr-2 font-mono text-xs text-fg-3">3</span>Right-click in the blue window to paste, then press Enter. No admin password is needed.</li>
            </ol>
            <p className="mt-5 flex items-center gap-2 text-sm text-fg-3">
              <Loader2 className="size-4 animate-spin" strokeWidth={1.75} /> Waiting for the helper on this computer…
            </p>
          </>
        )}

        {isWindows && (
          <div className="mt-5 border-t border-line pt-4 text-xs text-fg-3">
            {showRemove ? (
              <>
                <p className="mb-2">To take the helper off this computer, run this in PowerShell:</p>
                <CopyBox text={command(true)} label="Copy remove command" />
              </>
            ) : (
              <button type="button" onClick={() => setShowRemove(true)} className="hover:text-fg-2 hover:underline">Remove the helper from this computer</button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
