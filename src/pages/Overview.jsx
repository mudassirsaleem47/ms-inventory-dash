// What needs attention today at MS Printer.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button, Card, CardHead, EmptyRow, PageHeader, StatStrip, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Loading, OrderStatus } from '../components/forms.jsx';
import OrderDrawer from '../components/OrderDrawer.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../lib/api.js';
import { ORDER_STATUSES } from '../lib/shop.js';
import { dueLabel, fmtDate, money, num } from '../lib/format.js';
import { periodRange } from './Reports.jsx';

const PIPELINE = ORDER_STATUSES.filter((s) => !['delivered', 'cancelled'].includes(s.value));

export default function Overview() {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const [openId, setOpenId] = useState(null);
  const dash = useApi('/reports/dashboard');
  const month = useApi('/reports/finance', periodRange('month'), { enabled: can('owner', 'manager') });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  if (dash.error) return <ErrorState error={dash.error} onRetry={dash.reload} />;
  if (dash.loading && !dash.data) return <Loading />;
  const d = dash.data;
  const m = month.data;
  const open = PIPELINE.reduce((s, x) => s + (d.ordersByStatus[x.value] || 0), 0);

  const refresh = () => { dash.reload(); month.reload(); };

  return (
    <>
      <PageHeader title={`${greeting}, ${user.name.split(' ')[0]}`} meta={today}>
        <Button variant="primary" icon={Plus} onClick={() => navigate('/orders/new')}>New order</Button>
      </PageHeader>

      <StatStrip items={[
        { label: 'Collected today', value: money(d.collectedToday), note: 'advances and payments' },
        { label: 'Orders in progress', value: num(open), note: d.overdueOrders ? `${d.overdueOrders} past due date` : 'none past due' },
        { label: 'Collected this month', value: m ? money(m.collected) : '—', note: m ? `${m.orders} orders taken` : 'owner and manager only' },
        { label: 'Still to collect', value: m ? money(m.outstanding) : '—', note: m ? `on ${m.outstandingOrders} orders` : 'owner and manager only' },
      ]} />

      <Card>
        <CardHead title="Work in the shop" meta="Orders at each step, tap one to see them" />
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {PIPELINE.map((s, i) => (
            <Link key={s.value} to={`/orders?status=${s.value}`}
              className="group rounded-2xl bg-raised/60 p-4 transition-[background-color,transform] duration-150 hover:bg-raised active:scale-[0.98]">
              <p className="font-mono text-xs text-fg-3">{i + 1}</p>
              <p className="mt-2 text-[28px] leading-none font-medium tracking-[-0.015em] tabular-nums">{d.ordersByStatus[s.value] || 0}</p>
              <p className="mt-2 text-sm text-fg-2 group-hover:text-fg">{s.label}</p>
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card flush className="xl:col-span-2">
          <div className="p-6 pb-4">
            <CardHead title="Due in the next 3 days" meta={d.overdueOrders ? `${d.overdueOrders} more already past their due date` : undefined}
              right={<Link to="/orders" className="text-sm text-fg-2 hover:text-fg">All orders</Link>} />
          </div>
          <Table head={<><Th>Order</Th><Th>Customer</Th><Th>Items</Th><Th>Due</Th><Th align="right">Balance</Th><Th>Status</Th></>}>
            {d.dueSoon.map((o) => (
              <tr key={o._id} className={`${TR} cursor-pointer active:bg-raised`} onClick={() => setOpenId(o._id)}>
                <td className={`${TD} font-mono text-xs font-medium`}>{o.orderNo}{o.priority === 'urgent' && <span className="ml-2 font-sans text-neg">Urgent</span>}</td>
                <td className={TD}><p className="font-medium">{o.customer?.name}</p><p className="text-xs text-fg-3">{o.customer?.phone}</p></td>
                <td className={`${TD} max-w-56 truncate text-fg-2`}>{o.items.map((it) => it.productName).join(', ')}</td>
                <td className={TD}><p className="font-mono text-xs">{fmtDate(o.dueDate)}</p><p className="text-xs text-fg-3">{dueLabel(o.dueDate)}</p></td>
                <td className={`${TD} text-right tabular-nums ${o.balance > 0 ? 'text-neg' : 'text-fg-3'}`}>{money(o.balance)}</td>
                <td className={TD}><OrderStatus status={o.status} /></td>
              </tr>
            ))}
            {d.dueSoon.length === 0 && <EmptyRow cols={6}>Nothing due in the next 3 days</EmptyRow>}
          </Table>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHead title="Running low" right={<Link to="/inventory" className="text-sm text-fg-2 hover:text-fg">Inventory</Link>} />
            {d.lowStock.length === 0 ? <p className="mt-4 text-sm text-fg-2">All stock is above its reorder level</p> : (
              <ul className="mt-4 space-y-3">
                {d.lowStock.map((it) => (
                  <li key={it._id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0"><p className="truncate">{it.name}</p><p className="font-mono text-xs text-fg-3">{it.code}</p></div>
                    <p className="shrink-0 text-right"><span className="font-medium text-warn tabular-nums">{num(it.quantity)}</span> <span className="text-xs text-fg-3">{it.unit}</span></p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHead title="Latest orders" />
            <ul className="mt-4 space-y-3">
              {d.recentOrders.map((o) => (
                <li key={o._id}>
                  <button type="button" onClick={() => setOpenId(o._id)} className="flex w-full items-center justify-between gap-3 text-left text-sm">
                    <span className="min-w-0"><span className="block truncate">{o.customer?.name} · {o.items.map((it) => it.productName).join(', ')}</span>
                      <span className="block font-mono text-xs text-fg-3">{o.orderNo} · {fmtDate(o.createdAt)}</span></span>
                    <span className="shrink-0 font-medium tabular-nums">{money(o.total)}</span>
                  </button>
                </li>
              ))}
              {d.recentOrders.length === 0 && <li className="text-sm text-fg-2">No orders yet. <Link to="/orders/new" className="text-accent-ink hover:underline">Take the first one</Link></li>}
            </ul>
          </Card>
        </div>
      </div>

      <OrderDrawer orderId={openId} onClose={() => setOpenId(null)} onChanged={refresh} />
    </>
  );
}
