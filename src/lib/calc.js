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
 * Wedding card order. Per card: blank card + printing + inserts + envelope (+ foil per card).
 * One-time: design charge + foil block / die.
 */
export function weddingCard({ qty, cardPrice, printPerCard, inserts, insertPrice, envelopePrice, foil, foilPerCard, foilSetup, designCharge, discount }) {
  const q = Math.max(0, Math.floor(n(qty)));
  const perCard = n(cardPrice) + n(printPerCard) + n(inserts) * n(insertPrice) + n(envelopePrice) + (foil ? n(foilPerCard) : 0);
  const cards = perCard * q;
  const oneTime = n(designCharge) + (foil ? n(foilSetup) : 0);
  const subtotal = cards + oneTime;
  const total = Math.max(0, subtotal - n(discount));
  return {
    qty: q, perCard, cards, oneTime, subtotal, discount: Math.min(n(discount), subtotal), total,
    perCardAllIn: q ? total / q : 0, advance: roundUp(total / 2, 100),
    lines: [
      ['Blank card', n(cardPrice)], ['Printing', n(printPerCard)],
      ...(n(inserts) ? [[`${n(inserts)} insert card${n(inserts) > 1 ? 's' : ''}`, n(inserts) * n(insertPrice)]] : []),
      ...(n(envelopePrice) ? [['Envelope', n(envelopePrice)]] : []),
      ...(foil ? [['Foil', n(foilPerCard)]] : []),
    ],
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

const TO_FT = { ft: 1, in: 1 / 12, m: 3.28084, cm: 0.0328084 };

/** Flex / banner / sticker by area: width × height in any unit, priced per sq ft. */
export function areaPrice({ width, height, unit = 'ft', pieces = 1, rate, minSqft = 0, eyeletsPerPiece = 0, eyeletPrice = 0, extra = 0 }) {
  const wFt = n(width) * (TO_FT[unit] || 1);
  const hFt = n(height) * (TO_FT[unit] || 1);
  const sqftEach = wFt * hFt;
  const p = Math.max(0, Math.floor(n(pieces)));
  const billedEach = Math.max(sqftEach, n(minSqft));
  const sqft = billedEach * p;
  const printing = sqft * n(rate);
  const eyelets = p * n(eyeletsPerPiece) * n(eyeletPrice);
  const total = printing + eyelets + n(extra);
  return { wFt, hFt, sqftEach, billedEach, sqft, printing, eyelets, extra: n(extra), total, perPiece: p ? total / p : 0 };
}
