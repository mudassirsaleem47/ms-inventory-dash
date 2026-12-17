// Product types (what the shop makes, with their custom order fields) and customers.
import { Router } from 'express';
import { z } from 'zod';
import { ProductType, FIELD_TYPES } from '../models/ProductType.js';
import { InventoryItem, INVENTORY_CATEGORIES } from '../models/Inventory.js';
import { moveStock } from '../services/stock.js';
import { Customer, CUSTOMER_TYPES } from '../models/Customer.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Finance.js';
import { requireRole } from '../middleware/auth.js';
import { HttpError, escapeRegex, notFound, paging, parse } from '../lib/http.js';

// ---------- Product types ----------
export const productTypesRouter = Router();

const fieldBody = z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'Use letters, numbers and _ only, starting with a letter'),
  label: z.string().trim().min(1),
  type: z.enum(FIELD_TYPES).default('text'),
  options: z.array(z.string().trim()).default([]),
  required: z.boolean().default(false),
  placeholder: z.string().trim().optional(),
  group: z.string().trim().optional(),
});

const productTypeBody = z.object({
  name: z.string().trim().min(2, 'Give the product a name'),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes').optional(),
  description: z.string().trim().optional(),
  unit: z.string().trim().min(1).default('piece'),
  defaultPrice: z.number().min(0).default(0),
  minQuantity: z.number().int().min(1).default(1),
  inventoryCategory: z.string().trim().optional(),
  fields: z.array(fieldBody).default([]),
  active: z.boolean().default(true),
  tracksStock: z.boolean().optional(),
  // The product's stock, asked on its form. Rows with an _id update that item; rows without
  // one are new items (quantity is their opening stock); items left out are hidden.
  stock: z.array(z.object({
    _id: z.string().optional(),
    code: z.string().trim().min(1, 'Enter a code, e.g. the design number').max(40).transform((s) => s.toUpperCase()),
    name: z.string().trim().min(1, 'Enter what it is').max(120),
    quantity: z.number().min(0).optional(),
    costPrice: z.number().min(0).default(0),
    salePrice: z.number().min(0).default(0),
    reorderLevel: z.number().min(0).default(0),
  })).max(500).optional(),
});

// Codes must be unique across all stock, so check them before saving anything
async function checkStock(rows, productId) {
  if (!rows) return;
  const problems = [];
  const seen = new Map();
  rows.forEach((r, i) => {
    if (seen.has(r.code)) problems.push({ field: `stock.${i}.code`, message: `${r.code} is listed twice` });
    seen.set(r.code, i);
  });
  const taken = await InventoryItem.find({ code: { $in: [...seen.keys()] } }).select('code product').populate('product', 'name');
  for (const t of taken) {
    const i = seen.get(t.code);
    const mine = rows[i]._id && String(rows[i]._id) === String(t._id);
    if (!mine) problems.push({ field: `stock.${i}.code`, message: `${t.code} is already used${t.product?.name ? ` by ${t.product.name}` : ' in Inventory'}` });
  }
  if (problems.length) throw new HttpError(400, 'Please fix the highlighted stock', problems);
}

async function syncStock(product, rows, userId) {
  if (!rows) return;
  const current = await InventoryItem.find({ product: product._id, active: true });
  const category = INVENTORY_CATEGORIES.includes(product.inventoryCategory) ? product.inventoryCategory : 'other';
  const kept = new Set();
  for (const r of rows) {
    const fields = { code: r.code, name: r.name, unit: product.unit, costPrice: r.costPrice, salePrice: r.salePrice, reorderLevel: r.reorderLevel };
    // an item of this product, or an older unlinked item being taken over by it
    const own = r._id && (current.find((c) => String(c._id) === String(r._id))
      || await InventoryItem.findOne({ _id: r._id, $or: [{ product: null }, { product: product._id }] }));
    if (own) own.product = product._id;
    if (own) {
      Object.assign(own, fields);
      await own.save();
      kept.add(String(own._id));
    } else {
      const item = await InventoryItem.create({ ...fields, category, product: product._id, quantity: 0 });
      if (r.quantity > 0) await moveStock(item._id, r.quantity, { type: 'in', reason: 'Opening stock', unitCost: r.costPrice, by: userId });
    }
  }
  const gone = current.filter((c) => !kept.has(String(c._id)));
  if (gone.length) await InventoryItem.updateMany({ _id: { $in: gone.map((c) => c._id) } }, { active: false }); // history stays
}

const productStock = (id) => InventoryItem.find({ product: id, active: true }).sort({ code: 1 });

// Field keys must be unique, and choice fields need options to choose from
function checkFields(fields = []) {
  const problems = [];
  const seen = new Set();
  fields.forEach((f, i) => {
    if (seen.has(f.key)) problems.push({ field: `fields.${i}.label`, message: `Two fields would be saved as "${f.key}". Give this one a different name.` });
    seen.add(f.key);
    if (['select', 'multiselect'].includes(f.type) && !f.options.filter(Boolean).length) {
      problems.push({ field: `fields.${i}.options`, message: 'Add at least one option to choose from' });
    }
  });
  if (problems.length) throw new HttpError(400, 'Please fix the highlighted fields', problems);
  return fields.map((f) => ({ ...f, options: f.options.filter(Boolean), group: f.group || undefined, placeholder: f.placeholder || undefined }));
}

