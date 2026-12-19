// Taking an order at the counter. Pick or add the customer, add one or more items; each
// item's form is built from its product type's fields (a wedding card asks for the card
// design and the couple's details, a shield for the recipient and award…).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, CopyPlus, PackagePlus, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import Leader from '../components/Leader.jsx';
import { Avatar, Button, Card, CardHead, ICON, PageHeader, Segmented } from '../components/ui.jsx';
import { ErrorState, Input, Loading, Select, Textarea } from '../components/forms.jsx';
import SpecField, { groupFields } from '../components/SpecField.jsx';
import LinkedFiles from '../components/LinkedFiles.jsx';
import { MorphModal } from '../components/MorphModal.jsx';
import { motion } from 'motion/react';
import { fileNameOf } from '../lib/fileHelper.js';
import { api, useApi, useDebounced } from '../lib/api.js';
import { CUSTOMER_TYPES, PAYMENT_METHODS } from '../lib/shop.js';
import { fmtDate, fmtDateTime, money, num } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';
import { confirm } from '../lib/confirm.js';
import { discardDraft, getDraft, newDraftId, useDraft, useGrowFromBubble } from '../lib/drafts.js';

let itemSeq = 0;
const newItem = () => ({ key: ++itemSeq, productType: '', inventoryCode: '', quantity: '', unitPrice: '', description: '', specs: {} });

// ---------- Customer ----------
const NEW_CUSTOMER_ID = 'order-new-customer';
const NEW_CUSTOMER_FACE = 'flex items-center gap-3';

// The "New customer" row grows into this modal. Saving adds the customer right away and
// picks them for this order.
function NewCustomerForm({ name, onSaved, onCancel }) {
  const [f, setF] = useState({ name, phone: '', whatsapp: '', type: 'individual', organization: '', city: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined, form: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    e.stopPropagation(); // not the order form around it
    if (f.name.trim().length < 2) { setErrors({ name: 'Enter the customer name' }); play('error'); return; }
    setSaving(true);
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
      const d = await api('/customers', { method: 'POST', body });
      toast(`${d.customer.name} added`);
      onSaved(d.customer);
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: err.message });
      play('error');
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} noValidate className="space-y-4">
      {errors.form && <p className="rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{errors.form}</p>}
      <Input id="nc-name" label="Name" required value={f.name} onChange={set('name')} error={errors.name} autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="nc-phone" label="Phone" type="tel" placeholder="0300-1234567" value={f.phone} onChange={set('phone')} />
        <Input id="nc-wa" label="WhatsApp" type="tel" value={f.whatsapp} onChange={set('whatsapp')} />
        <Select id="nc-type" label="Type" options={CUSTOMER_TYPES} value={f.type} onChange={set('type')} />
        <Input id="nc-org" label="School / business" value={f.organization} onChange={set('organization')} />
        <Input id="nc-city" className="sm:col-span-2" label="City" value={f.city} onChange={set('city')} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving} data-sound="none">{saving ? 'Saving…' : 'Add customer'}</Button>
      </div>
    </form>
  );
}

