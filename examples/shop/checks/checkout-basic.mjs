// Existing check: a cart without a discount code is priced as subtotal + tax + shipping.
import {createCart, addItem} from '../cart.js';
import {checkout} from '../checkout.js';
const cart = createCart();
addItem(cart, 2);
const got = checkout(cart).totalCents;
if (got !== 1500 + 150 + 500) {console.log(`expected total 2150, got ${got}`); console.log('SD_FAIL'); process.exit(42);}
console.log('SD_PASS');
