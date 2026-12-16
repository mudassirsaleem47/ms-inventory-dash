// Rates the calculators use, saved in the database so every computer sees the same numbers:
// flex rates per sq ft, and wedding card books (one per company) with their monthly rate lists.
import { confirm } from '../lib/confirm.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, Card, CardHead, EmptyRow, ICON, PageHeader, Segmented, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Input, Loading, Select, Textarea } from '../components/forms.jsx';
import { api, useApi } from '../lib/api.js';
import { money, monthName, num } from '../lib/format.js';
import { parseRateList } from '../lib/rateList.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';

const thisMonth = () => new Date().toISOString().slice(0, 7);

async function run(fn, onError) {
  try { return await fn(); } catch (err) { toast(err.message, { tone: 'error' }); play('error'); onError?.(err); return null; }
}

// Rates typed in the flex calculator before this page existed
function oldFlexRates() {
  try { return JSON.parse(localStorage.getItem('calc:flex-rates') || 'null'); } catch { return null; }
}

// ---------- flex ----------
function FlexRates({ flex, onSaved }) {
  const [f, setF] = useState({ costRate: '', sellRate: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!flex) return;
    const old = oldFlexRates();
    setF(!flex.costRate && !flex.sellRate && old ? { costRate: old.costRate ?? '', sellRate: old.sellRate ?? '' } : flex);
  }, [flex]);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    if (await run(() => api('/rates', { method: 'PUT', body: { flex: { costRate: Number(f.costRate) || 0, sellRate: Number(f.sellRate) || 0 } } }))) {
      toast('Flex rates saved');
      onSaved();
    }
    setSaving(false);
  };
  return (
    <Card>
      <CardHead title="Flex" meta="Per square foot. The flex calculator uses these." />
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Input id="r-fcost" label="Our cost per sq ft" hint="what it costs us" type="number" min="0" step="any" value={f.costRate} onChange={(e) => setF((x) => ({ ...x, costRate: e.target.value }))} />
        <Input id="r-fsell" label="Selling rate per sq ft" hint="what we charge" type="number" min="0" step="any" value={f.sellRate} onChange={(e) => setF((x) => ({ ...x, sellRate: e.target.value }))} />
        <Button type="submit" variant="primary" disabled={saving} className="h-11">{saving ? 'Saving…' : 'Save'}</Button>
      </form>
    </Card>
  );
}

// What printing wedding cards costs us, for the card calculator's profit
function CardPrinting({ cards, onSaved }) {
  const [cost, setCost] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { setCost(cards?.printCostPer100 ?? ''); }, [cards?.printCostPer100]);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    if (await run(() => api('/rates', { method: 'PUT', body: { cards: { printCostPer100: Number(cost) || 0 } } }))) {
      toast('Card printing cost saved');
      onSaved();
    }
    setSaving(false);
  };
  return (
    <Card>
      <CardHead title="Wedding card printing" meta="What printing costs us. The card calculator takes it off to show the profit." />
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <Input id="r-cprint" label="Our printing cost per 100 cards" hint="ink, plates, labour" type="number" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} />
        <Button type="submit" variant="primary" disabled={saving} className="h-11">{saving ? 'Saving…' : 'Save'}</Button>
      </form>
    </Card>
  );
}

// Visiting card qualities, each priced per 1000 cards
let vcSeq = 0;
const vcRow = (v = {}) => ({ key: `vc${++vcSeq}`, _id: v._id, name: v.name || '', costPer1000: v.costPer1000 ?? '', sellPer1000: v.sellPer1000 ?? '' });

