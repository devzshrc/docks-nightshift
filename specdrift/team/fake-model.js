// A scripted stand-in for the model, used by the tests and by `npm run shift` (--model demo). It reads the same prompts the real agents get
// and replies with canned, deterministic answers for the shop demo, so the whole team can run offline. It is not a model: no real model is called.
import {unifiedDiff} from './patch.js';

const SD = (body,fail) => `node --input-type=module <<'EOF'\n${body}\nEOF\n`;
const verdict = (condition,message) => `console.log(${message});\nif (${condition}) {console.log('SD_FAIL'); process.exit(42);}\nconsole.log('SD_PASS');`;

/** Failing checks for the three seeded bugs, keyed by the specialist label. */
export const CHECKS = {
  sde:{name:'A SAVE10 cart is charged the discounted subtotal plus tax on that subtotal',script:SD(`import {createCart, addItem} from './cart.js';
import {checkout} from './checkout.js';
const cart = createCart();
addItem(cart, 1, 2);
const result = checkout(cart, {discountCode: 'SAVE10'});
${verdict('result.totalCents !== 10398',"`expected total 10398, got ${result.totalCents} ${JSON.stringify(result)}`")}`)},
  se:{name:'Searching for socks answers within 100 ms',script:SD(`import {search} from './search.js';
search('socks');
const start = performance.now();
for (let i = 0; i < 3; i++) search('socks');
const average = (performance.now() - start) / 3;
${verdict('average > 100',"`average search time ${average.toFixed(1)} ms, limit 100 ms`")}`)},
  ui:{name:'The checkout button is not hidden on a narrow layout',script:SD(`import {readFileSync} from 'node:fs';
const html = readFileSync('index.html', 'utf8');
let hidden = false;
for (const m of html.matchAll(/@media[^{]*max-width:\\s*(\\d+)px[^{]*\\{((?:[^{}]|\\{[^{}]*\\})*)\\}/g)) {
  if (Number(m[1]) <= 600 && /\\.checkout-btn\\s*\\{[^}]*display:\\s*none/.test(m[2])) hidden = true;
}
${verdict('hidden',"`checkout button hidden on narrow layout: ${hidden}`")}`)}
};

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/** The text of a source file as the specialist prompt carries it (`--- path ---` blocks from github.js context()). */
export function fileFromPrompt(input,path) {
  const m = new RegExp(`\\n--- ${escapeRegExp(path)} ---\\n([\\s\\S]*?)\\n\\n(?=\\n--- \\S[^\\n]* ---\\n|$)`).exec(input);
  if (!m) throw Error(`${path} is not in the prompt`);
  return m[1]+'\n';
}
function change(input,path,edit) {
  const before = fileFromPrompt(input,path), after = edit(before);
  if (after===before) throw Error(`edit did not change ${path}`);
  return unifiedDiff(path,before,after);
}

/** Patches for the seeded bugs. `bad` is a plausible fix that breaks another check. */
export const PATCHES = {
  sde:input=>change(input,'checkout.js',t=>t.replace('Math.round(subtotal * TAX_RATE)','Math.round((subtotal - discount) * TAX_RATE)')),
  sdeBad:input=>change(input,'checkout.js',t=>t.replace('const tax = Math.round(subtotal * TAX_RATE);','const tax = discountCode ? Math.round((subtotal - discount) * TAX_RATE) : 0;')),
  se:input=>change(input,'search.js',t=>t.replace(/export function search[\s\S]*$/,
    `const index = products.map(product => ({product, text: \`\${product.name} \${product.category}\`.toLowerCase()}));\n\nexport function search(query) {\n  const needle = String(query).trim().toLowerCase();\n  if (!needle) return [];\n  return index.filter(entry => entry.text.includes(needle)).map(entry => entry.product);\n}\n`).replace('// Case-insensitive substring search over product name and category.\n','// Case-insensitive substring search over product name and category (index built once).\n')),
  ui:input=>change(input,'index.html',t=>t.replace('    .checkout-btn { display: none; }\n',''))
};

const AREAS = {layout:'ui',performance:'se',checkout:'sde',data_loss:'database'};
export const DEFAULTS = {
  orchestrate:({data}) => {
    const event = data.event, label = event.files?.some(f=>/\.sql$|(^|\/)db\//.test(f)) ? 'database' : AREAS[event.category];
    if (!label) return {label:'unsure',difficulty:'medium',reason:'The report does not say what is wrong.'};
    return {label,difficulty:label==='database' ? 'hard' : label==='sde' ? 'medium' : 'easy',reason:`Scripted label from the event category (${event.category || 'files'}).`};
  },
  test:({data}) => CHECKS[data.label],
  specialist:({data,input}) => ({patch:PATCHES[data.label](input),summary:`Scripted ${data.label} fix.`})
};

/**
 * options: onCall(agent,{data,input,effort}), fail(agent,data) returning an Error to throw, and orchestrate/test/specialist
 * handlers ({agent,data,input,effort}) that replace the defaults and return an object or a string.
 */
export function scriptedModel({onCall=()=>{},fail=()=>null,orchestrate=DEFAULTS.orchestrate,test=DEFAULTS.test,specialist=DEFAULTS.specialist}={}) {
  return {id:'scripted',supports:['text'],async generate(request) {
    const agent = String(request.agent?.id ?? '').replace(/^team-/,'');
    const input = request.messages.filter(m=>m.role==='user').at(-1).content;
    const line = /^DATA_JSON: (.*)$/m.exec(input);
    const data = line ? JSON.parse(line[1]) : null;
    const effort = request.reasoningEffort;
    onCall(agent,{data,input,effort});
    const error = fail(agent,data);
    if (error) throw error;
    const handler = agent==='orchestrator' ? orchestrate : agent==='tester' ? test : specialist;
    const reply = handler({agent,data,input,effort});
    return {content:typeof reply==='string' ? reply : JSON.stringify(reply)};
  }};
}
