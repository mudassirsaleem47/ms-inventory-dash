// Counter calculators: job quote, wedding card price, sheet layout (how many on a sheet)
// and area pricing for flex / banners. Inputs are remembered on this computer; results can
// start a new order or be copied for WhatsApp.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ArrowRight, Calculator, ClipboardCopy, Grid3x3, Heart, Plus, Ruler, Trash2 } from 'lucide-react';
import Leader from '../components/Leader.jsx';
import { AnimatedValue, Button, Card, CardHead, PageHeader, Segmented } from '../components/ui.jsx';
import { Input, Select } from '../components/forms.jsx';
import { useApi } from '../lib/api.js';
import { flexPrice, quote, quoteTiers, sheetLayout, sheetsNeeded, weddingCard } from '../lib/calc.js';
import { cents, money, monthName, num } from '../lib/format.js';
import { toast } from '../lib/toast.js';

// ---------- small helpers ----------
function usePersisted(key, initial) {
  const [v, setV] = useState(() => {
    try { return { ...initial, ...JSON.parse(localStorage.getItem(`calc:${key}`) || '{}') }; } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(`calc:${key}`, JSON.stringify(v)); } catch { /* storage may be blocked */ } }, [key, v]);
  return [v, (patch) => setV((x) => ({ ...x, ...patch }))];
}

const NumField = ({ id, label, value, onChange, hint, step = 'any', min = 0 }) => (
  <Input id={id} label={label} hint={hint} type="number" inputMode="decimal" step={step} min={min}
    value={value} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()} />
);

