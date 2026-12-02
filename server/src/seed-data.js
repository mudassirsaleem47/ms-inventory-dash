// What MS Printer makes, with the details each order needs, plus starting stock.
// Prices are in PKR. Edit freely; seeding only adds what is missing.

const f = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra });

export const PRODUCT_TYPES = [
  {
    name: 'Wedding Card', slug: 'wedding-card', unit: 'card', defaultPrice: 60, minQuantity: 50, inventoryCategory: 'card',
    description: 'Shaadi cards. Pick the design number from the sample book as the stock item.',
    fields: [
      f('brideName', 'Bride name', 'text', { required: true, group: 'Couple' }),
      f('brideFather', "Bride's father", 'text', { group: 'Couple' }),
      f('groomName', 'Groom name', 'text', { required: true, group: 'Couple' }),
      f('groomFather', "Groom's father", 'text', { group: 'Couple' }),
      f('mehndiDate', 'Mehndi date', 'date', { group: 'Events' }),
      f('baratDate', 'Barat date', 'date', { required: true, group: 'Events' }),
      f('walimaDate', 'Walima date', 'date', { group: 'Events' }),
      f('venue', 'Venue and address', 'textarea', { group: 'Events' }),
      f('language', 'Card language', 'select', { options: ['Urdu', 'English', 'Urdu + English'], required: true, group: 'Printing' }),
      f('printColor', 'Print colour', 'select', { options: ['Gold foil', 'Silver foil', 'Black', 'Maroon', 'Custom'], group: 'Printing' }),
      f('insertCards', 'Insert cards per set', 'number', { group: 'Printing' }),
      f('envelope', 'Envelope', 'select', { options: ['Included', 'Not needed', 'Separate design'], group: 'Printing' }),
      f('rsvpContact', 'RSVP phone on card', 'phone', { group: 'Printing' }),
    ],
  },
  {
    name: 'Shield', slug: 'shield', unit: 'piece', defaultPrice: 1200, inventoryCategory: 'shield',
    description: 'Award shields for schools, colleges and companies.',
    fields: [
      f('recipientName', 'Recipient name', 'text', { required: true }),
      f('awardTitle', 'Award title', 'text', { required: true, placeholder: 'e.g. Best Student 2026' }),
      f('institution', 'School / institution', 'text'),
      f('eventName', 'Event', 'text'),
      f('material', 'Material', 'select', { options: ['Wood', 'Crystal', 'Acrylic', 'Metal'], required: true }),
      f('size', 'Size', 'select', { options: ['8 inch', '10 inch', '12 inch', '14 inch'] }),
      f('logoProvided', 'Logo provided', 'checkbox'),
      f('engravingText', 'Engraving text', 'textarea'),
    ],
  },
  {
    name: 'Cup / Trophy', slug: 'trophy', unit: 'piece', defaultPrice: 1600, inventoryCategory: 'trophy',
    fields: [
      f('title', 'Title on trophy', 'text', { required: true }),
      f('recipientName', 'Recipient', 'text'),
      f('color', 'Colour', 'select', { options: ['Gold', 'Silver', 'Bronze'] }),
      f('height', 'Height', 'select', { options: ['8 inch', '12 inch', '16 inch', '20 inch'] }),
      f('engravingText', 'Base engraving', 'textarea'),
    ],
  },
  {
    name: 'Mug', slug: 'mug', unit: 'piece', defaultPrice: 450, inventoryCategory: 'mug',
    fields: [
      f('printArea', 'Print area', 'select', { options: ['One side', 'Both sides', 'Full wrap'], required: true }),
      f('designText', 'Text / name on mug', 'textarea'),
      f('photoProvided', 'Photo provided', 'checkbox'),
      f('giftBox', 'Gift box', 'checkbox'),
    ],
  },
  {
    name: 'T-Shirt', slug: 'tshirt', unit: 'piece', defaultPrice: 900, inventoryCategory: 'tshirt',
    fields: [
      f('color', 'Shirt colour', 'text', { required: true }),
      f('sizeS', 'Small', 'number', { group: 'Sizes' }),
      f('sizeM', 'Medium', 'number', { group: 'Sizes' }),
      f('sizeL', 'Large', 'number', { group: 'Sizes' }),
      f('sizeXL', 'XL', 'number', { group: 'Sizes' }),
      f('sizeXXL', 'XXL', 'number', { group: 'Sizes' }),
      f('printPosition', 'Print position', 'multiselect', { options: ['Front', 'Back', 'Left sleeve', 'Right sleeve'], required: true }),
      f('printMethod', 'Print method', 'select', { options: ['Sublimation', 'DTF', 'Screen print', 'Vinyl'] }),
      f('designText', 'Text / design notes', 'textarea'),
    ],
  },
  {
    name: 'Wall Clock', slug: 'clock', unit: 'piece', defaultPrice: 1500, inventoryCategory: 'clock',
    fields: [
      f('size', 'Size', 'select', { options: ['10 inch', '12 inch', '14 inch'], required: true }),
      f('shape', 'Shape', 'select', { options: ['Round', 'Square', 'Heart'] }),
      f('photoProvided', 'Photo provided', 'checkbox'),
      f('text', 'Text on clock', 'text'),
    ],
  },
  {
    name: 'Certificate', slug: 'certificate', unit: 'sheet', defaultPrice: 80, minQuantity: 10, inventoryCategory: 'paper',
    fields: [
      f('institution', 'Institution', 'text', { required: true }),
      f('eventName', 'Event / course', 'text'),
      f('paperSize', 'Size', 'select', { options: ['A4', 'A5', 'Letter'] }),
      f('paperGsm', 'Paper', 'select', { options: ['170 GSM', '250 GSM', '300 GSM'] }),
      f('namesCount', 'Names to print', 'number'),
      f('foil', 'Gold foil seal', 'checkbox'),
      f('signatures', 'Signatures (names / titles)', 'textarea'),
    ],
  },
  {
    name: 'Calendar', slug: 'calendar', unit: 'piece', defaultPrice: 350, minQuantity: 25, inventoryCategory: 'paper',
    fields: [
      f('calendarType', 'Type', 'select', { options: ['Wall', 'Desk'], required: true }),
      f('pages', 'Pages', 'select', { options: ['1 page', '6 pages', '12 pages'], required: true }),
      f('year', 'Year', 'number', { required: true }),
      f('businessName', 'Business / school name', 'text', { required: true }),
      f('contactDetails', 'Contact details on calendar', 'textarea'),
      f('photosProvided', 'Photos provided', 'checkbox'),
    ],
  },
  {
    name: 'Visiting Card', slug: 'visiting-card', unit: 'card', defaultPrice: 6, minQuantity: 100, inventoryCategory: 'paper',
    fields: [
      f('personName', 'Name', 'text', { required: true }),
      f('designation', 'Designation', 'text'),
      f('phone', 'Phone', 'phone'),
      f('stock', 'Card stock', 'select', { options: ['Matte', 'Glossy', 'Textured'] }),
      f('sides', 'Sides', 'select', { options: ['One side', 'Both sides'] }),
    ],
  },
  {
    name: 'General Printing', slug: 'general-printing', unit: 'piece', defaultPrice: 0,
    description: 'Anything else: flyers, letterheads, receipts, stickers, banners…',
    fields: [
      f('jobTitle', 'What is being printed', 'text', { required: true }),
      f('size', 'Size', 'text'),
      f('paper', 'Paper / material', 'text'),
      f('colors', 'Colours', 'select', { options: ['Single colour', 'Two colour', 'Full colour'] }),
      f('sides', 'Sides', 'select', { options: ['One side', 'Both sides'] }),
    ],
  },
];

