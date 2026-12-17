// Add or edit a product and build its order form: which details to ask, what kind of
// answer each one takes, and which are required. The right side shows the form as the
// counter will see it, live.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X } from 'lucide-react';
import { Button, Card, CardHead, ICON, PageHeader, Switch } from '../components/ui.jsx';
import { ErrorState, Input, Loading, Select, Textarea } from '../components/forms.jsx';
import SpecField, { FIELD_TYPES, groupFields } from '../components/SpecField.jsx';
import { api, useApi } from '../lib/api.js';
import { INVENTORY_CATEGORIES } from '../lib/shop.js';
import { money } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';

let uidSeq = 0;
const uid = () => `f${++uidSeq}`;

// "Bride's father" → "bridesFather"; non-Latin labels fall back to "field"
function keyFromLabel(label) {
  const words = label.normalize('NFKD').replace(/[^a-zA-Z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'field';
  const k = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
  return /^[a-zA-Z]/.test(k) ? k.slice(0, 40) : `f${k}`.slice(0, 40);
}

// Keys stay fixed for fields that already exist (old orders use them); new fields get one from their label
function withKeys(fields) {
  const taken = new Set(fields.filter((f) => !f.isNew).map((f) => f.key));
  return fields.map((f) => {
    if (!f.isNew) return f;
    const base = keyFromLabel(f.label);
    let key = base;
    for (let n = 2; taken.has(key); n += 1) key = `${base}${n}`;
    taken.add(key);
    return { ...f, key };
  });
}

const blankField = (type = 'text') => ({ uid: uid(), isNew: true, key: '', label: '', type, options: [], required: false, group: '', placeholder: '' });
const blankProduct = { name: '', description: '', unit: 'piece', defaultPrice: '', minQuantity: 1, inventoryCategory: '', active: true, fields: [], tracksStock: false, stock: [] };
const blankStock = () => ({ uid: uid(), _id: undefined, code: '', name: '', quantity: '', costPrice: '', salePrice: '', reorderLevel: '' });

function OptionsEditor({ options, onChange, error, id }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const parts = draft.split(',').map((s) => s.trim()).filter(Boolean).filter((p) => !options.includes(p));
    if (parts.length) onChange([...options, ...parts]);
    setDraft('');
  };
  return (
    <div className="sm:col-span-2">
      <p className="mb-2 text-sm font-medium">Choices<span className="text-neg"> *</span></p>
      <div className="flex flex-wrap items-center gap-2">
        {options.map((o) => (
          <span key={o} className="inline-flex h-8 animate-fade items-center gap-1 rounded-full bg-raised pr-1 pl-3 text-sm">
            {o}
            <button type="button" onClick={() => onChange(options.filter((x) => x !== o))} aria-label={`Remove ${o}`}
              className="grid size-6 place-items-center rounded-full text-fg-3 hover:bg-line-strong hover:text-fg"><X className="size-3.5" strokeWidth={1.5} /></button>
          </span>
        ))}
        <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} onBlur={add}
          placeholder={options.length ? 'Add another…' : 'Type a choice and press Enter'}
          className="h-8 min-w-48 flex-1 rounded-full border border-line-strong bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-[3px] focus:ring-ring" />
      </div>
      {error && <p className="mt-1.5 text-xs text-neg">{error}</p>}
    </div>
  );
}

