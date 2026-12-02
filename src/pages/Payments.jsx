import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button, Card, EmptyRow, PageHeader, Pagination, Segmented, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Loading } from '../components/forms.jsx';
import { api, useApi } from '../lib/api.js';
import { METHOD_LABEL, PAYMENT_METHODS } from '../lib/shop.js';
import { download, fmtDate, isoDate, money, toCSV } from '../lib/format.js';
import { toast } from '../lib/toast.js';

const PAGE = 25;

export default function Payments() {
  const navigate = useNavigate();
  const [method, setMethod] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [method]);
  const list = useApi('/payments', { method: method === 'all' ? undefined : method, page, limit: PAGE });
  const payments = list.data?.payments || [];

  const exportCSV = async () => {
    const d = await api('/payments', { query: { method: method === 'all' ? undefined : method, limit: 200 } });
    download('payments.csv', toCSV(d.payments.map((p) => ({
      date: isoDate(p.date), order: p.order?.orderNo || '', customer: p.customer?.name || '', kind: p.kind,
      method: METHOD_LABEL[p.method], amount: p.kind === 'refund' ? -p.amount : p.amount, reference: p.reference || '', receivedBy: p.receivedBy?.name || '',
    }))));
    toast(`Exported ${d.payments.length} payments`);
  };

  return (
    <>
      <PageHeader title="Payments" meta="Every advance and balance received at the counter">
        <Button icon={Download} onClick={exportCSV}>Export CSV</Button>
      </PageHeader>
      <Card flush>
        <div className="p-6 pb-4">
          <Segmented label="Filter by method" value={method} onChange={setMethod} options={[['all', 'All'], ...PAYMENT_METHODS]} />
        </div>
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : (
          <Table animKey={`${method}|${page}`} head={<><Th>Date</Th><Th>Order</Th><Th>Customer</Th><Th>Type</Th><Th>Method</Th><Th align="right">Amount</Th><Th>Received by</Th></>}>
            {payments.map((p) => (
              <tr key={p._id} className={`${TR} ${p.order ? 'cursor-pointer' : ''}`} onClick={() => p.order && navigate(`/orders?open=${p.order.orderNo}`)}>
                <td className={`${TD} font-mono text-xs text-fg-3`}>{fmtDate(p.date)}</td>
                <td className={`${TD} font-mono text-xs`}>{p.order?.orderNo || '—'}</td>
                <td className={TD}>{p.customer?.name || '—'}</td>
                <td className={`${TD} text-fg-2 capitalize`}>{p.kind}</td>
                <td className={`${TD} text-fg-2`}>{METHOD_LABEL[p.method]}</td>
                <td className={`${TD} text-right font-medium tabular-nums ${p.kind === 'refund' ? 'text-neg' : ''}`}>{p.kind === 'refund' ? '−' : '+'}{money(p.amount)}</td>
                <td className={`${TD} text-fg-3`}>{p.receivedBy?.name || '—'}</td>
              </tr>
            ))}
            {payments.length === 0 && <EmptyRow cols={7}>No payments yet</EmptyRow>}
          </Table>
        )}
        {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
