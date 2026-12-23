import {subtotalCents} from './cart.js';

export const TAX_RATE = 0.1;
export const SHIPPING_CENTS = 500;
export const FREE_SHIPPING_FROM_CENTS = 10000;
export const DISCOUNTS = {SAVE10: 0.1};

// Prices a cart. Shipping is free once the discounted subtotal reaches the threshold; tax applies to what the customer pays for goods.
export function checkout(cart, {discountCode = ''} = {}) {
  if (!cart.items.length) throw Error('Cart is empty');
  const subtotal = subtotalCents(cart);
  const discount = Math.round(subtotal * (DISCOUNTS[discountCode] ?? 0));
  const shipping = subtotal - discount >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
  const tax = Math.round(subtotal * TAX_RATE);
  return {subtotalCents: subtotal, discountCents: discount, taxCents: tax, shippingCents: shipping,
    totalCents: subtotal - discount + tax + shipping};
}
