// Keeps products and their stock joined, whichever page they were added from.
import { ProductType } from '../models/ProductType.js';
import { InventoryItem } from '../models/Inventory.js';
import { escapeRegex } from '../lib/http.js';

const sameName = (name) => new RegExp(`^\\s*${escapeRegex(name.trim()).replace(/\s+/g, '\\s+')}\\s*$`, 'i');

const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'product';

export async function uniqueSlug(base, ignoreId) {
  const start = slugify(base);
  let slug = start;
  for (let n = 2; await ProductType.exists({ slug, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) }); n += 1) slug = `${start}-${n}`;
  return slug;
}

// A product was saved: take over unlinked stock that has the same name
export async function linkStockByName(product) {
  const r = await InventoryItem.updateMany({ product: null, active: true, name: sameName(product.name) }, { product: product._id });
  if (r.modifiedCount && !product.tracksStock) {
    product.tracksStock = true;
    await product.save();
  }
  return r.modifiedCount;
}

// A stock item sold under its own name: the product with that name, made now if there is none
export async function productForItem({ name, unit, salePrice }) {
  const found = await ProductType.findOne({ name: sameName(name) }).sort({ active: -1 });
  if (found) {
    if (!found.active) { found.active = true; await found.save(); }
    return found;
  }
  return ProductType.create({ name, slug: await uniqueSlug(name), unit: unit || 'piece', defaultPrice: salePrice || 0, tracksStock: true });
}

// Linking from the Inventory page means the product keeps stock
export const markTracksStock = (id) => ProductType.updateOne({ _id: id, tracksStock: { $ne: true } }, { tracksStock: true });
