import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Phone, Trash2, UserPlus } from 'lucide-react';
import Leader from '../components/Leader.jsx';
import { MorphButton, MorphModal } from '../components/MorphModal.jsx';
import { Avatar, Button, Card, Drawer, EmptyRow, ICON, PageHeader, Pagination, SearchInput, Segmented, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Input, Loading, OrderStatus, Select, Textarea } from '../components/forms.jsx';
import { api, useApi, useDebounced } from '../lib/api.js';
import { CUSTOMER_LABEL, CUSTOMER_TYPES } from '../lib/shop.js';
import { fmtDate, money } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';
import { confirm } from '../lib/confirm.js';
import { useAuth } from '../context/AuthContext.jsx';
import { discardDraft, getDraft, newDraftId, useDraft, useGrowFromBubble } from '../lib/drafts.js';

const PAGE = 15;
const empty = { name: '', phone: '', whatsapp: '', type: 'individual', organization: '', city: '', address: '', notes: '' };

// Kept as a draft while being filled in (see lib/drafts.js)
function CustomerForm({ initial, draftId, onSaved, onCancel }) {
  const [base] = useState(() => Object.fromEntries(Object.keys(empty).map((k) => [k, initial?.[k] ?? empty[k]])));
  const [form, setForm] = useState(() => ({ ...base, ...getDraft(draftId)?.value }));
  const ref = useRef(null);
  useGrowFromBubble(ref);
  useDraft({
    id: draftId, kind: initial?._id ? 'customer-edit' : 'customer', path: `/customers?draft=${draftId}`,
    title: initial?._id ? `Editing ${initial.name}` : form.name || 'New customer',
    subtitle: [form.organization, form.phone].filter(Boolean).join(' · '),
    value: form, empty: base,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    const body = Object.fromEntries(Object.entries(form).filter(([k, v]) => k in empty && v !== ''));
    try {
      const d = initial?._id
        ? await api(`/customers/${initial._id}`, { method: 'PATCH', body })
        : await api('/customers', { method: 'POST', body });
      discardDraft(draftId);
      toast(initial?._id ? 'Customer updated' : `${d.customer.name} added`);
      onSaved(d.customer);
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: err.message });
      play('error');
      setSaving(false);
    }
  };

  return (
    <form ref={ref} onSubmit={save} noValidate className="space-y-4">
      {errors.form && <p className="rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{errors.form}</p>}
      <Input id="cf-name" label="Name" required value={form.name} onChange={set('name')} error={errors.name} autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="cf-phone" label="Phone" type="tel" value={form.phone} onChange={set('phone')} />
        <Input id="cf-wa" label="WhatsApp" type="tel" value={form.whatsapp} onChange={set('whatsapp')} />
        <Select id="cf-type" label="Type" options={CUSTOMER_TYPES} value={form.type} onChange={set('type')} />
        <Input id="cf-org" label="School / business" value={form.organization} onChange={set('organization')} />
        <Input id="cf-city" label="City" value={form.city} onChange={set('city')} />
      </div>
      <Textarea id="cf-addr" label="Address" rows={2} value={form.address} onChange={set('address')} />
      <Textarea id="cf-notes" label="Notes" rows={2} value={form.notes} onChange={set('notes')} />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={() => { discardDraft(draftId); onCancel(); }}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving} data-sound="none">{saving ? 'Saving…' : 'Save customer'}</Button>
      </div>
    </form>
  );
}

