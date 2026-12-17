// One order in the side panel: its custom details, totals, the next steps in the status
// flow, payments and history.
import { confirm } from '../lib/confirm.js';
import { useState } from 'react';
import { FileText, PackagePlus, PencilLine, Phone, Trash2, Undo2 } from 'lucide-react';
import BillPreview from './BillPreview.jsx';
import TookMoreDialog, { MORPH, tookMoreId } from './TookMoreDialog.jsx';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Leader from './Leader.jsx';
import LinkedFiles from './LinkedFiles.jsx';
import { Avatar, Button, Drawer, ICON } from './ui.jsx';
import { ErrorState, Input, Loading, OrderStatus, Select } from './forms.jsx';
import { api, useApi } from '../lib/api.js';
import { NEXT_STATUSES, PAYMENT_METHODS, METHOD_LABEL, STATUS } from '../lib/shop.js';
import { dueLabel, fmtDate, fmtDateTime, money } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';

function specValue(field, v) {
  if (v === undefined || v === null || v === '') return null;
  if (field?.type === 'date') return fmtDate(v);
  if (field?.type === 'checkbox') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

function ItemCard({ item, onTakeBack }) {
  const fields = item.productType?.fields || [];
  const known = new Set(fields.map((f) => f.key));
  // Answers to questions removed from the product later are still shown, with a readable name
  const extra = Object.keys(item.specs || {}).filter((k) => !known.has(k))
    .map((k) => ({ key: k, label: k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()), type: typeof item.specs[k] === 'boolean' ? 'checkbox' : 'text' }));
  const rows = [...fields, ...extra]
    .map((f) => [f, specValue(f, item.specs?.[f.key])])
    .filter(([, v]) => v !== null);
  return (
    <div className={`rounded-2xl p-4 ${item.addedAt ? 'bg-gold/8 ring-1 ring-gold/25' : 'bg-raised/60'}`}>
      {item.addedAt && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-gold-ink">
            Added later · {fmtDateTime(item.addedAt)}{item.addedBy?.name ? ` · ${item.addedBy.name}` : ''}
          </p>
          {onTakeBack && (
            <button type="button" onClick={onTakeBack} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-fg-3 hover:bg-raised hover:text-neg">
              <Undo2 className="size-3.5" strokeWidth={1.75} /> Take off
            </button>
          )}
        </div>
      )}
      {item.addNote && <p className="mb-2 text-xs text-fg-2">“{item.addNote}”</p>}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{item.productName}</p>
          {item.inventoryCode && <p className="font-mono text-xs text-fg-3">Design / stock {item.inventoryCode}</p>}
        </div>
        <p className="shrink-0 text-right text-sm tabular-nums">
          <span className="text-fg-2">{item.quantity} × {money(item.unitPrice)}</span><br />
          <span className="font-medium">{money(item.total)}</span>
        </p>
      </div>
      {item.description && <p className="mt-2 text-sm text-fg-2">{item.description}</p>}
      {rows.length > 0 && (
        <div className="mt-3 space-y-1.5 text-sm">
          {rows.map(([f, v]) => (
            <Leader key={f.key} label={<span className="text-fg-2">{f.label}</span>} value={v} valueClassName="text-right" />
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrderDrawer({ orderId, onClose, onChanged }) {
  const { data, error, loading, reload } = useApi(orderId ? `/orders/${orderId}` : null, undefined, { enabled: !!orderId });
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState({ amount: '', method: 'cash' });
  const [payError, setPayError] = useState('');
  const { can } = useAuth();
  const navigate = useNavigate();
  const [bill, setBill] = useState(false);
  const [more, setMore] = useState(null); // the button's size while it is grown into the Took more sheet

  const order = data?.order;
  const payments = data?.payments || [];

  const takeBack = async (it) => {
    const ok = await confirm({
      title: `Take ${it.quantity} × ${it.productName} off this order?`,
      message: `The total goes down by ${money(it.total)}.${order.stockDeducted && it.inventoryCode ? ' Its stock goes back.' : ''}`,
      confirmLabel: 'Take off', tone: 'danger',
    });
    if (!ok) return;
    try {
      await api(`/orders/${order._id}/items/${it._id}`, { method: 'DELETE' });
      toast(`Took ${it.quantity} × ${it.productName} off ${order.orderNo}`);
      await reload();
      onChanged?.();
    } catch (err) {
      toast(err.message, { tone: 'error' });
      play('error');
    }
  };

  const move = async (status) => {
    setBusy(true);
    try {
      await api(`/orders/${order._id}/status`, { method: 'POST', body: { status } });
      toast(`${order.orderNo} moved to ${STATUS[status].label}`);
      await reload();
      onChanged?.();
    } catch (err) {
      toast(err.message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete order ${order.orderNo}?`,
      message: `The order for ${order.customer?.name || 'this customer'} will be removed. This cannot be undone.`,
      details: [
        payments.length && `Its ${payments.length} payment${payments.length > 1 ? 's' : ''} (${money(order.paid)}) will also be removed from collections and reports.`,
        order.stockDeducted && 'The stock it used will go back into inventory.',
      ],
      confirmLabel: 'Delete order',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api(`/orders/${order._id}`, { method: 'DELETE' });
      toast(`Order ${order.orderNo} deleted`);
      onChanged?.();
      onClose();
    } catch (err) {
      toast(err.message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const addPayment = async (e) => {
    e.preventDefault();
    const amount = Number(pay.amount || order.balance);
    if (!amount || amount <= 0) { setPayError('Enter an amount'); play('error'); return; }
    setBusy(true);
    setPayError('');
    try {
      await api(`/orders/${order._id}/payments`, { method: 'POST', body: { amount, method: pay.method } });
      toast(`${money(amount)} received for ${order.orderNo}`);
      setPay({ amount: '', method: pay.method });
      await reload();
      onChanged?.();
    } catch (err) {
      setPayError(err.message);
      play('error');
    } finally {
      setBusy(false);
    }
  };

  const next = order ? NEXT_STATUSES[order.status] || [] : [];
  const forward = next.filter((s) => s !== 'cancelled');
  const canCancel = next.includes('cancelled');

  return (
    <Drawer open={!!orderId} onClose={onClose} title={order ? `Order ${order.orderNo}` : 'Order'}
      footer={order && <>
        {can('owner') && <Button variant="danger" size="icon" disabled={busy} onClick={remove} className="mr-auto size-9" aria-label="Delete order" title="Delete order"><Trash2 {...ICON} /></Button>}
        {order.status !== 'cancelled' && (more ? (
          <span aria-hidden style={{ width: more.width, height: more.height }} className="shrink-0" />
        ) : (
          // The button is the sheet: it grows into the Took more dialog and shrinks back
          <motion.button type="button" layoutId={tookMoreId(order._id)} transition={MORPH} style={{ borderRadius: 999 }}
            onClick={(e) => setMore(e.currentTarget.getBoundingClientRect())}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 bg-surface px-4 text-sm text-fg shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-raised dark:bg-raised dark:shadow-none dark:hover:bg-[#2a2a2d]"
            whileTap={{ scale: 0.96 }}>
            <motion.span layout="position" className="inline-flex items-center gap-2"><PackagePlus {...ICON} /> Took more</motion.span>
          </motion.button>
        ))}
        <Button icon={PencilLine} onClick={() => navigate(`/orders/${order._id}/edit`)}>Edit</Button>
        <Button variant="primary" icon={FileText} onClick={() => setBill(true)}>Bill</Button>
      </>}>
      {loading && !order && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {order && (
        <>
          <div className="flex items-center gap-3">
            <Avatar name={order.customer?.name || '?'} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{order.customer?.name}</p>
              <p className="truncate text-sm text-fg-2">{order.customer?.organization || order.customer?.phone}</p>
            </div>
            {order.customer?.phone && (
              <a href={`tel:${order.customer.phone}`} className="grid size-9 place-items-center rounded-full bg-raised text-fg-2 hover:text-fg" aria-label="Call customer">
                <Phone {...ICON} />
              </a>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <OrderStatus status={order.status} />
            {order.dueDate && (
              <span className={dueLabel(order.dueDate).includes('late') && !['delivered', 'cancelled'].includes(order.status) ? 'text-neg' : 'text-fg-2'}>
                Due {fmtDate(order.dueDate)} · {dueLabel(order.dueDate)}
              </span>
            )}
            {order.priority === 'urgent' && <span className="rounded-full bg-neg/10 px-2.5 py-0.5 text-xs font-medium text-neg">Urgent</span>}
          </div>

          {forward.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-xs text-fg-3">Move to</p>
              <div className="flex flex-wrap gap-2">
                {forward.map((s, i) => (
                  <Button key={s} size="sm" variant={i === 0 ? 'primary' : 'secondary'} disabled={busy} onClick={() => move(s)}>
                    {STATUS[s].label}
                  </Button>
                ))}
                {canCancel && <Button size="sm" variant="danger" disabled={busy} onClick={() => move('cancelled')}>Cancel order</Button>}
              </div>
              {next.includes('printing') && <p className="mt-2 text-xs text-fg-3">Moving to Printing takes the cards / blanks out of stock</p>}
            </div>
          )}

          <div className="mt-6 space-y-3">
            {order.items.map((it) => (
              <ItemCard key={it._id} item={it} onTakeBack={order.status !== 'cancelled' ? () => takeBack(it) : undefined} />
            ))}
          </div>

          <div className="mt-5 space-y-2 text-sm">
            <Leader label={<span className="text-fg-2">Subtotal</span>} value={money(order.subtotal)} />
            {order.discount > 0 && <Leader label={<span className="text-fg-2">Discount</span>} value={`−${money(order.discount)}`} />}
            <Leader label="Total" value={money(order.total)} className="font-medium" />
            <Leader label={<span className="text-fg-2">Paid</span>} value={money(order.paid)} valueClassName="text-pos" />
            <Leader label="Balance" value={money(order.balance)} className="font-medium" valueClassName={order.balance > 0 ? 'text-neg' : ''} />
          </div>

          {order.balance > 0 && order.status !== 'cancelled' && (
            <form onSubmit={addPayment} className="mt-5 rounded-2xl bg-raised/60 p-4">
              <p className="mb-3 text-sm font-medium">Receive payment</p>
              <div className="grid grid-cols-2 gap-3">
                <Input id="pay-amount" type="number" min="1" placeholder={String(order.balance)} value={pay.amount}
                  onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} aria-label="Amount" />
                <Select id="pay-method" options={PAYMENT_METHODS} value={pay.method}
                  onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))} aria-label="Method" />
              </div>
              {payError && <p className="mt-2 text-xs text-neg">{payError}</p>}
              <Button type="submit" variant="primary" className="mt-3 w-full" disabled={busy} data-sound="none">
                Receive {money(Number(pay.amount) || order.balance)}
              </Button>
            </form>
          )}

          {payments.length > 0 && (
            <>
              <h3 className="mt-6 mb-2 text-sm font-medium">Payments</h3>
              <ul className="space-y-1.5 text-sm">
                {payments.map((p) => (
                  <li key={p._id}>
                    <Leader label={<span className="text-fg-2">{fmtDate(p.date)} · {METHOD_LABEL[p.method]}{p.kind === 'advance' ? ' · advance' : ''}{p.kind === 'refund' ? ' · refund' : ''}</span>}
                      value={`${p.kind === 'refund' ? '−' : ''}${money(p.amount)}`} />
                  </li>
                ))}
              </ul>
            </>
          )}

          {order.notes && (
            <>
              <h3 className="mt-6 mb-1 text-sm font-medium">Notes</h3>
              <p className="text-sm whitespace-pre-line text-fg-2">{order.notes}</p>
            </>
          )}

          <h3 className="mt-6 mb-2 text-sm font-medium">Files</h3>
          <LinkedFiles files={order.files || []}
            onAdd={async (paths) => {
              const r = await api(`/orders/${order._id}/files`, { method: 'POST', body: { paths } });
              toast(r.added === 1 ? 'File linked' : `${r.added} files linked`);
              await reload();
            }}
            onRemove={async (f) => {
              try {
                await api(`/orders/${order._id}/files/${f._id}`, { method: 'DELETE' });
                toast(`${f.name} unlinked`);
                await reload();
              } catch (err) { toast(err.message, { tone: 'error' }); }
            }} />

          <h3 className="mt-6 mb-2 text-sm font-medium">History</h3>
          <ol className="space-y-2 text-sm">
            {[...order.statusHistory].reverse().map((h, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-fg-3" />
                <div>
                  <p>{STATUS[h.status]?.label}{h.by?.name ? <span className="text-fg-3"> by {h.by.name}</span> : null}</p>
                  <p className="font-mono text-xs text-fg-3">{fmtDateTime(h.at)}{h.note ? ` · ${h.note}` : ''}</p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      {bill && order && <BillPreview order={order} payments={payments} onClose={() => setBill(false)} />}
      <AnimatePresence>
        {more && order && <TookMoreDialog key="took-more" order={order} onClose={() => setMore(null)} onDone={() => { reload(); onChanged?.(); }} />}
      </AnimatePresence>
    </Drawer>
  );
}
