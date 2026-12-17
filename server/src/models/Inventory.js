// Stock the shop keeps: blank wedding cards by design number, blank mugs, t-shirts by
// size/colour, shield and trophy blanks, paper by GSM, inks, clock frames, packaging…
// Every change to quantity is written as a StockMovement, so stock can always be explained.
import mongoose from 'mongoose';

export const INVENTORY_CATEGORIES = [
  'card', 'mug', 'tshirt', 'shield', 'trophy', 'clock', 'paper', 'ink', 'frame', 'packaging', 'other',
];

const inventoryItemSchema = new mongoose.Schema(
  {
    // Shop code, e.g. the wedding card design number "WC-1042" from the sample book
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: INVENTORY_CATEGORIES, default: 'other' },
    // The product this stock is sold as (e.g. design 1663 → Wedding Card). Set from the
    // product's form, so adding a product also records what stock it has.
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductType', index: true },
    unit: { type: String, default: 'piece', trim: true }, // piece, pack, ream, sheet, litre…
    quantity: { type: Number, default: 0 },
    reorderLevel: { type: Number, default: 0, min: 0 }, // warn when quantity falls to this
    costPrice: { type: Number, default: 0, min: 0 }, // what the shop pays per unit
    salePrice: { type: Number, default: 0, min: 0 }, // what the shop usually charges per unit
    supplier: { type: String, trim: true },
    // Free-form details: size, colour, GSM, material, sample-book page…
    attributes: { type: Map, of: String, default: {} },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

inventoryItemSchema.virtual('lowStock').get(function lowStock() {
  return this.quantity <= this.reorderLevel;
});
inventoryItemSchema.set('toJSON', { virtuals: true });
inventoryItemSchema.index({ name: 'text', code: 'text' });

export const InventoryItem = mongoose.model('InventoryItem', inventoryItemSchema);

export const MOVEMENT_TYPES = ['in', 'out', 'adjust'];

const stockMovementSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryItem', required: true, index: true },
    type: { type: String, enum: MOVEMENT_TYPES, required: true },
    // Signed change applied to quantity (in: +, out: −, adjust: either)
    change: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    reason: { type: String, trim: true }, // "Purchase", "Order MS-2026-0012", "Damaged"…
    unitCost: { type: Number, min: 0 }, // for purchases
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
