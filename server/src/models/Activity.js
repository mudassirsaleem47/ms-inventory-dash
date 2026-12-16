// The activity log: who did what, and when. One entry per change made through the API
// (orders, payments, customers, stock, expenses, rates, staff) and per sign-in, written by
// the activity middleware. Entries are never edited; old ones expire after two years.
import mongoose from 'mongoose';

export const ACTIVITY_AREAS = ['order', 'payment', 'customer', 'stock', 'expense', 'product', 'rates', 'staff', 'account'];

const activitySchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    userName: { type: String, trim: true }, // kept as it was, even if the account is renamed later
    role: { type: String, trim: true },
    area: { type: String, enum: ACTIVITY_AREAS, index: true },
    action: { type: String, required: true, trim: true }, // e.g. order.status
    summary: { type: String, required: true, trim: true, maxlength: 400 }, // a sentence a person can read
    ref: { type: String, trim: true }, // order number, customer name… for searching
    target: { type: mongoose.Schema.Types.ObjectId },
    amount: { type: Number },
    ip: { type: String, trim: true },
  },
  { versionKey: false },
);

activitySchema.index({ at: 1 }, { expireAfterSeconds: 2 * 365 * 24 * 60 * 60 });

export const Activity = mongoose.model('Activity', activitySchema);