function CustomerDetail({ id, onEdit, onDeleted }) {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useApi(`/customers/${id}`);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { customer: c, orders, summary } = data;

  // Only customers without orders can go: their orders and payments keep the accounts right
  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${c.name}?`,
      message: 'This customer will be removed from your list. This cannot be undone.',
      confirmLabel: 'Delete customer',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api(`/customers/${c._id}`, { method: 'DELETE' });
      toast(`${c.name} deleted`);
      onDeleted();
    } catch (err) {
      toast(err.message, { tone: 'error' });
      setBusy(false);
    }
  };
  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar name={c.name} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{c.name}</p>
          <p className="truncate text-sm text-fg-2">{c.organization || CUSTOMER_LABEL[c.type]}</p>
        </div>
        {c.phone && <a href={`tel:${c.phone}`} className="grid size-9 place-items-center rounded-full bg-raised text-fg-2 hover:text-fg" aria-label="Call"><Phone {...ICON} /></a>}
      </div>
      <div className="mt-6 space-y-2 text-sm">
        {c.phone && <Leader label={<span className="text-fg-2">Phone</span>} value={c.phone} valueClassName="font-mono text-xs" />}
        {c.whatsapp && <Leader label={<span className="text-fg-2">WhatsApp</span>} value={c.whatsapp} valueClassName="font-mono text-xs" />}
        {c.city && <Leader label={<span className="text-fg-2">City</span>} value={c.city} />}
        <Leader label={<span className="text-fg-2">Customer since</span>} value={fmtDate(c.createdAt)} />
        <Leader label={<span className="text-fg-2">Orders</span>} value={summary.orders} />
        <Leader label={<span className="text-fg-2">Billed</span>} value={money(summary.billed)} />
        <Leader label={<span className="text-fg-2">Paid</span>} value={money(summary.paid)} valueClassName="text-pos" />
        <Leader label="Still owes" value={money(summary.outstanding)} className="font-medium" valueClassName={summary.outstanding > 0 ? 'text-neg' : ''} />
      </div>
      {c.address && <p className="mt-4 text-sm text-fg-2">{c.address}</p>}
      {c.notes && <p className="mt-2 text-sm whitespace-pre-line text-fg-2">{c.notes}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onEdit}>Edit details</Button>
        {can('owner', 'manager') && (
          <Button size="sm" variant="danger" icon={Trash2} onClick={remove} disabled={busy || orders.length > 0}>Delete customer</Button>
        )}
      </div>
      {can('owner', 'manager') && orders.length > 0 && (
        <p className="mt-2 text-xs text-fg-3">A customer with orders cannot be deleted. Delete their orders first.</p>
      )}
      <h3 className="mt-8 mb-3 text-sm font-medium">Orders</h3>
      {orders.length === 0 ? <p className="text-sm text-fg-2">No orders yet</p> : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-raised/60">
          {orders.map((o) => (
            <li key={o._id}>
              <button type="button" onClick={() => navigate(`/orders?open=${o.orderNo}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-raised">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{o.items.map((it) => it.productName).join(', ')}</p>
                  <p className="font-mono text-xs text-fg-3">{o.orderNo} · {fmtDate(o.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium tabular-nums">{money(o.total)}</p>
                  <p className="text-xs"><OrderStatus status={o.status} /></p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function Customers() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState(null); // { mode: 'view'|'edit'|'new', customer? }
  const term = useDebounced(q);
  useEffect(() => setPage(1), [term, type]);

  useEffect(() => {
    const o = params.get('open');
    if (o) { setPanel({ mode: 'view', id: o }); setParams({}, { replace: true }); }
    // Reopening a draft from its bubble
    const draft = params.get('draft');
    if (draft) {
      setParams({}, { replace: true });
      const editOf = draft.startsWith('customer-edit-') && draft.slice('customer-edit-'.length);
      if (editOf) {
        api(`/customers/${editOf}`).then((d) => setPanel({ mode: 'edit', customer: d.customer, draftId: draft }))
          .catch(() => { discardDraft(draft); toast('That customer no longer exists', { tone: 'error' }); });
      } else setPanel({ mode: 'new', draftId: draft, morph: false }); // grows out of its bubble instead
    }
  }, [params, setParams]);

  const list = useApi('/customers', { q: term, type: type === 'all' ? undefined : type, page, limit: PAGE });
  const customers = list.data?.customers || [];

  const close = () => setPanel(null);
  const saved = (c) => { list.reload(); setPanel({ mode: 'view', id: c._id }); };

  return (
    <>
      <PageHeader title="Customers" meta={list.data ? `${list.data.total} customers` : 'People, schools and businesses who order from you'}>
        <MorphButton id="new-customer" open={panel?.mode === 'new'} icon={UserPlus} onOpen={() => setPanel({ mode: 'new', draftId: newDraftId('customer'), morph: true })}>New customer</MorphButton>
      </PageHeader>

      <Card flush>
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <Segmented label="Filter by type" value={type} onChange={setType} options={[['all', 'All'], ...CUSTOMER_TYPES]} />
          <SearchInput value={q} onChange={setQ} placeholder="Name, phone or school" className="w-full sm:w-72" />
        </div>
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : (
          <Table animKey={`${type}|${page}`} head={<><Th>Customer</Th><Th>Phone</Th><Th>Type</Th><Th>City</Th><Th>Added</Th></>}>
            {customers.map((c) => (
              <tr key={c._id} className={`${TR} cursor-pointer active:bg-raised`} onClick={() => setPanel({ mode: 'view', id: c._id })}>
                <td className={TD}>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={c.name} />
                    <span className="leading-tight"><span className="block font-medium">{c.name}</span>
                      {c.organization && <span className="block text-xs text-fg-3">{c.organization}</span>}</span>
                  </div>
                </td>
                <td className={`${TD} font-mono text-xs text-fg-2`}>{c.phone || '—'}</td>
                <td className={`${TD} text-fg-2`}>{CUSTOMER_LABEL[c.type]}</td>
                <td className={`${TD} text-fg-2`}>{c.city || '—'}</td>
                <td className={`${TD} font-mono text-xs text-fg-3`}>{fmtDate(c.createdAt)}</td>
              </tr>
            ))}
            {customers.length === 0 && <EmptyRow cols={5}>{term ? `No customers match “${term}”` : 'No customers yet. They are added automatically when you take an order.'}</EmptyRow>}
          </Table>
        )}
        {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
      </Card>

      {/* New customer: the button grows into this modal */}
      <MorphModal id="new-customer" open={panel?.mode === 'new'} onClose={close} title="New customer" morph={panel?.morph !== false}
        face={<><UserPlus {...ICON} /> New customer</>}>
        {panel?.mode === 'new' && <CustomerForm key={panel.draftId} draftId={panel.draftId} onSaved={saved} onCancel={close} />}
      </MorphModal>

      <Drawer open={!!panel && panel.mode !== 'new'} onClose={close}
        title={panel?.mode === 'edit' ? 'Edit customer' : 'Customer'}>
        {panel?.mode === 'view' && <CustomerDetail key={panel.id} id={panel.id} onDeleted={() => { close(); list.reload(); }} onEdit={async () => {
          const d = await api(`/customers/${panel.id}`);
          setPanel({ mode: 'edit', customer: d.customer, draftId: `customer-edit-${d.customer._id}` });
        }} />}
        {panel?.mode === 'edit' && (
          <CustomerForm key={panel.draftId} draftId={panel.draftId} initial={panel.customer} onSaved={saved} onCancel={close} />
        )}
      </Drawer>
    </>
  );
}
