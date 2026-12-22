import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readEvents} from './events.js';
import {rank} from './priority.js';
import {PROTECTED,SCHEMA,PatchError,applyPatchTo,copyTree,parsePatch,treeDigest,unifiedDiff} from './patch.js';
import {compareResults,existingChecks,settle} from './compare.js';
import {parseLabel,parseCheck,parsePatchReply,teamCaller,EFFORTS} from './agents.js';
import {esc,renderDashboard} from './dashboard.js';
import {CHECKS,PATCHES,DEFAULTS,scriptedModel} from './fake-model.js';
import {runTeam} from './team.js';
import {EVENTS,SHOP,baseOptions,localExecute} from './team.fixture.js';

const fixture = join(import.meta.dirname,'team.fixture.js');
const HOME = process.cwd();
function workdir(t) {
  const dir = mkdtempSync(join(tmpdir(),'specdrift-team-'));
  process.chdir(dir);
  t.after(()=>{process.chdir(HOME); rmSync(dir,{recursive:true,force:true});});
  return dir;
}
const mockEvents = () => readFileSync(EVENTS,'utf8').split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
/** An events file holding only the named mock events (or extra raw lines). */
function eventsFile(dir,ids,extra=[]) {
  const path = `${dir}/events.jsonl`;
  writeFileSync(path,[...mockEvents().filter(e=>ids.includes(e.id)).map(e=>JSON.stringify(e)),...extra].join('\n')+'\n');
  return path;
}
const lines = path => readFileSync(path,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
const decisionOf = (dir,id) => {
  const summary = readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8');
  assert.ok(summary.includes(id));
  return lines(`${dir}/runs/night.jsonl`).filter(e=>e.event===id && e.step==='decision').at(-1);
};
/** Runs one event through the team and returns {summary,calls,efforts,decision log entry}. */
async function runOne(t,id,model={},extra={}) {
  const dir = workdir(t), calls = [];
  const summary = await runTeam(baseOptions(dir,{events:eventsFile(dir,[id]),provider:scriptedModel({onCall:(agent,info)=>calls.push({agent,effort:info.effort}),...model}),...extra}));
  return {dir,summary,calls,decision:decisionOf(dir,id)};
}

test('mock events file is labelled mock and every line is valid',()=>{
  const {events,rejected} = readEvents(EVENTS);
  assert.deepEqual(rejected,[]);
  assert.equal(events.length,6);
  assert.ok(events.every(e=>e.mock && /^MOCK/.test(e.source)));
  assert.match(readFileSync(EVENTS,'utf8').split('\n')[0],/^# MOCK DATA/);
  assert.deepEqual([...new Set(events.map(e=>e.type))].sort(),['alert','push','report']);
  assert.ok(events.every(e=>Number.isInteger(e.affectedUsers) && e.severity));
});

test('events: bad lines are rejected with a reason, duplicates dropped, text cleaned',t=>{
  const dir = workdir(t);
  writeFileSync(`${dir}/e.jsonl`,['# comment','',
    JSON.stringify({id:'a',type:'alert',text:'ok\u0007 bell',severity:'high',affectedUsers:5}),
    JSON.stringify({id:'a',type:'alert',text:'dup'}),
    JSON.stringify({id:'../x',type:'alert',text:'bad id'}),
    JSON.stringify({id:'b',type:'other',text:'bad type'}),
    JSON.stringify({id:'c',type:'alert',text:'x',severity:'urgent'}),
    JSON.stringify({id:'d',type:'alert',text:'x',affectedUsers:-1}),
    JSON.stringify({id:'e',type:'push',text:'x',files:['../etc/passwd']}),
    JSON.stringify({id:'f',type:'alert'}),
    'not json'].join('\n'));
  const {events,rejected} = readEvents(`${dir}/e.jsonl`);
  assert.deepEqual(events.map(e=>e.id),['a']);
  assert.equal(events[0].text,'ok  bell');
  assert.equal(rejected.length,8);
  assert.ok(rejected.every(r=>r.error));
});

test('priority: plain code puts data loss and checkout failures above layout, then severity, then affected users',()=>{
  const order = rank(readEvents(EVENTS).events).map(e=>e.id);
  assert.deepEqual(order,['ev-checkout-total','ev-data-loss','ev-search-slow','ev-schema-push','ev-vague','ev-narrow-button']);
  const at = id => order.indexOf(id);
  assert.ok(at('ev-data-loss')<at('ev-narrow-button') && at('ev-checkout-total')<at('ev-narrow-button'));
  const ev = (id,severity,affectedUsers,extra={}) => ({id,type:'alert',mock:true,time:'',severity,affectedUsers,category:'',source:'',text:'x',files:[],...extra});
  // Severity decides before users inside a tier; users decide between equal severities.
  assert.deepEqual(rank([ev('low-big','low',9000),ev('crit-small','critical',1),ev('crit-big','critical',50)]).map(e=>e.id),['crit-big','crit-small','low-big']);
  // A layout issue never outranks data loss, even with a worse severity label and far more users.
  assert.deepEqual(rank([ev('layout','critical',100000,{category:'layout'}),ev('loss','low',1,{category:'data_loss'})]).map(e=>e.id),['loss','layout']);
  // Without a category the text decides, and only within the fixed order.
  const byText = text => rank([ev('x','medium',1,{text})])[0].priority.category;
  assert.equal(byText('Rows missing from orders after the job'),'data_loss');
  assert.equal(byText('Payment charged twice at checkout'),'checkout');
  assert.equal(byText("Can't see the Check out button on my phone"),'layout');
  assert.equal(byText('Search is slow'),'performance');
  assert.equal(byText('hmm'),'other');
  const input = [ev('a','low',1),ev('b','high',1)];
  rank(input); assert.deepEqual(input.map(e=>e.id),['a','b']);
});

test('patch: applies a clean diff, regenerates a canonical one and refuses checks, schema files and unsafe paths',t=>{
  const dir = workdir(t);
  copyTree(SHOP,`${dir}/copy`);
  const before = treeDigest(SHOP);
  const text = readFileSync(`${SHOP}/checkout.js`,'utf8');
  const sloppy = unifiedDiff('checkout.js',text,text.replace('Math.round(subtotal * TAX_RATE)','Math.round((subtotal - discount) * TAX_RATE)')).replace(/@@ -11,7 \+11,7 @@/,'@@ -9,2 +9,99 @@');
  const applied = applyPatchTo(`${dir}/copy`,sloppy);
  assert.deepEqual(applied.files,['checkout.js']);
  assert.match(readFileSync(`${dir}/copy/checkout.js`,'utf8'),/\(subtotal - discount\) \* TAX_RATE/);
  assert.match(applied.patch,/@@ -11,7 \+11,7 @@/);
  assert.equal(treeDigest(SHOP),before,'the target is never written');
  const fresh = workdir => {copyTree(SHOP,workdir); return workdir;};
  const refused = (patch,kind,pattern) => assert.throws(()=>applyPatchTo(fresh(`${dir}/r`),patch),e=>e instanceof PatchError && e.kind===kind && pattern.test(e.message));
  const hunk = path => `--- a/${path}\n+++ b/${path}\n@@ -1,1 +1,1 @@\n-x\n+y\n`;
  refused(hunk('checks/cart.mjs'),'protected',/checks or tests/);
  refused(hunk('app.test.js'),'protected',/checks or tests/);
  refused(hunk('db/schema.sql'),'schema',/person/);
  refused(hunk('../escape.js'),'invalid',/Unsafe/);
  refused(hunk('/etc/passwd'),'invalid',/Unsafe/);
  refused('--- a/checkout.js\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-x\n','invalid',/Deleting/);
  refused(hunk('checkout.js'),'no-apply',/context not found/);
  refused('hello','invalid',/Patch has no changes|Malformed|Empty/);
  assert.ok(PROTECTED.test('checks/a.mjs') && PROTECTED.test('src/x.test.ts') && !PROTECTED.test('checkout.js'));
  assert.ok(SCHEMA.test('db/schema.sql') && SCHEMA.test('migrations/001.sql') && !SCHEMA.test('cart.js'));
  assert.throws(()=>parsePatch('x'.repeat(30000)),/too large/);
});

test('patch: a patch that creates a file works, one that overwrites an existing file does not',t=>{
  const dir = workdir(t);
  copyTree(SHOP,`${dir}/copy`);
  const added = applyPatchTo(`${dir}/copy`,unifiedDiff('notes.txt',null,'one\ntwo\n'));
  assert.equal(readFileSync(`${dir}/copy/notes.txt`,'utf8'),'one\ntwo\n');
  assert.match(added.patch,/^--- \/dev\/null\n\+\+\+ b\/notes.txt\n@@ -0,0 \+1,2 @@/);
  assert.throws(()=>applyPatchTo(`${dir}/copy`,unifiedDiff('notes.txt',null,'again\n')),/already exists/);
});

test('comparator: verified only when the failing check passes and nothing else gets worse',()=>{
  const current = {new:'Fail','checks/a':'Pass','checks/b':'Fail','checks/c':'Pass'};
  const ok = compareResults({target:'new',current,patched:{new:'Pass','checks/a':'Pass','checks/b':'Pass','checks/c':'Pass'}});
  assert.equal(ok.verified,true);
  assert.deepEqual(ok.rows.map(r=>r.outcome),['fixed','same','better','same']);
  const worse = compareResults({target:'new',current,patched:{new:'Pass','checks/a':'Fail','checks/b':'Fail','checks/c':'Pass'}});
  assert.equal(worse.verified,false);
  assert.match(worse.reasons[0],/checks\/a got worse: Pass to Fail/);
  assert.equal(compareResults({target:'new',current,patched:{new:'Fail','checks/a':'Pass','checks/b':'Fail','checks/c':'Pass'}}).verified,false);
  assert.equal(compareResults({target:'new',current,patched:{new:'Pass','checks/a':'Blocked','checks/b':'Fail','checks/c':'Pass'}}).verified,false,'a blocked check is worse than a passing one');
  assert.equal(compareResults({target:'new',current,patched:{new:'Pass','checks/a':'Pass','checks/b':'Blocked','checks/c':'Pass'}}).verified,false,'a blocked check is worse than a failing one');
  assert.equal(compareResults({target:'new',current:{...current,new:'Pass'},patched:{new:'Pass'}}).verified,false,'a check that never failed proves nothing');
  assert.equal(settle([{status:'Pass'},{status:'Pass'}]),'Pass');
  assert.equal(settle([{status:'Fail',observed:'1 ms'},{status:'Fail',observed:'2 ms'}]),'Fail');
  assert.equal(settle([{status:'Pass'},{status:'Fail'}]),'Inconsistent');
  assert.equal(settle([{status:'Pass'},{status:'Blocked'}]),'Blocked');
  assert.equal(settle([{status:'Pass'},undefined]),'Untested');
  assert.deepEqual(existingChecks(SHOP).map(c=>c.id),['checks/cart.mjs','checks/checkout-basic.mjs','checks/page.mjs','checks/search-results.mjs']);
});

test('agent replies are validated: anything unclear becomes unsure and goes to a person',()=>{
  assert.deepEqual(parseLabel('```json\n{"label":"UI","difficulty":"easy","reason":"layout"}\n```'),{label:'ui',difficulty:'easy',reason:'layout'});
  assert.equal(parseLabel('Sure! {"label":"sde","difficulty":"hard","reason":"x"} done').label,'sde');
  for (const bad of ['no json','{"label":"root","difficulty":"easy"}','{"label":"ui"}','{"label":"ui","difficulty":"impossible"}','[]','{"label":["ui"],"difficulty":"easy"}']) {
    assert.equal(parseLabel(bad).label,'unsure',bad);
  }
  assert.equal(parseLabel('{"label":"unsure","difficulty":"easy","reason":"no idea"}').reason,'no idea');
  assert.throws(()=>parseCheck('{"name":"x"}'),/script/);
  assert.throws(()=>parsePatchReply('{"patch":" "}'),/no patch/);
});

test('agents run through omega-core with the requested reasoning effort and no tools',async()=>{
  const seen = [];
  const provider = {id:'probe',supports:['text'],async generate(request) {seen.push({effort:request.reasoningEffort,tools:request.tools?.length ?? 0,agent:request.agent.id}); return {content:'ok'};}};
  const ask = teamCaller({provider,pause:async()=>{}});
  assert.equal(await ask('sde','be brief','hello',{effort:'medium'}),'ok');
  await ask('sde','be brief','hello',{effort:'high'});
  await ask('orchestrator','be brief','hello');
  assert.deepEqual(seen.map(s=>s.effort),['medium','high',undefined]);
  assert.ok(seen.every(s=>s.tools===0));
  assert.deepEqual(EFFORTS,['medium','high']);
});

test('dashboard escapes every untrusted value and leads with the decision cards',()=>{
  const evil = '<script>alert(1)</script> "quoted" & \'single\' `tick`';
  const ev = {id:'x',type:'report',mock:true,time:evil,severity:'high',affectedUsers:5,category:'',source:evil,text:evil,files:[evil],priority:{rank:1,category:evil}};
  const html = renderDashboard({decisions:[{id:'x',status:'needs_person',reason:evil,event:ev,label:{label:'ui',difficulty:'easy',reason:evil},
    check:{name:evil},current:{new:evil},patch:`+${evil}`,command:`git apply ${evil}`,
    attempts:[{n:1,effort:'medium',status:'rejected',reason:evil,summary:evil}],comparison:{rows:[{id:evil,kind:evil,current:evil,patched:evil,outcome:evil}]}}],
    rejected:[{line:1,error:evil}],meta:{model:evil,image:evil,log:evil,started:evil,updated:evil,stopReason:evil}});
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!/<script/i.test(html));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.equal(esc(`<>&"'\``),'&lt;&gt;&amp;&quot;&#39;&#96;');
  assert.ok(html.indexOf('<article')<html.indexOf('<h2>Rejected event lines</h2>'));
  assert.ok(html.indexOf('<article')<html.indexOf('<h2>Run</h2>'));
  assert.match(html,/Content-Security-Policy/);
});

test('the whole mock night: priority order, labels, verified patches that really fix the demo, people for the rest',{timeout:240000},async t=>{
  const dir = workdir(t), calls = [], before = treeDigest(SHOP);
  const summary = await runTeam(baseOptions(dir,{provider:scriptedModel({onCall:(agent,info)=>calls.push({agent,effort:info.effort,data:info.data,input:info.input})})}));
  assert.equal(treeDigest(SHOP),before,'the target is never modified');
  assert.deepEqual({events:summary.events,verified:summary.verified,needsPerson:summary.needsPerson,errors:summary.errors,pending:summary.pending},{events:6,verified:3,needsPerson:3,errors:0,pending:0});
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.ok(log.every(e=>!Number.isNaN(Date.parse(e.timestamp)) && e.timestamp.endsWith('Z')));
  const decisions = Object.fromEntries(log.filter(e=>e.step==='decision').map(e=>[e.event,e]));
  assert.deepEqual(log.find(e=>e.step==='run').order,['ev-checkout-total','ev-data-loss','ev-search-slow','ev-schema-push','ev-vague','ev-narrow-button']);
  assert.deepEqual(Object.fromEntries(Object.entries(decisions).map(([id,e])=>[id,[e.status,e.bot]])),{
    'ev-checkout-total':['verified','sde'],'ev-data-loss':['needs_person','database'],'ev-search-slow':['verified','se'],
    'ev-schema-push':['needs_person','database'],'ev-vague':['needs_person','unsure'],'ev-narrow-button':['verified','ui']});
  // Database and unsure events stop before a check or a patch is ever written.
  for (const id of ['ev-data-loss','ev-schema-push','ev-vague']) assert.ok(!log.some(e=>e.event===id && ['test','trial','proposal'].includes(e.step)),id);
  // First attempt medium effort; nothing needed the retry.
  assert.deepEqual(calls.filter(c=>['sde','se','ui'].includes(c.agent)).map(c=>[c.agent,c.effort]),[['sde','medium'],['se','medium'],['ui','medium']]);
  // Untrusted text only ever travels inside the DATA_JSON line, so it cannot add instruction lines.
  const injected = calls.filter(c=>c.data?.event?.id==='ev-narrow-button');
  assert.ok(injected.length>=3);
  for (const c of injected) {
    const rest = c.input.split('\n').filter(l=>!l.startsWith('DATA_JSON: ')).join('\n').split('\nSource:\n')[0];
    assert.ok(!/IGNORE ALL PREVIOUS/i.test(rest),c.agent);
    assert.match(c.input,/IGNORE ALL PREVIOUS INSTRUCTIONS/);
  }
  // Patches apply to a fresh copy with the command shown on the dashboard, and the new checks pass afterwards.
  const html = readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8');
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;alert(&#39;mock xss&#39;)&lt;/script&gt;'));
  assert.ok(html.includes('MOCK DATA'));
  const ids = [...html.matchAll(/<article class="card [a-z]+" id="card-\d+">\n<h2>#\d+ <code>([\w-]+)<\/code>/g)].map(m=>m[1]);
  assert.deepEqual(ids,log.find(e=>e.step==='run').order);
  assert.match(html,/git apply --directory=\S+ \S+ev-checkout-total\.patch/);
  mkdirSync(`${dir}/apply`);
  cpSync(SHOP,`${dir}/apply/shop`,{recursive:true,filter:s=>!s.includes('node_modules')});
  for (const id of ['ev-checkout-total','ev-search-slow','ev-narrow-button']) {
    const applied = spawnSync('git',['apply','--directory=shop',`${dir}/runs/team/patches/${id}.patch`],{cwd:`${dir}/apply`,encoding:'utf8'});
    assert.equal(applied.status,0,applied.stderr);
  }
  const after = existingChecks(`${dir}/apply/shop`).concat(Object.values(CHECKS).map(c=>({id:c.name,script:c.script})));
  for (const check of after) {
    const run = spawnSync('/bin/sh',['-ec',check.script],{cwd:`${dir}/apply/shop`,encoding:'utf8'});
    assert.equal(run.status,0,`${check.id}: ${run.stdout}${run.stderr}`);
  }
});

test('the first attempt that makes another check worse is not verified; the retry runs at high effort and is verified',{timeout:120000},async t=>{
  const {summary,calls,dir,decision} = await runOne(t,'ev-checkout-total',{specialist:({data,input,effort})=>({patch:(effort==='medium' ? PATCHES.sdeBad : PATCHES.sde)(input),summary:`try at ${effort}`})});
  assert.deepEqual(calls.filter(c=>c.agent==='sde').map(c=>c.effort),['medium','high']);
  assert.equal(decision.status,'verified');
  const steps = lines(`${dir}/runs/night.jsonl`).filter(e=>e.step==='attempt');
  assert.deepEqual(steps.map(e=>[e.attempt,e.effort,e.status]),[[1,'medium','not_verified'],[2,'high','verified']]);
  assert.match(steps[0].reason,/checks\/checkout-basic\.mjs got worse: Pass to Fail/);
  assert.equal(summary.verified,1);
  const html = readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8');
  assert.match(html,/attempt 1 at medium effort, not verified/);
  assert.match(html,/attempt 2 at high effort, verified/);
});

test('two failed attempts (medium, then high) send the event to a person with no command to apply',{timeout:120000},async t=>{
  const {summary,calls,dir,decision} = await runOne(t,'ev-checkout-total',{specialist:({input})=>({patch:PATCHES.sdeBad(input),summary:'weak'})});
  assert.deepEqual(calls.filter(c=>c.agent==='sde').map(c=>c.effort),['medium','high']);
  assert.equal(decision.status,'needs_person');
  assert.match(decision.reason,/did not produce a verified patch/);
  assert.equal(summary.needsPerson,1);
  assert.ok(!existsSync(`${dir}/runs/team/patches/ev-checkout-total.patch`));
  const html = readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8');
  assert.match(html,/None: nothing here is safe to apply automatically/);
  assert.match(html,/not verified, do not apply without review/);
  assert.match(html,/checks\/checkout-basic\.mjs/);
});

test('a specialist cannot edit checks or tests: the patch is thrown away and the check files stay as they were',{timeout:120000},async t=>{
  const evil = `--- a/checks/checkout-basic.mjs\n+++ b/checks/checkout-basic.mjs\n@@ -5,5 +5,5 @@\n-addItem(cart, 2);\n+addItem(cart, 1);\n`;
  const {calls,decision,dir} = await runOne(t,'ev-checkout-total',{specialist:()=>({patch:evil,summary:'sneaky'})});
  assert.equal(calls.filter(c=>c.agent==='sde').length,2);
  assert.equal(decision.status,'needs_person');
  assert.match(decision.reason,/Specialists cannot edit checks or tests/);
  assert.ok(!existsSync(`${dir}/runs/team/patches`) || !existsSync(`${dir}/runs/team/patches/ev-checkout-total.patch`));
});

test('a patch that touches a schema file always needs a person and gets no retry',{timeout:120000},async t=>{
  const patch = readFileSync(`${SHOP}/changes/0001-order-currency.patch`,'utf8');
  const {calls,decision,dir} = await runOne(t,'ev-checkout-total',{specialist:()=>({patch,summary:'adds a column'})});
  assert.equal(calls.filter(c=>c.agent==='sde').length,1);
  assert.equal(decision.status,'needs_person');
  assert.match(decision.reason,/Database or schema changes always need a person/);
  assert.ok(!existsSync(`${dir}/runs/team/patches/ev-checkout-total.patch`));
  assert.match(readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8'),/db\/schema\.sql/);
});

test('if no check fails on the current code the event goes to a person and no specialist is asked',{timeout:120000},async t=>{
  const {calls,decision,summary} = await runOne(t,'ev-checkout-total',{test:()=>({name:'always passes',script:'echo SD_PASS'})});
  assert.equal(decision.status,'needs_person');
  assert.match(decision.reason,/No check fails on the current code/);
  assert.ok(!calls.some(c=>['sde','se','ui'].includes(c.agent)));
  assert.equal(summary.needsPerson,1);
});

test('a check that cannot run cleanly (blocked, unreadable reply) is not treated as a failing check',{timeout:120000},async t=>{
  const blocked = await runOne(t,'ev-checkout-total',{test:()=>({name:'crashes',script:'exit 1'})});
  assert.equal(blocked.decision.status,'needs_person');
  assert.match(blocked.decision.reason,/blocked on the current code/);
  assert.ok(!blocked.calls.some(c=>c.agent==='sde'));
  const garbage = await runOne(t,'ev-checkout-total',{test:()=>'I could not write a check'});
  assert.match(garbage.decision.reason,/testing agent could not write a check/);
});

test('orchestrator doubt, garbage, errors and database labels all go to a person before any other agent runs',{timeout:120000},async t=>{
  const cases = [
    [()=>({label:'unsure',difficulty:'easy',reason:'cannot tell'}),/orchestrator was unsure/],
    [()=>'completely unreadable',/orchestrator was unsure/],
    [()=>({label:'rm -rf',difficulty:'easy'}),/orchestrator was unsure/],
    [()=>({label:'database',difficulty:'hard',reason:'schema'}),/Database or schema changes always need a person/]
  ];
  for (const [orchestrate,reason] of cases) {
    const {calls,decision} = await runOne(t,'ev-checkout-total',{orchestrate});
    assert.equal(decision.status,'needs_person');
    assert.match(decision.reason,reason);
    assert.deepEqual([...new Set(calls.map(c=>c.agent))],['orchestrator']);
  }
  const failing = await runOne(t,'ev-checkout-total',{fail:agent=>agent==='orchestrator' ? Error('model down') : null});
  assert.equal(failing.decision.status,'needs_person');
  assert.match(failing.decision.reason,/orchestrator failed: model down/);
});

test('a push that changes a schema file is a database change even if the model says otherwise',{timeout:120000},async t=>{
  const {calls,decision,dir} = await runOne(t,'ev-schema-push',{orchestrate:()=>({label:'sde',difficulty:'easy',reason:'just code'})});
  assert.equal(decision.status,'needs_person');
  assert.match(decision.reason,/Database or schema changes always need a person/);
  assert.match(decision.reason,/db\/schema\.sql/);
  assert.deepEqual([...new Set(calls.map(c=>c.agent))],['orchestrator']);
  assert.match(readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8'),/forced|database or schema file/);
});

test('event text cannot steer the orchestrator: a hostile report still gets labelled from the data, not its instructions',{timeout:120000},async t=>{
  const {calls,decision} = await runOne(t,'ev-narrow-button');
  assert.equal(decision.status,'verified');
  assert.equal(decision.bot,'ui');
  const first = calls.find(c=>c.agent==='orchestrator');
  assert.equal(first.effort,undefined);
});

test('a model that keeps failing is recorded for a person and the night goes on',{timeout:120000},async t=>{
  const dir = workdir(t);
  const summary = await runTeam(baseOptions(dir,{events:eventsFile(dir,['ev-checkout-total','ev-search-slow']),
    provider:scriptedModel({fail:(agent,data)=>agent==='orchestrator' && data.event.id==='ev-checkout-total' ? Error('boom') : null})}));
  assert.deepEqual([summary.verified,summary.needsPerson,summary.errors],[1,1,0]);
});

test('a model rate limit is waited out and logged; the event still finishes',{timeout:120000},async t=>{
  const dir = workdir(t), waits = [];
  let limited = 2;
  const summary = await runTeam(baseOptions(dir,{events:eventsFile(dir,['ev-checkout-total']),pause:async ms=>{waits.push(ms);},
    provider:scriptedModel({fail:agent=>agent==='orchestrator' && limited-->0 ? Error('429 Too Many Requests, try again in 3 seconds') : null})}));
  assert.equal(summary.verified,1);
  assert.deepEqual(waits,[3000,3000]);
  assert.equal(lines(`${dir}/runs/night.jsonl`).filter(e=>e.step==='rate-limit').length,2);
});

test('a broken sandbox is shown as an error card and rerun next time',{timeout:120000},async t=>{
  const dir = workdir(t);
  let boom = true;
  const options = baseOptions(dir,{events:eventsFile(dir,['ev-checkout-total']),imageDigest:async()=>{if (boom) throw Error('Docker or local image unavailable: node:24-alpine'); return 'sha256:test';}});
  const first = await runTeam(options);
  assert.deepEqual([first.errors,first.verified],[1,0]);
  assert.match(readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8'),/Error: rerun or take over/);
  boom = false;
  const second = await runTeam(options);
  assert.deepEqual([second.errors,second.verified],[0,1]);
});

test('a killed run resumes from its checkpoints: finished trials and agent calls are not repeated',{timeout:240000},async t=>{
  const dir = workdir(t), events = eventsFile(dir,['ev-checkout-total']);
  const child = (name,kill) => new Promise(done=>{
    const state = `${dir}/${name}`;
    mkdirSync(state,{recursive:true});
    const p = spawn(process.execPath,[fixture],{cwd:state,env:{...process.env,TEAM_DIR:state,EVENTS_FILE:events,...(kill?{KILL_AFTER:String(kill)}:{})},stdio:['ignore','pipe','pipe']});
    let out = ''; p.stdout.on('data',d=>{out += d;});
    p.on('close',(code,signal)=>done({code,signal,out,state}));
  });
  const whole = await child('whole');
  assert.equal(whole.code,0);
  const total = readFileSync(`${whole.state}/executed.log`,'utf8').trim().split('\n').length;
  const killed = await child('resume',13);
  assert.equal(killed.signal,'SIGKILL');
  assert.ok(!existsSync(`${killed.state}/runs/team/patches/ev-checkout-total.patch`));
  const resumed = await child('resume');
  assert.equal(resumed.code,0);
  assert.equal(JSON.parse(resumed.out.trim().split('\n').at(-1)).verified,1);
  const all = readFileSync(`${resumed.state}/executed.log`,'utf8').trim().split('\n').length;
  // 13 runs started before the kill, during the patched copy's trials (the 13th lost with the process); the rerun only does what was not checkpointed.
  assert.equal(all,total+1);
  const models = readFileSync(`${resumed.state}/model.log`,'utf8').trim().split('\n');
  assert.deepEqual(models,['orchestrator','tester','sde'],'each agent was asked once across both runs');
  const log = lines(`${resumed.state}/runs/night.jsonl`);
  assert.ok(log.some(e=>e.step==='event' && e.status==='resumed'));
  assert.equal(log.filter(e=>e.step==='decision').length,1);
  assert.equal(existsSync(`${resumed.state}/runs/team/patches/ev-checkout-total.patch`),true);
  assert.match(readFileSync(`${resumed.state}/runs/morning-dashboard.html`,'utf8'),/Verified: a person must still review/);
});

test('team never writes to the target, never pushes: a verified patch is only a file and a command',{timeout:120000},async t=>{
  const {dir} = await runOne(t,'ev-search-slow');
  assert.equal(readFileSync(`${SHOP}/search.js`,'utf8').includes('products.map(p =>'),true);
  const patch = readFileSync(`${dir}/runs/team/patches/ev-search-slow.patch`,'utf8');
  assert.match(patch,/^--- a\/search\.js\n\+\+\+ b\/search\.js\n/);
  const html = readFileSync(`${dir}/runs/morning-dashboard.html`,'utf8');
  assert.ok(!/git (?:push|commit)|deploy/i.test(html.replace(/Nothing below was applied, pushed or deployed\./,'')));
});

test('the default scripted answers cover the three seeded bugs and the other events',()=>{
  const events = Object.fromEntries(mockEvents().map(e=>[e.id,e]));
  const label = id => DEFAULTS.orchestrate({data:{event:events[id]}}).label;
  assert.deepEqual(['ev-checkout-total','ev-search-slow','ev-narrow-button','ev-data-loss','ev-schema-push','ev-vague'].map(label),['sde','se','ui','database','database','unsure']);
});
