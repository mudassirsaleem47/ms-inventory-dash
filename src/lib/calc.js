// Pricing and layout maths for a printing press. Pure functions, all money in rupees.

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const roundUp = (v, step = 1) => (step > 0 ? Math.ceil(v / step) * step : v);

/**
 * General job quote: cost per piece, plus one-time charges, plus wastage, plus margin.
 * margin is profit as a % of the selling price (40% margin = cost is 60% of price).
 */
export function quote({ qty, materialPerUnit, printPerUnit, otherPerUnit, setup, wastagePct, marginPct, roundTo = 1 }) {
  const q = Math.max(0, Math.floor(n(qty)));
  const perUnitCost = n(materialPerUnit) + n(printPerUnit) + n(otherPerUnit);
  const wasteQty = Math.ceil(q * n(wastagePct) / 100);
  const runningCost = perUnitCost * (q + wasteQty);
  const totalCost = runningCost + n(setup);
  const margin = Math.min(95, Math.max(0, n(marginPct)));
  const rawPrice = margin ? totalCost / (1 - margin / 100) : totalCost;
  const unitPrice = q ? roundUp(rawPrice / q, roundTo) : 0;
  const price = unitPrice * q;
  return {
    qty: q, wasteQty, perUnitCost, runningCost, setup: n(setup), totalCost,
    unitPrice, price, profit: price - totalCost, costPerUnit: q ? totalCost / q : 0,
    marginActual: price ? ((price - totalCost) / price) * 100 : 0,
  };
}

/** Prices for several quantities at once, so the customer can see the bulk saving. */
export function quoteTiers(input, quantities) {
  return quantities.filter((q) => q > 0).map((q) => ({ qty: q, ...quote({ ...input, qty: q }) }));
}

/**
 * Wedding card from the rate list. The rate is per 100 cards, and each card comes with
 * `innersIncluded` inners (the list's PCS). If the customer wants more inners per card, each
 * extra one costs `innerPerPc` per card. The printing fee is Rs per 100 cards or Rs for the whole
 * order (see `printingPer`). Discount and other charges are Rs for the whole order.
 */
// printingFee is charged per 100 cards (printingPer: 'per100') or once for the whole order ('order').
// Our cost: the company's list rates (costRatePer100, costInnerPerPc) less its discount to us
// (costDiscountPct), plus our printing cost per 100 cards. Other charges count as profit.
export function weddingCard({ qty, ratePer100, innersIncluded = 0, innersWanted = 0, innerPerPc = 0, printingFee = 0, printingPer = 'per100', other = 0, discount = 0,
  costRatePer100 = ratePer100, costInnerPerPc = innerPerPc, costDiscountPct = 0, printCostPer100 = 0 }) {
  const q = Math.max(0, Math.floor(n(qty)));
  const cards = (q / 100) * n(ratePer100);
  const inners = Math.max(0, Math.floor(n(innersWanted)) - Math.max(0, Math.floor(n(innersIncluded))));
  const innerCost = q * inners * n(innerPerPc);
  const printing = q ? (printingPer === 'order' ? n(printingFee) : (q / 100) * n(printingFee)) : 0;
  const subtotal = cards + innerCost + printing + n(other);
  const off = Math.min(n(discount), subtotal);
  const total = subtotal - off;
  const keep = 1 - Math.min(100, Math.max(0, n(costDiscountPct))) / 100;
  const ourCards = (q / 100) * n(costRatePer100) * keep;
  const ourInners = q * inners * n(costInnerPerPc) * keep;
  const ourPrinting = (q / 100) * n(printCostPer100);
  const cost = ourCards + ourInners + ourPrinting;
  const profit = total - cost;
  return {
    qty: q, cards, inners, innerCost, printing, other: n(other), subtotal, discount: off, total,
    ourCards, ourInners, ourPrinting, cost, profit, marginPct: total ? (profit / total) * 100 : 0,
    perCard: q ? total / q : 0, per100: q ? (total / q) * 100 : 0, advance: roundUp(total / 2, 100),
  };
}

/**
 * How many pieces fit on a sheet. Each piece takes its size plus bleed on every side,
 * pieces are separated by a gutter, and the sheet loses a gripper/margin on every side.
 * Tries both orientations and returns the better one.
 */
export function sheetLayout({ sheetW, sheetH, pieceW, pieceH, bleed = 0, gutter = 0, margin = 0 }) {
  const usableW = n(sheetW) - 2 * n(margin);
  const usableH = n(sheetH) - 2 * n(margin);
  const fit = (pw, ph) => {
    const w = pw + 2 * n(bleed);
    const h = ph + 2 * n(bleed);
    if (w <= 0 || h <= 0 || usableW <= 0 || usableH <= 0) return { cols: 0, rows: 0 };
    const cols = Math.max(0, Math.floor((usableW + n(gutter)) / (w + n(gutter))));
    const rows = Math.max(0, Math.floor((usableH + n(gutter)) / (h + n(gutter))));
    return { cols, rows, w, h };
  };
  const a = fit(n(pieceW), n(pieceH));
  const b = fit(n(pieceH), n(pieceW));
  const best = a.cols * a.rows >= b.cols * b.rows ? { ...a, rotated: false } : { ...b, rotated: true };
  const ups = best.cols * best.rows;
  const usedArea = ups * n(pieceW) * n(pieceH);
  const sheetArea = n(sheetW) * n(sheetH);
  return { ...best, ups, usableW, usableH, efficiency: sheetArea ? (usedArea / sheetArea) * 100 : 0 };
}

export function sheetsNeeded({ qty, ups, wastagePct = 0, sides = 1, sheetPrice = 0, printPerSheetSide = 0 }) {
  const q = Math.max(0, Math.floor(n(qty)));
  const base = ups > 0 ? Math.ceil(q / ups) : 0;
  const waste = Math.ceil(base * n(wastagePct) / 100);
  const sheets = base + waste;
  const paperCost = sheets * n(sheetPrice);
  const printCost = sheets * n(printPerSheetSide) * Math.max(1, n(sides));
  return { base, waste, sheets, paperCost, printCost, total: paperCost + printCost, perPiece: q ? (paperCost + printCost) / q : 0 };
}

/**
 * Flex: one or more sizes in one order, each width × height in feet × pieces.
 * costRate is what a sq ft costs the shop, sellRate what the customer is charged;
 * discount (Rs) comes off the customer's total. Profit = what the customer pays − our cost.
 */
export function flexPrice({ sizes = [], costRate, sellRate, discount = 0 }) {
  const lines = sizes.map((s) => {
    const sqftEach = n(s.width) * n(s.height);
    const pieces = Math.max(0, Math.floor(n(s.pieces)));
    const sqft = sqftEach * pieces;
    return { width: n(s.width), height: n(s.height), pieces, sqftEach, sqft, amount: sqft * n(sellRate) };
  });
  const pieces = lines.reduce((a, l) => a + l.pieces, 0);
  const sqft = lines.reduce((a, l) => a + l.sqft, 0);
  const cost = sqft * n(costRate);
  const amount = sqft * n(sellRate);
  const off = Math.min(n(discount), amount);
  const total = amount - off;
  const profit = total - cost;
  return { lines, pieces, sqft, cost, amount, discount: off, total, profit, marginPct: total ? (profit / total) * 100 : 0 };
}
