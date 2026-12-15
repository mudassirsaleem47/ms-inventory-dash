import { ProductType } from './models/ProductType.js';
import { InventoryItem } from './models/Inventory.js';
import { User } from './models/User.js';
import { Customer } from './models/Customer.js';
import { Order, nextOrderNo } from './models/Order.js';
import { Payment } from './models/Finance.js';
import { moveStock } from './services/stock.js';
import { buildItems, syncPaid } from './services/orders.js';
import { DEMO_CUSTOMERS, INVENTORY, PRODUCT_TYPES } from './seed-data.js';

// Sample stock (card designs, mugs, shirts…) is only added with demo: the real shop enters its own.
export async function seedDatabase({ demo = false, sampleStock = demo } = {}) {
  const report = { productTypes: 0, inventory: 0, owner: 'exists', customers: 0, orders: 0 };

  for (const t of PRODUCT_TYPES) {
    const r = await ProductType.updateOne({ slug: t.slug }, { $setOnInsert: t }, { upsert: true });
    report.productTypes += r.upsertedCount;
  }

  // Owner account comes from SEED_OWNER_* in server/.env
  const email = process.env.SEED_OWNER_EMAIL;
  const password = process.env.SEED_OWNER_PASSWORD;
  let owner = email ? await User.findOne({ email: email.toLowerCase() }) : await User.findOne({ role: 'owner' });
  if (!owner) {
    if (!email || !password) throw new Error('Set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD in server/.env to create the owner account');
    owner = new User({ name: process.env.SEED_OWNER_NAME || 'Owner', email, role: 'owner' });
    await owner.setPassword(password);
    await owner.save();
    report.owner = `created ${email}`;
  }

  for (const { quantity, ...it } of sampleStock ? INVENTORY : []) {
    if (await InventoryItem.exists({ code: it.code })) continue;
    const created = await InventoryItem.create({ ...it, quantity: 0 });
    if (quantity > 0) await moveStock(created._id, quantity, { type: 'in', reason: 'Opening stock', unitCost: it.costPrice, by: owner._id });
    report.inventory += 1;
  }

  if (demo && (await Order.countDocuments()) === 0) {
    const customers = [];
    for (const c of DEMO_CUSTOMERS) {
      customers.push(await Customer.findOneAndUpdate({ phone: c.phone }, { $setOnInsert: c }, { upsert: true, returnDocument: 'after' }));
      report.customers += 1;
    }
    const type = async (slug) => (await ProductType.findOne({ slug }))._id;
    const samples = [
      {
        customer: customers[0], advance: 20000, due: 12,
        items: [{ productType: await type('wedding-card'), inventoryCode: 'WC-1001', quantity: 400,
          specs: { brideName: 'Ayesha', brideFather: 'Muhammad Aslam', groomName: 'Ahmed Raza', groomFather: 'Raza Hussain',
            mehndiDate: '2026-12-18', baratDate: '2026-12-19', walimaDate: '2026-12-21', venue: 'Royal Palm Marquee, Canal Road, Lahore',
            language: 'Urdu + English', printColor: 'Gold foil', insertCards: 2, envelope: 'Included' } }],
      },
      {
        customer: customers[1], advance: 30000, due: 5,
        items: [
          { productType: await type('shield'), inventoryCode: 'SH-WOOD-10', quantity: 25, specs: { recipientName: 'Position holders (25)', awardTitle: 'Annual Prize Distribution 2026', institution: 'Beaconhouse School, Johar Town', material: 'Wood', size: '10 inch', logoProvided: true } },
          { productType: await type('certificate'), quantity: 300, unitPrice: 70, specs: { institution: 'Beaconhouse School, Johar Town', eventName: 'Annual Result 2026', paperSize: 'A4', paperGsm: '250 GSM', namesCount: 300, foil: true } },
        ],
      },
      {
        customer: customers[2], advance: 1000, due: 2,
        items: [{ productType: await type('mug'), inventoryCode: 'MUG-MAG', quantity: 4, specs: { printArea: 'Full wrap', designText: 'Happy Anniversary', photoProvided: true, giftBox: true } }],
      },
      {
        customer: customers[3], advance: 0, due: 20,
        items: [{ productType: await type('calendar'), quantity: 200, specs: { calendarType: 'Wall', pages: '12 pages', year: 2027, businessName: 'Al-Noor Traders', contactDetails: 'Shop 12, Shah Alam Market, Lahore. 0333-1112223' } }],
      },
    ];
    for (const s of samples) {
      const order = await Order.create({
        orderNo: await nextOrderNo(), customer: s.customer._id, items: await buildItems(s.items),
        dueDate: new Date(Date.now() + s.due * 864e5), createdBy: owner._id,
        statusHistory: [{ status: 'received', by: owner._id }],
      });
      if (s.advance) {
        await Payment.create({ order: order._id, customer: s.customer._id, amount: s.advance, kind: 'advance', method: 'cash', receivedBy: owner._id });
        await syncPaid(order._id);
      }
      report.orders += 1;
    }
  }
  return report;
}
