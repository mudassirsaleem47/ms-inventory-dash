import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button, Card, EmptyRow, PageHeader, Pagination, SearchInput, Segmented, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Loading, OrderStatus } from '../components/forms.jsx';
import OrderDrawer from '../components/OrderDrawer.jsx';
import { useApi, useDebounced } from '../lib/api.js';
import { ORDER_STATUSES } from '../lib/shop.js';
import { dueLabel, fmtDate, money } from '../lib/format.js';

const PAGE = 15;
const OPEN = 'received,designing,proof_sent,approved,printing,ready';

export default function Orders() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(() => params.get('status') || 'open');
  const [q, setQ] = useState(params.get('q') || '');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(params.get('open'));
  const term = useDebounced(q);

  useEffect(() => setPage(1), [status, term]);

  // ?open=MS-2026-0001 from the command palette, new order screen or dashboard
  useEffect(() => {
    const o = params.get('open');
    if (o) {
      setOpenId(o);
      setParams((p) => { const n = new URLSearchParams(p); n.delete('open'); return n; }, { replace: true });
    }
  }, [params, setParams]);

  const counts = useApi('/reports/dashboard');
  const byStatus = counts.data?.ordersByStatus || {};
  const openCount = OPEN.split(',').reduce((s, k) => s + (byStatus[k] || 0), 0);
  const allCount = Object.values(byStatus).reduce((s, n) => s + n, 0);

  const query = {
    page, limit: PAGE, q: term,
    status: status === 'open' ? OPEN : status === 'all' ? undefined : status,
    sort: status === 'open' ? 'due' : undefined,
  };
  const list = useApi('/orders', query);
  const orders = list.data?.orders || [];

  const refresh = () => { list.reload(); counts.reload(); };

  return (
    <>
      <PageHeader title="Orders" meta={counts.data ? `${openCount} in progress · ${allCount} in total` : 'Every job taken at the counter'}>
        <Button variant="primary" icon={Plus} onClick={() => navigate('/orders/new')}>New order</Button>
      </PageHeader>

      <Card flush>
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <Segmented label="Filter by status" value={status} onChange={setStatus}
            options={[
              ['open', 'In progress', openCount],
              ...ORDER_STATUSES.map((s) => [s.value, s.label, byStatus[s.value] || 0]),
              ['all', 'All', allCount],
            ]} />
          <SearchInput value={q} onChange={setQ} placeholder="Order no, customer, phone or design" className="w-full sm:w-72" />
        </div>

        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : (
          <Table animKey={`${status}|${page}`} head={<>
            <Th>Order</Th><Th>Customer</Th><Th>Items</Th><Th>Due</Th>
            <Th align="right">Total</Th><Th align="right">Balance</Th><Th>Status</Th>
          </>}>
            {orders.map((o) => {
              const late = o.dueDate && dueLabel(o.dueDate).includes('late') && !['delivered', 'cancelled'].includes(o.status);
              return (
                <tr key={o._id} className={`${TR} cursor-pointer active:bg-raised`} onClick={() => setOpenId(o._id)}>
                  <td className={TD}>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(o._id); }} className="font-mono text-xs font-medium hover:text-accent-ink">{o.orderNo}</button>
                    <p className="font-mono text-xs text-fg-3">{fmtDate(o.createdAt)}</p>
                  </td>
                  <td className={TD}>
                    <p className="font-medium">{o.customer?.name}</p>
                    <p className="text-xs text-fg-3">{o.customer?.organization || o.customer?.phone}</p>
                  </td>
                  <td className={`${TD} max-w-64`}>
                    <p className="truncate text-fg-2">{o.items.map((it) => `${it.productName}${it.inventoryCode ? ` ${it.inventoryCode}` : ''} × ${it.quantity}`).join(', ')}</p>
                  </td>
                  <td className={TD}>
                    {o.dueDate ? (
                      <>
                        <p className="font-mono text-xs">{fmtDate(o.dueDate)}</p>
                        {!['delivered', 'cancelled'].includes(o.status) && <p className={`text-xs ${late ? 'text-neg' : 'text-fg-3'}`}>{dueLabel(o.dueDate)}</p>}
                      </>
                    ) : <span className="text-fg-3">—</span>}
                  </td>
                  <td className={`${TD} text-right font-medium tabular-nums`}>{money(o.total)}</td>
                  <td className={`${TD} text-right tabular-nums ${o.balance > 0 && o.status !== 'cancelled' ? 'text-neg' : 'text-fg-3'}`}>{money(o.balance)}</td>
                  <td className={TD}>
                    <OrderStatus status={o.status} />
                    {o.priority === 'urgent' && <p className="text-xs text-neg">Urgent</p>}
                  </td>
                </tr>
              );
            })}
            {orders.length === 0 && (
              <EmptyRow cols={7}>{term ? `No orders match “${term}”` : 'No orders here yet. Take the first one with New order.'}</EmptyRow>
            )}
          </Table>
        )}
        {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
      </Card>

      <OrderDrawer orderId={openId} onClose={() => setOpenId(null)} onChanged={refresh} />
    </>
  );
}
