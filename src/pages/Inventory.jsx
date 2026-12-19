// Stock: blank cards by design number, mugs, shirts, shields, paper, ink… Quantities only
// change through movements (purchase in, used/damaged out, adjust after counting).
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackagePlus } from 'lucide-react';
import Leader from '../components/Leader.jsx';
import { Button, Card, Drawer, EmptyRow, PageHeader, Pagination, SearchInput, Segmented, Switch, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Input, Loading, Select } from '../components/forms.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api, useApi, useDebounced } from '../lib/api.js';
import { INVENTORY_CATEGORIES, INVENTORY_LABEL } from '../lib/shop.js';
import { fmtDateTime, money, num } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';

const PAGE = 25;

function MovementForm({ item, onDone }) {
  const [m, setM] = useState({ type: 'in', quantity: '', reason: '', unitCost: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setM((x) => ({ ...x, [k]: e.target.value })); setError(''); };

  const save = async (e) => {
    e.preventDefault();
    const quantity = Number(m.quantity);
    if (!quantity) { setError('Enter a quantity'); play('error'); return; }
    setSaving(true);
    try {
      const d = await api(`/inventory/${item._id}/movements`, {
        method: 'POST',
        body: { type: m.type, quantity, reason: m.reason || (m.type === 'in' ? 'Purchase' : m.type === 'out' ? 'Used' : 'Stock count'), unitCost: m.unitCost ? Number(m.unitCost) : undefined },
      });
      toast(`${item.code} is now ${num(d.item.quantity)} ${item.unit}`);
      setM({ type: m.type, quantity: '', reason: '', unitCost: '' });
      onDone();
    } catch (err) {
      setError(err.message);
      play('error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="rounded-2xl bg-raised/60 p-4">
      <p className="mb-3 text-sm font-medium">Change stock</p>
      <Segmented label="Movement type" value={m.type} onChange={(v) => setM((x) => ({ ...x, type: v }))}
        options={[['in', 'Add (purchase)'], ['out', 'Remove (used / damaged)'], ['adjust', 'Correct after count']]} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Input id="mv-qty" type="number" label={m.type === 'adjust' ? 'Change (+ or −)' : `Quantity (${item.unit})`} value={m.quantity} onChange={set('quantity')} />
        {m.type === 'in' && <Input id="mv-cost" type="number" min="0" label="Cost per unit" placeholder={String(item.costPrice || '')} value={m.unitCost} onChange={set('unitCost')} />}
        <Input id="mv-reason" className={m.type === 'in' ? 'col-span-2' : ''} label="Reason" placeholder={m.type === 'in' ? 'Purchase from…' : m.type === 'out' ? 'Damaged, sample…' : 'Counted on…'} value={m.reason} onChange={set('reason')} />
      </div>
      {error && <p className="mt-2 text-xs text-neg">{error}</p>}
      <Button type="submit" variant="primary" className="mt-3 w-full" disabled={saving} data-sound="none">Save</Button>
    </form>
  );
}

// What an item is sold as: its own product (same name), one of the products, or nothing
const OWN = 'own';
const NOT_SOLD = 'none';
const soldAs = (v) => (v === OWN ? { ownProduct: true } : { product: v === NOT_SOLD ? null : v });
const soldAsOptions = (products) => [[OWN, 'Its own product (same name)'], ...products.map((p) => [p._id, p.name]), [NOT_SOLD, 'Not sold, only used in the shop']];
// Designs belong to the wedding card; paper, ink and packaging are used up, not sold
const soldAsFor = (category, products) => (
  category === 'card' ? products.find((p) => p.inventoryCategory === 'card')?._id || OWN
    : ['paper', 'ink', 'packaging'].includes(category) ? NOT_SOLD : OWN);

function ItemDetail({ id, products, canEdit, onChanged }) {
  const { data, error, loading, reload } = useApi(`/inventory/${id}`);
  const [linking, setLinking] = useState(false);
  const link = async (v) => {
    setLinking(true);
    try {
      const d = await api(`/inventory/${id}`, { method: 'PATCH', body: soldAs(v) });
      toast(d.item.product?.name ? `${d.item.code} is now stock of ${d.item.product.name}` : `${d.item.code} is not sold on orders`);
      reload();
      onChanged();
    } catch (err) {
      toast(err.message, { tone: 'error' });
    } finally {
      setLinking(false);
    }
  };
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { item, movements } = data;
  const attrs = Object.entries(item.attributes || {});
  return (
    <>
      <p className="font-mono text-xs text-fg-3">{item.code} · {INVENTORY_LABEL[item.category]}{item.product?.name ? ` · ${item.product.name}` : ''}</p>
      <div className="mt-3 flex items-end justify-between">
        <p className="text-[28px] leading-none font-medium tabular-nums">{num(item.quantity)} <span className="text-base text-fg-2">{item.unit}</span></p>
        {item.lowStock && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-xs font-medium text-warn">Low stock</span>}
      </div>
      <div className="mt-5 space-y-2 text-sm">
        <Leader label={<span className="text-fg-2">Reorder when at</span>} value={`${num(item.reorderLevel)} ${item.unit}`} />
        <Leader label={<span className="text-fg-2">Cost price</span>} value={money(item.costPrice)} />
        {item.salePrice > 0 && <Leader label={<span className="text-fg-2">Sale price</span>} value={money(item.salePrice)} />}
        {item.supplier && <Leader label={<span className="text-fg-2">Supplier</span>} value={item.supplier} />}
        {attrs.map(([k, v]) => <Leader key={k} label={<span className="text-fg-2 capitalize">{k}</span>} value={v} />)}
      </div>
      {canEdit && (
        <Select id="it-product" className="mt-6" label="Sold as product" hint="shows on new orders" disabled={linking}
          options={soldAsOptions(products)} value={item.product?._id || NOT_SOLD} onChange={(e) => link(e.target.value)} />
      )}
      <div className="mt-6"><MovementForm item={item} onDone={() => { reload(); onChanged(); }} /></div>
      <h3 className="mt-6 mb-2 text-sm font-medium">Stock history</h3>
      <ul className="space-y-2 text-sm">
        {movements.map((mv) => (
          <li key={mv._id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate">{mv.reason || mv.type}{mv.order?.orderNo ? '' : ''}</p>
              <p className="font-mono text-xs text-fg-3">{fmtDateTime(mv.createdAt)}{mv.by?.name ? ` · ${mv.by.name}` : ''}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className={`font-medium tabular-nums ${mv.change > 0 ? 'text-pos' : 'text-neg'}`}>{mv.change > 0 ? '+' : '−'}{num(Math.abs(mv.change))}</p>
              <p className="font-mono text-xs text-fg-3">→ {num(mv.balanceAfter)}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const emptyItem = { code: '', name: '', product: OWN, category: 'other', unit: 'piece', quantity: '', reorderLevel: '', costPrice: '', salePrice: '', supplier: '' };

function NewItemForm({ products, productId, onSaved, onCancel }) {
  const [f, setF] = useState(() => {
    const p = products.find((x) => x._id === productId);
    return p ? { ...emptyItem, product: p._id, unit: p.unit, category: p.inventoryCategory || 'other', salePrice: p.defaultPrice || '' } : emptyItem;
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState(!!productId); // chose "Sold as" themselves
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    const n = (v) => (v === '' ? undefined : Number(v));
    try {
      const d = await api('/inventory', { method: 'POST', body: {
        code: f.code, name: f.name, category: f.category, ...soldAs(f.product), unit: f.unit || 'piece', supplier: f.supplier || undefined,
        quantity: n(f.quantity), reorderLevel: n(f.reorderLevel), costPrice: n(f.costPrice), salePrice: n(f.salePrice),
      } });
      toast(`${d.item.code} added to stock`);
      onSaved(d.item);
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: err.message });
      play('error');
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} noValidate className="space-y-4">
      {errors.form && <p className="rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{errors.form}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="ni-code" label="Code" required placeholder="e.g. WC-1042" value={f.code} onChange={set('code')} error={errors.code} autoFocus />
        <Select id="ni-cat" label="Category" options={INVENTORY_CATEGORIES} value={f.category}
          onChange={(e) => setF((x) => ({ ...x, category: e.target.value, ...(picked ? {} : { product: soldAsFor(e.target.value, products) }) }))} />
      </div>
      <Select id="ni-product" label="Sold as product" hint="shows on new orders" value={f.product}
        options={soldAsOptions(products)}
        onChange={(e) => {
          const p = products.find((x) => x._id === e.target.value);
          setPicked(true);
          setF((x) => ({ ...x, product: e.target.value, ...(p ? { unit: p.unit, category: p.inventoryCategory || x.category, salePrice: x.salePrice || p.defaultPrice || '' } : {}) }));
        }} />
      <Input id="ni-name" label="Name" required placeholder="e.g. Maroon card with gold border" value={f.name} onChange={set('name')} error={errors.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="ni-unit" label="Unit" placeholder="piece, pack, ream…" value={f.unit} onChange={set('unit')} />
        <Input id="ni-qty" label="Opening stock" type="number" min="0" value={f.quantity} onChange={set('quantity')} />
        <Input id="ni-cost" label="Cost price" type="number" min="0" value={f.costPrice} onChange={set('costPrice')} />
        <Input id="ni-sale" label="Sale price" type="number" min="0" value={f.salePrice} onChange={set('salePrice')} />
        <Input id="ni-reorder" label="Reorder when at" type="number" min="0" value={f.reorderLevel} onChange={set('reorderLevel')} />
        <Input id="ni-sup" label="Supplier" value={f.supplier} onChange={set('supplier')} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving} data-sound="none">{saving ? 'Saving…' : 'Add to stock'}</Button>
      </div>
    </form>
  );
}

export default function Inventory() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [category, setCategory] = useState('all');
  const [product, setProduct] = useState(() => params.get('product') || '');
  const productsQ = useApi('/product-types', { all: 'true' });
  const products = productsQ.data?.productTypes || [];
  useEffect(() => { if (params.get('product')) setParams({}, { replace: true }); }, [params, setParams]);
  const [lowOnly, setLowOnly] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState(null); // { mode: 'view', id } | { mode: 'new' }
  const term = useDebounced(q);
  useEffect(() => setPage(1), [category, product, lowOnly, term]);

  const list = useApi('/inventory', { product: product || undefined, category: category === 'all' ? undefined : category, lowStock: lowOnly ? 'true' : undefined, q: term, page, limit: PAGE });
  const items = list.data?.items || [];

  return (
    <>
      <PageHeader title="Inventory" meta="Blank cards, mugs, shirts, shields, paper and ink in the shop">
        {can('owner', 'manager') && <Button variant="primary" icon={PackagePlus} onClick={() => setPanel({ mode: 'new' })}>Add stock item</Button>}
      </PageHeader>

      <Card flush>
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <Segmented label="Filter by category" value={category} onChange={setCategory} options={[['all', 'All'], ...INVENTORY_CATEGORIES]} />
          <div className="flex w-full items-center gap-4 sm:w-auto">
            <label className="flex shrink-0 items-center gap-2 text-sm text-fg-2"><Switch checked={lowOnly} onChange={setLowOnly} label="Only low stock" /> Low stock</label>
            <Select id="inv-product" size="sm" className="w-44" aria-label="Product" placeholder="All products" value={product}
              options={products.filter((p) => p.tracksStock || p.stock).map((p) => [p._id, p.name])} onChange={(e) => setProduct(e.target.value)} />
            <SearchInput value={q} onChange={setQ} placeholder="Code, name or supplier" className="w-full sm:w-64" />
          </div>
        </div>
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : (
          <Table animKey={`${category}|${product}|${lowOnly}|${page}`} head={<>
            <Th>Code</Th><Th>Item</Th><Th>Product</Th><Th align="right">In stock</Th><Th align="right">Cost</Th><Th align="right">Sale price</Th>
          </>}>
            {items.map((it) => (
              <tr key={it._id} className={`${TR} cursor-pointer active:bg-raised`} onClick={() => setPanel({ mode: 'view', id: it._id })}>
                <td className={`${TD} font-mono text-xs font-medium`}>{it.code}</td>
                <td className={TD}><p className="font-medium">{it.name}</p>{it.supplier && <p className="text-xs text-fg-3">{it.supplier}</p>}</td>
                <td className={`${TD} text-fg-2`}>{it.product?.name || <span className="text-fg-3">{INVENTORY_LABEL[it.category]}</span>}</td>
                <td className={`${TD} text-right tabular-nums`}>
                  <span className={it.lowStock ? 'font-medium text-warn' : 'font-medium'}>{num(it.quantity)}</span> <span className="text-xs text-fg-3">{it.unit}</span>
                  {it.lowStock && <p className="text-xs text-warn">reorder at {num(it.reorderLevel)}</p>}
                </td>
                <td className={`${TD} text-right tabular-nums text-fg-2`}>{money(it.costPrice)}</td>
                <td className={`${TD} text-right tabular-nums`}>{it.salePrice ? money(it.salePrice) : '—'}</td>
              </tr>
            ))}
            {items.length === 0 && <EmptyRow cols={6}>{lowOnly ? 'Nothing is running low' : 'No stock items here'}</EmptyRow>}
          </Table>
        )}
        {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
      </Card>

      <Drawer open={!!panel} onClose={() => setPanel(null)} title={panel?.mode === 'new' ? 'New stock item' : 'Stock item'}>
        {panel?.mode === 'view' && <ItemDetail key={panel.id} id={panel.id} products={products} canEdit={can('owner', 'manager')} onChanged={() => { list.reload(); productsQ.reload(); }} />}
        {panel?.mode === 'new' && <NewItemForm products={products} productId={product} onSaved={(it) => { list.reload(); productsQ.reload(); setPanel({ mode: 'view', id: it._id }); }} onCancel={() => setPanel(null)} />}
      </Drawer>
    </>
  );
}
