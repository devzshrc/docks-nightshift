import {readFileSync} from 'node:fs';
import {hash} from './runner.js';
import {inside} from './safe.js';
import {createEventWorkflow,workflowEvent} from '@future-agi/omega-core';

export const read = path => readFileSync(path,'utf8');
export const checks = {
  'R-03': {archive:'Archive project 7: absent from active search, retained in archive'},
  'R-07': {
    pro:'Pro member can download the original project CSV',
    label:'Owner sees Free and workspace API confirms Free',
    'existing-member':'Existing member: first export after acknowledgement returns 403, no download',
    owner:'Owner export returns 403, no download',
    fresh:'New member session export returns 403, no download',
    projects:'Project IDs and content match after sign-in in UI and API',
    unrelated:'Unrelated Pro workspace can still download its CSV'
  }
};
export const scrub = s => s.replace(/(?:bearer\s+|(?:password|token|secret|api[_-]?key|cookie)\s*[:=]\s*)[^\s]+|(?:sk-|ghp_|github_pat_)[\w-]+/gi,'[redacted]');
// Markdown table separator such as `|---|:-:|`.
const isTableRule = line => {const t=line.trim(); return t.length>1 && t.endsWith('|') && /^[-:| ]+$/.test(t);};
export function extract(source) {
  const rows = new Map();
  let heading = '';
  source.split(/\r?\n/).forEach((line,i)=>{
    if (/^#+ /.test(line)) {heading=line; return;}
    if (!line.trim() || isTableRule(line)) return;
    const quote = line.replace(/^\s*(?:>|[-*]|\|)\s*/, '').trim();
    const id = quote.match(/^R-\d+\b/)?.[0] ?? `U-${hash(quote).slice(0,10)}`;
    const row = rows.get(id) ?? {id,quote,citations:[],question:''};
    if (row.quote!==quote) row.question='Conflicting versions: which wording applies?';
    if (!row.question && /\b(fast|quickly)\b/i.test(quote)) row.question='What threshold, workload and percentile apply?';
    row.citations.push({line:i+1,heading,quote}); rows.set(id,row);
  });
  return [...rows.values()];
}
export function snapshot(spec) {
  const source = read(inside(spec));
  const rows = extract(source);
  const supported = new Map(extract('# Workspace commitments\n\nR-03. An archived project disappears from active search.\n\nR-05. The dashboard should load quickly.\n\nR-07. When the owner downgrades from Pro to Free, the workspace must lose CSV export immediately. Existing projects must remain readable after sign-in.\n').map(row=>[row.id,row.quote]));
  for (const row of rows) {
    if (checks[row.id] && row.quote!==supported.get(row.id)) row.question='This wording differs from the approved sample. Review the adapter before running.';
  }
  const server = read('specdrift/app/server.js');
  const baseline = read('specdrift/app/baseline.js'), current = read('specdrift/app/current.js');
  const engine = hash(['runner','contract','cli','report','repair'].map(n=>read(`specdrift/${n}.js`)).join('')+read('node_modules/playwright/package.json'));
  return {spec,source,server,baseline,current,engine,revision:hash(source),rows,checks};
}
export const digest = data => hash(JSON.stringify(data));
export function markdown(pin) {
  return ['# SpecDrift · workspace approval',`Source: ${JSON.stringify(pin.spec)}`,`Contract: ${digest(pin)}`,
    `Baseline: ${hash(pin.server+pin.baseline)}`,`Current: ${hash(pin.server+pin.current)}`,
    'Local node:24-alpine · no network · Chromium · synthetic seed 7 · fresh sessions per trial.',
    'Two attempts per build and scenario group; allow one minute per trial plus 90s for optional repair.',
    'Evidence: screenshots, HTTP status, CSV metadata, project snapshots. R-07 critical; other checks review only.',
    'Change [ ] to [x] to approve. To exclude a row, replace include with exclude: reason.',
    '- [ ] Approve frozen checks', '- [ ] Allow one Tirion request with current export policy and synthetic failure only',
    ...pin.rows.flatMap(r=>['',`## ${r.id} · ${r.citations.map(c=>c.line).join(', ')}`,
      ...r.citations.map(c=>`> ${scrub(c.quote)}`),r.question || (checks[r.id] ? Object.values(checks[r.id]).map(s=>`- ${s}`).join('\n') : 'Untested: no approved adapter'),`Scope ${r.id}: include`]),''].join('\n');
}
export function approve(text) {
  const pin = snapshot(JSON.parse(text.split('\n')[1].slice(8)));
  const expected = markdown(pin).replace('- [ ] Approve','- [x] Approve');
  const repair = text.includes('\n- [x] Allow one Tirion');
  const excluded = {};
  const normalized = text.replace('- [x] Allow one Tirion','- [ ] Allow one Tirion').replace(/^Scope ([\w-]+): exclude: (\S.*)$/gm,(_,id,reason)=>{
    excluded[id]=scrub(reason); return `Scope ${id}: include`;
  });
  if (normalized!==expected) throw Error('Approval missing or inputs changed; regenerate and review the plan');
  return {...pin,excluded,repair};
}

export async function workflow(stages) {
  const flow = createEventWorkflow({name:'SpecDrift'});
  const names = Object.keys(stages);
  const events = [...names,'done'].map(name=>workflowEvent({name}));
  names.forEach((name,i)=>flow.handle([events[i]], async (_,event)=>{
    const output = await stages[name](event.data);
    return events[i+1].with(output ?? null);
  }));
  try { return (await flow.run(events[0].with(null),{until:events.at(-1)})).data; }
  catch(error){throw error.cause ?? error;}
}
