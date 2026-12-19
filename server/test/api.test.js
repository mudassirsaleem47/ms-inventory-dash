// End-to-end API tests against an in-memory MongoDB. Run: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.SEED_OWNER_EMAIL = 'owner@msprinter.test';
process.env.SEED_OWNER_PASSWORD = 'test-owner-pass-123';

const { connectDB, disconnectDB } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { seedDatabase } = await import('../src/seeder.js');

let mongo; let server; let base; let ownerToken; let staffToken;

async function api(method, path, body, token = ownerToken) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri('ms-printer-test'));
  await seedDatabase({ sampleStock: true });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server?.close();
  await disconnectDB();
  await mongo?.stop();
});

test('health check works without signing in', async () => {
  const r = await api('GET', '/health', null, null);
  assert.equal(r.status, 200);
  assert.equal(r.body.db, 'connected');
});

test('protected routes need a token', async () => {
  const r = await api('GET', '/orders', null, null);
  assert.equal(r.status, 401);
});

test('owner can sign in; wrong password is rejected', async () => {
  const bad = await api('POST', '/auth/login', { email: 'owner@msprinter.test', password: 'nope' }, null);
  assert.equal(bad.status, 401);
  const ok = await api('POST', '/auth/login', { email: 'owner@msprinter.test', password: 'test-owner-pass-123' }, null);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'owner');
  ownerToken = ok.body.token;
});

test('owner creates a staff account and staff cannot see expenses or finance', async () => {
  const created = await api('POST', '/users', { name: 'Counter Staff', email: 'staff@msprinter.test', password: 'staff-pass-123', role: 'staff' });
  assert.equal(created.status, 201);
  const login = await api('POST', '/auth/login', { email: 'staff@msprinter.test', password: 'staff-pass-123' }, null);
  staffToken = login.body.token;
  assert.equal((await api('GET', '/expenses', null, staffToken)).status, 403);
  assert.equal((await api('GET', '/reports/finance', null, staffToken)).status, 403);
  assert.equal((await api('GET', '/orders', null, staffToken)).status, 200);
});

test('seed created product types with custom fields and stock', async () => {
  const types = await api('GET', '/product-types');
  const card = types.body.productTypes.find((t) => t.slug === 'wedding-card');
  assert.ok(card.fields.some((f) => f.key === 'brideName' && f.required));
  const stock = await api('GET', '/inventory/WC-1001');
  assert.equal(stock.body.item.quantity, 800);
});

let cardType; let orderId;

test('a wedding card order validates its custom details', async () => {
  cardType = (await api('GET', '/product-types/wedding-card')).body.productType;
  const missing = await api('POST', '/orders', {
    newCustomer: { name: 'Bilal Ahmed', phone: '0301-5555555' },
    items: [{ productType: cardType._id, inventoryCode: 'WC-1001', quantity: 300, specs: { groomName: 'Bilal' } }],
  });
  assert.equal(missing.status, 400);
  const fields = missing.body.details.map((d) => d.field);
  assert.ok(fields.includes('items.0.specs.brideName'));
  assert.ok(fields.includes('items.0.specs.baratDate'));
});

