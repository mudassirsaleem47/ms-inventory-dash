// Every stock change goes through here: one atomic $inc on the item plus a movement record.
import { InventoryItem, StockMovement } from '../models/Inventory.js';
import { HttpError, notFound } from '../lib/http.js';

/**
 * Change an item's quantity and record why.
 * @param {string} itemId
 * @param {number} change  signed: +10 adds, −5 removes
 * @param {{type?: 'in'|'out'|'adjust', reason?: string, order?: any, by?: any, unitCost?: number, allowNegative?: boolean}} opts
 */
export async function moveStock(itemId, change, opts = {}) {
  if (!Number.isFinite(change) || change === 0) throw new HttpError(400, 'Quantity change must be a non-zero number');
  const type = opts.type || (change > 0 ? 'in' : 'out');

  // For removals, only succeed if enough stock is there (unless explicitly allowed)
  const filter = { _id: itemId };
  if (change < 0 && !opts.allowNegative) filter.quantity = { $gte: -change };

  const item = await InventoryItem.findOneAndUpdate(filter, { $inc: { quantity: change } }, { returnDocument: 'after' });
  if (!item) {
    const exists = await InventoryItem.findById(itemId).select('code name quantity unit');
    if (!exists) throw notFound('Inventory item');
    throw new HttpError(409, `Not enough stock for ${exists.code} ${exists.name}: ${exists.quantity} ${exists.unit} left, ${-change} needed`);
  }

  const movement = await StockMovement.create({
    item: item._id,
    type,
    change,
    balanceAfter: item.quantity,
    reason: opts.reason,
    unitCost: opts.unitCost,
    order: opts.order,
    by: opts.by,
  });
  return { item, movement };
}
