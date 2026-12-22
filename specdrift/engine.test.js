import test from 'node:test';
import assert from 'node:assert/strict';
import {apply} from './repair.js';
import {snapshot,approve,markdown,workflow,extract} from './contract.js';
import {verdict,report} from './report.js';

const pin = snapshot('specdrift/product.md');
const text = markdown(pin).replace('[ ] Approve','[x] Approve');
const patch = `--- a/current.js
+++ b/current.js
@@ -2 +2 @@
-  return session.cachedPlan === 'Pro';
+  return workspace.plan === 'Pro';`;
test('freeze and review source and scope',()=>{
  assert.throws(()=>approve(markdown(pin)));
  assert.throws(()=>approve(text.replace('403','200')));
  assert.equal(approve(text).repair,false);
  assert.equal(approve(text.replace('R-03: include','R-03: exclude: waived')).excluded['R-03'],'waived');
  assert.ok(extract('R-07. immediately\nR-07. after 24 hours')[0].question);
});
test('only accept the policy return line',()=>{
  assert.equal(apply(pin.current,patch).policy,pin.baseline);
  for(const invalid of [patch+'\n'+patch,patch.replace('current.js','runner.js'),patch.replace('workspace.plan','eval(input)')]) assert.equal(apply(pin.current,invalid),null);
});
test('confirmation and controls never promote the original finding',()=>{
  const pass = {status:'Pass'},fail={status:'Fail',observed:'CSV'};
  assert.equal(verdict([pass,fail]),'Inconsistent');
  assert.equal(verdict([fail,null]),'Blocked');
  assert.equal(verdict([fail,fail]),'Fail');
  const get = key=>key==='repair'?apply(pin.current,patch):{results:new Proxy({},{get:(_,k)=>key.includes('current') && k==='existing-member'?fail:key.includes('candidate') && k==='unrelated'?fail:pass})};
  const doc=report('test',approve(text),get);
  assert.equal(doc.recommendation,'Hold');
  assert.equal(doc.verification,'Rejected');
  assert.equal(doc.requirements[1].status,'Needs clarification');
  assert.equal(doc.requirements[2].checks[2].change,'Regression');
});
test('Omega dispatch propagates stage outputs',async()=>{
  assert.equal(await workflow({first:()=>7,second:n=>n+1}),8);
});