function CustomerPicker({ value, onChange, errors }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [adding, setAdding] = useState(null); // the typed name, while the New customer modal is open
  const box = useRef(null);
  const listRef = useRef(null);
  const term = useDebounced(q, 200);
  // All customers, latest first; typing narrows it down
  const found = useApi('/customers', { q: term || undefined, limit: 100 }, { enabled: open && !value.id && !value.isNew });
  useEffect(() => setActive(term ? 1 : 0), [term]); // typing: the first match, ready for Enter
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.('[role=dialog]')) setOpen(false); };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);
  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const choose = (c) => { setOpen(false); setQ(''); onChange({ id: c._id, name: c.name, phone: c.phone, organization: c.organization }); };
  // Rendered in every state, so it can still animate away after the new customer is picked
  const modal = (<MorphModal id={NEW_CUSTOMER_ID} open={adding !== null} title="New customer" faceVariant="row"
      face={<span className={NEW_CUSTOMER_FACE}><span className="grid size-7 place-items-center rounded-full bg-accent/10"><UserPlus className="size-4" strokeWidth={1.75} /></span>New customer</span>}
      onClose={() => { setAdding(null); setOpen(true); }}>
      {adding !== null && (
        <NewCustomerForm name={adding} onCancel={() => { setAdding(null); setOpen(true); }}
          onSaved={(c) => { setAdding(null); choose(c); }} />
      )}
    </MorphModal>);

  if (value.id) {
    return (
      <>
      <div className="flex items-center gap-3 rounded-2xl bg-raised/60 p-3">
        <Avatar name={value.name} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{value.name}</p>
          <p className="truncate text-sm text-fg-2">{[value.organization, value.phone].filter(Boolean).join(' · ')}</p>
        </div>
        <Button size="icon" variant="ghost" onClick={() => onChange({})} aria-label="Change customer"><X {...ICON} /></Button>
      </div>
      {modal}
      </>
    );
  }

  if (value.isNew) {
    const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="c-name" label="Name" required value={value.name || ''} onChange={set('name')} error={errors['newCustomer.name']} autoFocus />
          <Input id="c-phone" label="Phone" type="tel" placeholder="0300-1234567" value={value.phone || ''} onChange={set('phone')} />
          <Select id="c-type" label="Type" options={CUSTOMER_TYPES} value={value.type || 'individual'} onChange={set('type')} />
          <Input id="c-org" label="School / business" value={value.organization || ''} onChange={set('organization')} />
        </div>
        <button type="button" onClick={() => onChange({})} className="text-sm text-fg-2 hover:text-fg">Pick an existing customer instead</button>
      </div>
    );
  }

  const results = found.data?.customers || [];
  const total = found.data?.total ?? 0;
  const addNew = () => { setAdding(q.trim()); setOpen(false); };
  const count = results.length + 1; // "New customer" first, then the customers
  const onKey = (e) => {
    if (!open && ['ArrowDown', 'Enter'].includes(e.key)) { e.preventDefault(); setOpen(true); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(count - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (active === 0) addNew(); else if (results[active - 1]) choose(results[active - 1]); }
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
  };

  return (
    <>
    <div ref={box} className="relative">
      <div className="relative">
        <Search {...ICON} className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fg-3" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={onKey}
          placeholder="Choose a customer, or type a name, phone or school" aria-label="Customer"
          role="combobox" aria-expanded={open} aria-controls="customer-list" aria-autocomplete="list"
          className={`h-11 w-full rounded-2xl border bg-surface pr-10 pl-10 text-sm outline-none transition-[border-color,box-shadow] duration-150 focus:border-accent focus:ring-[3px] focus:ring-ring ${errors.customer ? 'border-neg' : 'border-line-strong'}`} />
        <button type="button" tabIndex={-1} onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close the customer list' : 'Show all customers'}
          className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-fg-3 hover:text-fg">
          <ChevronDown {...ICON} className={`size-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {errors.customer && <p className="mt-1.5 text-xs text-neg">{errors.customer}</p>}

      {open && (
        <div className="glass-edge material-thick absolute inset-x-0 top-full z-30 mt-2 origin-top animate-menu overflow-hidden rounded-2xl shadow-[0_12px_32px_rgba(0,0,0,0.14)]">
          <ul ref={listRef} id="customer-list" role="listbox" className="max-h-80 overflow-y-auto overscroll-contain p-1.5">
            {!adding && (
              <motion.li layoutId={NEW_CUSTOMER_ID} style={{ borderRadius: 12 }} data-i={0} role="option" aria-selected={active === 0}
                onPointerEnter={() => setActive(0)} onPointerDown={(e) => e.preventDefault()} onClick={addNew}
                className={`sticky top-0 z-10 mb-1 flex cursor-pointer items-center gap-3 border-b border-line px-3 py-2.5 text-sm font-medium text-accent ${active === 0 ? 'bg-[color-mix(in_oklab,var(--accent)_8%,var(--surface))]' : 'bg-surface'}`}>
                <motion.span layout="position" className={NEW_CUSTOMER_FACE}>
                  <span className="grid size-7 place-items-center rounded-full bg-accent/10"><UserPlus className="size-4" strokeWidth={1.75} /></span>
                  {q.trim() ? `New customer “${q.trim()}”` : 'New customer'}
                </motion.span>
              </motion.li>
            )}
            {found.loading && !found.data && <li className="px-3 py-3 text-sm text-fg-2">Loading customers…</li>}
            {results.map((c, idx) => { const i = idx + 1; return (
              <li key={c._id} data-i={i} role="option" aria-selected={i === active}
                onPointerEnter={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(c)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors duration-100 ${i === active ? 'bg-raised' : ''}`}>
                <Avatar name={c.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.name}</span>
                  <span className="block truncate text-xs text-fg-3">{[c.organization, c.phone].filter(Boolean).join(' · ') || 'No phone saved'}</span>
                </span>
              </li>
            ); })}
            {found.data && results.length === 0 && (
              <li className="px-3 py-3 text-sm text-fg-2">{term ? `No customer found for “${term}”` : 'No customers yet'}</li>
            )}
          </ul>
          {total > results.length && (
            <p className="border-t border-line px-4 py-2 text-xs text-fg-3">Showing {results.length} of {total}. Type to find others.</p>
          )}
        </div>
      )}
    </div>
    {modal}
    </>
  );
}

