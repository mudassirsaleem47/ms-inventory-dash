// Writes the activity log. The middleware wraps res.json: when a change succeeds (or a sign-in
// is tried), it writes a readable entry first and then sends the response. Waiting for the
// write keeps entries from being lost when a serverless function stops after responding.
// Handlers can add what the response doesn't say (a deleted customer's name) in res.locals.subject
// and res.locals.amount.
import { Activity } from '../models/Activity.js';

const rs = (v) => `Rs ${Math.round(Number(v) || 0).toLocaleString('en-US')}`;
const STATUS = {
  received: 'Received', designing: 'Designing', proof_sent: 'Proof sent', approved: 'Approved',
  printing: 'Printing', ready: 'Ready', delivered: 'Delivered', cancelled: 'Cancelled',
};
const METHOD = { cash: 'cash', bank: 'bank transfer', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'card', cheque: 'cheque', other: 'other' };
const custOf = (o) => (o?.customer?.name ? ` for ${o.customer.name}` : '');
const itemsOf = (o) => (o?.items || []).map((i) => i.productName).filter(Boolean).join(', ');

// "METHOD /api/path/:param" → (req, body, locals) => { area, action, summary, ref?, target?, amount? }
const DESCRIBE = {
  'POST /api/auth/login': (req, b) => ({ area: 'account', action: 'auth.login', summary: `Signed in`, ref: b.user?.email }),
  'POST /api/auth/change-password': () => ({ area: 'account', action: 'auth.password', summary: 'Changed their password' }),

  'POST /api/users': (req, b) => ({ area: 'staff', action: 'staff.create', summary: `Added ${b.user.role} account ${b.user.name} (${b.user.email})`, ref: b.user.name, target: b.user.id }),
  'PATCH /api/users/:id': (req, b) => {
    const u = b.user;
    const what = [];
    if ('active' in req.body) what.push(req.body.active ? 'switched the account on' : 'switched the account off');
    if (req.body.password) what.push('set a new password');
    if (req.body.role) what.push(`role: ${req.body.role}`);
    const other = Object.keys(req.body).filter((k) => !['active', 'password', 'role'].includes(k));
    if (other.length) what.push(`changed ${other.join(', ')}`);
    return { area: 'staff', action: 'staff.update', summary: `${u.name}'s account: ${what.join('; ') || 'saved'}`, ref: u.name, target: u.id };
  },

  'POST /api/orders': (req, b) => ({ area: 'order', action: 'order.create',
    summary: `Took order ${b.order.orderNo}${custOf(b.order)}: ${itemsOf(b.order)}, total ${rs(b.order.total)}${req.body.advance ? `, advance ${rs(req.body.advance.amount)}` : ''}`,
    ref: b.order.orderNo, target: b.order._id, amount: b.order.total }),
  'PATCH /api/orders/:id': (req, b) => ({ area: 'order', action: 'order.update',
    summary: `Edited order ${b.order.orderNo} (${Object.keys(req.body).join(', ')})${req.body.items ? `, total now ${rs(b.order.total)}` : ''}`,
    ref: b.order.orderNo, target: b.order._id }),
  'POST /api/orders/:id/status': (req, b) => ({ area: 'order', action: 'order.status',
    summary: `Moved order ${b.order.orderNo}${custOf(b.order)} to ${STATUS[req.body.status] || req.body.status}${req.body.note ? ` (${req.body.note})` : ''}`,
    ref: b.order.orderNo, target: b.order._id }),
  'POST /api/orders/:id/payments': (req, b) => ({ area: 'payment', action: `payment.${b.payment.kind}`,
    summary: `${{ refund: 'Refunded', advance: 'Received an advance of', payment: 'Received' }[b.payment.kind] || 'Received'} ${rs(b.payment.amount)} (${METHOD[b.payment.method] || b.payment.method}) on order ${b.order.orderNo}, balance now ${rs(b.order.balance)}`,
    ref: b.order.orderNo, target: b.order._id, amount: b.payment.kind === 'refund' ? -b.payment.amount : b.payment.amount }),
  'POST /api/orders/:id/files': (req, b) => ({ area: 'order', action: 'order.files',
    summary: `Linked ${b.added} file${b.added === 1 ? '' : 's'} to order ${b.order.orderNo}: ${b.order.files.slice(-b.added).map((f) => f.name).join(', ')}`,
    ref: b.order.orderNo, target: b.order._id }),
  'POST /api/orders/:id/add-items': (req, b) => ({ area: 'order', action: 'order.add',
    summary: `Added to order ${b.order.orderNo}${custOf(b.order)}: ${b.order.items.slice(-b.added).map((it) => `${it.quantity} × ${it.productName}${it.inventoryCode ? ` ${it.inventoryCode}` : ''}`).join(', ')}${req.body.note ? ` (${req.body.note})` : ''}, total now ${rs(b.order.total)}`,
    ref: b.order.orderNo, target: b.order._id, amount: b.order.items.slice(-b.added).reduce((n, it) => n + it.total, 0) }),
  'DELETE /api/orders/:id/items/:itemId': (req, b, l) => ({ area: 'order', action: 'order.remove-item',
    summary: `Took ${l.subject || 'an added item'} off order ${b.order.orderNo}, total now ${rs(b.order.total)}`, ref: b.order.orderNo, target: b.order._id }),
  'DELETE /api/orders/:id/files/:fileId': (req, b, l) => ({ area: 'order', action: 'order.unlink',
    summary: `Unlinked ${l.subject || 'a file'} from order ${b.order.orderNo}`, ref: b.order.orderNo, target: b.order._id }),
  'DELETE /api/orders/:id': (req, b) => ({ area: 'order', action: 'order.delete',
    summary: `Deleted order ${b.orderNo}${b.paymentsRemoved ? ` and its ${b.paymentsRemoved} payment${b.paymentsRemoved === 1 ? '' : 's'}` : ''}${b.stockReturned ? ', stock returned' : ''}`,
    ref: b.orderNo }),

  'DELETE /api/payments/:id': (req, b, l) => ({ area: 'payment', action: 'payment.delete',
    summary: `Deleted a payment of ${rs(l.amount)}${l.subject ? ` on order ${l.subject}` : ''}`, ref: l.subject, amount: l.amount }),

  'POST /api/customers': (req, b) => ({ area: 'customer', action: 'customer.create', summary: `Added customer ${b.customer.name}${b.customer.phone ? ` (${b.customer.phone})` : ''}`, ref: b.customer.name, target: b.customer._id }),
  'PATCH /api/customers/:id': (req, b) => ({ area: 'customer', action: 'customer.update', summary: `Edited customer ${b.customer.name} (${Object.keys(req.body).join(', ')})`, ref: b.customer.name, target: b.customer._id }),
  'DELETE /api/customers/:id': (req, b, l) => ({ area: 'customer', action: 'customer.delete', summary: `Deleted customer ${l.subject || ''}`.trim(), ref: l.subject }),

  'POST /api/inventory': (req, b) => ({ area: 'stock', action: 'stock.create', summary: `Added stock item ${b.item.code} ${b.item.name}${b.item.quantity ? ` with ${b.item.quantity} ${b.item.unit}` : ''}`, ref: b.item.code, target: b.item._id }),
  'PATCH /api/inventory/:id': (req, b) => ({ area: 'stock', action: 'stock.update', summary: `Edited stock item ${b.item.code} ${b.item.name} (${Object.keys(req.body).join(', ')})`, ref: b.item.code, target: b.item._id }),
  'POST /api/inventory/:id/movements': (req, b) => {
    const m = b.movement;
    const verb = { in: 'Added', out: 'Took out', adjust: 'Corrected' }[req.body.type] || 'Changed';
    return { area: 'stock', action: `stock.${req.body.type}`,
      summary: `${verb} ${Math.abs(m.change ?? m.quantity ?? req.body.quantity)} ${b.item.unit} of ${b.item.code} ${b.item.name}${req.body.reason ? ` (${req.body.reason})` : ''}, now ${b.item.quantity}`,
      ref: b.item.code, target: b.item._id };
  },

  'POST /api/expenses': (req, b) => ({ area: 'expense', action: 'expense.create', summary: `Added ${b.expense.category} expense of ${rs(b.expense.amount)}${b.expense.vendor ? ` (${b.expense.vendor})` : ''}`, target: b.expense._id, amount: b.expense.amount }),
  'PATCH /api/expenses/:id': (req, b) => ({ area: 'expense', action: 'expense.update', summary: `Edited ${b.expense.category} expense, now ${rs(b.expense.amount)}`, target: b.expense._id, amount: b.expense.amount }),
  'DELETE /api/expenses/:id': (req, b, l) => ({ area: 'expense', action: 'expense.delete', summary: `Deleted ${l.subject || 'an'} expense of ${rs(l.amount)}`, amount: l.amount }),

  'POST /api/product-types': (req, b) => ({ area: 'product', action: 'product.create', summary: `Added product ${b.productType.name}${b.stock?.length ? ` with ${b.stock.length} stock item${b.stock.length === 1 ? '' : 's'}` : ''}`, ref: b.productType.name, target: b.productType._id }),
  'PATCH /api/product-types/:id': (req, b) => ({ area: 'product', action: 'product.update', summary: `Edited product ${b.productType.name} (${Object.keys(req.body).filter((k) => k !== 'stock').join(', ')})${req.body.stock ? `, ${b.stock.length} stock item${b.stock.length === 1 ? '' : 's'}` : ''}`, ref: b.productType.name, target: b.productType._id }),

  'PUT /api/rates': (req) => {
    const parts = [];
    if (req.body.flex) parts.push(`flex: cost ${req.body.flex.costRate ?? '-'}, selling ${req.body.flex.sellRate ?? '-'} per sq ft`);
    if (req.body.cards) parts.push(`card printing cost ${rs(req.body.cards.printCostPer100)} per 100`);
    if (req.body.visitingCards) parts.push(`visiting cards: ${req.body.visitingCards.map((v) => `${v.name} ${rs(v.sellPer1000)}/1000`).join(', ') || 'all removed'}`);
    return { area: 'rates', action: 'rates.shop', summary: `Changed rates: ${parts.join('; ')}` };
  },
  'POST /api/rates/books': (req, b) => ({ area: 'rates', action: 'rates.book', summary: `Added card book ${b.book.name}`, ref: b.book.name, target: b.book._id }),
  'PATCH /api/rates/books/:id': (req, b) => ({ area: 'rates', action: 'rates.book', ref: b.book.name, target: b.book._id,
    summary: `Changed card book ${b.book.name}: ${Object.entries(req.body).map(([k, v]) => `${{ discountPct: 'company discount %', extraInnerPerPc: 'default inner' }[k] || k} ${v}`).join(', ')}` }),
  'DELETE /api/rates/books/:id': (req, b, l) => ({ area: 'rates', action: 'rates.book.delete', summary: `Deleted card book ${l.subject || ''} and ${b.listsRemoved} rate list${b.listsRemoved === 1 ? '' : 's'}`, ref: l.subject }),
  'POST /api/rates/books/:id/lists': (req, b, l) => ({ area: 'rates', action: 'rates.list', summary: `Uploaded the ${b.list.month} rate list of ${l.subject || 'a book'} (${b.list.count} designs)`, ref: l.subject }),
  'PUT /api/rates/lists/:id/rows': (req, b, l) => ({ area: 'rates', action: 'rates.list', summary: `${req.body.mode === 'replace' ? 'Replaced' : 'Updated'} ${l.subject || 'a rate list'}: ${b.added} new, ${b.changed} changed, ${b.total} designs`, ref: l.subject }),
  'POST /api/rates/lists/:id/rows': (req, b, l) => ({ area: 'rates', action: 'rates.row', summary: `Saved design ${b.row.code} at ${rs(b.row.ratePer100)} per 100 in ${l.subject || 'a rate list'}`, ref: b.row.code }),
  'DELETE /api/rates/lists/:id/rows/:code': (req, b, l) => ({ area: 'rates', action: 'rates.row', summary: `Removed design ${String(req.params.code).toUpperCase()} from ${l.subject || 'a rate list'}`, ref: String(req.params.code).toUpperCase() }),
  'DELETE /api/rates/lists/:id': (req, b, l) => ({ area: 'rates', action: 'rates.list.delete', summary: `Deleted ${l.subject || 'a rate list'}`, ref: l.subject }),
};

