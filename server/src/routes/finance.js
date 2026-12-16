// Payments list, shop expenses, the finance summary and the dashboard overview.
import { Router } from 'express';
import { z } from 'zod';
import { Payment, Expense, EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../models/Finance.js';
import { Order } from '../models/Order.js';
import { InventoryItem } from '../models/Inventory.js';
import { requireRole } from '../middleware/auth.js';
import { notFound, paging, parse } from '../lib/http.js';
import { syncPaid } from '../services/orders.js';

const range = (query, field) => {
  const r = {};
  if (query.from) r.$gte = new Date(query.from);
  if (query.to) r.$lte = new Date(query.to);
  return Object.keys(r).length ? { [field]: r } : {};
};

// ---------- Payments ----------
export const paymentsRouter = Router();

paymentsRouter.get('/', async (req, res) => {
  const { page, limit, skip } = paging(req.query, { max: 200, def: 50 });
  const filter = { ...range(req.query, 'date') };
  if (req.query.method) filter.method = req.query.method;
  const [payments, total] = await Promise.all([
    Payment.find(filter).sort({ date: -1 }).skip(skip).limit(limit)
      .populate('order', 'orderNo').populate('customer', 'name').populate('receivedBy', 'name'),
    Payment.countDocuments(filter),
  ]);
  res.json({ payments, total, page, limit });
});

// Removing a wrongly entered payment (owner only); the order balance is recalculated
paymentsRouter.delete('/:id', requireRole('owner'), async (req, res) => {
  const p = await Payment.findByIdAndDelete(req.params.id).populate('order', 'orderNo');
  if (!p) throw notFound('Payment');
  res.locals.subject = p.order?.orderNo;
  res.locals.amount = p.amount;
  if (p.order) await syncPaid(p.order._id || p.order);
  res.json({ ok: true });
});

// ---------- Expenses ----------
export const expensesRouter = Router();
expensesRouter.use(requireRole('owner', 'manager'));

const expenseBody = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().min(1),
  date: z.coerce.date().optional(),
  vendor: z.string().trim().optional(),
  method: z.enum(PAYMENT_METHODS).default('cash'),
  note: z.string().trim().optional(),
});

expensesRouter.get('/', async (req, res) => {
  const { page, limit, skip } = paging(req.query, { max: 200, def: 50 });
  const filter = { ...range(req.query, 'date') };
  if (req.query.category) filter.category = req.query.category;
  const [expenses, total] = await Promise.all([
    Expense.find(filter).sort({ date: -1 }).skip(skip).limit(limit).populate('createdBy', 'name'),
    Expense.countDocuments(filter),
  ]);
  res.json({ expenses, total, page, limit });
});

expensesRouter.post('/', async (req, res) => {
  const expense = await Expense.create({ ...parse(expenseBody, req.body), createdBy: req.user._id });
  res.status(201).json({ expense });
});

expensesRouter.patch('/:id', async (req, res) => {
  const e = await Expense.findByIdAndUpdate(req.params.id, parse(expenseBody.partial(), req.body), { returnDocument: 'after', runValidators: true });
  if (!e) throw notFound('Expense');
  res.json({ expense: e });
});

expensesRouter.delete('/:id', async (req, res) => {
  const e = await Expense.findByIdAndDelete(req.params.id);
  if (!e) throw notFound('Expense');
  res.locals.subject = e.category;
  res.locals.amount = e.amount;
  res.json({ ok: true });
});

// ---------- Reports ----------
export const reportsRouter = Router();

// GET /api/reports/finance?from=2026-11-01&to=2026-11-30
reportsRouter.get('/finance', requireRole('owner', 'manager'), async (req, res) => {
  const orderMatch = { status: { $ne: 'cancelled' }, ...range(req.query, 'createdAt') };
  const signed = { $cond: [{ $eq: ['$kind', 'refund'] }, { $multiply: ['$amount', -1] }, '$amount'] };

  const [sales, byProduct, collected, byMethod, expenses, byCategory, outstanding] = await Promise.all([
    Order.aggregate([{ $match: orderMatch }, { $group: { _id: null, total: { $sum: '$total' }, orders: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: orderMatch }, { $unwind: '$items' },
      { $group: { _id: '$items.productName', revenue: { $sum: '$items.total' }, quantity: { $sum: '$items.quantity' } } },
      { $sort: { revenue: -1 } },
    ]),
    Payment.aggregate([{ $match: range(req.query, 'date') }, { $group: { _id: null, total: { $sum: signed } } }]),
    Payment.aggregate([{ $match: range(req.query, 'date') }, { $group: { _id: '$method', total: { $sum: signed } } }, { $sort: { total: -1 } }]),
    Expense.aggregate([{ $match: range(req.query, 'date') }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Expense.aggregate([{ $match: range(req.query, 'date') }, { $group: { _id: '$category', total: { $sum: '$amount' } } }, { $sort: { total: -1 } }]),
    Order.aggregate([{ $match: { status: { $ne: 'cancelled' }, balance: { $gt: 0 } } }, { $group: { _id: null, total: { $sum: '$balance' }, orders: { $sum: 1 } } }]),
  ]);

  const collectedTotal = collected[0]?.total || 0;
  const expenseTotal = expenses[0]?.total || 0;
  res.json({
    sales: sales[0]?.total || 0,
    orders: sales[0]?.orders || 0,
    collected: collectedTotal,
    expenses: expenseTotal,
    profit: collectedTotal - expenseTotal, // cash basis: money in − money out
    outstanding: outstanding[0]?.total || 0,
    outstandingOrders: outstanding[0]?.orders || 0,
    byProduct: byProduct.map((r) => ({ product: r._id, revenue: r.revenue, quantity: r.quantity })),
    byMethod: byMethod.map((r) => ({ method: r._id, total: r.total })),
    expensesByCategory: byCategory.map((r) => ({ category: r._id, total: r.total })),
  });
});

// GET /api/reports/dashboard: what needs attention today
reportsRouter.get('/dashboard', async (_req, res) => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const inThreeDays = new Date(startOfDay.getTime() + 3 * 864e5);
  const open = { status: { $nin: ['delivered', 'cancelled'] } };

  const [byStatus, dueSoon, overdue, lowStock, today, recent] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.find({ ...open, dueDate: { $gte: startOfDay, $lte: inThreeDays } }).sort({ dueDate: 1 }).limit(10)
      .populate('customer', 'name phone').select('orderNo status dueDate total balance customer items.productName priority'),
    Order.countDocuments({ ...open, dueDate: { $lt: startOfDay } }),
    InventoryItem.find({ active: true, $expr: { $lte: ['$quantity', '$reorderLevel'] } }).sort({ quantity: 1 }).limit(10)
      .select('code name category quantity reorderLevel unit'),
    Payment.aggregate([
      { $match: { date: { $gte: startOfDay } } },
      { $group: { _id: null, total: { $sum: { $cond: [{ $eq: ['$kind', 'refund'] }, { $multiply: ['$amount', -1] }, '$amount'] } } } },
    ]),
    Order.find().sort({ createdAt: -1 }).limit(8).populate('customer', 'name')
      .select('orderNo status total balance createdAt customer items.productName'),
  ]);

  res.json({
    ordersByStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.count])),
    dueSoon,
    overdueOrders: overdue,
    lowStock,
    collectedToday: today[0]?.total || 0,
    recentOrders: recent,
  });
});
