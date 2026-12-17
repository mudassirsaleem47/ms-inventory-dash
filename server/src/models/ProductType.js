// A kind of job the shop takes: Wedding Card, Shield, Mug, T-Shirt, Clock, Certificate…
// `fields` defines the custom details captured on an order for this kind of job, so the
// order form can be built from data instead of code (e.g. a wedding card asks for the
// card design number, bride and groom names, event dates and venue).
import mongoose from 'mongoose';

export const FIELD_TYPES = ['text', 'textarea', 'number', 'date', 'select', 'multiselect', 'checkbox', 'phone'];

const fieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, match: /^[a-zA-Z][a-zA-Z0-9_]*$/ },
    label: { type: String, required: true, trim: true },
    type: { type: String, enum: FIELD_TYPES, default: 'text' },
    options: [{ type: String, trim: true }], // for select / multiselect
    required: { type: Boolean, default: false },
    placeholder: { type: String, trim: true },
    group: { type: String, trim: true }, // e.g. "Bride", "Groom", "Events" to group on the form
  },
  { _id: false },
);

const productTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
    unit: { type: String, default: 'piece', trim: true }, // piece, set, sheet, sq ft…
    defaultPrice: { type: Number, min: 0, default: 0 }, // price per unit, in rupees
    minQuantity: { type: Number, min: 1, default: 1 },
    // Which inventory category this job usually draws from (e.g. wedding cards → "card")
    inventoryCategory: { type: String, trim: true },
    // Keeps its own stock: designs / sizes / colours, each an InventoryItem linked to it
    tracksStock: { type: Boolean, default: false },
    fields: [fieldSchema],
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// Check an order item's `specs` against this type's field definitions.
// Returns a list of { field, message } problems (empty when valid).
productTypeSchema.methods.validateSpecs = function validateSpecs(specs = {}) {
  const problems = [];
  for (const f of this.fields) {
    const v = specs[f.key];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (f.required) problems.push({ field: `specs.${f.key}`, message: `${f.label} is required` });
      continue;
    }
    if (f.type === 'number' && Number.isNaN(Number(v))) problems.push({ field: `specs.${f.key}`, message: `${f.label} must be a number` });
    if (f.type === 'date' && Number.isNaN(Date.parse(v))) problems.push({ field: `specs.${f.key}`, message: `${f.label} must be a date` });
    if (f.type === 'select' && f.options.length && !f.options.includes(v)) {
      problems.push({ field: `specs.${f.key}`, message: `${f.label} must be one of: ${f.options.join(', ')}` });
    }
    if (f.type === 'multiselect' && f.options.length) {
      const list = Array.isArray(v) ? v : [v];
      if (list.some((x) => !f.options.includes(x))) {
        problems.push({ field: `specs.${f.key}`, message: `${f.label} has an unknown option` });
      }
    }
  }
  return problems;
};

export const ProductType = mongoose.model('ProductType', productTypeSchema);
