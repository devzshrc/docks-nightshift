// Existing check: the page has the search box and the checkout button.
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const needle of ['id="q"', 'class="checkout-btn"']) {
  if (!html.includes(needle)) {console.log(`missing ${needle}`); console.log('SD_FAIL'); process.exit(42);}
}
console.log('SD_PASS');