test('creating a wedding card order with an advance', async () => {
  const r = await api('POST', '/orders', {
    newCustomer: { name: 'Bilal Ahmed', phone: '0301-5555555' },
    dueDate: '2026-12-15',
    items: [{
      productType: cardType._id, inventoryCode: 'wc-1001', quantity: 300,
      specs: { brideName: 'Hira', groomName: 'Bilal', baratDate: '2026-12-20', language: 'Urdu', venue: 'Model Town, Lahore' },
    }],
    advance: { amount: 10000, method: 'jazzcash' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const o = r.body.order;
  assert.match(o.orderNo, /^MS-\d{4}-\d{4}$/);
  assert.equal(o.items[0].inventoryCode, 'WC-1001');
  assert.equal(o.items[0].unitPrice, 85); // the card design's sale price
  assert.equal(o.total, 25500);
  assert.equal(o.paid, 10000);
  assert.equal(o.balance, 15500);
  orderId = o._id;
});

test('order status flow deducts stock at printing', async () => {
  const skip = await api('POST', `/orders/${orderId}/status`, { status: 'delivered' });
  assert.equal(skip.status, 409);
  for (const s of ['designing', 'proof_sent', 'approved']) {
    assert.equal((await api('POST', `/orders/${orderId}/status`, { status: s })).status, 200);
  }
  assert.equal((await api('GET', '/inventory/WC-1001')).body.item.quantity, 800);
  const printing = await api('POST', `/orders/${orderId}/status`, { status: 'printing' });
  assert.equal(printing.status, 200);
  assert.equal(printing.body.order.stockDeducted, true);
  const stock = await api('GET', '/inventory/WC-1001');
  assert.equal(stock.body.item.quantity, 500);
  assert.equal(stock.body.movements[0].change, -300);
});

test('payments update the balance and overpaying is blocked', async () => {
  const over = await api('POST', `/orders/${orderId}/payments`, { amount: 99999 });
  assert.equal(over.status, 400);
  const pay = await api('POST', `/orders/${orderId}/payments`, { amount: 15500, method: 'cash' });
  assert.equal(pay.status, 201);
  assert.equal(pay.body.order.balance, 0);
});

test('cancelling after printing returns the stock', async () => {
  const another = await api('POST', '/orders', {
    newCustomer: { name: 'Test Mugs' },
    items: [{ productType: (await api('GET', '/product-types/mug')).body.productType._id, inventoryCode: 'MUG-WHT', quantity: 10, specs: { printArea: 'One side' } }],
  });
  const id = another.body.order._id;
  await api('POST', `/orders/${id}/status`, { status: 'printing' });
  assert.equal((await api('GET', '/inventory/MUG-WHT')).body.item.quantity, 230);
  await api('POST', `/orders/${id}/status`, { status: 'cancelled', note: 'Customer changed mind' });
  assert.equal((await api('GET', '/inventory/MUG-WHT')).body.item.quantity, 240);
});

test('printing is blocked when there is not enough stock', async () => {
  const shieldType = (await api('GET', '/product-types/shield')).body.productType;
  const r = await api('POST', '/orders', {
    newCustomer: { name: 'Big School' },
    items: [{ productType: shieldType._id, inventoryCode: 'SH-CRY-8', quantity: 100, specs: { recipientName: 'All', awardTitle: 'Sports Day', material: 'Crystal' } }],
  });
  const res = await api('POST', `/orders/${r.body.order._id}/status`, { status: 'printing' });
  assert.equal(res.status, 409);
  assert.match(res.body.error, /Not enough stock for SH-CRY-8/);
  assert.equal((await api('GET', '/inventory/SH-CRY-8')).body.item.quantity, 25);
});

test('stock purchase and expense show up in reports', async () => {
  const item = (await api('GET', '/inventory/FOIL-GLD')).body.item;
  assert.equal(item.lowStock, true);
  const add = await api('POST', `/inventory/${item._id}/movements`, { type: 'in', quantity: 10, reason: 'Purchase', unitCost: 2400 });
  assert.equal(add.body.item.quantity, 14);
  await api('POST', '/expenses', { category: 'stock', amount: 24000, vendor: 'Foil supplier', note: '10 gold foil rolls' });
  const fin = await api('GET', '/reports/finance');
  assert.equal(fin.status, 200);
  assert.equal(fin.body.collected, 25500);
  assert.equal(fin.body.expenses, 24000);
  assert.equal(fin.body.profit, 1500);
  assert.ok(fin.body.byProduct.some((p) => p.product === 'Wedding Card'));
  const dash = await api('GET', '/reports/dashboard');
  assert.equal(dash.status, 200);
  assert.ok(dash.body.ordersByStatus.printing >= 1);
});

test('owner builds a new product with its own order form', async () => {
  const noOptions = await api('POST', '/product-types', {
    name: 'Panaflex Banner', unit: 'sq ft', defaultPrice: 45,
    fields: [{ key: 'size', label: 'Size', type: 'select', options: [] }],
  });
  assert.equal(noOptions.status, 400);
  assert.equal(noOptions.body.details[0].field, 'fields.0.options');

  const dup = await api('POST', '/product-types', {
    name: 'Panaflex Banner', fields: [{ key: 'text', label: 'Text' }, { key: 'text', label: 'Text again' }],
  });
  assert.equal(dup.status, 400);

  const created = await api('POST', '/product-types', {
    name: 'Panaflex Banner', unit: 'sq ft', defaultPrice: 45,
    fields: [
      { key: 'bannerText', label: 'Text on banner', type: 'textarea', required: true },
      { key: 'finish', label: 'Finish', type: 'select', options: ['Matte', 'Glossy', ''], required: false },
      { key: 'eyelets', label: 'Eyelets', type: 'checkbox' },
    ],
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const pt = created.body.productType;
  assert.equal(pt.slug, 'panaflex-banner');
  assert.deepEqual(pt.fields[1].options, ['Matte', 'Glossy']);

  // the new form is enforced on orders
  const missing = await api('POST', '/orders', { newCustomer: { name: 'Shop Banner' }, items: [{ productType: pt._id, quantity: 32, specs: { finish: 'Matte' } }] });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.details.some((d) => d.field === 'items.0.specs.bannerText'));
  const ok = await api('POST', '/orders', { newCustomer: { name: 'Shop Banner' }, items: [{ productType: pt._id, quantity: 32, specs: { bannerText: 'Grand Opening', eyelets: true } }] });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.order.total, 32 * 45);

  // staff can't change products
  assert.equal((await api('PATCH', `/product-types/${pt._id}`, { defaultPrice: 50 }, staffToken)).status, 403);

  // removing a field and hiding the product
  const edited = await api('PATCH', `/product-types/${pt._id}`, { fields: [pt.fields[0]], active: false });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.productType.fields.length, 1);
  const visible = await api('GET', '/product-types');
  assert.ok(!visible.body.productTypes.some((t) => t._id === pt._id));
  const all = await api('GET', '/product-types?all=true');
  assert.ok(all.body.productTypes.some((t) => t._id === pt._id));
  // a second product with the same name gets its own slug
  const again = await api('POST', '/product-types', { name: 'Panaflex Banner' });
  assert.equal(again.body.productType.slug, 'panaflex-banner-2');
});

test('owner can delete an order: stock goes back and its payments are removed', async () => {
  const mugType = (await api('GET', '/product-types/mug')).body.productType;
  const r = await api('POST', '/orders', {
    newCustomer: { name: 'Wrong Entry' },
    items: [{ productType: mugType._id, inventoryCode: 'MUG-WHT', quantity: 5, specs: { printArea: 'One side' } }],
    advance: { amount: 500, method: 'cash' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.order._id;
  const before = (await api('GET', '/inventory/MUG-WHT')).body.item.quantity;
  await api('POST', `/orders/${id}/status`, { status: 'printing' });
  assert.equal((await api('GET', '/inventory/MUG-WHT')).body.item.quantity, before - 5);

  assert.equal((await api('DELETE', `/orders/${id}`, null, staffToken)).status, 403);

  const del = await api('DELETE', `/orders/${id}`);
  assert.equal(del.status, 200, JSON.stringify(del.body));
  assert.equal(del.body.paymentsRemoved, 1);
  assert.equal(del.body.stockReturned, true);
  assert.equal((await api('GET', `/orders/${id}`)).status, 404);
  assert.equal((await api('GET', '/inventory/MUG-WHT')).body.item.quantity, before);
  const payments = (await api('GET', '/payments?limit=200')).body.payments || [];
  assert.ok(!payments.some((p) => String(p.order?._id || p.order) === id));
  assert.equal((await api('DELETE', `/orders/${id}`)).status, 404);
});

test('rates: flex rates, card books and their monthly rate lists', async () => {
  assert.equal((await api('GET', '/rates', null, staffToken)).status, 200);
  assert.equal((await api('PUT', '/rates', { flex: { costRate: 25 } }, staffToken)).status, 403);
  const flex = await api('PUT', '/rates', { flex: { costRate: 25, sellRate: 45 } });
  assert.deepEqual(flex.body.flex, { costRate: 25, sellRate: 45 });

  const book = (await api('POST', '/rates/books', { name: 'Nadeem Shafiq', extraInnerPerPc: 5 })).body.book;
  assert.equal((await api('POST', '/rates/books', { name: 'nadeem shafiq' })).status, 409);
  const other = (await api('POST', '/rates/books', { name: 'Royal Cards' })).body.book;

  const nov = await api('POST', `/rates/books/${book._id}/lists`, { month: '2026-11', rows: [
    { code: '1042', ratePer100: 4500, innersIncluded: 2, extraInnerPerPc: 6 }, { code: 'a-7', ratePer100: 3000 }, { code: '1042', ratePer100: 4600, innersIncluded: 2, extraInnerPerPc: 6 },
  ] });
  assert.equal(nov.status, 201, JSON.stringify(nov.body));
  assert.equal(nov.body.list.count, 2); // repeated number: the last row wins
  const novRow = (await api('GET', `/rates/lists/${nov.body.list._id}`)).body.list.rows.find((r) => r.code === '1042');
  assert.deepEqual([novRow.ratePer100, novRow.innersIncluded, novRow.extraInnerPerPc], [4600, 2, 6]);
  assert.equal((await api('POST', `/rates/books/${book._id}/lists`, { month: '2026-11', rows: [{ code: '1', ratePer100: 1 }] })).status, 409);

  // a newer month becomes current; the old list is kept
  const dec = await api('POST', `/rates/books/${book._id}/lists`, { month: '2026-12', rows: [{ code: '1042', ratePer100: 5000 }] });
  assert.equal(dec.body.isCurrent, true);
  let cur = (await api('GET', `/rates/books/${book._id}/current`, null, staffToken)).body.list;
  assert.equal(cur.month, '2026-12');
  assert.equal(cur.rows[0].ratePer100, 5000);
  // an older month added later does not take over
  const oct = await api('POST', `/rates/books/${book._id}/lists`, { month: '2026-10', rows: [{ code: '1042', ratePer100: 4000 }] });
  assert.equal(oct.body.isCurrent, false);

  // update the current list: merge adds and changes, replace swaps everything
  const merge = await api('PUT', `/rates/lists/${cur._id}/rows`, { rows: [{ code: '1042', ratePer100: 5100 }, { code: '2001', ratePer100: 6000, innersIncluded: 1, extraInnerPerPc: 5.5 }] });
  assert.deepEqual(merge.body, { added: 1, changed: 1, total: 2 });
  assert.equal((await api('PUT', `/rates/lists/${cur._id}/rows`, { rows: [{ code: '3001', ratePer100: 7000 }], mode: 'replace' })).body.total, 1);
  assert.equal((await api('POST', `/rates/lists/${cur._id}/rows`, { code: '3002', ratePer100: 7500 })).body.total, 2);
  assert.equal((await api('DELETE', `/rates/lists/${cur._id}/rows/3002`)).body.total, 1);

  const overview = (await api('GET', '/rates')).body.rates;
  const b = overview.books.find((x) => x._id === book._id);
  assert.deepEqual(b.lists.map((l) => l.month), ['2026-12', '2026-11', '2026-10']);
  assert.equal(b.current.count, 1);
  assert.equal(overview.books.find((x) => x._id === other._id).current, null);

  const del = await api('DELETE', `/rates/books/${book._id}`);
  assert.equal(del.body.listsRemoved, 3);
  assert.equal((await api('GET', `/rates/books/${book._id}/current`)).status, 404);
});

test('customers: only owner or manager can delete, and only without orders or payments', async () => {
  const c = (await api('POST', '/customers', { name: 'Delete Me', phone: '0300-0000000' })).body.customer;
  assert.equal((await api('DELETE', `/customers/${c._id}`, null, staffToken)).status, 403);
  assert.equal((await api('DELETE', `/customers/${c._id}`)).status, 200);
  assert.equal((await api('GET', `/customers/${c._id}`)).status, 404);

  const orders = (await api('GET', '/orders')).body.orders;
  const withOrder = orders.find((o) => o.customer)?.customer;
  const id = withOrder?._id || withOrder;
  if (id) assert.equal((await api('DELETE', `/customers/${id}`)).status, 409);
});

test('orders keep linked file paths: on create, added later, and unlinked', async () => {
  const r = await api('POST', '/orders', {
    newCustomer: { name: 'Files Customer' },
    items: [{ productType: cardType._id, quantity: 100, unitPrice: 50,
      specs: { brideName: 'A', groomName: 'B', baratDate: '2026-12-30', language: 'Urdu' } }],
    files: ['"D:\\Designs\\Ahmed\\card front.cdr"', 'D:\\Designs\\Ahmed\\proof.pdf'],
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  let o = r.body.order;
  assert.deepEqual(o.files.map((f) => [f.path, f.name]), [
    ['D:\\Designs\\Ahmed\\card front.cdr', 'card front.cdr'],
    ['D:\\Designs\\Ahmed\\proof.pdf', 'proof.pdf'],
  ]);

  const bad = await api('POST', `/orders/${o._id}/files`, { paths: ['card.cdr'] });
  assert.equal(bad.status, 400);

  const add = await api('POST', `/orders/${o._id}/files`, { paths: ['d:\\designs\\ahmed\\PROOF.pdf', '\\\\SHOP-PC\\Work\\logo.ai'] }, staffToken);
  assert.equal(add.status, 201, JSON.stringify(add.body));
  assert.equal(add.body.added, 1); // the proof is already linked
  o = add.body.order;
  assert.equal(o.files.length, 3);
  assert.equal(o.files[2].name, 'logo.ai');
  assert.equal(o.files[2].addedBy.name.length > 0, true);

  const del = await api('DELETE', `/orders/${o._id}/files/${o.files[0]._id}`);
  assert.equal(del.status, 200);
  assert.deepEqual(del.body.order.files.map((f) => f.name), ['proof.pdf', 'logo.ai']);
  assert.equal((await api('DELETE', `/orders/${o._id}/files/${o.files[0]._id}`)).status, 404);
});

test('rates: company discount per book and card printing cost, for the card profit', async () => {
  const book = (await api('POST', '/rates/books', { name: 'Discount Book', extraInnerPerPc: 6 })).body.book;
  assert.equal(book.discountPct, 0);
  const p = await api('PATCH', `/rates/books/${book._id}`, { discountPct: 30 });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.body.book.discountPct, 30);
  assert.equal(p.body.book.extraInnerPerPc, 6); // not reset by the patch
  assert.equal((await api('PATCH', `/rates/books/${book._id}`, { discountPct: 95 })).status, 400);
  assert.equal((await api('PATCH', `/rates/books/${book._id}`, { discountPct: 10 }, staffToken)).status, 403);

  const put = await api('PUT', '/rates', { cards: { printCostPer100: 250 } });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  const all = (await api('GET', '/rates', null, staffToken)).body.rates;
  assert.equal(all.cards.printCostPer100, 250);
  assert.ok(all.flex); // flex rates untouched
  assert.equal(all.books.find((b) => b._id === book._id).discountPct, 30);
  await api('DELETE', `/rates/books/${book._id}`);
});

test('activity log: who did what, readable, owner only', async () => {
  const { Activity } = await import('../src/models/Activity.js');
  await api('POST', '/auth/login', { email: 'nobody@msprinter.test', password: 'wrong-pass' }, null);
  const cr = await api('POST', '/customers', { name: 'Log Customer', phone: '0300-1112223' }, staffToken);
  assert.equal(cr.status, 201, JSON.stringify(cr.body));
  const c = cr.body.customer;
  const o = (await api('POST', '/orders', {
    customer: c._id,
    items: [{ productType: cardType._id, quantity: 100, unitPrice: 50, specs: { brideName: 'A', groomName: 'B', baratDate: '2026-12-30', language: 'Urdu' } }],
    advance: { amount: 1000, method: 'cash' },
  }, staffToken)).body.order;
  await api('POST', `/orders/${o._id}/status`, { status: 'designing' }, staffToken);
  await api('POST', `/orders/${o._id}/payments`, { amount: 500, method: 'jazzcash' }, staffToken);
  await api('DELETE', `/orders/${o._id}`);
  await api('DELETE', `/customers/${c._id}`);

  assert.equal((await api('GET', '/activity', null, staffToken)).status, 403);
  const r = await api('GET', '/activity?limit=100');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const text = r.body.entries.map((e) => `${e.userName || '-'}: ${e.summary}`);
  const has = (re) => assert.ok(text.some((t) => re.test(t)), `missing ${re}\n${text.join('\n')}`);
  has(/^-: Failed sign-in for nobody@msprinter\.test$/);
  has(/^Counter Staff: Added customer Log Customer \(0300-1112223\)$/);
  has(new RegExp(`: Took order ${o.orderNo} for Log Customer: .*total Rs 5,000, advance Rs 1,000$`));
  has(new RegExp(`: Moved order ${o.orderNo} for Log Customer to Designing$`));
  has(new RegExp(`: Received Rs 500 \\(JazzCash\\) on order ${o.orderNo}, balance now Rs 3,500$`));
  has(new RegExp(`: Deleted order ${o.orderNo} and its 2 payments$`));
  has(/: Deleted customer Log Customer$/);
  assert.ok(r.body.users.length >= 2);
  const raw = (await api('GET', '/activity?limit=100  assert.ok(r.body.users.length >= 2);page=1')).body.entries.concat((await api('GET', '/activity?limit=100&page=2')).body.entries)
    .filter((e) => /^(POST|PUT|PATCH|DELETE) /.test(e.summary));
  assert.deepEqual(raw.map((e) => e.summary), []); // every change has a readable sentence

  const byStaff = await api('GET', `/activity?q=${o.orderNo}&area=payment`);
  assert.ok(byStaff.body.entries.every((e) => e.area === 'payment'));
  assert.ok(byStaff.body.entries.length >= 1);
  assert.ok(await Activity.countDocuments({ action: 'auth.login' }) >= 1);
});

test('orders can be edited: customer, details and items until printing', async () => {
  const mk = (qty, price) => [{ productType: cardType._id, quantity: qty, unitPrice: price, specs: { brideName: 'A', groomName: 'B', baratDate: '2026-12-30', language: 'Urdu' } }];
  const o = (await api('POST', '/orders', { newCustomer: { name: 'Edit Me' }, items: mk(100, 50), dueDate: '2026-12-28', advance: { amount: 2000 } }, staffToken)).body.order;
  const other = (await api('POST', '/customers', { name: 'Right Customer' })).body.customer;

  let r = await api('PATCH', `/orders/${o._id}`, { customer: other._id, items: mk(200, 45), discount: 500, priority: 'urgent', notes: 'Gold foil', dueDate: null }, staffToken);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.order.customer.name, 'Right Customer');
  assert.equal(r.body.order.total, 8500);
  assert.equal(r.body.order.balance, 6500);
  assert.equal(r.body.order.priority, 'urgent');
  assert.equal(r.body.order.dueDate, undefined);
  const pays = (await api('GET', `/orders/${o._id}`)).body.payments;
  assert.ok(pays.every((p) => String(p.customer) === other._id)); // the advance moved with the order

  r = await api('PATCH', `/orders/${o._id}`, { items: mk(100, 10) });
  assert.equal(r.status, 400, JSON.stringify(r.body)); // 500 total < 2000 paid
  assert.match(r.body.error, /less than what has been paid/);

  await api('POST', `/orders/${o._id}/status`, { status: 'printing' });
  assert.equal((await api('PATCH', `/orders/${o._id}`, { items: mk(300, 45) })).status, 409);
  assert.equal((await api('PATCH', `/orders/${o._id}`, { notes: 'Still editable' })).status, 200);
});

test('rates: visiting card qualities per 1000 cards', async () => {
  let r = await api('PUT', '/rates', { visitingCards: [
    { name: 'Matte 350 gsm, one side', costPer1000: 900, sellPer1000: 1500 },
    { name: 'Glossy UV, both sides', costPer1000: 1800, sellPer1000: 3000 },
  ] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.visitingCards.length, 2);
  const keepId = r.body.visitingCards[1]._id;

  // Edit one, drop the other; the kept row keeps its id
  r = await api('PUT', '/rates', { visitingCards: [{ _id: keepId, name: 'Glossy UV, both sides', costPer1000: 1800, sellPer1000: 3200 }] });
  assert.equal(r.status, 200);
  const got = (await api('GET', '/rates')).body.rates.visitingCards;
  assert.deepEqual(got.map((v) => [v._id, v.sellPer1000]), [[keepId, 3200]]);

  assert.equal((await api('PUT', '/rates', { visitingCards: [{ name: 'A', costPer1000: 1, sellPer1000: 2 }, { name: 'a', costPer1000: 1, sellPer1000: 2 }] })).status, 400);
  assert.equal((await api('PUT', '/rates', { visitingCards: [] }, staffToken)).status, 403);
  // flex and card rates are untouched by a visiting card save
  assert.equal((await api('GET', '/rates')).body.rates.cards.printCostPer100, 250);
});

test('activity log: only the owner can read it, not a manager or staff', async () => {
  const made = await api('POST', '/users', { name: 'Shop Manager', email: 'manager@msprinter.test', password: 'manager-pass-123', role: 'manager' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const managerToken = (await api('POST', '/auth/login', { email: 'manager@msprinter.test', password: 'manager-pass-123' }, null)).body.token;
  assert.equal((await api('GET', '/activity', null, managerToken)).status, 403);
  assert.equal((await api('GET', '/activity', null, staffToken)).status, 403);
  assert.equal((await api('GET', '/activity')).status, 200);
});

test('products keep their own stock: asked on the product form, used by orders', async () => {
  // A new product with two designs in stock
  let r = await api('POST', '/product-types', {
    name: 'Visiting Card', unit: 'card', defaultPrice: 3, minQuantity: 100,
    stock: [
      { code: 'vc-matte', name: 'Matte 350 gsm', quantity: 5000, costPrice: 1, salePrice: 3, reorderLevel: 1000 },
      { code: 'VC-UV', name: 'Glossy UV', quantity: 500, costPrice: 2, salePrice: 5, reorderLevel: 1000 },
    ],
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const vc = r.body.productType;
  assert.equal(vc.tracksStock, true);
  assert.deepEqual(r.body.stock.map((s) => [s.code, s.quantity, s.unit]), [['VC-MATTE', 5000, 'card'], ['VC-UV', 500, 'card']]);
  const uvId = r.body.stock[1]._id;

  // The products list shows how much stock each has, and what is low
  const listed = (await api('GET', '/product-types')).body.productTypes.find((t) => t._id === vc._id);
  assert.deepEqual([listed.stock.items, listed.stock.quantity, listed.stock.low, listed.stock.value], [2, 5500, 1, 6000]);

  // A code already used elsewhere is refused before anything is saved
  r = await api('POST', '/product-types', { name: 'Clash', stock: [{ code: 'VC-UV', name: 'x' }] });
  assert.equal(r.status, 400);
  assert.match(JSON.stringify(r.body.details), /already used by Visiting Card/);
  assert.equal((await api('GET', '/product-types?all=true')).body.productTypes.some((t) => t.name === 'Clash'), false);

  // Edit: change a price, drop Matte (hidden, history kept), add a new one
  r = await api('PATCH', `/product-types/${vc._id}`, { stock: [
    { _id: uvId, code: 'VC-UV', name: 'Glossy UV, both sides', costPrice: 2, salePrice: 6, reorderLevel: 100, quantity: 99999 },
    { code: 'VC-KRAFT', name: 'Kraft paper', quantity: 200, costPrice: 3, salePrice: 8 },
  ] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.stock.map((s) => [s.code, s.name, s.quantity, s.salePrice]),
    [['VC-KRAFT', 'Kraft paper', 200, 8], ['VC-UV', 'Glossy UV, both sides', 500, 6]]); // quantity isn't overwritten by an edit
  const matte = (await api('GET', '/inventory/VC-MATTE')).body;
  assert.equal(matte.item.active, false);
  assert.equal(matte.movements[0].reason, 'Opening stock');

  // The order form lists this product's stock, and an order takes from it at printing
  const forOrder = (await api('GET', `/inventory?product=${vc._id}`)).body.items.map((i) => i.code);
  assert.deepEqual(forOrder.sort(), ['VC-KRAFT', 'VC-UV']);
  const o = (await api('POST', '/orders', { newCustomer: { name: 'Card Buyer' }, items: [{ productType: vc._id, inventoryCode: 'VC-UV', quantity: 200 }] })).body.order;
  assert.equal(o.total, 1200); // uses the stock item's sale price
  for (const s of ['designing', 'proof_sent', 'approved', 'printing']) await api('POST', `/orders/${o._id}/status`, { status: s });
  assert.equal((await api('GET', '/inventory/VC-UV')).body.item.quantity, 300);
  // Inventory shows which product an item belongs to
  assert.equal((await api('GET', '/inventory?q=VC-UV')).body.items[0].product.name, 'Visiting Card');
});

test('a customer takes more on the same order: added apart, with stock and totals', async () => {
  let r = await api('POST', '/product-types', { name: 'Shield', unit: 'shield', defaultPrice: 1500,
    stock: [{ code: 'SH-GOLD', name: 'Gold shield', quantity: 30, costPrice: 800, salePrice: 1500 }] });
  const shield = r.body.productType;
  r = await api('POST', '/orders', { newCustomer: { name: 'City School' }, items: [{ productType: shield._id, inventoryCode: 'SH-GOLD', quantity: 20 }],
    advance: { amount: 30000 } });
  const o = r.body.order;
  assert.equal(o.total, 30000);
  for (const s of ['approved', 'printing', 'ready', 'delivered']) await api('POST', `/orders/${o._id}/status`, { status: s });
  assert.equal((await api('GET', '/inventory/SH-GOLD')).body.item.quantity, 10);

  // Delivered, then they come back for 2 more
  r = await api('POST', `/orders/${o._id}/add-items`, { items: [{ productType: shield._id, inventoryCode: 'SH-GOLD', quantity: 2 }], note: 'Came back for 2 more' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const after = r.body.order;
  assert.equal(after.items.length, 2);
  assert.equal(after.items[0].addedAt, undefined);
  assert.ok(after.items[1].addedAt);
  assert.equal(after.items[1].addedBy.name, 'Owner');
  assert.equal(after.items[1].addNote, 'Came back for 2 more');
  assert.deepEqual([after.total, after.paid, after.balance], [33000, 30000, 3000]);
  assert.equal((await api('GET', '/inventory/SH-GOLD')).body.item.quantity, 8); // stock taken right away

  const log = (await api('GET', '/activity?q=Added to order')).body.entries[0];
  assert.match(log.summary, /Added to order .*2 × Shield SH-GOLD \(Came back for 2 more\), total now Rs 33,000/);

  // The first items can't be taken off here; an added one can, and its stock comes back
  assert.equal((await api('DELETE', `/orders/${o._id}/items/${after.items[0]._id}`)).status, 409);
  r = await api('DELETE', `/orders/${o._id}/items/${after.items[1]._id}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.order.total, 30000);
  assert.equal((await api('GET', '/inventory/SH-GOLD')).body.item.quantity, 10);

  // Not below what was paid: pay for the add-on, then removing it is refused
  r = await api('POST', `/orders/${o._id}/add-items`, { items: [{ productType: shield._id, quantity: 1, unitPrice: 1000 }] });
  await api('POST', `/orders/${o._id}/payments`, { amount: 1000 });
  assert.equal((await api('DELETE', `/orders/${o._id}/items/${r.body.order.items[1]._id}`)).status, 400);

  // Editing early keeps an added line marked as added
  const early = (await api('POST', '/orders', { newCustomer: { name: 'Early' }, items: [{ productType: shield._id, quantity: 3 }] })).body.order;
  const more = (await api('POST', `/orders/${early._id}/add-items`, { items: [{ productType: shield._id, quantity: 1 }] })).body.order;
  r = await api('PATCH', `/orders/${early._id}`, { items: more.items.map((it) => ({ _id: it._id, productType: shield._id, quantity: it.quantity + 1 })) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.order.items.map((it) => [it.quantity, !!it.addedAt]), [[4, false], [2, true]]);

  // A cancelled order takes nothing more
  await api('POST', `/orders/${early._id}/status`, { status: 'cancelled' });
  assert.equal((await api('POST', `/orders/${early._id}/add-items`, { items: [{ productType: shield._id, quantity: 1 }] })).status, 409);
});

test('a stock item and the product it is sold as stay linked', async () => {
  // Added in both places with the same name
  const loose = await api('POST', '/inventory', { code: 'dm-6', name: 'Diamond 6inch', quantity: 16, costPrice: 400, salePrice: 900 });
  assert.equal(loose.status, 201);
  assert.ok(!loose.body.item.product);
  const pt = await api('POST', '/product-types', { name: 'diamond  6inch' });
  assert.equal(pt.body.stock.length, 1);
  assert.equal(pt.body.productType.tracksStock, true);

  // Added in Inventory only: it becomes a product that orders can use
  const own = await api('POST', '/inventory', { code: 'STD-1', name: 'Standy', quantity: 10, salePrice: 2500, ownProduct: true });
  assert.equal(own.body.item.product.name, 'Standy');
  const listed = (await api('GET', '/product-types')).body.productTypes.find((t) => t.name === 'Standy');
  assert.equal(listed.stock.quantity, 10);
  assert.equal(listed.defaultPrice, 2500);

  // A second one with the same name joins the same product
  const second = await api('POST', '/inventory', { code: 'STD-2', name: 'standy', ownProduct: true });
  assert.equal(second.body.item.product._id, listed._id);

  // A repeated code makes no product
  const dup = await api('POST', '/inventory', { code: 'std-1', name: 'Never made', ownProduct: true });
  assert.equal(dup.status, 400);
  assert.ok(!(await api('GET', '/product-types?all=true')).body.productTypes.some((t) => t.name === 'Never made'));

  // Unlinking keeps everything else as it was
  const off = await api('PATCH', `/inventory/${loose.body.item._id}`, { product: null });
  assert.ok(!off.body.item.product);
  assert.equal(off.body.item.salePrice, 900);
  assert.equal(off.body.item.active, true);
  const on = await api('PATCH', `/inventory/${loose.body.item._id}`, { ownProduct: true });
  assert.equal(on.body.item.product._id, pt.body.productType._id);
});
