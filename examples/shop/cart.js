import {byId} from './catalog.js';

export const createCart = () => ({items: []});

export function addItem(cart, productId, qty = 1) {
  if (!byId(productId)) throw Error('Unknown product');
  if (!Number.isInteger(qty) || qty < 1) throw Error('Quantity must be a positive whole number');
  const line = cart.items.find(item => item.productId === productId);
  if (line) line.qty += qty;
  else cart.items.push({productId, qty});
  return cart;
}

export const subtotalCents = cart => cart.items.reduce((sum, item) => sum + byId(item.productId).priceCents * item.qty, 0);
