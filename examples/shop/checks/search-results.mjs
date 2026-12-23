// Existing check: search finds the right products (correctness only, not speed).
import {search} from '../search.js';
const names = search('SOCKS').map(p => p.name);
if (names.length !== 1 || names[0] !== 'Wool Socks') {console.log(`unexpected results: ${JSON.stringify(names)}`); console.log('SD_FAIL'); process.exit(42);}
if (search('   ').length !== 0) {console.log('blank query should return nothing'); console.log('SD_FAIL'); process.exit(42);}
console.log('SD_PASS');
