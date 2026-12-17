// Order rules: building items from product types, the status flow, stock deduction when
// printing starts (and its return on cancel), and keeping `paid` in sync with payments.
import mongoose from 'mongoose';
import { ProductType } from '../models/ProductType.js';
import { InventoryItem } from '../models/Inventory.js';
import { NEXT_STATUSES, Order } from '../models/Order.js';
import { Payment } from '../models/Finance.js';
import { HttpError } from '../lib/http.js';
import { moveStock } from './stock.js';

// Turn request items into stored order items: snapshot names, default prices, check specs.
export async function buildItems(rawItems) {
  const typeIds = [...new Set(rawItems.map((i) => i.productType))];
  const types = await ProductType.find({ _id: { $in: typeIds } });
  const typeById = new Map(types.map((t) => [String(t._id), t]));

  const invIds = rawItems.map((i) => i.inventoryItem).filter(Boolean);
  const invCodes = rawItems.map((i) => i.inventoryCode).filter(Boolean).map((c) => c.toUpperCase());
  const invs = await InventoryItem.find({ $or: [{ _id: { $in: invIds } }, { code: { $in: invCodes } }] });
  const invById = new Map(invs.map((x) => [String(x._id), x]));
  const invByCode = new Map(invs.map((x) => [x.code, x]));

  const problems = [];
  const items = rawItems.map((raw, idx) => {
    const type = typeById.get(String(raw.productType));
    if (!type) {
      problems.push({ field: `items.${idx}.productType`, message: 'Unknown product type' });
      return null;
    }
    let inv = null;
    if (raw.inventoryItem) inv = invById.get(String(raw.inventoryItem));
    else if (raw.inventoryCode) inv = invByCode.get(raw.inventoryCode.toUpperCase());
    if ((raw.inventoryItem || raw.inventoryCode) && !inv) {
      problems.push({ field: `items.${idx}.inventoryCode`, message: `No stock item with code ${raw.inventoryCode || raw.inventoryItem}` });
    }
    for (const p of type.validateSpecs(raw.specs)) problems.push({ ...p, field: `items.${idx}.${p.field}` });
    if (raw.quantity < type.minQuantity) {
      problems.push({ field: `items.${idx}.quantity`, message: `Minimum quantity for ${type.name} is ${type.minQuantity}` });
    }
    return {
      productType: type._id,
      productName: type.name,
      inventoryItem: inv?._id,
      inventoryCode: inv?.code,
      description: raw.description,
      quantity: raw.quantity,
      unitPrice: raw.unitPrice ?? (inv?.salePrice || type.defaultPrice),
      specs: raw.specs || {},
    };
  });
  if (problems.length) throw new HttpError(400, 'Some order details are missing or invalid', problems);
  return items;
}

// Take stock for every item that uses an inventory item. All or nothing.
export async function deductStock(order, userId, items = order.items) {
  const done = [];
  try {
    for (const it of items) {
      if (!it.inventoryItem) continue;
      await moveStock(it.inventoryItem, -it.quantity, { type: 'out', reason: `Order ${order.orderNo}`, order: order._id, by: userId });
      done.push(it);
    }
  } catch (err) {
    for (const it of done) {
      await moveStock(it.inventoryItem, it.quantity, { type: 'in', reason: `Undo for order ${order.orderNo}`, order: order._id, by: userId });
    }
    throw err;
  }
}

export async function returnStock(order, userId, why = 'cancelled', items = order.items) {
  for (const it of items) {
    if (!it.inventoryItem) continue;
    await moveStock(it.inventoryItem, it.quantity, { type: 'in', reason: `Order ${order.orderNo} ${why}`, order: order._id, by: userId });
  }
}

// Delete an order for good: stock it took goes back, and its payments are removed so they
// no longer count in collections and reports. The stock ledger keeps its history.
export async function deleteOrder(order, userId) {
  if (order.stockDeducted) await returnStock(order, userId, 'deleted');
  const { deletedCount } = await Payment.deleteMany({ order: order._id });
  await order.deleteOne();
  return { paymentsRemoved: deletedCount, stockReturned: !!order.stockDeducted };
}

export async function changeStatus(order, to, userId, note) {
  const allowed = NEXT_STATUSES[order.status] || [];
  if (!allowed.includes(to)) {
    throw new HttpError(409, `An order that is "${order.status}" can't move to "${to}". Allowed: ${allowed.join(', ') || 'none'}`);
  }
  if (to === 'printing' && !order.stockDeducted) {
    await deductStock(order, userId);
    order.stockDeducted = true;
  }
  if (to === 'cancelled' && order.stockDeducted) {
    await returnStock(order, userId);
    order.stockDeducted = false;
  }
  order.status = to;
  order.statusHistory.push({ status: to, by: userId, note });
  await order.save();
  return order;
}

// Recalculate how much has been paid on an order from its payments.
export async function syncPaid(orderId) {
  const [row] = await Payment.aggregate([
    { $match: { order: new mongoose.Types.ObjectId(String(orderId)) } },
    {
      $group: {
        _id: null,
        paid: { $sum: { $cond: [{ $eq: ['$kind', 'refund'] }, { $multiply: ['$amount', -1] }, '$amount'] } },
      },
    },
  ]);
  const order = await Order.findById(orderId);
  if (!order) return null;
  order.paid = row?.paid || 0;
  await order.save(); // pre-validate recomputes balance
  return order;
}
