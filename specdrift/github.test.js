import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkout,context} from './github.js';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'specdrift-github-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}

test('rejects unsafe inputs and leaves existing destinations alone',async t=>{
  const root = fixture(t), dir = join(root,'new');
  for (const repo of ['https://github.com.evil/a/b','a/..','a/b?x','-a/b','a/b/c','git@github.com:a/b'])
    await assert.rejects(checkout(repo,'',dir),/Invalid/);
  for (const ref of ['--help','../x','a;id','x\n','a//b',42])
    await assert.rejects(checkout('a/b',ref,dir),/Invalid/);
  await assert.rejects(checkout('a/b','','relative'),/Invalid/);
  await assert.rejects(checkout('a/b','',root),{code:'EEXIST'});
  assert.deepEqual(readdirSync(root),[]);
});

test('pins gh downloads, excludes links and metadata, cleans failed checkouts',async t=>{
  const root = fixture(t), dir = join(root,'copy'), sha = 'a'.repeat(40);
  const path = process.env.PATH;
  t.after(()=>{process.env.PATH = path;});
  mkdirSync(join(root,'repo/.git/hooks'),{recursive:true});
  writeFileSync(join(root,'repo/.git/hooks/post-checkout'),'never');
  writeFileSync(join(root,'repo/main.js'),'throw Error();'.repeat(100));
  symlinkSync('/etc/passwd',join(root,'repo/link.js'));
  execFileSync('zip',['-qry','repo.zip','repo'],{cwd:root});
  const zip = readFileSync(join(root,'repo.zip'));
  zip.writeUInt32LE(0,zip.lastIndexOf('repo/main.js')-46+38);
  writeFileSync(join(root,'repo.zip'),zip);
  writeFileSync(join(root,'gh'),`#!/usr/bin/env node
    const fs = require('node:fs');
    const endpoint = process.argv[5];
    fs.appendFileSync(__dirname+'/calls',endpoint+'\\n');
    process.stdout.write(endpoint.includes('/commits/') ? '${sha}' : fs.readFileSync(__dirname+'/repo.zip'));
  `,{mode:0o700});
  process.env.PATH = root+':'+path;
  assert.deepEqual(await checkout('https://github.com/org/project.git','feature/a',dir),{repo:'org/project',sha});
  assert.deepEqual(readdirSync(dir),['main.js']);
  assert.equal(readFileSync(join(dir,'main.js'),'utf8'),'throw Error();'.repeat(100));
  assert.equal(readFileSync(join(root,'calls'),'utf8'),`repos/org/project/commits/feature%2Fa\nrepos/org/project/zipball/${sha}\n`);
  const archive = join(root,'repo.zip');
  writeFileSync(archive,Buffer.from(readFileSync(archive).toString('latin1').replaceAll('repo/main.js','repo/../x.js'),'latin1'));
  const bad = join(root,'bad');
  await assert.rejects(checkout('org/project','',bad),/archive/);
  assert.ok(!existsSync(bad) && !existsSync(join(root,'x.js')));
  assert.match(readFileSync(join(root,'calls'),'utf8'),/commits\/HEAD/);
});

test('context includes bounded multilingual source and safe inventory only',t=>{
  const root = fixture(t);
  for (const folder of ['vendor','node_modules','.git','src']) mkdirSync(join(root,folder));
  for (const file of ['vendor/bad.js','node_modules/bad.js','.git/bad.js','.env.js','secrets.py','credentials.ts'])
    writeFileSync(join(root,file),'excluded');
  symlinkSync('secrets.py',join(root,'link.py'));
  symlinkSync('vendor',join(root,'lib'));
  writeFileSync(join(root,'binary.js'),'excluded\0');
  writeFileSync(join(root,'config.js'),'const apiKey = "excluded"');
  writeFileSync(join(root,'src/main.py'),'print(42)');
  writeFileSync(join(root,'server.go'),'package main');
  for (let i=0;i<20;i++) writeFileSync(join(root,`file${i}.ts`),'x'.repeat(5000));
  const text = context(root);
  assert.equal(text.length,35000);
  for (const item of ['src/main.py','print(42)','package main','file19.ts']) assert.ok(text.includes(item));
  assert.doesNotMatch(text,/excluded|config.js|binary.js|link.py|bad.js|secrets.py|credentials.ts/);
});
