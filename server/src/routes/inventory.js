import { Router } from 'express';
import { z } from 'zod';
import { InventoryItem, StockMovement, INVENTORY_CATEGORIES } from '../models/Inventory.js';
import { requireRole } from '../middleware/auth.js';
import { HttpError, escapeRegex, notFound, paging, parse } from '../lib/http.js';
import { moveStock } from '../services/stock.js';

export const inventoryRouter = Router();

const itemBody = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2),
  category: z.enum(INVENTORY_CATEGORIES).default('other'),
  product: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  unit: z.string().trim().default('piece'),
  quantity: z.number().min(0).default(0), // opening stock, only on create
  reorderLevel: z.number().min(0).default(0),
  costPrice: z.number().min(0).default(0),
  salePrice: z.number().min(0).default(0),
  supplier: z.string().trim().optional(),
  attributes: z.record(z.string(), z.string()).default({}),
  active: z.boolean().default(true),
});

inventoryRouter.get('/', async (req, res) => {
  const { page, limit, skip } = paging(req.query, { max: 200, def: 50 });
  const filter = {};
  // A product's stock: items linked to it, plus (for older products) unlinked items of its category
  if (req.query.product) {
    filter.$or = [{ product: req.query.product }, ...(req.query.category ? [{ category: req.query.category, product: null }] : [])];
  } else if (req.query.category) filter.category = req.query.category;
  if (req.query.active !== 'all') filter.active = true;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
    const text = [{ code: rx }, { name: rx }, { supplier: rx }];
    if (filter.$or) filter.$and = [{ $or: filter.$or }, { $or: text }];
    else filter.$or = text;
    if (filter.$and) delete filter.$or;
  }
  if (req.query.lowStock === 'true') filter.$expr = { $lte: ['$quantity', '$reorderLevel'] };
  const [items, total] = await Promise.all([
    InventoryItem.find(filter).sort({ category: 1, code: 1 }).skip(skip).limit(limit).populate('product', 'name'),
    InventoryItem.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
});

// Look up by code too, e.g. GET /api/inventory/WC-1042
inventoryRouter.get('/:id', async (req, res) => {
  const byId = /^[a-f\d]{24}$/i.test(req.params.id);
  const item = await InventoryItem.findOne(byId ? { _id: req.params.id } : { code: req.params.id.toUpperCase() }).populate('product', 'name');
  if (!item) throw notFound('Inventory item');
  const movements = await StockMovement.find({ item: item._id }).sort({ createdAt: -1 }).limit(30)
    .populate('order', 'orderNo').populate('by', 'name');
  res.json({ item, movements });
});

inventoryRouter.post('/', requireRole('owner', 'manager'), async (req, res) => {
  const { quantity, ...body } = parse(itemBody, req.body);
  const item = await InventoryItem.create({ ...body, quantity: 0 });
  if (quantity > 0) {
    await moveStock(item._id, quantity, { type: 'in', reason: 'Opening stock', unitCost: body.costPrice, by: req.user._id });
  }
  res.status(201).json({ item: await InventoryItem.findById(item._id) });
});

// Quantity is never edited directly: use movements below
inventoryRouter.patch('/:id', requireRole('owner', 'manager'), async (req, res) => {
  const body = parse(itemBody.omit({ quantity: true }).partial(), req.body);
  const item = await InventoryItem.findByIdAndUpdate(req.params.id, body, { returnDocument: 'after', runValidators: true });
  if (!item) throw notFound('Inventory item');
  res.json({ item });
});

const movementBody = z.object({
  type: z.enum(['in', 'out', 'adjust']),
  quantity: z.number().refine((n) => n !== 0, 'Quantity cannot be 0'),
  reason: z.string().trim().min(2, 'Write a short reason, e.g. "Purchase" or "Damaged"'),
  unitCost: z.number().min(0).optional(),
});

// in: add stock (purchase), out: remove (used, damaged), adjust: signed correction after a count
inventoryRouter.post('/:id/movements', async (req, res) => {
  const body = parse(movementBody, req.body);
  if (body.type !== 'adjust' && body.quantity < 0) throw new HttpError(400, 'Use a positive quantity for in and out');
  const change = body.type === 'out' ? -body.quantity : body.quantity;
  const { item, movement } = await moveStock(req.params.id, change, {
    type: body.type, reason: body.reason, unitCost: body.unitCost, by: req.user._id, allowNegative: body.type === 'adjust',
  });
  res.status(201).json({ item, movement });
});

inventoryRouter.get('/movements/all', async (req, res) => {
  const { page, limit, skip } = paging(req.query, { max: 200, def: 50 });
  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  const [movements, total] = await Promise.all([
    StockMovement.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)
      .populate('item', 'code name unit').populate('order', 'orderNo').populate('by', 'name'),
    StockMovement.countDocuments(filter),
  ]);
  res.json({ movements, total, page, limit });
});
