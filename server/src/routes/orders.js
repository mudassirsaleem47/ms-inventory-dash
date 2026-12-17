import { Router } from 'express';
import { z } from 'zod';
import { Order, ORDER_STATUSES, nextOrderNo } from '../models/Order.js';
import { Customer } from '../models/Customer.js';
import { Payment, PAYMENT_KINDS, PAYMENT_METHODS } from '../models/Finance.js';
import { HttpError, escapeRegex, isId, notFound, paging, parse } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { buildItems, changeStatus, deductStock, deleteOrder, returnStock, syncPaid } from '../services/orders.js';

export const ordersRouter = Router();

const itemBody = z.object({
  _id: z.string().refine(isId).optional(), // an existing line of the order, when editing
  productType: z.string().refine(isId, 'Pick a product type'),
  inventoryItem: z.string().refine(isId).optional(),
  inventoryCode: z.string().trim().optional(), // e.g. wedding card design "WC-1042"
  description: z.string().trim().optional(),
  quantity: z.number().int().min(1),
  unitPrice: z.number().min(0).optional(), // defaults to the stock item's or product's price
  specs: z.record(z.string(), z.any()).default({}),
});

const newCustomerBody = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().optional(),
  type: z.enum(['individual', 'school', 'business', 'other']).default('individual'),
  organization: z.string().trim().optional(),
});

// A full path on a shop computer: C:\..., D:/..., a network share \\PC\share\... or /Users/...
const filePath = z.string().trim().max(1000)
  .transform((p) => p.replace(/^"(.*)"$/, '$1')) // Windows "Copy as path" adds quotes
  .refine((p) => /^([a-zA-Z]:[\\/]|\\\\[^\\]+\\|\/)/.test(p), 'Use the full path of the file, like D:\\Designs\\card.cdr');
const fileName = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;
const linkFiles = (paths, userId) => [...new Set(paths)].map((path) => ({ path, name: fileName(path), addedBy: userId }));

const orderBody = z.object({
  // Either an existing customer id, or a new walk-in customer to create
  customer: z.string().refine(isId).optional(),
  newCustomer: newCustomerBody.optional(),
  items: z.array(itemBody).min(1, 'Add at least one item'),
  priority: z.enum(['normal', 'urgent']).default('normal'),
  dueDate: z.coerce.date().optional(),
  discount: z.number().min(0).default(0),
  notes: z.string().trim().optional(),
  advance: z.object({ amount: z.number().min(1), method: z.enum(PAYMENT_METHODS).default('cash') }).optional(),
  files: z.array(filePath).max(50).optional(),
});

const populate = (q) => q.populate('customer', 'name phone organization type address city').populate('createdBy', 'name')
  .populate('statusHistory.by', 'name').populate('files.addedBy', 'name').populate('items.addedBy', 'name');

ordersRouter.get('/', async (req, res) => {
  const { page, limit, skip } = paging(req.query);
  const filter = {};
  if (req.query.status) filter.status = { $in: String(req.query.status).split(',') };
  if (req.query.customer) filter.customer = req.query.customer;
  if (req.query.unpaid === 'true') filter.balance = { $gt: 0 };
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
  }
  if (req.query.dueBefore) filter.dueDate = { $lte: new Date(req.query.dueBefore) };
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
    const customers = await Customer.find({ $or: [{ name: rx }, { phone: rx }, { organization: rx }] }).select('_id');
    filter.$or = [{ orderNo: rx }, { customer: { $in: customers.map((c) => c._id) } }, { 'items.inventoryCode': rx }];
  }
  const sort = req.query.sort === 'due' ? { dueDate: 1 } : { createdAt: -1 };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort(sort).skip(skip).limit(limit).populate('customer', 'name phone organization'),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, limit });
});

ordersRouter.get('/:id', async (req, res) => {
  const order = await populate(Order.findOne(isId(req.params.id) ? { _id: req.params.id } : { orderNo: req.params.id.toUpperCase() }))
    .populate('items.productType', 'name slug fields unit');
  if (!order) throw notFound('Order');
  const payments = await Payment.find({ order: order._id }).sort({ date: 1 }).populate('receivedBy', 'name');
  res.json({ order, payments });
});

