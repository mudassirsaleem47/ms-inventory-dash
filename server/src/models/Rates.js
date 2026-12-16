// The shop's saved rates, used by the calculators on every computer:
// - ShopRates (one document): flex cost / selling rate per sq ft, and what printing wedding
//   cards costs the shop per 100 cards (for the card calculator's profit), and visiting card
//   qualities with their cost and selling rate per 1000 cards
// - CardBook: a wedding card sample book from one company (e.g. Nadeem Shafiq), with a
//   default extra-inner rate for designs that don't list their own
// - RateList: one rate list of a book for a month. Companies send new lists every month or
//   two; each new list is kept, and the latest month is the one the calculator uses.
//   Rows are per card number: the price per 100 cards, how many inners come with each card
//   (the list's PCS column), and the price of each extra inner piece.
import mongoose from 'mongoose';

// One visiting card quality, e.g. "Matte 350 gsm, both sides", priced per 1000 cards
const visitingCardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    costPer1000: { type: Number, min: 0, default: 0 },
    sellPer1000: { type: Number, min: 0, default: 0 },
  },
  { _id: true },
);

const shopRatesSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'shop' },
    flexCostRate: { type: Number, min: 0, default: 0 },
    flexSellRate: { type: Number, min: 0, default: 0 },
    cardPrintCostPer100: { type: Number, min: 0, default: 0 },
    visitingCards: [visitingCardSchema],
  },
  { timestamps: true },
);

export const ShopRates = mongoose.model('ShopRates', shopRatesSchema);

export async function getShopRates() {
  return (await ShopRates.findById('shop')) || new ShopRates({ _id: 'shop' });
}

const cardBookSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    extraInnerPerPc: { type: Number, min: 0, default: 0 }, // for cards whose row has no inner rate
    // The company's discount to the shop on its list rates (cards and inners): our cost is
    // the list rate minus this. Used only for the profit; customers pay the list rate.
    discountPct: { type: Number, min: 0, max: 90, default: 0 },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true },
);
cardBookSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const CardBook = mongoose.model('CardBook', cardBookSchema);

const rowSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true }, // design number in the book
    ratePer100: { type: Number, required: true, min: 0 },
    innersIncluded: { type: Number, min: 0, max: 20 }, // PCS: inners that come with each card; empty: the list doesn't say
    extraInnerPerPc: { type: Number, min: 0 }, // price of one extra inner; empty: the book's default
    name: { type: String, trim: true },
  },
  { _id: false },
);

const rateListSchema = new mongoose.Schema(
  {
    book: { type: mongoose.Schema.Types.ObjectId, ref: 'CardBook', required: true, index: true },
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ }, // "2026-12"
    rows: { type: [rowSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
rateListSchema.index({ book: 1, month: 1 }, { unique: true });

export const RateList = mongoose.model('RateList', rateListSchema);

// The list the calculator uses: the latest month
export const currentList = (bookId, { rows = true } = {}) => {
  const q = RateList.findOne({ book: bookId }).sort({ month: -1, createdAt: -1 });
  return rows ? q : q.select('-rows');
};