async function copyText(text, what = 'Quote') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied, paste it in WhatsApp`);
  } catch {
    toast('Could not copy on this browser', { tone: 'error' });
  }
}

function ResultCard({ title, total, sub, children, actions }) {
  return (
    <Card className="xl:sticky xl:top-20">
      <CardHead title={title} />
      <p className="mt-4 text-[40px] leading-none font-medium tracking-[-0.02em] tabular-nums"><AnimatedValue value={money(total)} /></p>
      {sub && <p className="mt-2 text-sm text-fg-2">{sub}</p>}
      <div className="mt-5 space-y-2 text-sm">{children}</div>
      {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
    </Card>
  );
}

function useProducts() {
  const { data } = useApi('/product-types');
  return data?.productTypes || [];
}

function startOrderUrl({ product, code, qty, price, note }) {
  const p = new URLSearchParams();
  if (product) p.set('product', product);
  if (code) p.set('code', code);
  if (qty) p.set('qty', String(qty));
  if (price) p.set('price', String(price));
  if (note) p.set('note', note);
  return `/orders/new?${p}`;
}

// ---------- 1. Job quote ----------
function QuoteTool({ seed }) {
  const navigate = useNavigate();
  const products = useProducts();
  const [f, set] = usePersisted('quote', {
    product: 'general-printing', qty: 500, materialPerUnit: 6, printPerUnit: 4, otherPerUnit: 0, setup: 1000, wastagePct: 5, marginPct: 40, roundTo: 1,
  });
  useEffect(() => { if (seed) set(seed); }, [seed]); // values sent from the sheet layout tool
  const r = quote(f);
  const tiers = quoteTiers(f, [...new Set([Math.round(f.qty / 2), Number(f.qty), Number(f.qty) * 2].map((x) => Math.max(1, Math.round(x))))]);
  const productName = products.find((p) => p.slug === f.product)?.name || 'Printing';

  const text = [
    'MS Printers · Quote',
    `${productName}: ${num(r.qty)} pcs`,
    `Rate: ${money(r.unitPrice)} per piece`,
    `Total: ${money(r.price)}`,
    ...tiers.filter((t) => t.qty !== r.qty).map((t) => `${num(t.qty)} pcs: ${money(t.unitPrice)} each (${money(t.price)})`),
  ].join('\n');

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHead title="Job details" meta="Cost per piece, one-time charges, wastage and the margin you want" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Select id="q-product" label="Product" options={products.map((p) => [p.slug, p.name])} value={f.product} onChange={(e) => set({ product: e.target.value })} />
          <NumField id="q-qty" label="Quantity" step="1" value={f.qty} onChange={(v) => set({ qty: v })} />
          <NumField id="q-mat" label="Material per piece" hint="paper, blank, card" value={f.materialPerUnit} onChange={(v) => set({ materialPerUnit: v })} />
          <NumField id="q-print" label="Printing per piece" value={f.printPerUnit} onChange={(v) => set({ printPerUnit: v })} />
          <NumField id="q-other" label="Other per piece" hint="cutting, lamination, packing" value={f.otherPerUnit} onChange={(v) => set({ otherPerUnit: v })} />
          <NumField id="q-setup" label="One-time charges" hint="design, plates, die" value={f.setup} onChange={(v) => set({ setup: v })} />
          <NumField id="q-waste" label="Wastage %" hint="extra pieces spoiled" value={f.wastagePct} onChange={(v) => set({ wastagePct: v })} />
          <NumField id="q-margin" label="Profit margin %" hint="of the selling price" value={f.marginPct} onChange={(v) => set({ marginPct: v })} />
          <Select id="q-round" label="Round the rate up to" value={String(f.roundTo)} onChange={(e) => set({ roundTo: Number(e.target.value) })}
            options={[['1', 'Nearest Rs 1'], ['5', 'Nearest Rs 5'], ['10', 'Nearest Rs 10'], ['0.5', 'Nearest 50 paisa']]} />
        </div>
        <h3 className="mt-8 mb-3 text-sm font-medium">Price at other quantities</h3>
        <div className="grid grid-cols-3 gap-2">
          {tiers.map((t) => (
            <button key={t.qty} type="button" onClick={() => set({ qty: t.qty })}
              className={`rounded-2xl p-3 text-left transition-[background-color,transform] duration-150 active:scale-[0.97] ${t.qty === r.qty ? 'bg-accent/12 ring-1 ring-accent/40' : 'bg-raised/60 hover:bg-raised'}`}>
              <p className="font-mono text-xs text-fg-3">{num(t.qty)} pcs</p>
              <p className="mt-1 font-medium tabular-nums">{money(t.unitPrice)}<span className="text-xs text-fg-3"> /pc</span></p>
              <p className="text-xs text-fg-2 tabular-nums">{money(t.price)}</p>
            </button>
          ))}
        </div>
      </Card>
      <ResultCard title="Quote" total={r.price} sub={`${money(r.unitPrice)} per piece for ${num(r.qty)} pieces`}
        actions={<>
          <Button variant="primary" icon={ArrowRight} disabled={!r.qty} onClick={() => navigate(startOrderUrl({ product: f.product, qty: r.qty, price: r.unitPrice }))}>Start order</Button>
          <Button icon={ClipboardCopy} onClick={() => copyText(text)}>Copy for WhatsApp</Button>
        </>}>
        <Leader label={<span className="text-fg-2">Cost per piece</span>} value={money(r.perUnitCost)} />
        <Leader label={<span className="text-fg-2">Pieces incl. wastage</span>} value={`${num(r.qty + r.wasteQty)} (+${num(r.wasteQty)})`} />
        <Leader label={<span className="text-fg-2">Running cost</span>} value={money(r.runningCost)} />
        <Leader label={<span className="text-fg-2">One-time charges</span>} value={money(r.setup)} />
        <Leader label="Total cost" value={money(r.totalCost)} className="font-medium" />
        <div className="my-3 border-t border-dashed border-line-strong" />
        <Leader label={<span className="text-fg-2">Selling price</span>} value={money(r.price)} />
        <Leader label="Profit" value={`${money(r.profit)} · ${r.marginActual.toFixed(0)}%`} className="font-medium" valueClassName={r.profit >= 0 ? 'text-pos' : 'text-neg'} />
      </ResultCard>
    </div>
  );
}

// ---------- 2. Wedding card ----------
// Pick the book (card company), then type the design number: its rate per 100 cards and its
// extra-inner rate come from that book's latest rate list on the Rates page. One inner is
// included in the rate.
function WeddingCardTool() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const ratesReq = useApi('/rates');
  const books = ratesReq.data?.rates?.books || [];
  const stock = useApi('/inventory', { category: 'card', limit: 200 });
  const [f, set] = usePersisted('wedding-list', { book: '', design: '', qty: 300, rate: '', inners: '', innerRate: '', printing: 0, printingPer: 'per100', other: 0, discount: 0 });
  const book = books.find((b) => b._id === f.book) || books[0];
  const listReq = useApi(book ? `/rates/books/${book._id}/current` : null, undefined, { enabled: !!book });
  const current = listReq.data?.list;
  const list = current?.rows || [];

  const code = String(f.design || '').trim().toUpperCase();
  const card = code ? list.find((c) => c.code === code) : null;
  const listRate = card?.ratePer100;
  const listInner = card?.extraInnerPerPc ?? book?.extraInnerPerPc ?? 0;
  const included = card?.innersIncluded ?? 0; // PCS from the list; empty: the list doesn't say
  const innersWanted = f.inners === '' || f.inners == null ? included : f.inners;
  const ratePer100 = f.rate === '' || f.rate == null ? (listRate ?? '') : f.rate;
  const innerPerPc = f.innerRate === '' || f.innerRate == null ? listInner : f.innerRate;
  const rateChanged = f.rate !== '' && f.rate != null && listRate != null && Number(f.rate) !== Number(listRate);
  const innerChanged = f.innerRate !== '' && f.innerRate != null && Number(f.innerRate) !== Number(listInner);
  const discountPct = Number(book?.discountPct) || 0; // the company's discount to us on its list rates
  const printCostPer100 = Number(ratesReq.data?.rates?.cards?.printCostPer100) || 0;
  const r = weddingCard({ qty: f.qty, ratePer100, innersIncluded: included, innersWanted, innerPerPc, printingFee: f.printing, printingPer: f.printingPer, other: f.other, discount: f.discount,
    costRatePer100: listRate ?? ratePer100, costInnerPerPc: listInner, costDiscountPct: discountPct, printCostPer100 });
  const seeProfit = can('owner', 'manager');
  const printingRate = Number(f.printing) || 0;
  const printingLabel = f.printingPer === 'order' ? 'Printing fee' : `Printing at ${money(printingRate)} / 100`;
  const inStock = code && (stock.data?.items || []).some((d) => d.code === code);
  const unit = r.qty ? Math.round((r.total / r.qty) * 100) / 100 : 0;

  // A new design number starts from its list rates again
  const pickDesign = (v) => set({ design: v, rate: '', inners: '', innerRate: '' });

  const text = [
    'MS Printers · Wedding card quote',
    `${book && code ? `${book.name}, ` : ''}${code ? `Design ${code}, ` : ''}${num(r.qty)} cards`,
    `Cards: ${money(Number(ratePer100) || 0)} per 100 = ${money(r.cards)}`,
    `Inners per card: ${num(Number(innersWanted) || 0)}${included ? ` (${included} included)` : ''}`,
    r.inners ? `${r.inners} extra inner${r.inners > 1 ? 's' : ''} × ${num(r.qty)} cards at ${money(Number(innerPerPc) || 0)}: ${money(r.innerCost)}` : null,
    r.printing ? `${printingLabel}: ${money(r.printing)}` : null,
    r.other ? `Other: ${money(r.other)}` : null,
    r.discount ? `Discount: −${money(r.discount)}` : null,
    `Total: ${money(r.total)}`,
    `Advance: ${money(r.advance)}`,
  ].filter(Boolean).join('\n');

  const noBooks = ratesReq.data && books.length === 0;
  const noList = book && listReq.data && list.length === 0;
  const ratesLink = can('owner', 'manager')
    ? <Link to="/rates" className="font-medium text-fg underline underline-offset-2">Rates page</Link>
    : 'Rates page (ask the owner)';

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHead title="Card order" meta="Pick the book, then type the design number. Its rate comes from the book's latest rate list." />
        {(noBooks || noList) && (
          <p className="mt-4 rounded-2xl bg-raised/60 px-4 py-3 text-sm text-fg-2">
            {noBooks ? 'No card books saved yet. Add them' : `${book.name} has no rate list yet. Upload it`} on the {ratesLink}, or type the rate below.
          </p>
        )}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {books.length > 0 && (
            <Select id="w-book" label="Book" hint={current ? `${monthName(current.month)} list` : ''} value={book?._id || ''}
              onChange={(e) => set({ book: e.target.value, rate: '', inners: '', innerRate: '' })} options={books.map((b) => [b._id, b.name])} />
          )}
          <div>
            <Input id="w-design" label="Design number" list="w-designs" autoComplete="off" placeholder="e.g. 1042"
              value={f.design} onChange={(e) => pickDesign(e.target.value)} onFocus={(e) => e.target.select()}
              hint={!code ? '' : card ? (card.name || 'found in rate list') : 'not in the rate list'} />
            <datalist id="w-designs">
              {list.map((c) => <option key={c.code} value={c.code}>{`${money(c.ratePer100)} per 100${c.name ? ` · ${c.name}` : ''}`}</option>)}
            </datalist>
          </div>
          <NumField id="w-qty" label="Number of cards" step="1" value={f.qty} onChange={(v) => set({ qty: v })} />
          <div>
            <NumField id="w-rate" label="Rate per 100 cards" hint={listRate == null ? 'type the rate' : rateChanged ? 'changed for this order' : 'from rate list'}
              value={ratePer100} onChange={(v) => set({ rate: v })} />
            {rateChanged && (
              <button type="button" onClick={() => set({ rate: '' })} className="mt-1.5 text-xs text-fg-2 underline-offset-2 hover:text-fg hover:underline">
                Back to list rate ({money(listRate)})
              </button>
            )}
          </div>
          <NumField id="w-inners" label="Inners per card" hint={card ? (card.innersIncluded != null ? `${card.innersIncluded} come with this card` : 'list doesn\'t say how many come') : ''} step="1" value={innersWanted} onChange={(v) => set({ inners: v })} />
          {r.inners > 0 && (
            <div>
              <NumField id="w-innerrate" label="Extra inner, per piece" hint={innerChanged ? 'changed for this order' : card?.extraInnerPerPc != null ? 'this card' : 'book default'}
                value={innerPerPc} onChange={(v) => set({ innerRate: v })} />
              {innerChanged && (
                <button type="button" onClick={() => set({ innerRate: '' })} className="mt-1.5 text-xs text-fg-2 underline-offset-2 hover:text-fg hover:underline">
                  Back to {money(listInner)}
                </button>
              )}
            </div>
          )}
          <div>
            <NumField id="w-printing" label="Printing fee (Rs)" hint={f.printingPer === 'order' ? 'once for the order' : 'per 100 cards'}
              value={f.printing} onChange={(v) => set({ printing: v })} />
            <div className="mt-2">
              <Segmented label="Printing fee is charged" value={f.printingPer || 'per100'} onChange={(v) => set({ printingPer: v })}
                options={[['per100', 'Per 100 cards'], ['order', 'Whole order']]} />
            </div>
          </div>
          <NumField id="w-other" label="Other charges" hint="Rs, optional" value={f.other} onChange={(v) => set({ other: v })} />
          <NumField id="w-disc" label="Discount (Rs)" value={f.discount} onChange={(v) => set({ discount: v })} />
        </div>
      </Card>
      <ResultCard title="Wedding card total" total={r.total} sub={r.qty ? `${money(unit)} per card · ${num(r.qty)} cards` : 'Enter the number of cards'}
        actions={<>
          <Button variant="primary" icon={ArrowRight} disabled={!r.qty || !r.total}
            onClick={() => navigate(startOrderUrl({ product: 'wedding-card', code: inStock ? code : '', qty: r.qty, price: unit,
              note: `${book && code ? `${book.name} ` : ''}${code ? `Design ${code}. ` : ''}${money(Number(ratePer100) || 0)} per 100${r.inners ? `, ${r.inners} extra inner${r.inners > 1 ? 's' : ''}` : ''}${r.printing ? `, printing ${money(r.printing)}` : ''}${r.discount ? `, discount ${money(r.discount)}` : ''}. Total ${money(r.total)}.` }))}>
            Start order
          </Button>
          <Button icon={ClipboardCopy} onClick={() => copyText(text)}>Copy for WhatsApp</Button>
        </>}>
        <Leader label={<span className="text-fg-2">{num(r.qty)} cards at {money(Number(ratePer100) || 0)} / 100</span>} value={money(r.cards)} />
        {r.inners > 0 && <Leader label={<span className="text-fg-2">{r.inners} extra inner{r.inners > 1 ? 's' : ''} per card at {money(Number(innerPerPc) || 0)}</span>} value={money(r.innerCost)} />}
        {r.printing > 0 && <Leader label={<span className="text-fg-2">{printingLabel}</span>} value={money(r.printing)} />}
        {r.other > 0 && <Leader label={<span className="text-fg-2">Other charges</span>} value={money(r.other)} />}
        <Leader label={<span className="text-fg-2">Discount</span>} value={r.discount ? `−${money(r.discount)}` : money(0)} />
        <Leader label="Customer pays" value={money(r.total)} className="font-medium" />
        {seeProfit && r.total > 0 && (
          <>
            <div className="my-3 border-t border-dashed border-line-strong" />
            <Leader label={<span className="text-fg-2">Our cost of cards{discountPct ? ` (${discountPct}% off list)` : ''}</span>} value={money(r.ourCards)} />
            {r.ourInners > 0 && <Leader label={<span className="text-fg-2">Our cost of extra inners</span>} value={money(r.ourInners)} />}
            {r.ourPrinting > 0 && <Leader label={<span className="text-fg-2">Our printing at {money(printCostPer100)} / 100</span>} value={money(r.ourPrinting)} />}
            <Leader label="Profit" value={`${money(r.profit)} · ${r.marginPct.toFixed(0)}%`} className="font-medium" valueClassName={r.profit >= 0 ? 'text-pos' : 'text-neg'} />
            {(!discountPct || !printCostPer100) && (
              <p className="mt-1 text-xs text-fg-3">
                {!discountPct && `No company discount saved for ${book?.name || 'this book'}, so the cards cost the full list rate. `}
                {!printCostPer100 && 'No printing cost saved. '}
                <Link to="/rates" className="font-medium text-fg underline-offset-2 hover:underline">Set them in Rates</Link>
              </p>
            )}
          </>
        )}
        <div className="my-3 border-t border-dashed border-line-strong" />
        <Leader label={<span className="text-fg-2">Works out to</span>} value={`${money(r.per100)} per 100`} />
        <Leader label="Suggested advance (half)" value={money(r.advance)} className="font-medium" />
      </ResultCard>
    </div>
  );
}

// ---------- 3. Sheet layout ----------
const SHEETS = [
  ['12x18', '12 × 18 in'], ['13x19', '13 × 19 in'], ['18x23', '18 × 23 in'], ['20x30', '20 × 30 in'],
  ['8.27x11.69', 'A4 (8.27 × 11.69 in)'], ['11.69x16.54', 'A3 (11.69 × 16.54 in)'], ['custom', 'Custom size'],
];
const PIECES = [
  ['3.5x2', 'Visiting card (3.5 × 2 in)'], ['7x5', 'Wedding card (7 × 5 in)'], ['5.83x8.27', 'A5 flyer'], ['8.27x11.69', 'A4 (letterhead, certificate)'],
  ['4x6', 'Photo / postcard (4 × 6 in)'], ['3x3', 'Sticker (3 × 3 in)'], ['custom', 'Custom size'],
];

function LayoutDrawing({ sheetW, sheetH, margin, gutter = 0, layout }) {
  const W = 300;
  const s = sheetW && sheetH ? W / Math.max(sheetW, sheetH) : 0;
  if (!s || !layout.ups) return <div className="grid aspect-[3/4] place-items-center rounded-2xl bg-raised/60 text-sm text-fg-3">Nothing fits on this sheet</div>;
  const sw = sheetW * s;
  const sh = sheetH * s;
  const pieces = [];
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      pieces.push([margin + c * (layout.w + gutter), margin + r * (layout.h + gutter), r * layout.cols + c]);
    }
  }
  return (
    <svg key={`${sheetW}-${sheetH}-${layout.cols}-${layout.rows}-${layout.w}`} viewBox={`-4 -4 ${sw + 8} ${sh + 8}`} className="mx-auto h-auto w-full max-w-[320px]" aria-label={`${layout.ups} pieces on the sheet`}>
      <rect x="0" y="0" width={sw} height={sh} rx="6" className="fill-raised stroke-line-strong" />
      <rect x={margin * s} y={margin * s} width={layout.usableW * s} height={layout.usableH * s} rx="3" className="fill-none stroke-line-strong" strokeDasharray="3 3" />
      {pieces.map(([x, y, i]) => (
        <rect key={i} x={x * s} y={y * s} width={layout.w * s} height={layout.h * s} rx="2"
          className="animate-fade fill-accent/25 stroke-accent" strokeWidth="1" style={{ animationDelay: `${Math.min(i, 40) * 18}ms` }} />
      ))}
    </svg>
  );
}

function SheetTool({ onSendToQuote }) {
  const [f, set] = usePersisted('sheet', {
    sheet: '12x18', sheetW: 12, sheetH: 18, piece: '3.5x2', pieceW: 3.5, pieceH: 2, bleed: 0.125, gutter: 0, margin: 0.25,
    qty: 1000, wastagePct: 10, sides: 2, sheetPrice: 22, printPerSheetSide: 15,
  });
  const choose = (kind, value) => {
    if (value === 'custom') return set({ [kind]: value });
    const [w, h] = value.split('x').map(Number);
    set(kind === 'sheet' ? { sheet: value, sheetW: w, sheetH: h } : { piece: value, pieceW: w, pieceH: h });
  };
  const layout = useMemo(() => sheetLayout({ ...Object.fromEntries(['sheetW', 'sheetH', 'pieceW', 'pieceH', 'bleed', 'gutter', 'margin'].map((k) => [k, Number(f[k]) || 0])) }), [f]);
  const need = sheetsNeeded({ qty: f.qty, ups: layout.ups, wastagePct: f.wastagePct, sides: f.sides, sheetPrice: f.sheetPrice, printPerSheetSide: f.printPerSheetSide });

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHead title="Sheet and piece" meta="All sizes in inches. Bleed is added around every piece; margin is lost on each edge of the sheet." />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Select id="s-sheet" label="Sheet" options={SHEETS} value={f.sheet} onChange={(e) => choose('sheet', e.target.value)} />
          <Select id="s-piece" label="Piece" options={PIECES} value={f.piece} onChange={(e) => choose('piece', e.target.value)} />
          {f.sheet === 'custom' && <>
            <NumField id="s-sw" label="Sheet width" value={f.sheetW} onChange={(v) => set({ sheetW: v })} />
            <NumField id="s-sh" label="Sheet height" value={f.sheetH} onChange={(v) => set({ sheetH: v })} />
          </>}
          {f.piece === 'custom' && <>
            <NumField id="s-pw" label="Piece width" value={f.pieceW} onChange={(v) => set({ pieceW: v })} />
            <NumField id="s-ph" label="Piece height" value={f.pieceH} onChange={(v) => set({ pieceH: v })} />
          </>}
          <NumField id="s-bleed" label="Bleed per side" value={f.bleed} onChange={(v) => set({ bleed: v })} />
          <NumField id="s-gutter" label="Gap between pieces" value={f.gutter} onChange={(v) => set({ gutter: v })} />
          <NumField id="s-margin" label="Sheet margin (gripper)" value={f.margin} onChange={(v) => set({ margin: v })} />
        </div>
        <h3 className="mt-8 mb-3 text-sm font-medium">Run and cost</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumField id="s-qty" label="Pieces needed" step="1" value={f.qty} onChange={(v) => set({ qty: v })} />
          <NumField id="s-waste" label="Wastage %" value={f.wastagePct} onChange={(v) => set({ wastagePct: v })} />
          <NumField id="s-price" label="Price per sheet" value={f.sheetPrice} onChange={(v) => set({ sheetPrice: v })} />
          <NumField id="s-printp" label="Printing per sheet side" value={f.printPerSheetSide} onChange={(v) => set({ printPerSheetSide: v })} />
          <div>
            <p className="mb-2 text-sm font-medium">Printed sides</p>
            <Segmented label="Printed sides" value={String(f.sides)} onChange={(v) => set({ sides: Number(v) })} options={[['1', 'One side'], ['2', 'Both sides']]} />
          </div>
        </div>
      </Card>
      <Card className="xl:sticky xl:top-20">
        <CardHead title="Fits on one sheet" />
        <p className="mt-4 text-[40px] leading-none font-medium tracking-[-0.02em] tabular-nums"><AnimatedValue value={layout.ups} /> <span className="text-base text-fg-2">pieces</span></p>
        <p className="mt-2 text-sm text-fg-2">{layout.cols} across × {layout.rows} down{layout.rotated ? ', pieces turned sideways' : ''} · {layout.efficiency.toFixed(0)}% of the sheet used</p>
        <div className="mt-5"><LayoutDrawing sheetW={Number(f.sheetW)} sheetH={Number(f.sheetH)} margin={Number(f.margin) || 0} gutter={Number(f.gutter) || 0} layout={layout} /></div>
        <div className="mt-5 space-y-2 text-sm">
          <Leader label={<span className="text-fg-2">Sheets for {num(Number(f.qty) || 0)} pieces</span>} value={num(need.base)} />
          <Leader label={<span className="text-fg-2">Wastage sheets</span>} value={`+${num(need.waste)}`} />
          <Leader label="Sheets to cut" value={num(need.sheets)} className="font-medium" />
          <Leader label={<span className="text-fg-2">Paper</span>} value={money(need.paperCost)} />
          <Leader label={<span className="text-fg-2">Printing</span>} value={money(need.printCost)} />
          <Leader label="Cost" value={`${money(need.total)} · ${cents(need.perPiece)}/pc`} className="font-medium" />
        </div>
        <Button className="mt-6" icon={ArrowRight} disabled={!need.sheets}
          onClick={() => onSendToQuote({ qty: Number(f.qty) || 0, materialPerUnit: Number((need.paperCost / (Number(f.qty) || 1)).toFixed(2)), printPerUnit: Number((need.printCost / (Number(f.qty) || 1)).toFixed(2)), wastagePct: 0 })}>
          Use this cost in a quote
        </Button>
      </Card>
    </div>
  );
}

// ---------- 4. Flex ----------
// The shop's rates are saved once (cost per sq ft, usual selling rate). For each job:
// one or more sizes (3-4 flexes of different sizes in one order), the selling rate for this
// customer (starts at the usual one) and a discount.
const newSize = (width = '', height = '', pieces = 1) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, width, height, pieces });
const sizeText = (l) => `${l.width} × ${l.height} ft${l.pieces > 1 ? ` × ${num(l.pieces)}` : ''}`;

function FlexTool() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const saved = useApi('/rates').data?.rates?.flex;
  const rates = useMemo(() => {
    if (saved && (saved.costRate || saved.sellRate)) return saved;
    // Not set on the Rates page yet: use what was typed here before
    try { const old = JSON.parse(localStorage.getItem('calc:flex-rates') || 'null'); if (old) return { costRate: Number(old.costRate) || 0, sellRate: Number(old.sellRate) || 0 }; } catch { /* ignore */ }
    return { costRate: 0, sellRate: 0 };
  }, [saved]);
  const [f, set] = usePersisted('flex', { sizes: [newSize(8, 4, 1)], sellRate: '', discount: 0 });
  const sizes = f.sizes?.length ? f.sizes : [newSize(8, 4, 1)];
  const setSize = (id, patch) => set({ sizes: sizes.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const addSize = () => set({ sizes: [...sizes, newSize()] });
  const removeSize = (id) => set({ sizes: sizes.length > 1 ? sizes.filter((s) => s.id !== id) : [newSize()] });
  const sellRate = f.sellRate === '' || f.sellRate == null ? rates.sellRate : f.sellRate;
  const rateChanged = f.sellRate !== '' && f.sellRate != null && Number(f.sellRate) !== Number(rates.sellRate);
  const r = flexPrice({ sizes, discount: f.discount, costRate: rates.costRate, sellRate });
  const filled = r.lines.filter((l) => l.sqft > 0);
  const sqftRounded = Math.ceil(r.sqft);

  const text = [
    'MS Printers · Flex quote',
    ...filled.map((l) => `${sizeText(l)} = ${l.sqft.toFixed(1)} sq ft`),
    filled.length > 1 ? `Total area: ${r.sqft.toFixed(1)} sq ft` : null,
    `Rate: ${money(Number(sellRate) || 0)} per sq ft = ${money(r.amount)}`,
    r.discount ? `Discount: −${money(r.discount)}` : null,
    `Total: ${money(r.total)}`,
  ].filter(Boolean).join('\n');

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <Card>
          <CardHead title="This job" meta="Sizes in feet. Add a row for each different size." />
          <p className="mt-3 text-sm text-fg-2">
            Rates: cost {money(Number(rates.costRate) || 0)}, selling {money(Number(rates.sellRate) || 0)} per sq ft.{' '}
            {can('owner', 'manager') && <Link to="/rates" className="font-medium text-fg underline-offset-2 hover:underline">Change in Rates</Link>}
          </p>
          <div className="mt-5 space-y-3">
            {sizes.map((s, i) => {
              const line = r.lines[i];
              return (
                <div key={s.id} className="animate-rise rounded-2xl bg-raised/50 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">Size {i + 1}</p>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-fg-2 tabular-nums">{line.sqft.toFixed(1)} sq ft · {money(line.amount)}</span>
                      <button type="button" onClick={() => removeSize(s.id)} aria-label={`Remove size ${i + 1}`}
                        className="grid size-7 place-items-center rounded-full text-fg-3 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-neg active:scale-[0.92]">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <NumField id={`f-w-${s.id}`} label="Width (ft)" value={s.width} onChange={(v) => setSize(s.id, { width: v })} />
                    <NumField id={`f-h-${s.id}`} label="Height (ft)" value={s.height} onChange={(v) => setSize(s.id, { height: v })} />
                    <NumField id={`f-p-${s.id}`} label="Pieces" step="1" value={s.pieces} onChange={(v) => setSize(s.id, { pieces: v })} />
                  </div>
                </div>
              );
            })}
            <Button icon={Plus} onClick={addSize}>Add another size</Button>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <NumField id="f-sell" label="Selling rate per sq ft" hint={rateChanged ? 'changed for this job' : 'usual rate'} value={sellRate} onChange={(v) => set({ sellRate: v })} />
              {rateChanged && (
                <button type="button" onClick={() => set({ sellRate: '' })} className="mt-1.5 text-xs text-fg-2 underline-offset-2 hover:text-fg hover:underline">
                  Back to usual rate ({money(Number(rates.sellRate) || 0)})
                </button>
              )}
            </div>
            <NumField id="f-disc" label="Discount (Rs)" hint="e.g. 50 or 100 off" value={f.discount} onChange={(v) => set({ discount: v })} />
          </div>
        </Card>
      </div>
      <ResultCard title="Customer pays" total={r.total} sub={`${r.sqft.toFixed(1)} sq ft at ${money(Number(sellRate) || 0)} per sq ft`}
        actions={<>
          <Button variant="primary" icon={ArrowRight} disabled={!sqftRounded}
            onClick={() => navigate(startOrderUrl({ product: 'general-printing', qty: r.pieces, price: r.pieces ? Math.round(r.total / r.pieces) : 0, note: `Flex: ${filled.map(sizeText).join(', ')} (${r.sqft.toFixed(1)} sq ft) at ${money(Number(sellRate) || 0)}/sq ft${r.discount ? `, discount ${money(r.discount)}` : ''}. Total ${money(r.total)}.` }))}>
            Start order
          </Button>
          <Button icon={ClipboardCopy} onClick={() => copyText(text)}>Copy for WhatsApp</Button>
        </>}>
        {filled.map((l, i) => (
          <Leader key={i} label={<span className="text-fg-2">{sizeText(l)}</span>} value={`${l.sqft.toFixed(2)} sq ft`} />
        ))}
        <Leader label={filled.length > 1 ? 'Total area' : <span className="text-fg-2">Area</span>} value={`${r.sqft.toFixed(2)} sq ft · ${num(r.pieces)} pcs`} className={filled.length > 1 ? 'font-medium' : ''} />
        <Leader label={<span className="text-fg-2">Price at {money(Number(sellRate) || 0)}/sq ft</span>} value={money(r.amount)} />
        <Leader label={<span className="text-fg-2">Discount</span>} value={r.discount ? `−${money(r.discount)}` : money(0)} />
        <Leader label="Customer pays" value={money(r.total)} className="font-medium" />
        <div className="my-3 border-t border-dashed border-line-strong" />
        <Leader label={<span className="text-fg-2">Our cost at {money(Number(rates.costRate) || 0)}/sq ft</span>} value={money(r.cost)} />
        <Leader label="Profit" value={`${money(r.profit)} · ${r.marginPct.toFixed(0)}%`} className="font-medium" valueClassName={r.profit >= 0 ? 'text-pos' : 'text-neg'} />
      </ResultCard>
    </div>
  );
}

// ---------- page ----------
const TOOLS = [
  ['quote', 'Job quote', Calculator],
  ['wedding', 'Wedding card', Heart],
  ['sheet', 'Sheet layout', Grid3x3],
  ['area', 'Flex', Ruler],
];

export default function Calculators() {
  const [tool, setTool] = useState(() => { try { return localStorage.getItem('calc:tool') || 'quote'; } catch { return 'quote'; } });
  const [quoteSeed, setQuoteSeed] = useState(null);
  useEffect(() => { try { localStorage.setItem('calc:tool', tool); } catch { /* ignore */ } }, [tool]);

  return (
    <>
      <PageHeader title="Calculators" meta="Work out prices and paper before you take the order">
        <Segmented label="Calculator" value={tool} onChange={setTool} options={TOOLS.map(([v, l]) => [v, l])} />
      </PageHeader>
      <div key={tool} className="animate-rise">
        {tool === 'quote' && <QuoteTool seed={quoteSeed} />}
        {tool === 'wedding' && <WeddingCardTool />}
        {tool === 'sheet' && <SheetTool onSendToQuote={(seed) => { setQuoteSeed(seed); setTool('quote'); toast('Paper and printing cost sent to the quote'); }} />}
        {tool === 'area' && <FlexTool />}
      </div>
    </>
  );
}