ordersRouter.post('/', async (req, res) => {
  const body = parse(orderBody, req.body);
  let customerId = body.customer;
  if (!customerId && body.newCustomer) {
    customerId = (await Customer.create(body.newCustomer))._id;
  }
  if (!customerId) throw new HttpError(400, 'Pick a customer or add a new one');
  if (!(await Customer.exists({ _id: customerId }))) throw notFound('Customer');

  const items = await buildItems(body.items);
  const order = await Order.create({
    orderNo: await nextOrderNo(),
    customer: customerId,
    items,
    priority: body.priority,
    dueDate: body.dueDate,
    discount: body.discount,
    notes: body.notes,
    files: linkFiles(body.files || [], req.user._id),
    createdBy: req.user._id,
    statusHistory: [{ status: 'received', by: req.user._id }],
  });

  if (body.advance) {
    if (body.advance.amount > order.total) throw new HttpError(400, 'Advance is more than the order total');
    await Payment.create({ order: order._id, customer: customerId, amount: body.advance.amount, kind: 'advance',
      method: body.advance.method, receivedBy: req.user._id });
    await syncPaid(order._id);
  }
  res.status(201).json({ order: await populate(Order.findById(order._id)) });
});

// Editing an order: its customer, details and (before printing starts) its items and prices.
// The total can't go below what has already been paid.
export const EDITABLE_ITEMS = ['received', 'designing', 'proof_sent', 'approved'];
ordersRouter.patch('/:id', async (req, res) => {
  const raw = { ...req.body };
  const clearDue = raw.dueDate === null || raw.dueDate === '';
  if (clearDue) delete raw.dueDate;
  const body = parse(orderBody.omit({ newCustomer: true, advance: true, files: true }).partial(), raw);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  if (body.items) {
    if (!EDITABLE_ITEMS.includes(order.status)) {
      throw new HttpError(409, 'Items can only be changed before printing starts');
    }
    const before = new Map(order.items.map((it) => [String(it._id), it]));
    order.items = (await buildItems(body.items)).map((it, i) => {
      // lines added later keep when / by whom they were added
      const old = body.items[i]._id && before.get(String(body.items[i]._id));
      return old?.addedAt ? { ...it, addedAt: old.addedAt, addedBy: old.addedBy, addNote: old.addNote } : it;
    });
  }
  let customerChanged = false;
  if (body.customer && String(body.customer) !== String(order.customer)) {
    if (!(await Customer.exists({ _id: body.customer }))) throw notFound('Customer');
    order.customer = body.customer;
    customerChanged = true;
  }
  for (const k of ['priority', 'dueDate', 'discount', 'notes']) if (k in body) order[k] = body[k];
  if (clearDue) order.dueDate = undefined;
  await order.validate(); // recalculates the totals
  if (order.total < order.paid) {
    throw new HttpError(400, `The new total (${order.total}) is less than what has been paid (${order.paid}). Record a refund first.`);
  }
  await order.save();
  if (customerChanged) await Payment.updateMany({ order: order._id }, { customer: order.customer });
  res.json({ order: await populate(Order.findById(order._id)) });
});

