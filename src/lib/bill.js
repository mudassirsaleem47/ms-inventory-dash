// The customer's bill as a real A4 PDF: logo, business details, bill number and date, every
// item with quantity, rate and amount, then the totals, what has been received and what is due.
// jsPDF is loaded only when a bill is made, so it doesn't slow down the rest of the app.

export const BUSINESS = {
  name: 'MS Printers',
  phone: '0300-8807085',
  address: ['Office# 61', 'Fatima Plaza,Qazi wala Road', 'Chishtian'],
};

const RED = [214, 31, 38];
const GOLD = [254, 153, 3];
const INK = [28, 28, 30];
const GREY = [110, 110, 115];
const LINE = [225, 225, 228];
const ZEBRA = [248, 248, 249];

const rs = (n) => `Rs ${Math.round(Math.abs(n || 0)).toLocaleString('en-US')}`;
const num = (n) => Math.round(n || 0).toLocaleString('en-US');
const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const METHOD = { cash: 'Cash', bank: 'Bank transfer', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'Card', cheque: 'Cheque', other: 'Other' };
// Helvetica in a PDF only has Latin-1 letters; swap the few others we might meet
const clean = (s) => String(s ?? '').replace(/[−–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')
  .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');

// The logo is a .webp; a PDF wants PNG, so draw it on a canvas first
let logoCache = null;
function loadLogo() {
  if (!logoCache) {
    logoCache = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        resolve({ data: c.toDataURL('image/png'), ratio: img.naturalWidth / img.naturalHeight });
      };
      img.onerror = () => resolve(null);
      img.src = '/logo.webp';
    });
  }
  return logoCache;
}

// "Bride: Ayesha · Groom: Ali · Language: Urdu" from the item's details
function specLine(item) {
  const fields = item.productType?.fields || [];
  const label = (k) => fields.find((f) => f.key === k)?.label || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
  return Object.entries(item.specs || {})
    .filter(([, v]) => v !== '' && v != null && v !== false && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => {
      let val = Array.isArray(v) ? v.join(', ') : v === true ? 'Yes' : v;
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) val = date(val);
      return `${label(k)}: ${val}`;
    })
    .join('  ·  ');
}

/**
 * @param {object} order  as GET /orders/:id returns it (customer and items.productType populated)
 * @param {object[]} payments
 * @returns {Promise<import('jspdf').jsPDF>}
 */
