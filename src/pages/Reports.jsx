// Finance report for a period: sales, money collected, expenses, profit and what's still owed.
import { useState } from 'react';
import { BarList, Card, CardHead, PageHeader, Segmented, StatStrip } from '../components/ui.jsx';
import { ErrorState, Loading } from '../components/forms.jsx';
import { useApi } from '../lib/api.js';
import { EXPENSE_LABEL, METHOD_LABEL } from '../lib/shop.js';
import { isoDate, money } from '../lib/format.js';

export function periodRange(period) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const end = new Date(y, m, now.getDate(), 23, 59, 59);
  switch (period) {
    case 'today': return { from: isoDate(now), to: end.toISOString() };
    case 'month': return { from: isoDate(new Date(y, m, 1)), to: end.toISOString() };
    case 'last': return { from: isoDate(new Date(y, m - 1, 1)), to: new Date(y, m, 0, 23, 59, 59).toISOString() };
    case 'year': return { from: isoDate(new Date(y, 0, 1)), to: end.toISOString() };
    default: return {};
  }
}

const PERIODS = [['month', 'This month'], ['last', 'Last month'], ['year', 'This year'], ['all', 'All time']];

export default function Reports() {
  const [period, setPeriod] = useState('month');
  const { data, error, loading, reload } = useApi('/reports/finance', periodRange(period));

  return (
    <>
      <PageHeader title="Reports" meta="Sales, money collected, expenses and profit">
        <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
      </PageHeader>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <Loading /> : (
        <>
          <StatStrip items={[
            { label: 'Sales', value: money(data.sales), note: `${data.orders} orders taken` },
            { label: 'Collected', value: money(data.collected), note: 'advances and payments' },
            { label: 'Expenses', value: money(data.expenses), note: 'stock, rent, salaries…' },
            { label: 'Profit', value: money(data.profit), note: 'collected minus expenses' },
          ]} />

          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-fg-2">Still to collect from customers</p>
              <p className="mt-1 text-[28px] leading-none font-medium tabular-nums">{money(data.outstanding)}</p>
            </div>
            <p className="text-sm text-fg-3">across {data.outstandingOrders} open orders, all time</p>
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHead title="Sales by product" meta="What each kind of work brought in" />
              <div className="mt-6">
                {data.byProduct.length ? (
                  <BarList items={data.byProduct.map((p) => ({ name: `${p.product} · ${p.quantity.toLocaleString('en-US')}`, value: p.revenue }))} format={money} />
                ) : <p className="text-sm text-fg-2">No sales in this period</p>}
              </div>
            </Card>
            <div className="space-y-4">
              <Card>
                <CardHead title="Collected by method" />
                <div className="mt-6">
                  {data.byMethod.length ? <BarList items={data.byMethod.map((m) => ({ name: METHOD_LABEL[m.method] || m.method, value: m.total }))} format={money} />
                    : <p className="text-sm text-fg-2">Nothing collected</p>}
                </div>
              </Card>
              <Card>
                <CardHead title="Expenses by category" />
                <div className="mt-6">
                  {data.expensesByCategory.length ? <BarList items={data.expensesByCategory.map((e) => ({ name: EXPENSE_LABEL[e.category] || e.category, value: e.total }))} format={money} />
                    : <p className="text-sm text-fg-2">No expenses</p>}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  );
}
