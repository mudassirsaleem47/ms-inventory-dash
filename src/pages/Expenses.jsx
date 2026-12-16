import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { discardDraft, getDraft, newDraftId, useDraft, useGrowFromBubble } from '../lib/drafts.js';
import { confirm } from '../lib/confirm.js';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Card, Drawer, EmptyRow, ICON, PageHeader, Pagination, Segmented, TD, TR, Table, Th } from '../components/ui.jsx';
import { ErrorState, Input, Loading, Select, Textarea } from '../components/forms.jsx';
import { api, useApi } from '../lib/api.js';
import { EXPENSE_CATEGORIES, EXPENSE_LABEL, METHOD_LABEL, PAYMENT_METHODS } from '../lib/shop.js';
import { fmtDate, isoDate, money } from '../lib/format.js';
import { toast } from '../lib/toast.js';
import { play } from '../lib/sound.js';

const PAGE = 25;

// Kept as a draft while being filled in (see lib/drafts.js)
function ExpenseForm({ draftId, onSaved, onCancel }) {
  const [base] = useState(() => ({ category: 'stock', amount: '', date: isoDate(new Date()), vendor: '', method: 'cash', note: '' }));
  const [f, setF] = useState(() => ({ ...base, ...getDraft(draftId)?.value }));
  const ref = useRef(null);
  useGrowFromBubble(ref);
  useDraft({
    id: draftId, kind: 'expense', path: `/expenses?draft=${draftId}`,
    title: `${EXPENSE_LABEL[f.category] || 'New'} expense${Number(f.amount) ? ` · ${money(Number(f.amount))}` : ''}`,
    subtitle: f.vendor, value: f, empty: base,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const save = async (e) => {
    e.preventDefault();
    if (!Number(f.amount)) { setErrors({ amount: 'Enter the amount' }); play('error'); return; }
    setSaving(true);
    try {
      await api('/expenses', { method: 'POST', body: { ...f, amount: Number(f.amount), vendor: f.vendor || undefined, note: f.note || undefined } });
      discardDraft(draftId);
      toast(`${EXPENSE_LABEL[f.category]} expense of ${money(Number(f.amount))} saved`);
      onSaved();
    } catch (err) {
      setErrors({ ...err.fieldErrors, form: err.message });
      play('error');
      setSaving(false);
    }
  };
  return (
    <form ref={ref} onSubmit={save} noValidate className="space-y-4">
      {errors.form && <p className="rounded-2xl bg-neg/10 px-4 py-3 text-sm text-neg">{errors.form}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="ex-cat" label="What for" options={EXPENSE_CATEGORIES} value={f.category} onChange={set('category')} />
        <Input id="ex-amt" label="Amount" required type="number" min="1" value={f.amount} onChange={set('amount')} error={errors.amount} autoFocus />
        <Input id="ex-date" label="Date" type="date" value={f.date} onChange={set('date')} />
        <Select id="ex-method" label="Paid by" options={PAYMENT_METHODS} value={f.method} onChange={set('method')} />
      </div>
      <Input id="ex-vendor" label="Paid to" placeholder="Supplier, landlord, electrician…" value={f.vendor} onChange={set('vendor')} />
      <Textarea id="ex-note" label="Note" rows={2} value={f.note} onChange={set('note')} />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={() => { discardDraft(draftId); onCancel(); }}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving} data-sound="none">{saving ? 'Saving…' : 'Save expense'}</Button>
      </div>
    </form>
  );
}

export default function Expenses() {
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(null); // the draft id of the expense being added
  useEffect(() => setPage(1), [category]);
  const [params, setParams] = useSearchParams();
  useEffect(() => { // reopening a draft from its bubble
    const d = params.get('draft');
    if (d) { setAdding(d); setParams({}, { replace: true }); }
  }, [params, setParams]);
  const list = useApi('/expenses', { category: category === 'all' ? undefined : category, page, limit: PAGE });
  const expenses = list.data?.expenses || [];

  const remove = async (e) => {
    if (!(await confirm({ title: 'Delete this expense?', message: `${money(e.amount)} will be removed from expenses and reports. This cannot be undone.`, confirmLabel: 'Delete expense' }))) return;
    try {
      await api(`/expenses/${e._id}`, { method: 'DELETE' });
      toast('Expense deleted');
      list.reload();
    } catch (err) {
      toast(err.message, { tone: 'error' });
    }
  };

  return (
    <>
      <PageHeader title="Expenses" meta="Money spent running the shop: stock, ink, rent, salaries, bills">
        <Button variant="primary" icon={Plus} onClick={() => setAdding(newDraftId('expense'))}>Add expense</Button>
      </PageHeader>
      <Card flush>
        <div className="p-6 pb-4">
          <Segmented label="Filter by category" value={category} onChange={setCategory} options={[['all', 'All'], ...EXPENSE_CATEGORIES]} />
        </div>
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : (
          <Table animKey={`${category}|${page}`} head={<><Th>Date</Th><Th>For</Th><Th>Paid to</Th><Th>Method</Th><Th align="right">Amount</Th><Th align="right"><span className="sr-only">Delete</span></Th></>}>
            {expenses.map((e) => (
              <tr key={e._id} className={TR}>
                <td className={`${TD} font-mono text-xs text-fg-3`}>{fmtDate(e.date)}</td>
                <td className={TD}><p>{EXPENSE_LABEL[e.category]}</p>{e.note && <p className="max-w-64 truncate text-xs text-fg-3">{e.note}</p>}</td>
                <td className={`${TD} text-fg-2`}>{e.vendor || '—'}</td>
                <td className={`${TD} text-fg-2`}>{METHOD_LABEL[e.method]}</td>
                <td className={`${TD} text-right font-medium tabular-nums`}>{money(e.amount)}</td>
                <td className={`${TD} text-right`}>
                  <Button size="icon" variant="ghost" onClick={() => remove(e)} aria-label="Delete expense"><Trash2 {...ICON} /></Button>
                </td>
              </tr>
            ))}
            {expenses.length === 0 && <EmptyRow cols={6}>No expenses recorded</EmptyRow>}
          </Table>
        )}
        {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
      </Card>
      <Drawer open={!!adding} onClose={() => setAdding(null)} title="Add expense">
        {adding && <ExpenseForm key={adding} draftId={adding} onSaved={() => { setAdding(null); list.reload(); }} onCancel={() => setAdding(null)} />}
      </Drawer>
    </>
  );
}
