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
  await seedDatabase();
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