function FieldCard({ field, index, count, groups, errors, onChange, onMove, onDuplicate, onRemove }) {
  const set = (patch) => onChange({ ...field, ...patch });
  const err = (k) => errors[`fields.${index}.${k}`];
  const hasOptions = ['select', 'multiselect'].includes(field.type);
  const hasPlaceholder = ['text', 'textarea', 'number', 'phone'].includes(field.type);
  return (
    <div className="animate-rise rounded-2xl bg-raised/60 p-4">
      <div className="flex items-start gap-3">
        <span className="mt-3 w-5 shrink-0 text-right font-mono text-xs text-fg-3">{index + 1}</span>
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_180px]">
          <Input id={`fl-${field.uid}`} aria-label="Question" placeholder="Question, e.g. Bride name" value={field.label}
            autoFocus={field.isNew && !field.label} error={err('label')} onChange={(e) => set({ label: e.target.value })} />
          <Select id={`ft-${field.uid}`} aria-label="Answer type" options={FIELD_TYPES} value={field.type}
            onChange={(e) => set({ type: e.target.value })} />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pt-1.5">
          <Button size="icon" variant="ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up"><ArrowUp {...ICON} /></Button>
          <Button size="icon" variant="ghost" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Move down"><ArrowDown {...ICON} /></Button>
          <Button size="icon" variant="ghost" onClick={onDuplicate} aria-label="Duplicate field"><Copy {...ICON} /></Button>
          <Button size="icon" variant="ghost" onClick={onRemove} aria-label="Delete field"><Trash2 {...ICON} /></Button>
        </div>
      </div>
      <div className="mt-3 grid gap-3 pl-8 sm:grid-cols-2">
        {hasOptions && <OptionsEditor id={`fo-${field.uid}`} options={field.options} error={err('options')} onChange={(options) => set({ options })} />}
        <Input id={`fg-${field.uid}`} label="Section" hint="optional" placeholder="e.g. Bride, Events, Printing" list="field-groups"
          value={field.group} onChange={(e) => set({ group: e.target.value })} />
        {hasPlaceholder && <Input id={`fp-${field.uid}`} label="Hint inside the box" hint="optional" value={field.placeholder}
          onChange={(e) => set({ placeholder: e.target.value })} />}
        <label className="flex items-center gap-3 text-sm sm:col-span-2">
          <Switch checked={field.required} onChange={(v) => set({ required: v })} label="Required" />
          <span><span className="font-medium">Required</span> <span className="text-fg-3">· the order can't be saved without it</span></span>
        </label>
      </div>
      {groups.length > 0 && <datalist id="field-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>}
    </div>
  );
}

