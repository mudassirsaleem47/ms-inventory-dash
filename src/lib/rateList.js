// Reads a wedding card rate list from a CSV / text file or from cells copied out of Excel.
// Columns are found by their heading: card / design number, rate per 100 cards, PCS (inners
// that come with each card) and the rate of one extra inner. Without headings the order is:
// card number, rate per 100, inners included, extra inner rate per piece.
// "......" or an empty cell means the list doesn't give that value.

const toNumber = (v) => {
  if (v == null) return NaN;
  const s = String(v).replace(/rs\.?|pkr|\/-|,/gi, '').trim();
  return s === '' || !/^-?\d*\.?\d+$/.test(s) ? NaN : Number(s);
};
// "1PCS", "2 pcs", "2" → a whole number of inners
const toCount = (v) => {
  const m = String(v ?? '').trim().match(/^(\d{1,2})\s*(pcs?\.?|pieces?)?$/i);
  return m ? Number(m[1]) : NaN;
};

function splitLine(line, delim) {
  if (delim !== ',') return line.split(delim).map((c) => c.trim());
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === ',' && !quoted) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function pickDelimiter(lines) {
  const sample = lines.slice(0, 10).join('\n');
  if (sample.includes('\t')) return '\t';
  if (sample.includes(';') && !sample.includes(',')) return ';';
  if (sample.includes(',')) return ',';
  return /\s{2,}/.test(sample) ? /\s{2,}/ : /\s+/;
}

// What a heading cell names, or null
function headingOf(cell) {
  const c = cell.trim();
  if (/^s(r|\.?\s*no)/i.test(c)) return null; // serial number column
  if (/includ|^pcs\.?$|^qty\.?$|free/i.test(c)) return 'included';
  if (/inner/i.test(c)) return 'innerRate';
  if (/design|card\s*no|card\s*#|code|^no\.?$|number|^#$|item/i.test(c) && !/rate|price/i.test(c)) return 'code';
  if (/rate|price|100|amount/i.test(c)) return 'rate';
  if (/name|book|note|detail/i.test(c)) return 'name';
  return null;
}

export function parseRateList(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], skipped: [], columns: null };
  const delim = pickDelimiter(lines);
  const table = lines.map((l) => splitLine(l, delim));

  let cols = null; // null: no heading row, go by position
  let start = 0;
  const first = table[0];
  if (first.every((c) => Number.isNaN(toNumber(c)))) {
    const found = {};
    first.forEach((cell, i) => {
      const key = headingOf(cell);
      if (key && found[key] == null) found[key] = i;
    });
    if (found.code != null && found.rate != null) {
      cols = { code: found.code, rate: found.rate, included: found.included ?? -1, innerRate: found.innerRate ?? -1, name: found.name ?? -1 };
      start = 1;
    }
  }

  const rows = [];
  const skipped = [];
  for (let i = start; i < table.length; i++) {
    const cells = table[i];
    let code; let rate; let included = NaN; let innerRate = NaN; let name = '';
    if (cols) {
      code = (cells[cols.code] || '').trim();
      rate = toNumber(cells[cols.rate]);
      if (cols.included >= 0) included = toCount(cells[cols.included]);
      if (cols.innerRate >= 0) innerRate = toNumber(cells[cols.innerRate]);
      if (cols.name >= 0) name = (cells[cols.name] || '').trim();
    } else {
      code = (cells[0] || '').trim();
      rate = toNumber(cells[1]);
      if (cells.length >= 4) {
        included = toCount(cells[2]);
        innerRate = toNumber(cells[3]);
      } else if (cells.length === 3) {
        // one extra column: "2" or "1PCS" is the inner count, "4.50" is the inner rate
        if (!Number.isNaN(toCount(cells[2]))) included = toCount(cells[2]); else innerRate = toNumber(cells[2]);
      }
    }
    if (!code || Number.isNaN(rate) || rate < 0) {
      skipped.push({ line: i + 1, text: lines[i].slice(0, 80), reason: !code ? 'no card number' : 'no rate' });
      continue;
    }
    rows.push({
      code: code.toUpperCase(),
      ratePer100: rate,
      ...(Number.isNaN(included) ? {} : { innersIncluded: included }),
      ...(Number.isNaN(innerRate) || innerRate < 0 ? {} : { extraInnerPerPc: innerRate }),
      ...(name ? { name } : {}),
    });
  }
  return { rows, skipped, heading: start === 1 };
}
