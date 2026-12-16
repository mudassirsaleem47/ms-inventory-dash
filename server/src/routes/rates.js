// Saved rates: flex rates, and wedding card books with their monthly rate lists.
// Everyone signed in can read them (the calculators need them); owner and manager change them.
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { CardBook, RateList, currentList, getShopRates } from '../models/Rates.js';
import { requireRole } from '../middleware/auth.js';
import { HttpError, isId, notFound, parse } from '../lib/http.js';

export const ratesRouter = Router();
const canEdit = requireRole('owner', 'manager');

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick the month of the list');
const row = z.object({
  code: z.string().trim().min(1, 'Design number is missing').max(40).transform((s) => s.toUpperCase()),
  ratePer100: z.number().min(0),
  innersIncluded: z.number().int().min(0).max(20).nullable().optional(),
  extraInnerPerPc: z.number().min(0).nullable().optional(),
  name: z.string().trim().max(120).optional(),
});
const rows = z.array(row).max(10000);
const clean = (r) => ({
  code: r.code,
  ratePer100: r.ratePer100,
  ...(r.innersIncluded != null ? { innersIncluded: r.innersIncluded } : {}),
  ...(r.extraInnerPerPc != null ? { extraInnerPerPc: r.extraInnerPerPc } : {}),
  ...(r.name ? { name: r.name } : {}),
});
const sameRow = (a, b) => a.ratePer100 === b.ratePer100 && a.innersIncluded === b.innersIncluded
  && a.extraInnerPerPc === b.extraInnerPerPc && (a.name || '') === (b.name || '');
// A design number repeated in an upload: the last row wins
const dedupe = (list) => [...new Map(list.map((r) => [r.code, clean(r)])).values()];

// Lists of a book without their rows, newest month first; the first one is current
const listSummaries = (bookIds) => RateList.aggregate([
  { $match: { book: { $in: bookIds.map((id) => new mongoose.Types.ObjectId(String(id))) } } },
  { $project: { book: 1, month: 1, createdAt: 1, updatedAt: 1, count: { $size: '$rows' } } },
  { $sort: { month: -1, createdAt: -1 } },
]);

async function loadBook(id) {
  if (!isId(id)) throw notFound('Book');
  const book = await CardBook.findById(id);
  if (!book) throw notFound('Book');
  return book;
}
// "Nadeem Shafiq 2026-09 list", for the activity log
async function listLabel(list) {
  const b = await CardBook.findById(list.book).select('name');
  return `${b?.name || 'Book'} ${list.month} list`;
}

async function loadList(id) {
  if (!isId(id)) throw notFound('Rate list');
  const list = await RateList.findById(id);
  if (!list) throw notFound('Rate list');
  return list;
}

// ---- overview: flex rates and books with their lists ----
ratesRouter.get('/', async (_req, res) => {
  const [r, books] = await Promise.all([getShopRates(), CardBook.find().collation({ locale: 'en' }).sort({ name: 1 })]);
  const lists = await listSummaries(books.map((b) => b._id));
  res.json({
    rates: {
      flex: { costRate: r.flexCostRate, sellRate: r.flexSellRate },
      cards: { printCostPer100: r.cardPrintCostPer100 },
      visitingCards: r.visitingCards,
      books: books.map((b) => {
        const own = lists.filter((l) => String(l.book) === String(b._id));
        return { ...b.toJSON(), current: own[0] || null, lists: own };
      }),
    },
  });
});

ratesRouter.put('/', canEdit, async (req, res) => {
  const body = parse(z.object({
    flex: z.object({ costRate: z.number().min(0).optional(), sellRate: z.number().min(0).optional() }).optional(),
    cards: z.object({ printCostPer100: z.number().min(0).optional() }).optional(),
    // the whole list of visiting card qualities, in order; rows left out are removed
    visitingCards: z.array(z.object({
      _id: z.string().optional(),
      name: z.string().trim().min(1, 'Enter the quality name').max(80),
      costPer1000: z.number().min(0),
      sellPer1000: z.number().min(0),
    })).max(100).optional(),
  }), req.body);
  const r = await getShopRates();
  if (body.flex?.costRate !== undefined) r.flexCostRate = body.flex.costRate;
  if (body.flex?.sellRate !== undefined) r.flexSellRate = body.flex.sellRate;
  if (body.cards?.printCostPer100 !== undefined) r.cardPrintCostPer100 = body.cards.printCostPer100;
  if (body.visitingCards) {
    const names = body.visitingCards.map((v) => v.name.toLowerCase());
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) throw new HttpError(400, `"${body.visitingCards.find((v) => v.name.toLowerCase() === twice).name}" is listed twice`);
    r.visitingCards = body.visitingCards.map(({ _id, ...v }) => (_id && isId(_id) ? { _id, ...v } : v));
  }
  await r.save();
  res.json({ flex: { costRate: r.flexCostRate, sellRate: r.flexSellRate }, cards: { printCostPer100: r.cardPrintCostPer100 }, visitingCards: r.visitingCards });
});