function VisitingCards({ list, onSaved }) {
  const [rows, setRows] = useState(() => (list?.length ? list.map(vcRow) : [vcRow()]));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const saved = JSON.stringify((list || []).map((v) => [v.name, v.costPer1000, v.sellPer1000]));
  useEffect(() => { setRows(list?.length ? list.map(vcRow) : [vcRow()]); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const filled = rows.filter((x) => x.name.trim() || x.costPer1000 !== '' || x.sellPer1000 !== '');
  const changed = JSON.stringify(filled.map((v) => [v.name.trim(), Number(v.costPer1000) || 0, Number(v.sellPer1000) || 0])) !== saved;
  const set = (key, k) => (e) => {
    setRows((list2) => list2.map((x) => (x.key === key ? { ...x, [k]: e.target.value } : x)));
    setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const save = async (e) => {
    e.preventDefault();
    const er = {};
    filled.forEach((x) => { if (!x.name.trim()) er[x.key] = 'Enter the quality name'; });
    if (Object.keys(er).length) { setErrors(er); play('error'); return; }
    setSaving(true);
    const body = { visitingCards: filled.map((x) => ({ ...(x._id ? { _id: x._id } : {}), name: x.name.trim(), costPer1000: Number(x.costPer1000) || 0, sellPer1000: Number(x.sellPer1000) || 0 })) };
    if (await run(() => api('/rates', { method: 'PUT', body }))) {
      toast('Visiting card rates saved');
      onSaved();
    }
    setSaving(false);
  };

  const remove = async (x) => {
    if (x._id && !(await confirm({ title: `Remove ${x.name || 'this quality'}?`, message: 'It is removed when you press Save.', confirmLabel: 'Remove', tone: 'danger' }))) return;
    setRows((list2) => (list2.length > 1 ? list2.filter((y) => y.key !== x.key) : [vcRow()]));
  };

  return (
    <Card>
      <CardHead title="Visiting cards" meta="Rate per 1000 cards for each quality (card, print, finish)." />
      <form onSubmit={save} className="mt-5">
        <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_2.25rem] gap-3 px-1 pb-2 text-xs font-medium text-fg-3 sm:grid">
          <span>Quality</span><span>Our cost / 1000</span><span>Selling rate / 1000</span><span className="text-right">Profit</span><span />
        </div>
        <ul className="space-y-3">
          {rows.map((x, i) => {
            const profit = (Number(x.sellPer1000) || 0) - (Number(x.costPer1000) || 0);
            const has = x.sellPer1000 !== '' && x.costPer1000 !== '';
            return (
              <li key={x.key} className="animate-rise grid grid-cols-2 items-start gap-3 rounded-2xl bg-raised/50 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_2.25rem] sm:bg-transparent sm:p-0">
                <Input id={`vc-name-${i}`} className="col-span-2 sm:col-span-1" aria-label="Quality" placeholder="e.g. Matte 350 gsm, both sides"
                  value={x.name} onChange={set(x.key, 'name')} error={errors[x.key]} />
                <Input id={`vc-cost-${i}`} aria-label="Our cost per 1000" placeholder="Our cost" type="number" min="0" step="any" value={x.costPer1000} onChange={set(x.key, 'costPer1000')} />
                <Input id={`vc-sell-${i}`} aria-label="Selling rate per 1000" placeholder="Selling rate" type="number" min="0" step="any" value={x.sellPer1000} onChange={set(x.key, 'sellPer1000')} />
                <p className={`flex h-11 items-center text-sm tabular-nums sm:justify-end ${!has ? 'text-fg-3' : profit >= 0 ? 'text-pos' : 'text-neg'}`}>
                  {has ? `${money(profit)}${Number(x.sellPer1000) ? ` · ${Math.round((profit / Number(x.sellPer1000)) * 100)}%` : ''}` : '—'}
                </p>
                <Button size="icon" variant="ghost" className="mt-1" onClick={() => remove(x)} aria-label={`Remove ${x.name || 'this quality'}`}><Trash2 {...ICON} /></Button>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button icon={Plus} onClick={() => setRows((list2) => [...list2, vcRow()])}>Add quality</Button>
          <span className="flex-1" />
          {changed && <span className="text-xs text-fg-3">Not saved yet</span>}
          <Button type="submit" variant="primary" disabled={saving || !changed}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Card>
  );
}

// ---------- upload (new list or update a list) ----------
function Upload({ kind, book, list, onDone, onCancel }) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [month, setMonth] = useState(thisMonth());
  const [mode, setMode] = useState('merge');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const parsed = useMemo(() => parseRateList(text), [text]);
  const isNew = kind === 'new';

  const readFile = async (file) => {
    if (!file) return;
    if (!/\.(csv|txt|tsv)$/i.test(file.name)) {
      toast('Use a .csv or .txt file. From Excel: File → Save As → CSV, or copy the cells and paste them below.', { tone: 'error' });
      return;
    }
    setFileName(file.name);
    setText(await file.text());
  };

  const save = async () => {
    if (!parsed.rows.length) return;
    if (isNew) {
      if (!month) { toast('Pick the month of the list', { tone: 'error' }); return; }
    } else if (mode === 'replace' && !(await confirm({ title: 'Replace the whole list?', message: `All ${num(list.count)} designs in the ${monthName(list.month)} list will be replaced with these ${num(parsed.rows.length)}.`, confirmLabel: 'Replace list' }))) return;
    setBusy(true);
    const r = await run(() => (isNew
      ? api(`/rates/books/${book._id}/lists`, { method: 'POST', body: { month, rows: parsed.rows } })
      : api(`/rates/lists/${list._id}/rows`, { method: 'PUT', body: { rows: parsed.rows, mode } })));
    setBusy(false);
    if (!r) return;
    if (isNew) {
      toast(`${book.name}: ${monthName(month)} list saved with ${num(r.list.count)} designs${r.isCurrent ? '. The calculator now uses it.' : ''}`);
      onDone(r.list._id);
    } else {
      toast(`List updated: ${num(r.added)} new, ${num(r.changed)} changed, ${num(r.total)} designs`);
      onDone(list._id);
    }
  };

  return (
    <div className="mt-5 rounded-2xl bg-raised/50 p-4">
      <p className="text-sm font-medium">{isNew ? `New rate list for ${book.name}` : `Update the ${monthName(list.month)} list`}</p>
      <p className="mt-1 text-sm text-fg-2">
        Columns: card number, rate per 100 cards, PCS (inners that come with each card) and the rate of one extra inner. A heading row is fine; empty or "......" cells are left blank.
        Choose a CSV file, or copy the rows from Excel and paste them here.
      </p>
      {isNew && (
        <div className="mt-4 max-w-56">
          <Input id="r-month" label="List for the month of" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" className="hidden" onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
        <Button icon={FileUp} onClick={() => fileRef.current?.click()}>Choose file</Button>
        {fileName && <span className="text-sm text-fg-2">{fileName}</span>}
      </div>
      <Textarea id="r-paste" className="mt-4 [&_textarea]:font-mono [&_textarea]:text-xs" label="Or paste the list" rows={6}
        placeholder={'Card No\tRate per 100 cards\tPCS\tRate inner per pcs\n02\t1550\t1PCS\t4.50\n202\t8250\t2PCS\t6.00'} value={text} onChange={(e) => { setText(e.target.value); setFileName(''); }} />
      {text.trim() && (
        <div className="mt-4 space-y-3">
          <p className="text-sm">
            <span className="font-medium">{num(parsed.rows.length)} designs found</span>
            {parsed.skipped.length > 0 && <span className="text-fg-2"> · {parsed.skipped.length} lines skipped</span>}
          </p>
          {parsed.rows.length > 0 && (
            <div className="overflow-hidden rounded-2xl bg-surface">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-fg-3"><th className="px-3 py-2 font-normal">Card</th><th className="px-3 py-2 text-right font-normal">Per 100</th><th className="px-3 py-2 text-right font-normal">Inners</th><th className="px-3 py-2 text-right font-normal">Extra inner / pc</th></tr></thead>
                <tbody>
                  {parsed.rows.slice(0, 8).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(r.ratePer100)}</td>
                      <td className="px-3 py-2 text-right text-fg-2 tabular-nums">{r.innersIncluded ?? '—'}</td>
                      <td className="px-3 py-2 text-right text-fg-2 tabular-nums">{r.extraInnerPerPc != null ? money(r.extraInnerPerPc) : 'book default'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsed.rows.length > 8 && <p className="border-t border-line px-3 py-2 text-xs text-fg-3">and {num(parsed.rows.length - 8)} more</p>}
            </div>
          )}
          {parsed.skipped.length > 0 && (
            <p className="text-xs text-fg-3">Skipped: {parsed.skipped.slice(0, 4).map((s) => `line ${s.line} (${s.reason})`).join(', ')}{parsed.skipped.length > 4 ? '…' : ''}</p>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!isNew && <Segmented label="How to update" value={mode} onChange={setMode} options={[['merge', 'Add and change designs'], ['replace', 'Replace all designs']]} />}
        <Button variant="primary" disabled={busy || !parsed.rows.length} onClick={save}>
          {busy ? 'Saving…' : isNew ? `Save ${num(parsed.rows.length)} designs as new list` : `Update with ${num(parsed.rows.length)} designs`}
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

// ---------- one design by hand ----------
function AddDesign({ list, onDone }) {
  const [f, setF] = useState({ code: '', ratePer100: '', innersIncluded: '1', extraInnerPerPc: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    if (!f.code.trim() || f.ratePer100 === '') { toast('Enter the card number and its rate', { tone: 'error' }); play('error'); return; }
    setBusy(true);
    const r = await run(() => api(`/rates/lists/${list._id}/rows`, { method: 'POST',
      body: { code: f.code.trim(), ratePer100: Number(f.ratePer100), innersIncluded: f.innersIncluded === '' ? null : Number(f.innersIncluded), extraInnerPerPc: f.extraInnerPerPc === '' ? null : Number(f.extraInnerPerPc) } }));
    setBusy(false);
    if (!r) return;
    toast(`Design ${r.row.code} saved`);
    setF({ code: '', ratePer100: '', innersIncluded: '1', extraInnerPerPc: '' });
    onDone();
  };
  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end">
      <Input id="r-code" label="Card number" value={f.code} onChange={set('code')} />
      <Input id="r-rate" label="Rate per 100" type="number" min="0" step="any" value={f.ratePer100} onChange={set('ratePer100')} />
      <Input id="r-pcs" label="Inners with card" hint="PCS" type="number" min="0" step="1" value={f.innersIncluded} onChange={set('innersIncluded')} />
      <Input id="r-cinner" label="Extra inner per pc" hint="optional" type="number" min="0" step="any" value={f.extraInnerPerPc} onChange={set('extraInnerPerPc')} />
      <Button type="submit" icon={Plus} disabled={busy} className="h-11">Add card</Button>
    </form>
  );
}

// ---------- one book ----------
function BookPanel({ book, onChanged }) {
  const [listId, setListId] = useState(book.current?._id || '');
  const [upload, setUpload] = useState(null); // 'new' | 'update'
  const [inner, setInner] = useState(book.extraInnerPerPc ?? 0);
  const [disc, setDisc] = useState(book.discountPct ?? 0);
  const [q, setQ] = useState('');
  useEffect(() => { setInner(book.extraInnerPerPc ?? 0); }, [book.extraInnerPerPc]);
  useEffect(() => { setDisc(book.discountPct ?? 0); }, [book.discountPct]);
  useEffect(() => { if (!book.lists.some((l) => l._id === listId)) setListId(book.current?._id || ''); }, [book, listId]);

  const summary = book.lists.find((l) => l._id === listId);
  const detail = useApi(listId ? `/rates/lists/${listId}` : null, undefined, { enabled: !!listId });
  const rows = detail.data?.list?.rows || [];
  const shown = q ? rows.filter((r) => r.code.includes(q.trim().toUpperCase()) || (r.name || '').toLowerCase().includes(q.trim().toLowerCase())) : rows;
  const refresh = (id) => { if (id) setListId(id); detail.reload(); onChanged(); };

  const saveInner = async (e) => {
    e.preventDefault();
    if (await run(() => api(`/rates/books/${book._id}`, { method: 'PATCH', body: { extraInnerPerPc: Number(inner) || 0, discountPct: Number(disc) || 0 } }))) {
      toast(`${book.name}: saved`);
      onChanged();
    }
  };
  const removeBook = async () => {
    if (!(await confirm({ title: `Delete the ${book.name} book?`, message: `The book and all its ${book.lists.length} rate list${book.lists.length === 1 ? '' : 's'} will be deleted. This cannot be undone.`, confirmLabel: 'Delete book' }))) return;
    if (await run(() => api(`/rates/books/${book._id}`, { method: 'DELETE' }))) { toast(`${book.name} deleted`); onChanged(); }
  };
  const removeList = async () => {
    if (!(await confirm({ title: 'Delete this rate list?', message: `The ${monthName(summary.month)} list of ${book.name} will be deleted. This cannot be undone.`, confirmLabel: 'Delete list' }))) return;
    if (await run(() => api(`/rates/lists/${listId}`, { method: 'DELETE' }))) { toast('List deleted'); setListId(''); onChanged(); }
  };
  const removeRow = async (r) => {
    if (!(await confirm({ title: `Remove design ${r.code}?`, message: 'It will be taken out of this rate list.', confirmLabel: 'Remove' }))) return;
    if (await run(() => api(`/rates/lists/${listId}/rows/${encodeURIComponent(r.code)}`, { method: 'DELETE' }))) { toast(`Design ${r.code} removed`); refresh(); }
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={saveInner} className="flex flex-wrap items-end gap-2">
          <Input id={`r-inner-${book._id}`} className="w-60" label="Default extra inner, per piece" hint="if a card has none"
            type="number" min="0" step="any" value={inner} onChange={(e) => setInner(e.target.value)} />
          <Input id={`r-disc-${book._id}`} className="w-60" label="Company discount to us %" hint="off the list rate"
            type="number" min="0" max="90" step="any" value={disc} onChange={(e) => setDisc(e.target.value)} />
          <Button type="submit" className="h-11">Save</Button>
        </form>
        <Button variant="ghost" icon={Trash2} onClick={removeBook}>Delete book</Button>
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        {book.lists.length > 0 && (
          <Select id={`r-list-${book._id}`} className="w-72" label="Rate list" value={listId} onChange={(e) => { setListId(e.target.value); setUpload(null); }}
            options={book.lists.map((l, i) => [l._id, `${monthName(l.month)}${i === 0 ? ' · in use' : ''} · ${num(l.count)} designs`])} />
        )}
        <Button variant={book.lists.length ? 'secondary' : 'primary'} icon={Plus} onClick={() => setUpload('new')}>Add new list</Button>
        {summary && <Button icon={RefreshCw} onClick={() => setUpload('update')}>Update this list</Button>}
        {summary && <Button variant="ghost" icon={Trash2} onClick={removeList}>Delete list</Button>}
      </div>
      {summary && listId !== book.current?._id && (
        <p className="mt-2 text-xs text-fg-3">This is an older list. The calculator uses {monthName(book.current?.month)}.</p>
      )}

      {upload && <Upload key={`${upload}-${listId}`} kind={upload} book={book} list={summary} onCancel={() => setUpload(null)} onDone={(id) => { setUpload(null); refresh(id); }} />}

      {!book.lists.length && !upload && (
        <p className="mt-5 rounded-2xl bg-raised/60 px-4 py-3 text-sm text-fg-2">No rate list for {book.name} yet. Add the latest one.</p>
      )}

      {summary && (
        <>
          <div className="mt-6"><AddDesign list={summary} onDone={refresh} /></div>
          <div className="mt-6 mb-4 max-w-xs">
            <Input id={`r-search-${book._id}`} label="Find a card" placeholder="Card number or name" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </>
      )}
      {summary && (detail.error ? <ErrorState error={detail.error} onRetry={detail.reload} /> : detail.loading && !detail.data ? <Loading /> : (
        <div className="-mx-6 -mb-6">
          <Table animKey={`${listId}|${q}`} head={<><Th>Card</Th><Th>Name</Th><Th align="right">Per 100 cards</Th><Th align="right">Inners with card</Th><Th align="right">Extra inner / pc</Th><Th align="right"><span className="sr-only">Remove</span></Th></>}>
            {shown.slice(0, 500).map((r) => (
              <tr key={r.code} className={TR}>
                <td className={`${TD} font-mono text-xs`}>{r.code}</td>
                <td className={`${TD} text-fg-2`}>{r.name || '—'}</td>
                <td className={`${TD} text-right font-medium tabular-nums`}>{money(r.ratePer100)}</td>
                <td className={`${TD} text-right tabular-nums ${r.innersIncluded == null ? 'text-fg-3' : ''}`}>{r.innersIncluded ?? 'not given'}</td>
                <td className={`${TD} text-right tabular-nums ${r.extraInnerPerPc == null ? 'text-fg-3' : ''}`}>{money(r.extraInnerPerPc ?? book.extraInnerPerPc ?? 0)}{r.extraInnerPerPc == null ? ' (book default)' : ''}</td>
                <td className={`${TD} text-right`}>
                  <Button size="icon" variant="ghost" onClick={() => removeRow(r)} aria-label={`Remove design ${r.code}`}><Trash2 {...ICON} /></Button>
                </td>
              </tr>
            ))}
            {shown.length === 0 && <EmptyRow cols={6}>{q ? 'No design matches' : 'This list is empty'}</EmptyRow>}
          </Table>
          {shown.length > 500 && <p className="px-6 py-3 text-xs text-fg-3">Showing 500 of {num(shown.length)}. Search to find a design.</p>}
        </div>
      ))}
    </>
  );
}

function AddBook({ onDone, onCancel }) {
  const [f, setF] = useState({ name: '', extraInnerPerPc: '' });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (f.name.trim().length < 2) { toast('Enter the book or company name', { tone: 'error' }); play('error'); return; }
    setBusy(true);
    const r = await run(() => api('/rates/books', { method: 'POST', body: { name: f.name.trim(), extraInnerPerPc: Number(f.extraInnerPerPc) || 0 } }));
    setBusy(false);
    if (r) { toast(`${r.book.name} added`); onDone(r.book._id); }
  };
  return (
    <form onSubmit={save} className="mt-5 grid gap-3 rounded-2xl bg-raised/50 p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
      <Input id="r-bname" label="Book or company" placeholder="e.g. Nadeem Shafiq" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} autoFocus />
      <Input id="r-binner" label="Default extra inner, per piece" hint="optional" type="number" min="0" step="any" value={f.extraInnerPerPc} onChange={(e) => setF((x) => ({ ...x, extraInnerPerPc: e.target.value }))} />
      <Button type="submit" variant="primary" disabled={busy} className="h-11">Add book</Button>
      <Button variant="ghost" onClick={onCancel} className="h-11">Cancel</Button>
    </form>
  );
}

function Books({ books, reload }) {
  const [active, setActive] = useState(() => { try { return localStorage.getItem('rates:book') || ''; } catch { return ''; } });
  const [adding, setAdding] = useState(false);
  const book = books.find((b) => b._id === active) || books[0];
  useEffect(() => { try { if (book) localStorage.setItem('rates:book', book._id); } catch { /* ignore */ } }, [book]);

  return (
    <Card>
      <CardHead title="Wedding card books" meta="One book per company. Each book keeps its rate lists by month; the latest month is used in the calculator."
        right={<Button icon={Plus} onClick={() => setAdding(true)}>Add book</Button>} />
      {adding && <AddBook onCancel={() => setAdding(false)} onDone={(id) => { setAdding(false); setActive(id); reload(); }} />}
      {books.length === 0 && !adding && (
        <p className="mt-5 rounded-2xl bg-raised/60 px-4 py-3 text-sm text-fg-2">No books yet. Add a book for each card company, then upload its rate list.</p>
      )}
      {book && (
        <>
          {books.length > 1 && (
            <div className="mt-5">
              <Segmented label="Book" value={book._id} onChange={setActive} options={books.map((b) => [b._id, b.name])} />
            </div>
          )}
          <div className="mt-5 border-t border-line pt-5">
            <p className="mb-4 text-base font-medium">{book.name}
              <span className="ml-2 text-sm font-normal text-fg-2">{book.current ? `${monthName(book.current.month)} list in use` : 'no list yet'}</span>
            </p>
            <BookPanel key={book._id} book={book} onChanged={reload} />
          </div>
        </>
      )}
    </Card>
  );
}

export default function Rates() {
  const r = useApi('/rates');
  const rates = r.data?.rates;
  return (
    <>
      <PageHeader title="Rates" meta="Set once, used by the calculators on every computer" />
      {r.error ? <ErrorState error={r.error} onRetry={r.reload} /> : !rates ? <Loading /> : (
        <div className="space-y-6">
          <FlexRates flex={rates.flex} onSaved={r.reload} />
          <CardPrinting cards={rates.cards} onSaved={r.reload} />
          <VisitingCards list={rates.visitingCards} onSaved={r.reload} />
          <Books books={rates.books} reload={r.reload} />
        </div>
      )}
    </>
  );
}