const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'product';

async function uniqueSlug(base, ignoreId) {
  let slug = base;
  for (let n = 2; await ProductType.exists({ slug, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) }); n += 1) slug = `${base}-${n}`;
  return slug;
}

productTypesRouter.get('/', async (req, res) => {
  const filter = req.query.all === 'true' ? {} : { active: true };
  const types = await ProductType.find(filter).sort({ name: 1 });
  // How much stock each product has, for the products list
  const sums = await InventoryItem.aggregate([
    { $match: { product: { $in: types.map((t) => t._id) }, active: true } },
    { $group: { _id: '$product', items: { $sum: 1 }, quantity: { $sum: '$quantity' }, value: { $sum: { $multiply: ['$quantity', '$costPrice'] } },
      low: { $sum: { $cond: [{ $lte: ['$quantity', '$reorderLevel'] }, 1, 0] } } } },
  ]);
  const byId = new Map(sums.map((s) => [String(s._id), s]));
  res.json({ productTypes: types.map((t) => {
    const s = byId.get(String(t._id));
    return { ...t.toJSON(), stock: s ? { items: s.items, quantity: s.quantity, value: s.value, low: s.low } : null };
  }) });
});

productTypesRouter.get('/:id', async (req, res) => {
  const t = await ProductType.findOne({ $or: [{ slug: req.params.id }, ...(/^[a-f\d]{24}$/i.test(req.params.id) ? [{ _id: req.params.id }] : [])] });
  if (!t) throw notFound('Product type');
  res.json({ productType: t, stock: await productStock(t._id) });
});

productTypesRouter.post('/', requireRole('owner', 'manager'), async (req, res) => {
  const body = parse(productTypeBody, req.body);
  body.fields = checkFields(body.fields);
  body.slug = await uniqueSlug(body.slug || slugify(body.name));
  if (!body.inventoryCategory) delete body.inventoryCategory;
  const { stock, ...fields } = body;
  if (stock?.length) fields.tracksStock = true;
  await checkStock(stock);
  const t = await ProductType.create(fields);
  await syncStock(t, stock, req.user._id);
  res.status(201).json({ productType: t, stock: await productStock(t._id) });
});

// Editing keeps old orders intact: their details stay saved even if a field is removed later
productTypesRouter.patch('/:id', requireRole('owner', 'manager'), async (req, res) => {
  const body = parse(productTypeBody.partial(), req.body);
  const t = await ProductType.findById(req.params.id);
  if (!t) throw notFound('Product type');
  if (body.fields) body.fields = checkFields(body.fields);
  if (body.slug) body.slug = await uniqueSlug(body.slug, t._id);
  if ('inventoryCategory' in body && !body.inventoryCategory) {
    t.inventoryCategory = undefined;
    delete body.inventoryCategory;
  }
  const { stock, ...fields } = body;
  await checkStock(stock, t._id);
  Object.assign(t, fields);
  await t.save();
  await syncStock(t, stock, req.user._id);
  res.json({ productType: t, stock: await productStock(t._id) });
});

// ---------- Customers ----------
export const customersRouter = Router();

const customerBody = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().optional(),
  whatsapp: z.string().trim().optional(),
  email: z.union([z.string().email(), z.literal('')]).optional(),
  type: z.enum(CUSTOMER_TYPES).default('individual'),
  organization: z.string().trim().optional(),
  address: z.string().trim().optional(),
  city: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

customersRouter.get('/', async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
    filter.$or = [{ name: rx }, { phone: rx }, { organization: rx }, { email: rx }];
  }
  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit),
    Customer.countDocuments(filter),
  ]);
  res.json({ customers, total, page, limit });
});

customersRouter.get('/:id', async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw notFound('Customer');
  const orders = await Order.find({ customer: customer._id }).sort({ createdAt: -1 }).limit(50)
    .select('orderNo status total paid balance dueDate createdAt items.productName');
  const open = orders.filter((o) => o.status !== 'cancelled');
  res.json({
    customer,
    orders,
    summary: {
      orders: open.length,
      billed: open.reduce((s, o) => s + o.total, 0),
      paid: open.reduce((s, o) => s + o.paid, 0),
      outstanding: open.reduce((s, o) => s + Math.max(0, o.balance), 0),
    },
  });
});

customersRouter.post('/', async (req, res) => {
  res.status(201).json({ customer: await Customer.create(parse(customerBody, req.body)) });
});

customersRouter.patch('/:id', async (req, res) => {
  const c = await Customer.findByIdAndUpdate(req.params.id, parse(customerBody.partial(), req.body), { returnDocument: 'after', runValidators: true });
  if (!c) throw notFound('Customer');
  res.json({ customer: c });
});

customersRouter.delete('/:id', requireRole('owner', 'manager'), async (req, res) => {
  const [orders, payments] = await Promise.all([
    Order.countDocuments({ customer: req.params.id }),
    Payment.countDocuments({ customer: req.params.id }),
  ]);
  if (orders || payments) throw new HttpError(409, 'This customer has orders or payments, so they cannot be deleted');
  const c = await Customer.findByIdAndDelete(req.params.id);
  if (!c) throw notFound('Customer');
  res.locals.subject = c.name;
  res.json({ ok: true });
});
