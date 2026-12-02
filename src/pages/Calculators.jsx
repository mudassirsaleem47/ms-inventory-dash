// Counter calculators: job quote, wedding card price, sheet layout (how many on a sheet)
// and area pricing for flex / banners. Inputs are remembered on this computer; results can
// start a new order or be copied for WhatsApp.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator, ClipboardCopy, Grid3x3, Heart, Ruler } from 'lucide-react';
import Leader from '../components/Leader.jsx';
import { AnimatedValue, Button, Card, CardHead, PageHeader, Segmented, Switch } from '../components/ui.jsx';
import { Input, Select } from '../components/forms.jsx';
import { useApi } from '../lib/api.js';
import { areaPrice, quote, quoteTiers, sheetLayout, sheetsNeeded, weddingCard } from '../lib/calc.js';
import { cents, money, num } from '../lib/format.js';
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
    'MS Printer · Quote',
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
function WeddingCardTool() {
  const navigate = useNavigate();
  const stock = useApi('/inventory', { category: 'card', limit: 200 });
  const designs = stock.data?.items || [];
  const [f, set] = usePersisted('wedding', {
    design: '', qty: 300, cardPrice: 45, printPerCard: 15, inserts: 1, insertPrice: 5, envelopePrice: 8, foil: false, foilPerCard: 6, foilSetup: 1500, designCharge: 1000, discount: 0,
  });
  const r = weddingCard(f);
  const unit = r.qty ? Math.ceil(r.perCardAllIn) : 0;

  const pickDesign = (code) => {
    const d = designs.find((x) => x.code === code);
    set({ design: code, ...(d?.salePrice ? { cardPrice: d.salePrice } : {}) });
  };

  const text = [
    'MS Printer · Wedding card quote',
    `${f.design ? `Design ${f.design}, ` : ''}${num(r.qty)} cards`,
    ...r.lines.map(([l, v]) => `${l}: ${money(v)} per card`),
    r.oneTime ? `Design${f.foil ? ' and foil block' : ''}: ${money(r.oneTime)}` : null,
    r.discount ? `Discount: −${money(r.discount)}` : null,
    `Total: ${money(r.total)} (${money(unit)} per card)`,
    `Advance: ${money(r.advance)}`,
  ].filter(Boolean).join('\n');

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHead title="Card order" meta="Pick the design to use its price, then add printing and extras" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Select id="w-design" className="sm:col-span-2" label="Card design" placeholder="Choose from the sample book (optional)"
            options={designs.map((d) => [d.code, `${d.code} · ${d.name}${d.salePrice ? ` · ${money(d.salePrice)}` : ''}`])}
            value={f.design} onChange={(e) => pickDesign(e.target.value)} />
          <NumField id="w-qty" label="Number of cards" step="1" value={f.qty} onChange={(v) => set({ qty: v })} />
          <NumField id="w-card" label="Blank card price" value={f.cardPrice} onChange={(v) => set({ cardPrice: v })} />
          <NumField id="w-print" label="Printing per card" value={f.printPerCard} onChange={(v) => set({ printPerCard: v })} />
          <NumField id="w-env" label="Envelope per card" hint="0 if none" value={f.envelopePrice} onChange={(v) => set({ envelopePrice: v })} />
          <NumField id="w-ins" label="Insert cards per set" step="1" value={f.inserts} onChange={(v) => set({ inserts: v })} />
          <NumField id="w-insp" label="Price per insert" value={f.insertPrice} onChange={(v) => set({ insertPrice: v })} />
          <NumField id="w-design-charge" label="Design charge" hint="one time" value={f.designCharge} onChange={(v) => set({ designCharge: v })} />
          <NumField id="w-disc" label="Discount" value={f.discount} onChange={(v) => set({ discount: v })} />
          <label className="flex items-center gap-3 text-sm sm:col-span-2">
            <Switch checked={f.foil} onChange={(v) => set({ foil: v })} label="Foil printing" />
            <span className="font-medium">Gold / silver foil</span>
          </label>
          {f.foil && (
            <>
              <NumField id="w-foilpc" label="Foil per card" value={f.foilPerCard} onChange={(v) => set({ foilPerCard: v })} />
              <NumField id="w-foilset" label="Foil block / die" hint="one time" value={f.foilSetup} onChange={(v) => set({ foilSetup: v })} />
            </>
          )}
        </div>
      </Card>
      <ResultCard title="Wedding card total" total={r.total} sub={`${money(unit)} per card all-in for ${num(r.qty)} cards`}
        actions={<>
          <Button variant="primary" icon={ArrowRight} disabled={!r.qty}
            onClick={() => navigate(startOrderUrl({ product: 'wedding-card', code: f.design, qty: r.qty, price: unit, note: `${f.design ? `Design ${f.design}. ` : ''}Quoted ${money(r.total)}${r.oneTime ? ` incl. ${money(r.oneTime)} one-time` : ''}.` }))}>
            Start order
          </Button>
          <Button icon={ClipboardCopy} onClick={() => copyText(text)}>Copy for WhatsApp</Button>
        </>}>
        {r.lines.map(([l, v]) => <Leader key={l} label={<span className="text-fg-2">{l}</span>} value={`${money(v)}`} />)}
        <Leader label="Per card" value={money(r.perCard)} className="font-medium" />
        <div className="my-3 border-t border-dashed border-line-strong" />
        <Leader label={<span className="text-fg-2">{num(r.qty)} cards</span>} value={money(r.cards)} />
        {r.oneTime > 0 && <Leader label={<span className="text-fg-2">One-time</span>} value={money(r.oneTime)} />}
        {r.discount > 0 && <Leader label={<span className="text-fg-2">Discount</span>} value={`−${money(r.discount)}`} />}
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

// ---------- 4. Area (flex, banner, sticker) ----------
function AreaTool() {
  const navigate = useNavigate();
  const products = useProducts();
  const [f, set] = usePersisted('area', { product: 'general-printing', width: 8, height: 4, unit: 'ft', pieces: 1, rate: 45, minSqft: 0, eyeletsPerPiece: 4, eyeletPrice: 10, extra: 0 });
  const r = areaPrice(f);
  const billedSqft = Math.ceil(r.sqft);
  const unitPrice = billedSqft ? Math.ceil(r.total / billedSqft) : 0;
  const text = [
    'MS Printer · Quote',
    `${num(Number(f.pieces) || 0)} × ${f.width} × ${f.height} ${f.unit} (${r.sqft.toFixed(1)} sq ft)`,
    `Printing: ${money(r.printing)} at ${money(Number(f.rate) || 0)} per sq ft`,
    r.eyelets ? `Eyelets: ${money(r.eyelets)}` : null,
    r.extra ? `Extra: ${money(r.extra)}` : null,
    `Total: ${money(r.total)}`,
  ].filter(Boolean).join('\n');

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHead title="Size and rate" meta="Panaflex, banners, stickers, vinyl: anything priced by area" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Select id="a-product" className="sm:col-span-2" label="Product (for the order)" options={products.map((p) => [p.slug, p.name])} value={f.product} onChange={(e) => set({ product: e.target.value })} />
          <NumField id="a-w" label="Width" value={f.width} onChange={(v) => set({ width: v })} />
          <NumField id="a-h" label="Height" value={f.height} onChange={(v) => set({ height: v })} />
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium">Measured in</p>
            <Segmented label="Unit" value={f.unit} onChange={(v) => set({ unit: v })} options={[['ft', 'Feet'], ['in', 'Inches'], ['m', 'Metres'], ['cm', 'Centimetres']]} />
          </div>
          <NumField id="a-pcs" label="Pieces" step="1" value={f.pieces} onChange={(v) => set({ pieces: v })} />
          <NumField id="a-rate" label="Rate per sq ft" value={f.rate} onChange={(v) => set({ rate: v })} />
          <NumField id="a-min" label="Minimum sq ft per piece" hint="0 for none" value={f.minSqft} onChange={(v) => set({ minSqft: v })} />
          <NumField id="a-extra" label="Extra charges" hint="frame, fitting, delivery" value={f.extra} onChange={(v) => set({ extra: v })} />
          <NumField id="a-eye" label="Eyelets per piece" step="1" value={f.eyeletsPerPiece} onChange={(v) => set({ eyeletsPerPiece: v })} />
          <NumField id="a-eyep" label="Price per eyelet" value={f.eyeletPrice} onChange={(v) => set({ eyeletPrice: v })} />
        </div>
      </Card>
      <ResultCard title="Area price" total={r.total} sub={`${r.sqft.toFixed(1)} sq ft · ${money(r.perPiece)} per piece`}
        actions={<>
          <Button variant="primary" icon={ArrowRight} disabled={!billedSqft}
            onClick={() => navigate(startOrderUrl({ product: f.product, qty: billedSqft, price: unitPrice, note: `${num(Number(f.pieces) || 0)} × ${f.width} × ${f.height} ${f.unit}. Quoted ${money(r.total)}.` }))}>
            Start order
          </Button>
          <Button icon={ClipboardCopy} onClick={() => copyText(text)}>Copy for WhatsApp</Button>
        </>}>
        <Leader label={<span className="text-fg-2">Each piece</span>} value={`${r.wFt.toFixed(2)} × ${r.hFt.toFixed(2)} ft = ${r.sqftEach.toFixed(2)} sq ft`} />
        {r.billedEach > r.sqftEach && <Leader label={<span className="text-fg-2">Billed per piece (minimum)</span>} value={`${r.billedEach.toFixed(2)} sq ft`} />}
        <Leader label={<span className="text-fg-2">Total area</span>} value={`${r.sqft.toFixed(2)} sq ft`} />
        <Leader label={<span className="text-fg-2">Printing</span>} value={money(r.printing)} />
        {r.eyelets > 0 && <Leader label={<span className="text-fg-2">Eyelets</span>} value={money(r.eyelets)} />}
        {r.extra > 0 && <Leader label={<span className="text-fg-2">Extra</span>} value={money(r.extra)} />}
        <Leader label="Total" value={money(r.total)} className="font-medium" />
      </ResultCard>
    </div>
  );
}

// ---------- page ----------
const TOOLS = [
  ['quote', 'Job quote', Calculator],
  ['wedding', 'Wedding card', Heart],
  ['sheet', 'Sheet layout', Grid3x3],
  ['area', 'Flex and area', Ruler],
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
        {tool === 'area' && <AreaTool />}
      </div>
    </>
  );
}
