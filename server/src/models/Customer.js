// People and organisations who place orders: walk-in customers, schools, businesses.
import mongoose from 'mongoose';

export const CUSTOMER_TYPES = ['individual', 'school', 'business', 'other'];

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, index: true },
    whatsapp: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    type: { type: String, enum: CUSTOMER_TYPES, default: 'individual' },
    organization: { type: String, trim: true }, // school or company name
    address: { type: String, trim: true },
    city: { type: String, trim: true },
    notes: { type: String, trim: true },
  },
  { timestamps: true },
);

customerSchema.index({ name: 'text', organization: 'text', phone: 'text' });

export const Customer = mongoose.model('Customer', customerSchema);
