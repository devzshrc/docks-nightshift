import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {bundle,trial} from './runner.js';

// Only checked-in synthetic fixtures run locally in tests. CLI trials always use Docker.
for (const variant of ['baseline','current','archive']) test(variant, async t => {
  const dir = mkdtempSync(`${tmpdir()}/specdrift-`);
  t.after(()=>rmSync(dir,{recursive:true}));
  const source = name => readFileSync(`specdrift/app/${name}.js`,'utf8');
  const child = spawn(process.execPath,['--input-type=module','-e',bundle(source('server'),source(variant==='baseline'?'baseline':'current')),'--','sample','--stdio'],{env:{},timeout:30000});
  const results = await trial(child, dir, variant==='archive');
  assert.equal(Object.keys(results).length,variant==='archive'?1:7);
  for(const [id,result] of Object.entries(results)) assert.equal(result.status, variant==='current' && id==='existing-member'?'Fail':'Pass',id);
  if (variant==='current') assert.ok(results['existing-member'].observed.downloads[0].bytes);
});