const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function activityLog(req, res, next) {
  if (!WRITE.has(req.method)) { next(); return; }
  const send = res.json.bind(res);
  res.json = (body) => {
    const key = req.route ? `${req.method} ${`${req.baseUrl}${req.route.path}`.replace(/\/$/, '')}` : null;
    let entry = null;
    try {
      if (res.statusCode < 400 && key && DESCRIBE[key]) {
        const d = DESCRIBE[key](req, body || {}, res.locals);
        const user = key === 'POST /api/auth/login' ? body.user : req.user;
        entry = { ...d, user: user?.id || user?._id, userName: user?.name, role: user?.role };
      } else if (res.statusCode < 400 && key && req.user) {
        entry = { area: undefined, action: 'other', summary: `${req.method} ${req.originalUrl}`, user: req.user._id, userName: req.user.name, role: req.user.role };
      } else if (res.statusCode === 401 && req.originalUrl.startsWith('/api/auth/login')) {
        const email = typeof req.body?.email === 'string' ? req.body.email.slice(0, 120) : '';
        entry = { area: 'account', action: 'auth.failed', summary: `Failed sign-in${email ? ` for ${email}` : ''}`, ref: email };
      }
    } catch {
      entry = req.user ? { action: 'other', summary: `${req.method} ${req.originalUrl}`, user: req.user._id, userName: req.user.name, role: req.user.role } : null;
    }
    if (!entry) return send(body);
    Activity.create({ ...entry, ip: req.ip })
      .catch((err) => console.error('activity log:', err.message))
      .finally(() => send(body));
    return res;
  };
  next();
}
