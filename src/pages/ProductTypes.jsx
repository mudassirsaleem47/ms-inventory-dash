// What the shop makes, and the questions each order asks. Owners and managers can add
// products and build their order forms; others can look.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Pencil, Plus } from 'lucide-react';
import { Button, Card, PageHeader, Switch } from '../components/ui.jsx';
import { ErrorState, Loading } from '../components/forms.jsx';
import { FIELD_TYPE_LABEL } from '../components/SpecField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../lib/api.js';
import { INVENTORY_LABEL } from '../lib/shop.js';
import { money, num } from '../lib/format.js';

export default function ProductTypes() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const editor = can('owner', 'manager');
  const [showHidden, setShowHidden] = useState(false);
  const { data, error, loading, reload } = useApi('/product-types', { all: 'true' });

  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const all = data.productTypes;
  const hiddenCount = all.filter((t) => !t.active).length;
  const types = showHidden ? all : all.filter((t) => t.active);

  return (
    <>
      <PageHeader title="Products" meta={`${all.length - hiddenCount} on sale${hiddenCount ? ` · ${hiddenCount} hidden` : ''}. Each has its own order form.`}>
        {hiddenCount > 0 && (
          <label className="flex items-center gap-2 text-sm text-fg-2"><Switch checked={showHidden} onChange={setShowHidden} label="Show hidden products" /> Show hidden</label>
        )}
        {editor && <Button variant="primary" icon={Plus} onClick={() => navigate('/products/new')}>Add product</Button>}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {types.map((t) => (
          <Card key={t._id} className={t.active ? '' : 'opacity-60'}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-medium">
                  {t.name}
                  {!t.active && <span className="ml-2 rounded-full bg-raised px-2 py-0.5 text-xs font-normal text-fg-2">Hidden</span>}
                </h2>
                {t.description && <p className="mt-1 text-sm text-fg-2">{t.description}</p>}
              </div>
              <div className="flex shrink-0 items-start gap-3">
                <div className="text-right">
                  <p className="font-medium tabular-nums">{t.defaultPrice ? money(t.defaultPrice) : 'Quoted'}</p>
                  <p className="text-xs text-fg-3">per {t.unit}{t.minQuantity > 1 ? ` · min ${t.minQuantity}` : ''}</p>
                </div>
                {editor && <Button size="sm" icon={Pencil} onClick={() => navigate(`/products/${t._id}`)}>Edit</Button>}
              </div>
            </div>
            {t.stock ? (
              <button type="button" onClick={() => navigate(`/inventory?product=${t._id}`)}
                className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-raised/60 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-raised">
                <Boxes className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                <span className="flex-1">
                  <span className="font-medium tabular-nums">{num(t.stock.quantity)} {t.unit}</span>
                  <span className="text-fg-2"> in stock · {t.stock.items} item{t.stock.items === 1 ? '' : 's'} · worth {money(t.stock.value)}</span>
                </span>
                {t.stock.low > 0 && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-xs font-medium text-warn">{t.stock.low} low</span>}
              </button>
            ) : t.tracksStock ? (
              <p className="mt-3 text-xs text-fg-3">Keeps stock · nothing in stock yet</p>
            ) : t.inventoryCategory ? <p className="mt-3 text-xs text-fg-3">Takes stock from {INVENTORY_LABEL[t.inventoryCategory] || t.inventoryCategory}</p> : null}
            {t.fields.length === 0 ? (
              <p className="mt-4 text-sm text-fg-3">No questions on its order form{editor ? ' yet' : ''}</p>
            ) : (
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {t.fields.map((f) => (
                  <li key={f.key} title={`${FIELD_TYPE_LABEL[f.type]}${f.options?.length ? `: ${f.options.join(', ')}` : ''}${f.required ? ' · required' : ''}`}
                    className={`rounded-full px-3 py-1 text-xs ${f.required ? 'bg-accent/12 text-accent-ink' : 'bg-raised text-fg-2'}`}>
                    {f.label}{f.required ? ' *' : ''}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
      <p className="text-xs text-fg-3">* required on every order of that product</p>
    </>
  );
}