export async function makeBill(order, payments = []) {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), loadLogo()]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const M = 16; // page margin
  const R = W - M;
  doc.setProperties({ title: `Bill ${order.orderNo}`, subject: `Bill for ${order.customer?.name || ''}`, creator: BUSINESS.name });

  const text = (s, x, y, o = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
    doc.setFontSize(o.size || 9.5);
    doc.setTextColor(...(o.color || INK));
    doc.text(clean(s), x, y, { align: o.align || 'left', maxWidth: o.maxWidth });
  };

  // ---- Header
  doc.setFillColor(...RED);
  doc.rect(0, 0, W, 4, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 4, W, 1, 'F');

  let y = 14;
  // Keep the logo's own shape: fit it in a 60 × 22 mm box without stretching
  const lw = logo ? Math.min(60, 22 * logo.ratio) : 0;
  if (logo) {
    const lh = lw / logo.ratio;
    doc.addImage(logo.data, 'PNG', M, y - 2 + (22 - lh) / 2, lw, lh);
  }
  const bx = logo ? M + lw + 6 : M;
  text(BUSINESS.name, bx, y + 4, { bold: true, size: 15 });
  BUSINESS.address.forEach((l, i) => text(l, bx, y + 9.5 + i * 4.3, { size: 9, color: GREY }));
  text(`Phone: ${BUSINESS.phone}`, bx, y + 9.5 + BUSINESS.address.length * 4.3, { size: 9, bold: true, color: INK });

  text('BILL', R, y + 4, { bold: true, size: 22, color: RED, align: 'right' });
  const meta = [['Bill No', order.orderNo], ['Date', date(order.createdAt)]];
  if (order.dueDate) meta.push(['Due date', date(order.dueDate)]);
  meta.forEach(([k, v], i) => {
    text(k, R - 32, y + 11 + i * 5, { size: 9, color: GREY, align: 'right' });
    text(v, R, y + 11 + i * 5, { size: 9, bold: true, align: 'right' });
  });

  y = 46;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(M, y, R, y);

  // ---- Bill to
  y += 8;
  text('BILL TO', M, y, { size: 8, bold: true, color: GREY });
  const c = order.customer || {};
  text(c.name || '-', M, y + 6, { size: 12, bold: true });
  const cLines = [c.organization, c.phone && `Phone: ${c.phone}`, c.address].filter(Boolean);
  cLines.forEach((l, i) => text(l, M, y + 11.5 + i * 4.8, { size: 9, color: GREY, maxWidth: 100 }));
  if (order.priority === 'urgent') {
    doc.setFillColor(...RED);
    doc.roundedRect(R - 22, y - 3.5, 22, 6.5, 3.2, 3.2, 'F');
    text('URGENT', R - 11, y + 0.8, { size: 7.5, bold: true, color: [255, 255, 255], align: 'center' });
  }
  y += 14 + cLines.length * 4.8;

  // ---- Items
  const col = { no: M + 3, item: M + 12, qty: R - 62, rate: R - 33, amt: R - 3 };
  const head = () => {
    doc.setFillColor(...RED);
    doc.roundedRect(M, y, R - M, 9, 1.5, 1.5, 'F');
    const o = { size: 8.5, bold: true, color: [255, 255, 255] };
    text('#', col.no, y + 6, o);
    text('ITEM', col.item, y + 6, o);
    text('QTY', col.qty, y + 6, { ...o, align: 'right' });
    text('RATE', col.rate, y + 6, { ...o, align: 'right' });
    text('AMOUNT', col.amt, y + 6, { ...o, align: 'right' });
    y += 9;
  };
  const newPage = () => {
    doc.addPage();
    doc.setFillColor(...RED);
    doc.rect(0, 0, W, 2, 'F');
    y = 14;
    text(`${BUSINESS.name}  ·  Bill ${order.orderNo} (continued)`, M, y, { size: 8.5, color: GREY });
    y += 5;
    head();
  };
  head();

  order.items.forEach((it, i) => {
    const name = `${it.productName}${it.inventoryCode ? ` - Design ${it.inventoryCode}` : ''}`;
    const sub = [it.addedAt ? `Added later on ${date(it.addedAt)}` : '', specLine(it), it.description].filter(Boolean).join('  ·  ');
    doc.setFontSize(8);
    const subLines = sub ? doc.splitTextToSize(clean(sub), col.qty - col.item - 14) : [];
    const rowH = 9 + subLines.length * 3.8;
    if (y + rowH > H - 40) newPage();
    if (i % 2 === 1) { doc.setFillColor(...ZEBRA); doc.rect(M, y, R - M, rowH, 'F'); }
    text(String(i + 1), col.no, y + 6, { color: GREY });
    text(name, col.item, y + 6, { bold: true, maxWidth: col.qty - col.item - 14 });
    subLines.forEach((l, j) => text(l, col.item, y + 10.3 + j * 3.8, { size: 8, color: GREY }));
    const unit = it.productType?.unit;
    text(`${num(it.quantity)}${unit ? ` ${unit}${it.quantity === 1 || /s$/.test(unit) ? '' : 's'}` : ''}`, col.qty, y + 6, { align: 'right' });
    text(num(it.unitPrice), col.rate, y + 6, { align: 'right' });
    text(num(it.total), col.amt, y + 6, { bold: true, align: 'right' });
    y += rowH;
    doc.setDrawColor(...LINE);
    doc.line(M, y, R, y);
  });

  // ---- Totals (right) and payments received (left)
  const need = 52 + Math.min(payments.length, 6) * 4.6;
  if (y + need > H - 30) newPage();
  y += 6;
  const top = y;
  const tx = R - 70;
  const row = (k, v, o = {}) => {
    text(k, tx, y, { size: o.size || 9.5, color: o.kColor || GREY, bold: o.bold });
    text(v, R - 3, y, { size: o.size || 9.5, bold: o.bold, align: 'right', color: o.color });
    y += o.gap || 6;
  };
  row('Subtotal', rs(order.subtotal));
  if (order.discount) row('Discount', `- ${rs(order.discount)}`);
  doc.setDrawColor(...LINE);
  doc.line(tx, y - 3, R, y - 3);
  y += 1;
  row('Net amount', rs(order.total), { bold: true, kColor: INK, size: 10.5, gap: 7 });
  row('Received', rs(order.paid), { color: [36, 138, 61] });
  const due = order.balance || 0;
  doc.setFillColor(...(due > 0 ? [253, 236, 237] : [232, 245, 236]));
  doc.roundedRect(tx - 3, y - 5, R - tx + 3, 9.5, 2, 2, 'F');
  row(due > 0 ? 'Balance due' : due < 0 ? 'Advance extra' : 'Balance', rs(due), { bold: true, size: 11, kColor: INK, color: due > 0 ? RED : [36, 138, 61] });
  const totalsEnd = y;

  // Payments
  let py = top;
  if (payments.length) {
    text('PAYMENTS RECEIVED', M, py, { size: 8, bold: true, color: GREY });
    py += 5.5;
    payments.slice(0, 6).forEach((p) => {
      const sign = p.kind === 'refund' ? '- ' : '';
      text(`${date(p.date || p.createdAt)}  ·  ${METHOD[p.method] || p.method}${p.kind === 'advance' ? '  ·  advance' : p.kind === 'refund' ? '  ·  refund' : ''}`, M, py, { size: 8.5, color: GREY });
      text(`${sign}${rs(p.amount)}`, M + 82, py, { size: 8.5, align: 'right' });
      py += 4.6;
    });
    if (payments.length > 6) { text(`+ ${payments.length - 6} more`, M, py, { size: 8, color: GREY }); py += 4.6; }
  }
  if (due <= 0 && order.total > 0) { // a "PAID" stamp
    doc.setDrawColor(36, 138, 61);
    doc.setLineWidth(0.8);
    const sx = M + 40;
    const sy = py + 10;
    doc.roundedRect(sx - 17, sy - 7, 34, 11, 2, 2, 'S');
    text('PAID', sx, sy + 1.3, { size: 16, bold: true, color: [36, 138, 61], align: 'center' });
    py = sy + 8;
  }
  y = Math.max(totalsEnd, py) + 6;

  // Notes
  if (order.notes) {
    if (y + 16 > H - 30) newPage();
    text('NOTES', M, y, { size: 8, bold: true, color: GREY });
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(clean(order.notes), R - M);
    lines.slice(0, 6).forEach((l, i) => text(l, M, y + 5 + i * 4.3, { size: 9 }));
    y += 8 + Math.min(lines.length, 6) * 4.3;
  }

  // ---- Footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    if (p === pages) {
      doc.setDrawColor(...GREY);
      doc.setLineWidth(0.3);
      doc.line(R - 50, H - 34, R, H - 34);
      text('Authorised signature', R - 25, H - 29.5, { size: 8, color: GREY, align: 'center' });
      text('Thank you for your business!', M, H - 30, { size: 10, bold: true, color: RED });
    }
    doc.setDrawColor(...LINE);
    doc.line(M, H - 20, R, H - 20);
    text(`${BUSINESS.name}  ·  ${BUSINESS.address.join(', ')}  ·  ${BUSINESS.phone}`, M, H - 14, { size: 7.5, color: GREY });
    text(`Page ${p} of ${pages}`, R, H - 14, { size: 7.5, color: GREY, align: 'right' });
    doc.setFillColor(...RED);
    doc.rect(0, H - 3, W, 3, 'F');
  }
  return doc;
}
