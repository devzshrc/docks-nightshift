// Existing check: cart subtotal adds up.
import {createCart, addItem, subtotalCents} from '../cart.js';
const cart = createCart();
addItem(cart, 1, 2);
addItem(cart, 2);
const got = subtotalCents(cart);
if (got !== 11498) {console.log(`expected subtotal 11498, got ${got}`); console.log('SD_FAIL'); process.exit(42);}
console.log('SD_PASS');