// The customer takes more on the same order ("2 more shields"). Works at any stage before
// cancelling; the new lines are kept apart (when, by whom, why) so the order shows what was
// taken first and what came later. If the order's stock was already taken, theirs is too.
ordersRouter.post('/:id/add-items', async (req, res) => {
  const body = parse(z.object({
    items: z.array(itemBody.omit({ _id: true })).min(1, 'Add at least one item').max(50),
    note: z.string().trim().max(300).optional(),
  }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  if (order.status === 'cancelled') throw new HttpError(409, 'This order is cancelled. Take a new order instead.');
  const at = new Date();
  const added = (await buildItems(body.items)).map((it) => ({ ...it, addedAt: at, addedBy: req.user._id, addNote: body.note || undefined }));
  const start = order.items.length;
  order.items.push(...added);
  const fresh = order.items.slice(start);
  if (order.stockDeducted) await deductStock(order, req.user._id, fresh);
  try {
    await order.save();
  } catch (err) {
    if (order.stockDeducted) await returnStock(order, req.user._id, 'not saved', fresh);
    throw err;
  }
  res.status(201).json({ added: fresh.length, order: await populate(Order.findById(order._id)).populate('items.productType', 'name slug fields unit') });
});

// Take back a line that was added later (a mistake, or the customer returned it). Its stock
// goes back if it had been taken. The first items of the order are changed from Edit instead.
ordersRouter.delete('/:id/items/:itemId', async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  const it = order.items.id(req.params.itemId);
  if (!it) throw notFound('Order item');
  if (!it.addedAt) throw new HttpError(409, 'Only things added later can be removed here. Edit the order to change its first items.');
  const paid = order.paid;
  const left = order.subtotal - it.total;
  if (left - Math.min(order.discount, left) < paid) {
    throw new HttpError(400, `Removing this would make the total less than what has been paid (${paid}). Record a refund first.`);
  }
  res.locals.subject = `${it.quantity} × ${it.productName}`;
  if (order.stockDeducted) await returnStock(order, req.user._id, 'item returned', [it]);
  it.deleteOne();
  await order.save();
  res.json({ order: await populate(Order.findById(order._id)).populate('items.productType', 'name slug fields unit') });
});

// Link more files to an order; a path already linked is skipped
ordersRouter.post('/:id/files', async (req, res) => {
  const { paths } = parse(z.object({ paths: z.array(filePath).min(1, 'Add at least one file').max(50) }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  const have = new Set(order.files.map((f) => f.path.toLowerCase()));
  const fresh = linkFiles(paths.filter((p) => !have.has(p.toLowerCase())), req.user._id);
  if (order.files.length + fresh.length > 50) throw new HttpError(400, 'An order can have up to 50 linked files');
  order.files.push(...fresh);
  await order.save();
  res.status(201).json({ added: fresh.length, order: await populate(Order.findById(order._id)) });
});

// Unlink a file (the file on the computer is not touched)
ordersRouter.delete('/:id/files/:fileId', async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  const f = order.files.id(req.params.fileId);
  if (!f) throw notFound('Linked file');
  res.locals.subject = f.name;
  f.deleteOne();
  await order.save();
  res.json({ order: await populate(Order.findById(order._id)) });
});

// Owner only, like deleting a payment: it also removes the order's payments.
ordersRouter.delete('/:id', requireRole('owner'), async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  const result = await deleteOrder(order, req.user._id);
  res.json({ ok: true, orderNo: order.orderNo, ...result });
});

ordersRouter.post('/:id/status', async (req, res) => {
  const { status, note } = parse(z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().optional() }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  await changeStatus(order, status, req.user._id, note);
  res.json({ order: await populate(Order.findById(order._id)) });
});

ordersRouter.post('/:id/payments', async (req, res) => {
  const body = parse(z.object({
    amount: z.number().min(1),
    kind: z.enum(PAYMENT_KINDS).default('payment'),
    method: z.enum(PAYMENT_METHODS).default('cash'),
    reference: z.string().trim().optional(),
    note: z.string().trim().optional(),
    date: z.coerce.date().optional(),
  }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order');
  if (order.status === 'cancelled' && body.kind !== 'refund') throw new HttpError(409, 'This order is cancelled; only refunds can be recorded');
  if (body.kind !== 'refund' && body.amount > order.balance) {
    throw new HttpError(400, `That is more than the remaining balance of ${order.balance}`);
  }
  if (body.kind === 'refund' && body.amount > order.paid) throw new HttpError(400, `Only ${order.paid} has been paid on this order`);
  const payment = await Payment.create({ ...body, order: order._id, customer: order.customer, receivedBy: req.user._id });
  const updated = await syncPaid(order._id);
  res.status(201).json({ payment, order: updated });
});