const item = (code, name, category, quantity, costPrice, salePrice, extra = {}) =>
  ({ code, name, category, quantity, costPrice, salePrice, unit: 'piece', reorderLevel: 0, ...extra });

export const INVENTORY = [
  item('WC-1001', 'Royal maroon card with gold foil', 'card', 800, 45, 85, { reorderLevel: 200, supplier: 'Lahore card market' }),
  item('WC-1002', 'Ivory floral card', 'card', 1200, 30, 60, { reorderLevel: 300 }),
  item('WC-1003', 'Premium box card', 'card', 150, 220, 400, { reorderLevel: 50 }),
  item('WC-1004', 'Simple white card', 'card', 2000, 12, 25, { reorderLevel: 500 }),
  item('MUG-WHT', 'White sublimation mug 11 oz', 'mug', 240, 180, 450, { reorderLevel: 48 }),
  item('MUG-MAG', 'Magic (colour change) mug 11 oz', 'mug', 60, 320, 750, { reorderLevel: 24 }),
  item('MUG-INR', 'Inner colour mug 11 oz', 'mug', 40, 260, 600, { reorderLevel: 24 }),
  item('TS-WHT-M', 'White polyester t-shirt, M', 'tshirt', 40, 450, 900, { reorderLevel: 10, attributes: { size: 'M', color: 'White' } }),
  item('TS-WHT-L', 'White polyester t-shirt, L', 'tshirt', 40, 450, 900, { reorderLevel: 10, attributes: { size: 'L', color: 'White' } }),
  item('TS-WHT-XL', 'White polyester t-shirt, XL', 'tshirt', 25, 470, 950, { reorderLevel: 10, attributes: { size: 'XL', color: 'White' } }),
  item('SH-WOOD-10', 'Wooden shield 10 inch', 'shield', 50, 650, 1200, { reorderLevel: 15 }),
  item('SH-CRY-8', 'Crystal shield 8 inch', 'shield', 25, 1500, 2800, { reorderLevel: 10 }),
  item('TR-GLD-12', 'Gold cup 12 inch', 'trophy', 30, 900, 1600, { reorderLevel: 10 }),
  item('CLK-RND-12', 'Round photo clock 12 inch', 'clock', 20, 700, 1500, { reorderLevel: 5 }),
  item('PAP-A4-80', 'A4 paper 80 GSM', 'paper', 40, 1250, 0, { unit: 'ream', reorderLevel: 10 }),
  item('PAP-CERT-250', 'Certificate paper A4 250 GSM (pack of 100)', 'paper', 15, 1800, 0, { unit: 'pack', reorderLevel: 5 }),
  item('PAP-ART-300', 'Art card 300 GSM sheet', 'paper', 500, 22, 0, { unit: 'sheet', reorderLevel: 100 }),
  item('INK-SUB-SET', 'Sublimation ink set (CMYK)', 'ink', 6, 9500, 0, { unit: 'set', reorderLevel: 2 }),
  item('FOIL-GLD', 'Gold foil roll', 'ink', 4, 2400, 0, { unit: 'roll', reorderLevel: 5 }),
  item('PKG-MUGBOX', 'Mug gift box', 'packaging', 100, 60, 150, { reorderLevel: 30 }),
];

export const DEMO_CUSTOMERS = [
  { name: 'Ahmed Raza', phone: '0300-1234567', type: 'individual', city: 'Lahore' },
  { name: 'Principal, Beaconhouse Branch', phone: '042-35761234', type: 'school', organization: 'Beaconhouse School, Johar Town', city: 'Lahore' },
  { name: 'Sana Tariq', phone: '0321-7654321', type: 'individual', city: 'Lahore' },
  { name: 'Al-Noor Traders', phone: '0333-1112223', type: 'business', organization: 'Al-Noor Traders', city: 'Lahore' },
];
