// MS Printer vocabulary shared by the screens. Keep in step with server/src/models.

export const ORDER_STATUSES = [
  { value: 'received', label: 'Received', tone: 'neutral' },
  { value: 'designing', label: 'Designing', tone: 'warn' },
  { value: 'proof_sent', label: 'Proof sent', tone: 'warn' },
  { value: 'approved', label: 'Approved', tone: 'accent' },
  { value: 'printing', label: 'Printing', tone: 'warn' },
  { value: 'ready', label: 'Ready', tone: 'pos' },
  { value: 'delivered', label: 'Delivered', tone: 'pos' },
  { value: 'cancelled', label: 'Cancelled', tone: 'neg' },
];
export const STATUS = Object.fromEntries(ORDER_STATUSES.map((s) => [s.value, s]));

export const NEXT_STATUSES = {
  received: ['designing', 'approved', 'printing', 'cancelled'],
  designing: ['proof_sent', 'approved', 'cancelled'],
  proof_sent: ['designing', 'approved', 'cancelled'],
  approved: ['printing', 'cancelled'],
  printing: ['ready', 'cancelled'],
  ready: ['delivered', 'printing', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const PAYMENT_METHODS = [
  ['cash', 'Cash'], ['bank', 'Bank transfer'], ['jazzcash', 'JazzCash'], ['easypaisa', 'EasyPaisa'],
  ['card', 'Card'], ['cheque', 'Cheque'], ['other', 'Other'],
];
export const METHOD_LABEL = Object.fromEntries(PAYMENT_METHODS);

export const EXPENSE_CATEGORIES = [
  ['stock', 'Stock purchase'], ['ink', 'Ink and foil'], ['rent', 'Rent'], ['salary', 'Salaries'],
  ['electricity', 'Electricity'], ['machine', 'Machine repair'], ['transport', 'Transport'],
  ['design', 'Outside design'], ['other', 'Other'],
];
export const EXPENSE_LABEL = Object.fromEntries(EXPENSE_CATEGORIES);

export const INVENTORY_CATEGORIES = [
  ['card', 'Wedding cards'], ['mug', 'Mugs'], ['tshirt', 'T-shirts'], ['shield', 'Shields'], ['trophy', 'Cups and trophies'],
  ['clock', 'Clocks'], ['paper', 'Paper'], ['ink', 'Ink and foil'], ['frame', 'Frames'], ['packaging', 'Packaging'], ['other', 'Other'],
];
export const INVENTORY_LABEL = Object.fromEntries(INVENTORY_CATEGORIES);

export const CUSTOMER_TYPES = [['individual', 'Individual'], ['school', 'School'], ['business', 'Business'], ['other', 'Other']];
export const CUSTOMER_LABEL = Object.fromEntries(CUSTOMER_TYPES);

export const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', staff: 'Staff' };