// ---------- One item ----------
function ItemEditor({ item, index, types, onChange, onRemove, canRemove, errors, idPrefix = 'i', errPrefix = 'items', title, badge }) {
  const type = types.find((t) => t._id === item.productType);
  const usesStock = !!type && (type.tracksStock || !!type.stock || !!type.inventoryCategory);
  const stock = useApi('/inventory', { product: type?._id, category: type?.inventoryCategory || undefined, limit: 200 }, { enabled: usesStock });
  const stockItems = stock.data?.items || [];
  const chosenStock = stockItems.find((s) => s.code === item.inventoryCode);
  const err = (k) => errors[`${errPrefix}.${index}.${k}`];
  const set = (patch) => onChange({ ...item, ...patch });
  // A product with just one stock item of its own: take it from there without asking
  const justPicked = useRef(null);
  const own = stockItems.filter((s) => s.product?._id === type?._id);
  const onlyCode = own.length === 1 ? own[0].code : '';
  useEffect(() => {
    if (!onlyCode || justPicked.current !== type?._id) return;
    justPicked.current = null;
    set({ inventoryCode: onlyCode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyCode, type?._id]);
  const price = item.unitPrice !== '' ? Number(item.unitPrice) : (chosenStock?.salePrice || type?.defaultPrice || 0);

  // Group fields as the product type defines them
  const groups = useMemo(() => groupFields(type?.fields), [type]);

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-medium">{title || 'Item'} {index + 1}{type ? ` · ${type.name}` : ''}</h2>
          {badge}
        </div>
        {canRemove && <Button size="icon" variant="ghost" onClick={onRemove} aria-label={`Remove ${(title || 'item').toLowerCase()} ${index + 1}`}><Trash2 {...ICON} /></Button>}
      </div>

      <div className="mt-4">
        <p className="mb-2 text-sm font-medium">What is the customer ordering?<span className="text-neg"> *</span></p>
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <button key={t._id} type="button" aria-pressed={item.productType === t._id}
              onClick={() => { justPicked.current = t._id; set({ productType: t._id, inventoryCode: '', unitPrice: '', specs: {}, quantity: item.quantity || t.minQuantity }); }}
              className={`h-9 rounded-full px-4 text-sm transition-[background-color,color,transform] duration-150 active:scale-[0.96] ${
                item.productType === t._id ? 'bg-accent text-on-accent' : 'bg-raised text-fg-2 hover:text-fg'
              }`}>
              {t.name}{t.stock && <span className="ml-1.5 text-xs tabular-nums opacity-70">{num(t.stock.quantity)} in stock</span>}
            </button>
          ))}
        </div>
        {err('productType') && <p className="mt-1.5 text-xs text-neg">{err('productType')}</p>}
      </div>

      {type && (
        <div className="animate-rise">
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {usesStock && (
              <Select id={`${idPrefix}${index}-stock`} className="sm:col-span-2"
                label={type.slug === 'wedding-card' ? 'Card design number' : 'From stock'}
                hint={chosenStock ? `${chosenStock.quantity} ${chosenStock.unit} in stock` : undefined}
                placeholder={stock.loading ? 'Loading stock…' : type.slug === 'wedding-card' ? 'Choose the design from the sample book' : 'Not from stock'}
                options={stockItems.map((s) => [s.code, `${s.code} · ${s.name}${s.salePrice ? ` · ${money(s.salePrice)}` : ''}`])}
                value={item.inventoryCode} error={err('inventoryCode')}
                onChange={(e) => set({ inventoryCode: e.target.value, unitPrice: '' })} />
            )}
            <Input id={`${idPrefix}${index}-qty`} label={`Quantity (${type.unit})`} required type="number" min={type.minQuantity}
              hint={type.minQuantity > 1 ? `minimum ${type.minQuantity}` : undefined}
              value={item.quantity} error={err('quantity')}
              onChange={(e) => set({ quantity: e.target.value === '' ? '' : Number(e.target.value) })} />
            <Input id={`${idPrefix}${index}-price`} label={`Price per ${type.unit}`} type="number" min="0"
              placeholder={String(chosenStock?.salePrice || type.defaultPrice || 0)} hint="leave empty for the usual price"
              value={item.unitPrice} onChange={(e) => set({ unitPrice: e.target.value === '' ? '' : Number(e.target.value) })} />
          </div>

          {groups.map(([group, fields]) => (
            <fieldset key={group || 'details'} className="mt-6">
              <legend className="mb-3 text-xs font-medium text-fg-3">{group || 'Details'}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                {fields.map((f) => (
                  <SpecField key={f.key} id={`${idPrefix}${index}-${f.key}`} field={f} value={item.specs[f.key]} error={err(`specs.${f.key}`)}
                    onChange={(v) => set({ specs: { ...item.specs, [f.key]: v } })} />
                ))}
              </div>
            </fieldset>
          ))}

          <Textarea id={`${idPrefix}${index}-desc`} className="mt-6" label="Anything else for this item" rows={2}
            value={item.description} onChange={(e) => set({ description: e.target.value })} />

          <p className="mt-4 text-right text-sm text-fg-2">
            {Number(item.quantity) || 0} × {money(price)} = <span className="font-medium text-fg">{money((Number(item.quantity) || 0) * price)}</span>
          </p>
        </div>
      )}
    </Card>
  );
}

