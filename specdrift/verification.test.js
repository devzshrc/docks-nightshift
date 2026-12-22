import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {apply} from './repair.js';
import {snapshot,checks} from './contract.js';
import {bundle,container,trial} from './runner.js';

// Fixture diff, never substituted for a real model response by the CLI.
test('isolated candidate passes repeated frozen checks; blanket denial fails controls',async t=>{
  const root = mkdtempSync(`${tmpdir()}/specdrift-verify-`);
  t.after(()=>rmSync(root,{recursive:true}));
  const image = execFileSync('docker',['image','inspect','node:24-alpine','--format','{{.Id}}'],{encoding:'utf8'}).trim();
  const pin = snapshot('specdrift/product.md');
  const diff = `--- a/current.js
+++ b/current.js
@@ -2 +2 @@
-  return session.cachedPlan === 'Pro';
+  return workspace.plan === 'Pro';`;
  const run = (patch,archive) => trial(container(image,bundle(pin.server,apply(pin.current,patch).policy)),root,archive);
  for (const id of Object.keys(checks)) {
    for(let i=0;i<2;i++) {
      const results=await run(diff,id==='R-03');
      for(const key of Object.keys(checks[id])) assert.equal(results[key]?.status,'Pass',key);
    }
  }
  const bad = await run(diff.replace("workspace.plan === 'Pro'",'false'),false);
  assert.equal(bad.pro.status,'Fail');
  assert.equal(bad.unrelated.status,'Fail');
  assert.equal(bad['existing-member'],undefined);
});
