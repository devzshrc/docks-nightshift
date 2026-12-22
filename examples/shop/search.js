import {products} from './catalog.js';

// Case-insensitive substring search over product name and category.
export function search(query) {
  const needle = String(query).trim().toLowerCase();
  if (!needle) return [];
  const hits = [];
  for (const product of products) {
    const haystack = products.map(p => `${p.name} ${p.category}`.toLowerCase());
    if (haystack[product.id - 1].includes(needle)) hits.push(product);
  }
  return hits;
}