// ---------- The page ----------
// One page for taking a new order (/orders/new) and editing one (/orders/:id/edit). Whatever
// is typed is kept as a draft until the order is saved, so leaving halfway loses nothing.
const EDITABLE_ITEMS = ['received', 'designing', 'proof_sent', 'approved'];
const EMPTY_DETAILS = { dueDate: '', priority: 'normal', discount: '', notes: '' };

function formFromOrder(o) {
  return {
    customer: o.customer ? { id: o.customer._id, name: o.customer.name, phone: o.customer.phone, organization: o.customer.organization } : {},
    items: o.items.map((it) => ({
      key: ++itemSeq, _id: it._id, productType: it.productType?._id || it.productType, inventoryCode: it.inventoryCode || '',
      addedAt: it.addedAt, addedByName: it.addedBy?.name, addNote: it.addNote,
      quantity: it.quantity, unitPrice: it.unitPrice, description: it.description || '', specs: it.specs || {},
    })),
    details: { dueDate: o.dueDate ? String(o.dueDate).slice(0, 10) : '', priority: o.priority || 'normal', discount: o.discount || '', notes: o.notes || '' },
  };
}

// Editing: the customer took more on the same order ("they took 20 shields, now 2 more").
// These are saved as their own lines with the date, so the order shows what came first and
// what was added later. "Same as" copies an item already on the order.
function AddMore({ order, items, extra, setExtra, note, setNote, types, errors, focus }) {
  const ref = useRef(null);
  // Came from the order's "Took more" button: bring this card into view
  useEffect(() => {
    if (focus) setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
  }, [focus]);
  const name = (it) => {
    const t = types.find((x) => x._id === it.productType);
    return t ? `${t.name}${it.inventoryCode ? ` ${it.inventoryCode}` : ''}` : null;
  };
  const sources = items.filter((it) => name(it))
    .filter((it, i, list) => list.findIndex((x) => name(x) === name(it) && x.unitPrice === it.unitPrice) === i);
  const copy = (it) => setExtra((list) => [...list, {
    ...newItem(), productType: it.productType, inventoryCode: it.inventoryCode, unitPrice: it.unitPrice,
    description: it.description, specs: { ...it.specs }, quantity: '',
  }]);
  const later = order.status === 'delivered' ? 'It was delivered, but they can still take more on it.' : '';
  return (
    <div ref={ref} className="scroll-mt-24">
    <Card className={extra.length || focus ? 'ring-1 ring-gold/40' : ''}>
      <CardHead title="Customer took more" meta={`Add what they took later on this order. It's kept apart with today's date, so you can see what they took first and what came after. ${later}`.trim()} />
      {sources.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs text-fg-3">More of the same</p>
          <div className="flex flex-wrap gap-2">
            {sources.map((it) => (
              <Button key={it.key} size="sm" variant="soft" icon={CopyPlus} onClick={() => copy(it)}>{name(it)}</Button>
            ))}
          </div>
        </div>
      )}
      {extra.length > 0 && (
        <div className="mt-5 space-y-4">
          {extra.map((it, i) => (
            <div key={it.key} className="animate-rise">
              <ItemEditor item={it} index={i} types={types} errors={errors} idPrefix="x" errPrefix="extra" title="Added item" canRemove
                badge={<p className="mt-0.5 text-xs text-gold-ink">Will be added today</p>}
                onChange={(next) => setExtra((list) => list.map((x) => (x.key === it.key ? next : x)))}
                onRemove={() => setExtra((list) => list.filter((x) => x.key !== it.key))} />
            </div>
          ))}
          <Input id="extra-note" label="Note" hint="optional" placeholder="e.g. Came back for 2 more, same design" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
      <div className="mt-4"><Button icon={PackagePlus} onClick={() => setExtra((list) => [...list, newItem()])}>Something else</Button></div>
      {order.stockDeducted && extra.some((it) => it.inventoryCode) && (
        <p className="mt-3 text-xs text-fg-3">This order is already past printing, so the added items come out of stock as soon as you save.</p>
      )}
    </Card>
    </div>
  );
}

export default function NewOrder() {
  const { id: editId } = useParams();
  const loaded = useApi(editId ? `/orders/${editId}` : null, undefined, { enabled: !!editId });
  if (editId && loaded.error) return <ErrorState error={loaded.error} onRetry={loaded.reload} />;
  if (editId && !loaded.data) return <Loading label="Loading the order" />;
  return <OrderForm key={editId || 'new'} order={loaded.data?.order} />;
}

function OrderForm({ order }) {
  const navigate = useNavigate();
  const editing = !!order;
  const [params, setParams] = useSearchParams();
  const typesQ = useApi('/product-types');
  const types = typesQ.data?.productTypes || [];

  // Which draft this form writes to: one per order being edited, or a new one per new order
  const [draftId] = useState(() => (editing ? `order-edit-${order._id}` : params.get('draft') || newDraftId('order')));
  useEffect(() => {
    if (!editing && params.get('draft') !== draftId) setParams((p) => { p.set('draft', draftId); return p; }, { replace: true });
  }, [editing, draftId, params, setParams]);

  // What the form starts as; a draft (if any) is laid over it
  const [base] = useState(() => (editing
    ? { ...formFromOrder(order), advance: { amount: '', method: 'cash' }, files: [] }
    : { customer: {}, items: [newItem()], details: EMPTY_DETAILS, advance: { amount: '', method: 'cash' }, files: [] }));
  const [start] = useState(() => {
    const d = getDraft(draftId)?.value;
    if (d?.items) itemSeq = Math.max(itemSeq, ...d.items.map((i) => i.key || 0), ...(d.extra || []).map((i) => i.key || 0));
    return d ? { ...base, ...d } : base;
  });
  const [customer, setCustomer] = useState(start.customer);
  const [items, setItems] = useState(start.items);
  const [details, setDetails] = useState(start.details);
  // Editing: what the customer took later on this order ("2 more"), saved apart with today's date
  const [extra, setExtra] = useState(start.extra || []);
  const [extraNote, setExtraNote] = useState(start.extraNote || '');
  const restoredDraft = start !== base;

  // Coming from a calculator: /orders/new?product=wedding-card&qty=400&price=89&note=…
  const prefilled = useRef(restoredDraft || editing);
  useEffect(() => {
    if (prefilled.current || !types.length) return;
    prefilled.current = true;
    const want = params.get('product');
    const t = want && types.find((x) => x.slug === want || x._id === want);
    if (!t) return;
    const qty = Number(params.get('qty')) || t.minQuantity;
    const price = params.get('price');
    setItems([{ ...newItem(), productType: t._id, inventoryCode: params.get('code') || '', quantity: qty, unitPrice: price ? Number(price) : '' }]);
    if (params.get('note')) setDetails((d) => ({ ...d, notes: params.get('note') }));
    toast(`${t.name} filled in from the calculator`);
  }, [types, params]);
  const [advance, setAdvance] = useState(start.advance);
  const [files, setFiles] = useState(start.files); // design files linked by their path on this computer
  const [orderFiles, setOrderFiles] = useState(order?.files || []); // editing: linked straight away
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const itemsLocked = editing && !EDITABLE_ITEMS.includes(order.status);

  // The bubble at the bottom right, and the form growing out of it when reopened
  const formRef = useRef(null);
  useGrowFromBubble(formRef);
  const typeName = (id) => types.find((t) => t._id === id)?.name;

  // Live totals (the server recalculates and is the source of truth)
  const [stockPrices, setStockPrices] = useState({});
  useEffect(() => {
    const codes = [...items, ...extra].map((i) => i.inventoryCode).filter((c) => c && !(c in stockPrices));
    codes.forEach((code) => api(`/inventory/${encodeURIComponent(code)}`).then((d) => setStockPrices((p) => ({ ...p, [code]: d.item.salePrice }))).catch(() => {}));
  }, [items, extra, stockPrices]);

  const lineTotal = (it) => {
    const t = types.find((x) => x._id === it.productType);
    const price = it.unitPrice !== '' ? Number(it.unitPrice) : (stockPrices[it.inventoryCode] || t?.defaultPrice || 0);
    return (Number(it.quantity) || 0) * price;
  };
  const extraTotal = extra.reduce((s, it) => s + lineTotal(it), 0);
  const subtotal = items.reduce((s, it) => s + lineTotal(it), 0) + extraTotal;
  const discount = Math.min(Number(details.discount) || 0, subtotal);
  const total = subtotal - discount;
  const adv = editing ? 0 : Number(advance.amount) || 0;
  const paid = order?.paid || 0;

  const value = editing ? { customer, items, details, extra, extraNote } : { customer, items, details, advance, files };
  const emptyValue = editing ? { customer: base.customer, items: base.items, details: base.details, extra: [], extraNote: '' } : base;
  useDraft({
    id: draftId, kind: editing ? 'order-edit' : 'order', path: editing ? `/orders/${order._id}/edit` : `/orders/new?draft=${draftId}`,
    title: editing ? `Order ${order.orderNo}${customer.name ? ` · ${customer.name}` : ''}` : customer.name ? `Order for ${customer.name}` : 'New order',
    subtitle: [items.map((i) => typeName(i.productType)).filter(Boolean).join(', '), total ? money(total) : ''].filter(Boolean).join(' · '),
    value, empty: emptyValue,
  });

  const cancel = async () => {
    const changed = JSON.stringify(value) !== JSON.stringify(emptyValue);
    if (changed && !(await confirm({ title: editing ? 'Throw away these changes?' : 'Throw away this order?', message: editing ? `Order ${order.orderNo} stays as it was.` : 'What you typed for this order will be lost.', confirmLabel: 'Throw away' }))) return;
    discardDraft(draftId);
    navigate(editing ? `/orders?open=${order.orderNo}` : '/orders');
  };

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    const er = {};
    if (!customer.id && !customer.isNew) er.customer = 'Pick a customer or add a new one';
    if (customer.isNew && !customer.name?.trim()) er['newCustomer.name'] = 'Enter the customer name';
    items.forEach((it, i) => { if (!it.productType) er[`items.${i}.productType`] = 'Choose what is being ordered'; });
    extra.forEach((it, i) => {
      if (!it.productType) er[`extra.${i}.productType`] = 'Choose what they took';
      if (!(Number(it.quantity) > 0)) er[`extra.${i}.quantity`] = 'How many did they take?';
    });
    if (adv > total) er.advance = 'Advance is more than the total';
    if (editing && total < paid) er.discount = `The total can't be less than what is already paid (${money(paid)})`;
    if (Object.keys(er).length) { setErrors(er); setFormError('Please fill in the highlighted fields'); play('error'); return; }

    const body = {
      ...(customer.id ? { customer: customer.id } : { newCustomer: { name: customer.name.trim(), phone: customer.phone || undefined, type: customer.type || 'individual', organization: customer.organization || undefined } }),
      items: items.map((it) => ({
        ...(it._id ? { _id: it._id } : {}),
        productType: it.productType,
        inventoryCode: it.inventoryCode || undefined,
        quantity: Number(it.quantity) || 0,
        unitPrice: it.unitPrice === '' ? undefined : Number(it.unitPrice),
        description: it.description || undefined,
        specs: Object.fromEntries(Object.entries(it.specs).filter(([, v]) => v !== '' && v !== undefined && !(Array.isArray(v) && !v.length))),
      })),
      priority: details.priority,
      dueDate: details.dueDate || (editing ? null : undefined),
      discount: Number(details.discount) || 0,
      notes: details.notes || undefined,
      ...(!editing && files.length ? { files: files.map((f) => f.path) } : {}),
      ...(adv > 0 ? { advance: { amount: adv, method: advance.method } } : {}),
    };
    if (itemsLocked) delete body.items;
    const extraBody = extra.length ? {
      items: extra.map((it) => ({
        productType: it.productType, inventoryCode: it.inventoryCode || undefined, quantity: Number(it.quantity) || 0,
        unitPrice: it.unitPrice === '' ? undefined : Number(it.unitPrice), description: it.description || undefined,
        specs: Object.fromEntries(Object.entries(it.specs).filter(([, v]) => v !== '' && v !== undefined && !(Array.isArray(v) && !v.length))),
      })),
      note: extraNote.trim() || undefined,
    } : null;

    setSaving(true);
    try {
      let saved;
      if (editing) {
        // A new customer typed in while editing is added first
        if (body.newCustomer) body.customer = (await api('/customers', { method: 'POST', body: body.newCustomer })).customer._id;
        delete body.newCustomer;
        saved = (await api(`/orders/${order._id}`, { method: 'PATCH', body })).order;
        if (extraBody) {
          try {
            saved = (await api(`/orders/${order._id}/add-items`, { method: 'POST', body: extraBody })).order;
          } catch (err) {
            // the rest was saved; show what's wrong with the added things
            const fe = Object.fromEntries(Object.entries(err.fieldErrors || {}).map(([k, v]) => [k.replace(/^items\./, 'extra.'), v]));
            err.fieldErrors = fe;
            err.message = `Other changes were saved, but the added items were not: ${err.message}`;
            throw err;
          }
        }
      } else {
        saved = (await api('/orders', { method: 'POST', body })).order;
      }
      discardDraft(draftId);
      toast(editing ? `Order ${saved.orderNo} updated${extra.length ? `, ${extra.length} item${extra.length === 1 ? '' : 's'} added` : ''}` : `Order ${saved.orderNo} saved`);
      navigate(`/orders?open=${saved.orderNo}`);
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setFormError(err.message);
      play('error');
      setSaving(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (typesQ.loading) return <Loading label="Loading products" />;
  if (typesQ.error) return <ErrorState error={typesQ.error} onRetry={typesQ.reload} />;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-6">
      <PageHeader title={editing ? `Edit order ${order.orderNo}` : 'New order'}
        meta={editing ? 'Change the customer, items, prices or details, then save' : 'Customer, what they want, and the details to print'}>
        <Button variant="ghost" onClick={cancel}>{editing ? 'Cancel changes' : 'Cancel'}</Button>
      </PageHeader>

      {restoredDraft && (
        <div className="animate-rise flex items-center gap-3 rounded-2xl bg-gold/12 px-4 py-3 text-sm">
          <span className="flex-1">Picked up your draft where you left it. It stays saved until you save the order.</span>
        </div>
      )}

      {formError && <div role="alert" className="animate-rise rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{formError}</div>}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card className="relative z-20"> {/* above the cards below, so the customer list can open over them */}
            <CardHead title="Customer" />
            <div className="mt-4"><CustomerPicker value={customer} onChange={setCustomer} errors={errors} /></div>
          </Card>

          {itemsLocked && (
            <p className="rounded-2xl bg-raised px-4 py-3 text-sm text-fg-2">This order is already {order.status === 'cancelled' ? 'cancelled' : 'in printing or done'}, so its items and prices can't change. You can still{order.status === 'cancelled' ? '' : ' add what the customer took later (below), and'} change the customer, date, discount and notes.</p>
          )}
          <fieldset disabled={itemsLocked} className={`space-y-6 ${itemsLocked ? 'opacity-60' : ''}`}>
          {items.map((it, i) => (
            <ItemEditor key={it.key} item={it} index={i} types={types} errors={errors} canRemove={items.length > 1}
              badge={it.addedAt && <p className="mt-0.5 text-xs text-gold-ink">Added later · {fmtDateTime(it.addedAt)}{it.addedByName ? ` · ${it.addedByName}` : ''}{it.addNote ? ` · ${it.addNote}` : ''}</p>}
              onChange={(next) => setItems((list) => list.map((x) => (x.key === it.key ? next : x)))}
              onRemove={() => setItems((list) => list.filter((x) => x.key !== it.key))} />
          ))}
          {!editing && <Button icon={Plus} onClick={() => setItems((list) => [...list, newItem()])}>Add another item</Button>}
          </fieldset>

          {editing && order.status !== 'cancelled' && (
            <AddMore order={order} items={items} extra={extra} setExtra={setExtra} note={extraNote} setNote={setExtraNote} types={types} errors={errors} focus={params.get('more') === '1'} />
          )}

          <Card>
            <CardHead title="Delivery and notes" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input id="due" label="Due date" type="date" value={details.dueDate} onChange={(e) => setDetails((d) => ({ ...d, dueDate: e.target.value }))} />
              <div>
                <p className="mb-2 text-sm font-medium">Priority</p>
                <Segmented label="Priority" value={details.priority} onChange={(v) => setDetails((d) => ({ ...d, priority: v }))}
                  options={[['normal', 'Normal'], ['urgent', 'Urgent']]} />
              </div>
              <Textarea id="notes" className="sm:col-span-2" label="Notes for the designer / press" value={details.notes}
                onChange={(e) => setDetails((d) => ({ ...d, notes: e.target.value }))} />
            </div>
          </Card>

          <Card>
            <CardHead title="Linked files" meta="Design, proof and print files for this order, from this computer or the shop network" />
            <div className="mt-4">
              {editing ? (
                <LinkedFiles files={orderFiles}
                  onAdd={async (paths) => setOrderFiles((await api(`/orders/${order._id}/files`, { method: 'POST', body: { paths } })).order.files)}
                  onRemove={async (f) => { await api(`/orders/${order._id}/files/${f._id}`, { method: 'DELETE' }); setOrderFiles((list) => list.filter((x) => x._id !== f._id)); }} />
              ) : (
                <LinkedFiles files={files}
                  onAdd={async (paths) => setFiles((list) => [...list, ...paths.map((path) => ({ path, name: fileNameOf(path) }))])}
                  onRemove={(f) => setFiles((list) => list.filter((x) => x.path !== f.path))} />
              )}
            </div>
          </Card>
        </div>

        <Card className="xl:sticky xl:top-20">
          <CardHead title="Total" />
          <div className="mt-4 space-y-2 text-sm">
            {items.map((it, i) => {
              const t = types.find((x) => x._id === it.productType);
              return <Leader key={it.key} label={<span className="text-fg-2">{t ? `${t.name}${it.inventoryCode ? ` ${it.inventoryCode}` : ''} × ${Number(it.quantity) || 0}` : `Item ${i + 1}`}{it.addedAt ? <span className="text-xs text-fg-3"> · added {fmtDate(it.addedAt)}</span> : null}</span>} value={money(lineTotal(it))} />;
            })}
            {extra.length > 0 && <p className="pt-2 text-xs font-medium text-gold-ink">Adding now</p>}
            {extra.map((it, i) => {
              const t = types.find((x) => x._id === it.productType);
              return <Leader key={it.key} label={<span className="text-fg-2">+ {t ? `${t.name}${it.inventoryCode ? ` ${it.inventoryCode}` : ''} × ${Number(it.quantity) || 0}` : `Added item ${i + 1}`}</span>} value={money(lineTotal(it))} />;
            })}
          </div>
          <div className="my-4 border-t border-dashed border-line-strong" />
          <Input id="discount" label="Discount" type="number" min="0" placeholder="0" value={details.discount} error={errors.discount}
            onChange={(e) => setDetails((d) => ({ ...d, discount: e.target.value }))} />
          <div className="mt-4 space-y-2 text-sm">
            <Leader label={<span className="text-fg-2">Subtotal</span>} value={money(subtotal)} />
            {discount > 0 && <Leader label={<span className="text-fg-2">Discount</span>} value={`−${money(discount)}`} />}
            <Leader label="Total" value={money(total)} className="text-base font-medium" />
          </div>
          {editing ? (
            <div className="mt-5 space-y-2 text-sm">
              <Leader label={<span className="text-fg-2">Paid so far</span>} value={money(paid)} />
              <Leader label="Balance due" value={money(Math.max(0, total - paid))} className="font-medium" valueClassName={total - paid > 0 ? 'text-neg' : ''} />
              <p className="pt-1 text-xs text-fg-3">Payments are added from the order itself.</p>
            </div>
          ) : (<>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Input id="adv" label="Advance" type="number" min="0" placeholder="0" value={advance.amount} error={errors.advance}
              onChange={(e) => setAdvance((a) => ({ ...a, amount: e.target.value }))} />
            <Select id="adv-method" label="Paid by" options={PAYMENT_METHODS} value={advance.method}
              onChange={(e) => setAdvance((a) => ({ ...a, method: e.target.value }))} />
          </div>
          <div className="mt-4">
            <Leader label="Balance due" value={money(Math.max(0, total - adv))} className="font-medium" valueClassName={total - adv > 0 ? 'text-neg' : ''} />
          </div>
          </>)}
          <Button type="submit" variant="primary" className="mt-6 h-11 w-full" disabled={saving} data-sound="none">
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Save order'}
          </Button>
        </Card>
      </div>
    </form>
  );
}