// The product's stock, asked right on its form: each design / size / colour with how many
// are in the shop, what they cost us, what we sell them for, and when to buy more.
function StockEditor({ product, onChange, errors }) {
  const rows = product.stock;
  const unit = product.unit || 'piece';
  const set = (row, patch) => onChange({ stock: rows.map((x) => (x.uid === row.uid ? { ...x, ...patch } : x)) });
  const total = rows.reduce((n, x) => n + (Number(x.quantity) || 0), 0);
  const value = rows.reduce((n, x) => n + (Number(x.quantity) || 0) * (Number(x.costPrice) || 0), 0);
  return (
    <Card>
      <CardHead title="Stock" meta="What this product has in the shop. Orders of it pick from this list, and printing takes it out of stock." />
      <label className="mt-4 flex items-center gap-3 text-sm">
        <Switch checked={product.tracksStock} onChange={(v) => onChange({ tracksStock: v, ...(v && !rows.length ? { stock: [blankStock()] } : {}) })} label="Keep stock of this product" />
        <span><span className="font-medium">Keep stock of this product</span> <span className="text-fg-3">· e.g. card designs, mug colours, shirt sizes</span></span>
      </label>

      {product.tracksStock && (
        <div className="mt-5 animate-rise">
          <div className="hidden grid-cols-[7rem_minmax(0,1.6fr)_6.5rem_6rem_6rem_6rem_2.25rem] gap-2 px-1 pb-2 text-xs font-medium text-fg-3 lg:grid">
            <span>Code</span><span>What it is</span><span>In stock ({unit})</span><span>Our cost</span><span>Sale price</span><span>Low at</span><span />
          </div>
          <ul className="space-y-2">
            {rows.map((x, i) => (
              <li key={x.uid} className="grid animate-rise grid-cols-2 items-start gap-2 rounded-2xl bg-raised/50 p-3 lg:grid-cols-[7rem_minmax(0,1.6fr)_6.5rem_6rem_6rem_6rem_2.25rem] lg:bg-transparent lg:p-0">
                <Input id={`st-code-${i}`} aria-label="Code" placeholder="1663, RED-L…" value={x.code} error={errors[`stock.${i}.code`]}
                  onChange={(e) => set(x, { code: e.target.value.toUpperCase() })} />
                <Input id={`st-name-${i}`} aria-label="What it is" placeholder="Maroon card, gold border" value={x.name} error={errors[`stock.${i}.name`]}
                  onChange={(e) => set(x, { name: e.target.value })} />
                {x._id ? (
                  <p className="flex h-11 items-center gap-1 px-1 text-sm tabular-nums" title="Change stock from the Inventory page (purchase, used, count)">
                    <span className={`font-medium ${Number(x.quantity) <= Number(x.reorderLevel || 0) ? 'text-warn' : ''}`}>{Number(x.quantity).toLocaleString('en-US')}</span>
                    <span className="text-xs text-fg-3">{unit}</span>
                  </p>
                ) : (
                  <Input id={`st-qty-${i}`} aria-label={`In stock (${unit})`} type="number" min="0" placeholder="0" value={x.quantity} onChange={(e) => set(x, { quantity: e.target.value })} />
                )}
                <Input id={`st-cost-${i}`} aria-label="Our cost per unit" type="number" min="0" step="any" placeholder="Cost" value={x.costPrice} onChange={(e) => set(x, { costPrice: e.target.value })} />
                <Input id={`st-sale-${i}`} aria-label="Sale price per unit" type="number" min="0" step="any" placeholder={String(product.defaultPrice || 'Price')} value={x.salePrice} onChange={(e) => set(x, { salePrice: e.target.value })} />
                <Input id={`st-low-${i}`} aria-label="Warn when stock falls to" type="number" min="0" placeholder="Low at" value={x.reorderLevel} onChange={(e) => set(x, { reorderLevel: e.target.value })} />
                <Button size="icon" variant="ghost" className="mt-1" aria-label={`Remove ${x.code || 'this item'}`}
                  onClick={() => onChange({ stock: rows.filter((y) => y.uid !== x.uid) })}><Trash2 {...ICON} /></Button>
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-fg-2">No stock yet. Add the first design, size or colour.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button icon={Plus} onClick={() => onChange({ stock: [...rows, blankStock()] })}>Add stock item</Button>
            {rows.length > 0 && <span className="text-xs text-fg-3">{rows.length} item{rows.length === 1 ? '' : 's'} · {total.toLocaleString('en-US')} {unit} · worth {money(value)} at cost</span>}
          </div>
          <p className="mt-3 text-xs text-fg-3">New items start with the stock you enter. After that, stock changes on the Inventory page (purchase in, used, counted), so its history stays right. Removing an item hides it; its history is kept.</p>
        </div>
      )}
    </Card>
  );
}

function Preview({ product }) {
  const [values, setValues] = useState({});
  const groups = groupFields(product.fields.filter((f) => f.label || f.type));
  return (
    <Card className="xl:sticky xl:top-20">
      <CardHead title="Order form preview" meta="How the counter will see this product" />
      <div className="mt-5 rounded-2xl bg-raised/40 p-4">
        <p className="text-sm font-medium">Item · {product.name || 'New product'}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input id="pv-qty" label={`Quantity (${product.unit || 'piece'})`} required type="number"
            hint={Number(product.minQuantity) > 1 ? `minimum ${product.minQuantity}` : undefined} placeholder={String(product.minQuantity || 1)} />
          <Input id="pv-price" label={`Price per ${product.unit || 'piece'}`} type="number" placeholder={String(product.defaultPrice || 0)} />
          {product.tracksStock && product.stock.some((x) => x.code) && (
            <Select id="pv-stock" className="sm:col-span-2" label="From stock" placeholder="Choose from stock" value=""
              options={product.stock.filter((x) => x.code).map((x) => [x.code, `${x.code} · ${x.name || '—'}${x.salePrice ? ` · ${money(Number(x.salePrice))}` : ''}`])} onChange={() => {}} />
          )}
        </div>
        {groups.length === 0 && <p className="mt-5 text-sm text-fg-3">Add questions on the left and they appear here.</p>}
        {groups.map(([group, fields]) => (
          <fieldset key={group || 'details'} className="mt-5">
            <legend className="mb-3 text-xs font-medium text-fg-3">{group || 'Details'}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <SpecField key={f.uid} id={`pv-${f.uid}`} field={f} value={values[f.uid]} onChange={(v) => setValues((x) => ({ ...x, [f.uid]: v }))} />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="mt-3 text-xs text-fg-3">
        {product.fields.filter((f) => f.required).length} required · {product.fields.length} questions{product.defaultPrice ? ` · usual price ${money(Number(product.defaultPrice))}` : ''}
      </p>
    </Card>
  );
}

export default function ProductEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const existing = useApi(isNew ? null : `/product-types/${id}`, undefined, { enabled: !isNew });
  const others = useApi('/product-types', { all: 'true' });
  const [product, setProduct] = useState(isNew ? blankProduct : null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const dirty = useRef(false);

  useEffect(() => {
    const t = existing.data?.productType;
    if (!t) return;
    setProduct({
      name: t.name, description: t.description || '', unit: t.unit, defaultPrice: t.defaultPrice ?? '', minQuantity: t.minQuantity,
      inventoryCategory: t.inventoryCategory || '', active: t.active,
      tracksStock: !!t.tracksStock || (existing.data.stock || []).length > 0,
      stock: (existing.data.stock || []).map((x) => ({ uid: uid(), _id: x._id, code: x.code, name: x.name, quantity: x.quantity, costPrice: x.costPrice ?? '', salePrice: x.salePrice || '', reorderLevel: x.reorderLevel || '' })),
      fields: t.fields.map((f) => ({ uid: uid(), isNew: false, key: f.key, label: f.label, type: f.type, options: f.options || [], required: !!f.required, group: f.group || '', placeholder: f.placeholder || '' })),
    });
  }, [existing.data]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const update = (patch) => { dirty.current = true; setProduct((p) => ({ ...p, ...patch })); };
  const setFields = (fn) => { dirty.current = true; setProduct((p) => ({ ...p, fields: fn(p.fields) })); setErrors({}); };
  const groups = useMemo(() => [...new Set((product?.fields || []).map((f) => f.group).filter(Boolean))], [product]);

  if (!isNew && existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (!product) return <Loading />;

  const copyFrom = (typeId) => {
    const t = others.data?.productTypes.find((x) => x._id === typeId);
    if (!t) return;
    setFields((cur) => [...cur, ...t.fields.map((f) => ({ ...blankField(f.type), label: f.label, options: f.options || [], required: !!f.required, group: f.group || '', placeholder: f.placeholder || '' }))]);
    toast(`Copied ${t.fields.length} questions from ${t.name}`);
  };

  const save = async (e) => {
    e.preventDefault();
    const er = {};
    if (product.name.trim().length < 2) er.name = 'Give the product a name';
    product.fields.forEach((f, i) => {
      if (!f.label.trim()) er[`fields.${i}.label`] = 'Write the question';
      if (['select', 'multiselect'].includes(f.type) && !f.options.length) er[`fields.${i}.options`] = 'Add at least one choice';
    });
    const stockRows = product.tracksStock ? product.stock.filter((x) => x.code.trim() || x.name.trim() || x.quantity !== '') : [];
    const codes = stockRows.map((x) => x.code.trim().toUpperCase());
    stockRows.forEach((x, i) => {
      const at = product.stock.indexOf(x);
      if (!x.code.trim()) er[`stock.${at}.code`] = 'Enter a code';
      else if (codes.indexOf(codes[i]) !== i) er[`stock.${at}.code`] = 'Listed twice';
      if (!x.name.trim()) er[`stock.${at}.name`] = 'What is it?';
    });
    if (Object.keys(er).length) { setErrors(er); setFormError('Please fill in the highlighted fields'); play('error'); return; }

    const fields = withKeys(product.fields).map((f) => ({
      key: f.key, label: f.label.trim(), type: f.type, required: f.required,
      options: ['select', 'multiselect'].includes(f.type) ? f.options : [],
      group: f.group.trim() || undefined, placeholder: f.placeholder.trim() || undefined,
    }));
    const body = {
      name: product.name.trim(), description: product.description.trim() || undefined, unit: product.unit.trim() || 'piece',
      defaultPrice: Number(product.defaultPrice) || 0, minQuantity: Math.max(1, Number(product.minQuantity) || 1),
      inventoryCategory: product.inventoryCategory || '', active: product.active, fields,
      tracksStock: product.tracksStock,
      ...(product.tracksStock ? { stock: stockRows.map((x) => ({
        ...(x._id ? { _id: x._id } : { quantity: Number(x.quantity) || 0 }),
        code: x.code.trim(), name: x.name.trim(),
        costPrice: Number(x.costPrice) || 0, salePrice: x.salePrice === '' ? Number(product.defaultPrice) || 0 : Number(x.salePrice) || 0,
        reorderLevel: Number(x.reorderLevel) || 0,
      })) } : {}),
    };
    setSaving(true);
    setFormError('');
    try {
      const d = isNew ? await api('/product-types', { method: 'POST', body }) : await api(`/product-types/${id}`, { method: 'PATCH', body });
      dirty.current = false;
      toast(`${d.productType.name} ${isNew ? 'added' : 'saved'}${d.stock?.length ? ` with ${d.stock.length} stock item${d.stock.length === 1 ? '' : 's'}` : ''}`);
      navigate('/products');
    } catch (err) {
      const fe = { ...(err.fieldErrors || {}) };
      Object.keys(fe).forEach((k) => { const m = /^stock\.(\d+)\.(\w+)$/.exec(k); if (m) { const at = product.stock.indexOf(stockRows[Number(m[1])]); fe[`stock.${at}.${m[2]}`] = fe[k]; if (String(at) !== m[1]) delete fe[k]; } });
      setErrors(fe);
      setFormError(err.message);
      play('error');
      setSaving(false);
    }
  };

  const otherTypes = (others.data?.productTypes || []).filter((t) => t._id !== id && t.fields.length);

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <PageHeader title={isNew ? 'New product' : `Edit ${existing.data?.productType?.name || 'product'}`} meta="What it is, its price, and the questions its orders must answer">
        <Button variant="ghost" onClick={() => navigate('/products')}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving} data-sound="none">{saving ? 'Saving…' : 'Save product'}</Button>
      </PageHeader>

      {formError && <div role="alert" className="animate-rise rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{formError}</div>}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Card>
            <CardHead title="Product" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input id="p-name" className="sm:col-span-2" label="Name" required placeholder="e.g. Panaflex banner, Sticker, Letterhead"
                value={product.name} error={errors.name} onChange={(e) => update({ name: e.target.value })} autoFocus={isNew} />
              <Input id="p-unit" label="Sold per" placeholder="piece, card, sq ft, set…" value={product.unit} onChange={(e) => update({ unit: e.target.value })} />
              <Input id="p-price" label={`Usual price per ${product.unit || 'piece'}`} type="number" min="0" hint="Rs; 0 if it's quoted each time"
                value={product.defaultPrice} onChange={(e) => update({ defaultPrice: e.target.value })} />
              <Input id="p-min" label="Minimum quantity" type="number" min="1" value={product.minQuantity} onChange={(e) => update({ minQuantity: e.target.value })} />
              <Select id="p-stock" label="Stock group" hint="for the Inventory page" placeholder="Other" options={INVENTORY_CATEGORIES}
                value={product.inventoryCategory} onChange={(e) => update({ inventoryCategory: e.target.value })} />
              <Textarea id="p-desc" className="sm:col-span-2" label="Description" hint="optional" rows={2}
                value={product.description} onChange={(e) => update({ description: e.target.value })} />
              <label className="flex items-center gap-3 text-sm sm:col-span-2">
                <Switch checked={product.active} onChange={(v) => update({ active: v })} label="Show on new orders" />
                <span><span className="font-medium">Show on new orders</span> <span className="text-fg-3">· turn off to hide it without losing old orders</span></span>
              </label>
            </div>
          </Card>

          <StockEditor product={product} errors={errors} onChange={(patch) => { update(patch); setErrors({}); }} />

          <Card>
            <CardHead title="Order form" meta="The questions asked when someone orders this. Mark the ones that must be answered as required."
              right={otherTypes.length > 0 && (
                <Select id="copy-from" aria-label="Copy questions from another product" placeholder="Copy questions from…" value=""
                  options={otherTypes.map((t) => [t._id, `${t.name} (${t.fields.length})`])} onChange={(e) => copyFrom(e.target.value)} />
              )} />
            <div className="mt-5 space-y-3">
              {product.fields.length === 0 && (
                <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-fg-2">
                  No questions yet. Add the first one below, for example "Name to print".
                </p>
              )}
              {product.fields.map((f, i) => (
                <FieldCard key={f.uid} field={f} index={i} count={product.fields.length} groups={groups} errors={errors}
                  onChange={(next) => setFields((list) => list.map((x) => (x.uid === f.uid ? next : x)))}
                  onMove={(dir) => setFields((list) => {
                    const copy = [...list];
                    const j = i + dir;
                    [copy[i], copy[j]] = [copy[j], copy[i]];
                    return copy;
                  })}
                  onDuplicate={() => setFields((list) => {
                    const copy = [...list];
                    copy.splice(i + 1, 0, { ...f, uid: uid(), isNew: true, label: `${f.label} (copy)` });
                    return copy;
                  })}
                  onRemove={() => setFields((list) => list.filter((x) => x.uid !== f.uid))} />
              ))}
            </div>
            <div className="mt-5">
              <p className="mb-2 text-xs text-fg-3">Add a question</p>
              <div className="flex flex-wrap gap-2">
                {FIELD_TYPES.map(([type, label]) => (
                  <Button key={type} size="sm" variant="soft" icon={Plus} onClick={() => setFields((list) => [...list, blankField(type)])}>
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            {!isNew && product.fields.some((f) => !f.isNew) && (
              <p className="mt-4 text-xs text-fg-3">Removing a question only affects new orders. Old orders keep the answers they were saved with.</p>
            )}
          </Card>
        </div>

        <Preview product={product} />
      </div>
    </form>
  );
}

