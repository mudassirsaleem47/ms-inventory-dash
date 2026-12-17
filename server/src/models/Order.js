// A customer's job. Each item is one product type (wedding card, shield…) with its own
// custom `specs` (validated against ProductType.fields) and optionally the inventory
// item it uses (e.g. the card design "WC-1042"). Money totals are kept on the order and
// recalculated on every save; `paid` is kept in sync from Payments by the order service.
import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'received', // order taken at the counter
  'designing', // designer is preparing the layout
  'proof_sent', // proof shared with the customer
  'approved', // customer approved the proof
  'printing', // on the machine (stock is deducted here)
  'ready', // ready for pickup
  'delivered', // handed over
  'cancelled',
];

// Which status can move to which. Cancelling is allowed until delivery.
export const NEXT_STATUSES = {
  received: ['designing', 'approved', 'printing', 'cancelled'],
  designing: ['proof_sent', 'approved', 'cancelled'],
  proof_sent: ['designing', 'approved', 'cancelled'],
  approved: ['printing', 'cancelled'],
  printing: ['ready', 'cancelled'],
  ready: ['delivered', 'printing', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const orderItemSchema = new mongoose.Schema(
  {
    productType: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductType', required: true },
    productName: { type: String, required: true }, // snapshot, survives renames
    inventoryItem: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryItem' },
    inventoryCode: { type: String }, // snapshot of the design / stock code
    description: { type: String, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, default: 0 },
    specs: { type: mongoose.Schema.Types.Mixed, default: {} },
    // Set on things the customer took later on the same order ("2 more shields"), so the
    // order shows what was taken first and what was added, when and by whom
    addedAt: { type: Date },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    addNote: { type: String, trim: true },
  },
  { _id: true },
);

const statusEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, trim: true },
  },
  { _id: false },
);

// A design or print file on the shop's computers, linked by its full path (the file itself
// stays where it is). The portal opens it through the local file helper (tools/file-helper).
const linkedFileSchema = new mongoose.Schema(
  {
    path: { type: String, required: true, trim: true, maxlength: 1000 },
    name: { type: String, trim: true },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const orderSchema = new mongoose.Schema(
  {
    orderNo: { type: String, required: true, unique: true }, // MS-2026-0001
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    items: { type: [orderItemSchema], validate: [(v) => v.length > 0, 'An order needs at least one item'] },
    status: { type: String, enum: ORDER_STATUSES, default: 'received', index: true },
    statusHistory: [statusEntrySchema],
    priority: { type: String, enum: ['normal', 'urgent'], default: 'normal' },
    dueDate: { type: Date, index: true },
    discount: { type: Number, default: 0, min: 0 },
    subtotal: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    paid: { type: Number, default: 0 },
    balance: { type: Number, default: 0 },
    stockDeducted: { type: Boolean, default: false },
    notes: { type: String, trim: true },
    files: [linkedFileSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

orderSchema.pre('validate', function computeTotals() {
  for (const it of this.items) it.total = Math.round(it.quantity * it.unitPrice);
  this.subtotal = this.items.reduce((s, it) => s + it.total, 0);
  if (this.discount > this.subtotal) this.discount = this.subtotal;
  this.total = this.subtotal - this.discount;
  this.balance = this.total - this.paid;
});

orderSchema.index({ createdAt: -1 });

export const Order = mongoose.model('Order', orderSchema);

// Sequential numbers per year: MS-2026-0001, MS-2026-0002…
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = mongoose.model('Counter', counterSchema);

export async function nextOrderNo(date = new Date()) {
  const year = date.getFullYear();
  const c = await Counter.findByIdAndUpdate(`order-${year}`, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true });
  return `MS-${year}-${String(c.seq).padStart(4, '0')}`;
}
