// Money in (payments against orders) and money out (shop expenses).
import mongoose from 'mongoose';

export const PAYMENT_METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa', 'card', 'cheque', 'other'];
export const PAYMENT_KINDS = ['advance', 'payment', 'refund'];

const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
    amount: { type: Number, required: true, min: 1 }, // always positive; refunds are subtracted
    kind: { type: String, enum: PAYMENT_KINDS, default: 'payment' },
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    date: { type: Date, default: Date.now, index: true },
    reference: { type: String, trim: true }, // transaction id, cheque number…
    note: { type: String, trim: true },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Payment = mongoose.model('Payment', paymentSchema);

export const EXPENSE_CATEGORIES = [
  'stock', // paper, blank cards, mugs, shirts bought for stock
  'ink',
  'rent',
  'salary',
  'electricity',
  'machine', // repairs and maintenance
  'transport',
  'design', // outsourced design work
  'other',
];

const expenseSchema = new mongoose.Schema(
  {
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, default: Date.now, index: true },
    vendor: { type: String, trim: true },
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    note: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Expense = mongoose.model('Expense', expenseSchema);