// ---- books ----
const bookBody = z.object({
  name: z.string().trim().min(2, 'Enter the book or company name').max(80),
  extraInnerPerPc: z.number().min(0).default(0),
  discountPct: z.number().min(0).max(90, 'Discount can be up to 90%').optional(),
  notes: z.string().trim().max(300).optional(),
});

ratesRouter.post('/books', canEdit, async (req, res) => {
  const book = await CardBook.create(parse(bookBody, req.body));
  res.status(201).json({ book });
});

ratesRouter.patch('/books/:id', canEdit, async (req, res) => {
  const book = await loadBook(req.params.id);
  const patch = parse(bookBody.partial(), req.body);
  for (const k of Object.keys(patch)) if (k in req.body) book[k] = patch[k]; // defaults must not reset unsent fields
  await book.save();
  res.json({ book });
});

ratesRouter.delete('/books/:id', canEdit, async (req, res) => {
  const book = await loadBook(req.params.id);
  res.locals.subject = book.name;
  const { deletedCount } = await RateList.deleteMany({ book: book._id });
  await book.deleteOne();
  res.json({ ok: true, listsRemoved: deletedCount });
});

// The book's current (latest month) list with its rows: what the calculator uses
ratesRouter.get('/books/:id/current', async (req, res) => {
  const book = await loadBook(req.params.id);
  const list = await currentList(book._id);
  res.json({ book, list });
});

// Add a new list for a month. It becomes current if it is the latest month.
ratesRouter.post('/books/:id/lists', canEdit, async (req, res) => {
  const book = await loadBook(req.params.id);
  res.locals.subject = book.name;
  const body = parse(z.object({ month, rows: rows.min(1, 'The list is empty') }), req.body);
  if (await RateList.exists({ book: book._id, month: body.month })) {
    throw new HttpError(409, `${book.name} already has a list for that month. Update that list instead.`);
  }
  const list = await RateList.create({ book: book._id, month: body.month, rows: dedupe(body.rows), createdBy: req.user._id });
  const current = await currentList(book._id, { rows: false });
  res.status(201).json({ list: { _id: list._id, month: list.month, count: list.rows.length }, isCurrent: String(current._id) === String(list._id) });
});

// ---- one list ----
ratesRouter.get('/lists/:id', async (req, res) => {
  const list = await loadList(req.params.id);
  res.json({ list });
});

// Update a list from an upload: "merge" adds and changes designs, "replace" swaps all rows
ratesRouter.put('/lists/:id/rows', canEdit, async (req, res) => {
  const list = await loadList(req.params.id);
  res.locals.subject = await listLabel(list);
  const body = parse(z.object({ rows: rows.min(1, 'The list is empty'), mode: z.enum(['merge', 'replace']).default('merge') }), req.body);
  const incoming = dedupe(body.rows);
  let added = 0;
  let changed = 0;
  if (body.mode === 'replace') {
    list.rows = incoming;
    added = incoming.length;
  } else {
    const byCode = new Map(list.rows.map((r) => [r.code, r.toObject()]));
    for (const r of incoming) {
      const old = byCode.get(r.code);
      if (!old) added++;
      else if (!sameRow(old, r)) changed++;
      byCode.set(r.code, r);
    }
    list.rows = [...byCode.values()];
  }
  await list.save();
  res.json({ added, changed, total: list.rows.length });
});

// Add or change one design in a list
ratesRouter.post('/lists/:id/rows', canEdit, async (req, res) => {
  const list = await loadList(req.params.id);
  res.locals.subject = await listLabel(list);
  const r = clean(parse(row, req.body));
  const i = list.rows.findIndex((x) => x.code === r.code);
  if (i >= 0) list.rows.splice(i, 1, r); else list.rows.push(r);
  await list.save();
  res.status(201).json({ row: r, total: list.rows.length });
});

ratesRouter.delete('/lists/:id/rows/:code', canEdit, async (req, res) => {
  const list = await loadList(req.params.id);
  res.locals.subject = await listLabel(list);
  const code = String(req.params.code).toUpperCase().trim();
  const before = list.rows.length;
  list.rows = list.rows.filter((x) => x.code !== code);
  if (list.rows.length === before) throw notFound('Design');
  await list.save();
  res.json({ ok: true, total: list.rows.length });
});

ratesRouter.delete('/lists/:id', canEdit, async (req, res) => {
  const list = await loadList(req.params.id);
  res.locals.subject = await listLabel(list);
  await list.deleteOne();
  res.json({ ok: true });
});
