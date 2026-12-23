// Product catalog. Prices are integer cents.
const ADJECTIVES = ['Compact', 'Classic', 'Rugged', 'Soft', 'Bright', 'Quiet'];
const NOUNS = ['lamp', 'kettle', 'mug', 'notebook', 'cable', 'poster'];
const CATEGORIES = ['home', 'office', 'outdoor', 'apparel'];

export const products = [
  {id: 1, name: 'Trail Backpack', category: 'outdoor', priceCents: 4999},
  {id: 2, name: 'Steel Bottle', category: 'outdoor', priceCents: 1500},
  {id: 3, name: 'Wool Socks', category: 'apparel', priceCents: 1200},
  ...Array.from({length: 2000}, (_, i) => ({
    id: i + 4,
    name: `${ADJECTIVES[i % ADJECTIVES.length]} ${NOUNS[(i * 7) % NOUNS.length]} ${i}`,
    category: CATEGORIES[i % CATEGORIES.length],
    priceCents: 500 + (i * 37) % 9000
  }))
];

export const byId = id => products.find(product => product.id === id);
