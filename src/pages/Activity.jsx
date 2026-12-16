// The activity log (owner only): who did what and when — orders, payments, stock, rates,
// staff accounts and sign-ins — newest first, grouped by day.
import { useEffect, useMemo, useState } from 'react';
import {
  Boxes, Download, HandCoins, KeyRound, Package, Receipt, ShieldAlert, ShoppingCart, Tags, UserCog, Users,
} from 'lucide-react';
import { Avatar, Button, Card, PageHeader, Pagination, SearchInput, Segmented } from '../components/ui.jsx';
import { ErrorState, Loading, Select } from '../components/forms.jsx';
import { useApi, useDebounced } from '../lib/api.js';
import { download, isoDate, toCSV } from '../lib/format.js';

const PAGE = 50;

const AREA = {
  order: { label: 'Orders', icon: ShoppingCart, tone: 'bg-accent/10 text-accent' },
  payment: { label: 'Payments', icon: HandCoins, tone: 'bg-pos/12 text-pos' },
  customer: { label: 'Customers', icon: Users, tone: 'bg-raised text-fg-2' },
  stock: { label: 'Stock', icon: Boxes, tone: 'bg-warn/14 text-warn' },
  expense: { label: 'Expenses', icon: Receipt, tone: 'bg-neg/10 text-neg' },
  product: { label: 'Products', icon: Package, tone: 'bg-raised text-fg-2' },
  rates: { label: 'Rates', icon: Tags, tone: 'bg-gold/15 text-gold-ink' },
  staff: { label: 'Staff', icon: UserCog, tone: 'bg-raised text-fg-2' },
  account: { label: 'Sign-ins', icon: KeyRound, tone: 'bg-raised text-fg-2' },
};

const ROLE = { owner: 'Owner', manager: 'Manager', staff: 'Staff' };

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
function dayTitle(d) {
  const day = startOfDay(d);
  const today = startOfDay(new Date());
  const diff = Math.round((today - day) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}
const timeOf = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });

const PERIODS = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['all', 'All']];
function rangeOf(period) {
  if (period === 'all') return {};
  const from = startOfDay(new Date());
  if (period !== 'today') from.setDate(from.getDate() - (Number(period) - 1));
  return { from: isoDate(from) };
}

function Entry({ e }) {
  const failed = e.action === 'auth.failed';
  const a = AREA[e.area] || { icon: Package, tone: 'bg-raised text-fg-2' };
  const Icon = failed ? ShieldAlert : a.icon;
  return (
    <li className="flex items-start gap-3 px-6 py-3 transition-colors duration-150 hover:bg-raised/60">
      <span className="w-16 shrink-0 pt-1.5 text-right font-mono text-xs text-fg-3 tabular-nums">{timeOf(e.at)}</span>
      <span className={`grid size-8 shrink-0 place-items-center rounded-[10px] ${failed ? 'bg-neg/10 text-neg' : a.tone}`}>
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={`text-sm ${failed ? 'text-neg' : ''}`}>{e.summary}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-3">
          {e.userName ? (
            <>
              <Avatar name={e.userName} className="size-4 text-[8px]" />
              <span className="font-medium text-fg-2">{e.userName}</span>
              {e.role && (ROLE[e.role] || e.role) !== e.userName && <span>· {ROLE[e.role] || e.role}</span>}
            </>
          ) : <span>Not signed in</span>}
          {e.ip && <span className="hidden font-mono sm:inline">· {e.ip}</span>}
        </div>
      </div>
    </li>
  );
}

export default function Activity() {
  const [q, setQ] = useState('');
  const [user, setUser] = useState('');
  const [area, setArea] = useState('');
  const [period, setPeriod] = useState('7');
  const [page, setPage] = useState(1);
  const term = useDebounced(q);
  useEffect(() => setPage(1), [term, user, area, period]);

  const query = { q: term || undefined, user: user || undefined, area: area || undefined, ...rangeOf(period), page, limit: PAGE };
  const list = useApi('/activity', query);
  const entries = list.data?.entries || [];
  const users = list.data?.users || [];

  // Newest first, under a heading per day
  const days = useMemo(() => {
    const out = [];
    for (const e of entries) {
      const key = startOfDay(e.at).getTime();
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, title: dayTitle(e.at), items: [] });
      out[out.length - 1].items.push(e);
    }
    return out;
  }, [entries]);

  const exportCsv = () => {
    const rows = [['When', 'Who', 'Role', 'Area', 'What happened', 'IP']]
      .concat(entries.map((e) => [new Date(e.at).toLocaleString('en-GB'), e.userName || '', e.role || '', AREA[e.area]?.label || '', e.summary, e.ip || '']));
    download(`activity-${isoDate(new Date())}.csv`, toCSV(rows));
  };

  return (
    <>
      <PageHeader title="Activity" meta={list.data ? `${list.data.total} entries · who did what, and when` : 'Who did what, and when'}>
        <Button icon={Download} onClick={exportCsv} disabled={!entries.length}>Export</Button>
      </PageHeader>

      <Card flush>
        <div className="flex flex-wrap items-center gap-3 p-6 pb-4">
          <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
          <Select id="act-user" size="sm" className="w-48" value={user} onChange={(e) => setUser(e.target.value)} aria-label="Who"
            placeholder="Everyone" options={users.map((u) => [u.id, `${u.name} (${ROLE[u.role] || u.role})`])} />
          <Select id="act-area" size="sm" className="w-40" value={area} onChange={(e) => setArea(e.target.value)} aria-label="What"
            placeholder="Everything" options={Object.entries(AREA).map(([k, v]) => [k, v.label])} />
          <SearchInput value={q} onChange={setQ} placeholder="Order no, customer, design…" className="ml-auto w-full sm:w-64" />
        </div>

        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Loading /> : (
          entries.length === 0 ? (
            <p className="border-t border-line px-6 py-12 text-center text-sm text-fg-2">
              {term || user || area ? 'Nothing matches these filters' : 'Nothing has happened in this period yet'}
            </p>
          ) : (
            <div key={`${period}|${user}|${area}|${term}|${page}`} className="animate-rise">
              {days.map((d) => (
                <section key={d.key}>
                  <h3 className="sticky top-16 z-[1] border-t border-line bg-surface/90 px-6 py-2 text-xs font-semibold text-fg-3 backdrop-blur">{d.title}</h3>
                  <ul>{d.items.map((e) => <Entry key={e._id} e={e} />)}</ul>
                </section>
              ))}
            </div>
          )
        )}
        {list.data && <Pagination page={page} pageSize={PAGE} total={list.data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
