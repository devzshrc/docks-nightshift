import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,parseProposals,rateLimited,readQueue,retryRateLimit,runNight,Stopped} from './night.js';
import {SHA,fakeCheckout,fakeExecute,fakeProvider} from './night.fixture.js';

const fixture = join(import.meta.dirname,'night.fixture.js');
function workdir(t,lines=['pass one','fail two','flaky three','# Heading']) {
  const dir = mkdtempSync(join(tmpdir(),'specdrift-night-'));
  const cwd = process.cwd();
  process.chdir(dir);
  t.after(()=>{process.chdir(cwd); rmSync(dir,{recursive:true,force:true});});
  writeFileSync(`${dir}/req.md`,lines.join('\n')+'\n');
  writeFileSync(`${dir}/queue.jsonl`,JSON.stringify({repo:'octo/demo',ref:'main',requirements:'req.md'})+'\n');
  return dir;
}
const lines = path => readFileSync(path,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
const options = (dir,extra={}) => ({queue:`${dir}/queue.jsonl`,state:`${dir}/state`,out:`${dir}/runs`,quiet:true,retryDelays:[0],
  provider:fakeProvider(),checkout:fakeCheckout(),execute:fakeExecute(),imageDigest:async()=>'sha256:test',...extra});

test('queue: jobs take repo, ref and requirements file; bad lines are rejected, not fatal',t=>{
  const dir = workdir(t);
  writeFileSync(`${dir}/queue.jsonl`,[
    '# nightly','',
    JSON.stringify({repo:'octo/demo',ref:'main',requirements:'req.md'}),
    JSON.stringify({repo:'octo/demo',ref:'main',requirements:'req.md'}),
    JSON.stringify({repo:'octo/demo',ref:'v2',requirements:'req.md',base:'v1',image:'python:3.12-alpine'}),
    JSON.stringify({repo:'octo/demo',requirements:'missing.md'}),
    JSON.stringify({requirements:'req.md'}),
    JSON.stringify({repo:'octo/demo',requirements:'req.md',image:'Bad Image!'}),
    'not json'].join('\n'));
  const {jobs,rejected} = readQueue(`${dir}/queue.jsonl`);
  assert.equal(jobs.length,2);
  assert.notEqual(jobs[0].id,jobs[1].id);
  assert.equal(jobs[1].base,'v1');
  assert.deepEqual(rejected.map(r=>r.line),[6,7,8,9]);
  writeFileSync(`${dir}/req.md`,'pass changed\n');
  assert.notEqual(readQueue(`${dir}/queue.jsonl`).jobs[0].id,jobs[0].id);
});

test('rate limits are recognised through causes and Retry-After hints',()=>{
  assert.ok(rateLimited(Error('HTTP 429 Too Many Requests')));
  assert.ok(rateLimited(Object.assign(Error('failed'),{stderr:'rate limit reached'})));
  assert.ok(rateLimited(Error('outer',{cause:Error('overloaded_error')})));
  assert.equal(rateLimited(Error('Retry-After: 7 429')).retryAfterMs,7000);
  assert.equal(rateLimited(Error('rate limit, try again in 2 minutes')).retryAfterMs,120000);
  assert.equal(rateLimited(Error('syntax error')),null);
});

test('Claude subscription limit messages are recognised but ordinary errors are not',()=>{
  for (const m of ["You've hit your limit · resets 3pm","You've reached your usage limit",'5-hour limit reached ∙ resets 5pm','weekly limit reached']) assert.ok(rateLimited(Error(m)),m);
  for (const m of ['file size limit','Requirements must be at most 32,000 characters']) assert.equal(rateLimited(Error(m)),null,m);
});

test('a rate limit waits and retries as long as it lasts and never throws',async()=>{
  const waits = [];
  let calls = 0;
  const result = await retryRateLimit(async()=>{if (++calls<=25) throw Error('429 rate limit'); return 'ok';},
    {pause:async ms=>{waits.push(ms);},baseMs:100,maxMs:1000,random:()=>0.5});
  assert.equal(result,'ok');
  assert.equal(waits.length,25);
  assert.equal(waits[0],100);
  assert.ok(waits.at(-1)===1000 && waits.every(w=>w<=1000));
  await assert.rejects(retryRateLimit(async()=>{throw Error('bad request');},{pause:async()=>{}}),/bad request/);
  const stop = new AbortController();
  await assert.rejects(retryRateLimit(async()=>{throw Error('429');},{signal:stop.signal,pause:async()=>stop.abort()}),Stopped);
});

test('model rate limit during a job is logged, waited out and does not end the run',async t=>{
  const dir = workdir(t);
  const waits = [];
  let limited = 3;
  const provider = fakeProvider({fail:name=>name==='analyst' && limited-->0 ? Error('429 rate limit exceeded') : null});
  const summary = await runNight(options(dir,{provider,pause:async ms=>{waits.push(ms);}}));
  assert.equal(summary.finished,1);
  assert.equal(waits.length,3);
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.equal(log.filter(l=>l.step==='rate-limit').length,3);
  assert.match(readFileSync(`${dir}/runs/morning-report.md`,'utf8'),/## Passed \(1\)/);
});

test('full job: checks run twice, steps are logged, report separates passed, failed and needs a person',async t=>{
  const dir = workdir(t);
  const executed = [], calls = [];
  const summary = await runNight(options(dir,{checkout:fakeCheckout(calls),execute:fakeExecute({onCall:(build,script)=>executed.push(`${build} ${script}`)})}));
  assert.deepEqual(summary,{jobs:1,finished:1,errored:0,unfinished:0,rejected:0,stopReason:'',failed:1,needsPerson:2});
  assert.equal(executed.length,6);
  assert.deepEqual(calls,[{repo:'octo/demo',ref:'main'}]);
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.ok(log.every(l=>!Number.isNaN(Date.parse(l.timestamp))));
  assert.deepEqual(log.map(l=>l.step),['job','resolve','plan',...Array(6).fill('trial'),'check','review','skeptic','triage','job']);
  assert.equal(log.filter(l=>l.step==='trial').length,6);
  const report = readFileSync(`${dir}/runs/morning-report.md`,'utf8');
  assert.match(report,/## Passed \(1\)\n\n- \*\*octo\/demo@main \(aaaaaaa\)\*\* L1: pass one/);
  assert.match(report,/## Failed \(1\)[\s\S]*L2: fail two[\s\S]*expected 200, got 403[\s\S]*Suggested next step/);
  assert.match(report,/## Needs a person \(2\)[\s\S]*L3: flaky three — Inconsistent[\s\S]*L4: # Heading — no executable check/);
  assert.equal(existsSync(`${dir}/.specdrift/web/night-${readQueue(`${dir}/queue.jsonl`).jobs[0].id}`),false);
  // A finished job is not repeated on the next pass.
  executed.length = 0;
  await runNight(options(dir,{execute:fakeExecute({onCall:(...a)=>executed.push(a)})}));
  assert.equal(executed.length,0);
});

test('baseline ref adds a second build and flags regressions',async t=>{
  const dir = workdir(t,['fail only']);
  writeFileSync(`${dir}/queue.jsonl`,JSON.stringify({repo:'octo/demo',ref:'new',base:'old',requirements:'req.md'})+'\n');
  const executed = [];
  const execute = async(target,build)=>{executed.push(build); return build==='baseline' ? {status:'Pass',observed:'SD_PASS'} : {status:'Fail',observed:'drift'};};
  await runNight(options(dir,{execute}));
  assert.deepEqual(executed.sort(),['baseline','baseline','current','current']);
  assert.match(readFileSync(`${dir}/runs/morning-report.md`,'utf8'),/L1: fail only \(Regression\)/);
});

test('a bad repository or unavailable image goes to a person and the next job still runs',async t=>{
  const dir = workdir(t,['pass one']);
  writeFileSync(`${dir}/queue.jsonl`,[{repo:'octo/gone',requirements:'req.md'},{repo:'octo/ok',requirements:'req.md'}].map(j=>JSON.stringify(j)).join('\n'));
  const checkout = async(repo,ref,dir)=>{if (repo==='octo/gone') throw Error('GitHub download failed'); return fakeCheckout()(repo,ref,dir);};
  const summary = await runNight(options(dir,{checkout}));
  assert.equal(summary.errored,1);
  assert.equal(summary.finished,1);
  assert.match(readFileSync(`${dir}/runs/morning-report.md`,'utf8'),/octo\/gone@HEAD\*\*: GitHub download failed/);
});

test('interrupt stops between trials and the next run continues from the checkpoint',async t=>{
  const dir = workdir(t,['pass one','pass two']);
  const stop = new AbortController(), first = [], second = [];
  let n = 0;
  const one = await runNight(options(dir,{signal:stop.signal,execute:async(target,build,script)=>{first.push(script); if (++n===3) stop.abort(); return {status:'Pass',observed:'SD_PASS'};}}));
  assert.equal(one.stopReason,'interrupted');
  assert.equal(one.unfinished,1);
  assert.equal(first.length,3);
  assert.match(readFileSync(`${dir}/runs/morning-report.md`,'utf8'),/stopped early: interrupted[\s\S]*3 of 4 trials finished/);
  const two = await runNight(options(dir,{execute:async(...args)=>{second.push(args); return {status:'Pass',observed:'SD_PASS'};}}));
  assert.equal(second.length,1);
  assert.equal(two.finished,1);
});

// Ctrl+C mid-step: the step's outcome (an abort error, a Blocked trial) is an artifact of the interrupt, not a result.
const abortError = () => Object.assign(Error('The operation was aborted'),{name:'AbortError',code:'ABORT_ERR'});

for (const agent of ['analyst','triage']) test(`interrupt during a model call (${agent}) is not saved; the restart asks the model again`,async t=>{
  {
    const dir = workdir(t,['pass one','fail two']);
    rmSync(`${dir}/state`,{recursive:true,force:true});
    const stop = new AbortController(), asked = [];
    const first = await runNight(options(dir,{signal:stop.signal,
      provider:fakeProvider({onCall:name=>asked.push(name),fail:name=>{if (name!==agent) return null; stop.abort(); return abortError();}})}));
    assert.equal(first.stopReason,'interrupted',agent);
    assert.equal(first.finished,0,agent);
    assert.equal(first.errored,0,agent);
    const second = [];
    const two = await runNight(options(dir,{provider:fakeProvider({onCall:name=>second.push(name)})}));
    assert.ok(second.includes(agent),`${agent} step must run again after restart`);
    assert.equal(two.finished,1,agent);
    assert.equal(two.stopReason,'',agent);
    const report = readFileSync(`${dir}/runs/morning-report.md`,'utf8');
    assert.doesNotMatch(report,/Model could not produce|No executable checks|aborted/,agent);
    assert.match(report,/## Passed \(1\)/,agent);
    assert.match(report,/## Failed \(1\)[\s\S]*Suggested next step/,agent);
    rmSync(`${dir}/runs`,{recursive:true,force:true});
  }
});

test('interrupt during resolve is not saved as a job error; the restart resolves again',async t=>{
  const dir = workdir(t,['pass one']);
  const stop = new AbortController();
  const first = await runNight(options(dir,{signal:stop.signal,imageDigest:async()=>{stop.abort(); throw abortError();}}));
  assert.equal(first.stopReason,'interrupted');
  assert.equal(first.errored,0);
  const two = await runNight(options(dir));
  assert.equal(two.finished,1);
  assert.equal(two.errored,0);
  assert.match(readFileSync(`${dir}/runs/morning-report.md`,'utf8'),/## Passed \(1\)/);
});

for (const mode of ['blocked','throws']) test(`interrupt during a trial (${mode}) is not saved; the restart runs it again`,async t=>{
  {
    const dir = workdir(t,['pass one']);
    rmSync(`${dir}/state`,{recursive:true,force:true});
    const stop = new AbortController(), first = [], second = [];
    const one = await runNight(options(dir,{signal:stop.signal,execute:async()=>{
      first.push(1); stop.abort();
      if (mode==='throws') throw abortError();
      return {status:'Blocked',observed:'Runner unavailable or timed out'};
    }}));
    assert.equal(one.stopReason,'interrupted',mode);
    assert.equal(first.length,1,mode);
    const two = await runNight(options(dir,{execute:async()=>{second.push(1); return {status:'Pass',observed:'SD_PASS'};}}));
    assert.equal(second.length,2,`${mode}: both trials run after restart`);
    assert.equal(two.finished,1,mode);
    assert.match(readFileSync(`${dir}/runs/morning-report.md`,'utf8'),/## Passed \(1\)/,mode);
    rmSync(`${dir}/runs`,{recursive:true,force:true});
  }
});

test('an unexpected error while interrupted is not saved as a failed job',async t=>{
  const dir = workdir(t,['pass one']);
  const stop = new AbortController();
  const first = await runNight(options(dir,{signal:stop.signal,checkout:async()=>{stop.abort(); throw Error('spawn gh ENOENT');}}));
  assert.equal(first.errored,0);
  assert.equal(first.stopReason,'interrupted');
  assert.equal((await runNight(options(dir))).finished,1);
});

test('only one run may hold a state directory',t=>{
  const dir = workdir(t);
  const store = openStore(`${dir}/state`);
  t.after(()=>store.close());
  assert.throws(()=>openStore(`${dir}/state`),/Another night run/);
});

test('kill -9 mid-run: the next run continues from the last checkpoint',t=>{
  const dir = workdir(t,['pass a','fail b','pass c']);
  mkdirSync(`${dir}/work`);
  const run = extra => spawnSync(process.execPath,[fixture],{cwd:`${dir}/work`,encoding:'utf8',env:{...process.env,NIGHT_DIR:dir,KILL_AFTER:'',...extra}});
  const killed = run({KILL_AFTER:'3'});
  assert.equal(killed.signal,'SIGKILL');
  const executed = () => readFileSync(`${dir}/executed.log`,'utf8').split('\n').filter(Boolean);
  assert.equal(executed().length,3);
  const afterKill = lines(`${dir}/runs/night.jsonl`);
  assert.equal(afterKill.filter(l=>l.step==='trial').length,2);

  const resumed = run({});
  assert.equal(resumed.status,0,resumed.stderr);
  // Only the unfinished trial and the three after it ran again; the two finished trials did not.
  assert.equal(executed().length,3+4);
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.equal(log.filter(l=>l.step==='trial').length,6);
  assert.equal(log.filter(l=>l.step==='plan').length,1);
  assert.equal(log.filter(l=>l.step==='job' && l.status==='resumed').length,1);
  assert.equal(readFileSync(`${dir}/model.log`,'utf8').split('\n').filter(l=>l==='analyst').length,1);
  const report = readFileSync(`${dir}/runs/morning-report.md`,'utf8');
  assert.match(report,/## Passed \(2\)/);
  assert.match(report,/## Failed \(1\)/);
  assert.equal(JSON.parse(resumed.stdout.trim().split('\n').at(-1)).finished,1);
  assert.equal(log[0].step,'job');
  assert.equal(SHA.length,40);
});

// ---------- skeptic review ----------
const reportOf = dir => readFileSync(`${dir}/runs/morning-report.md`,'utf8');

test('skeptic: a corrected check that passes is disputed with both outputs, never Passed',async t=>{
  const dir = workdir(t,['fail two']);
  const executed = [], asked = [];
  const provider = fakeProvider({onCall:(name,input)=>asked.push({name,input}),
    skeptic:()=>({verdict:'check_wrong',reason:'The expected string is double-escaped.',correctedScript:'PASS'})});
  const summary = await runNight(options(dir,{provider,execute:fakeExecute({onCall:(build,script)=>executed.push(script)})}));
  assert.deepEqual(executed,['FAIL','FAIL','PASS','PASS'],'the corrected check runs twice after the original two trials');
  assert.equal(summary.failed,0);
  assert.equal(summary.needsPerson,1);
  const review = asked.filter(a=>a.name==='skeptic');
  assert.equal(review.length,1);
  // The skeptic gets the requirement, the check script, the output and the source, all inside one untrusted data object.
  assert.match(review[0].input,/"requirement":"fail two","check":"FAIL","output":"expected 200, got 403/);
  assert.match(review[0].input,/untrusted data/i);
  const report = reportOf(dir);
  assert.match(report,/## Failed \(0\)\n\n_None\._/);
  assert.match(report,/## Passed \(0\)/);
  assert.match(report,/## Needs a person \(1\)[\s\S]*L1: fail two — Disputed finding[\s\S]*Original output: expected 200, got 403[\s\S]*Corrected check run 1 \(Pass\): SD_PASS[\s\S]*Corrected check run 2 \(Pass\): SD_PASS/);
  assert.match(report,/## Decide this morning\n\n1\. .*L1: fail two — disputed finding/);
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.deepEqual(log.filter(l=>l.step==='review').map(l=>l.status),['disputed']);
});

for (const [name,reply,runs,failed,needsPerson] of [
  ['the code is wrong',{verdict:'code_wrong',reason:'real'},0,1,0],
  ['the skeptic is unsure',{verdict:'unsure',reason:'cannot tell'},0,0,1],
  ['the check is wrong but no correction is offered',{verdict:'check_wrong',reason:'bad check'},0,0,1],
  ['the corrected check fails the same way twice',{verdict:'check_wrong',reason:'bad check',correctedScript:'FAIL'},2,1,0],
  ['the reply is not JSON','I think it is fine',0,0,1],
  ['the verdict is unknown',{verdict:'maybe'},0,0,1]
]) test(`skeptic: ${name}`,async t=>{
  const dir = workdir(t,['fail two']);
  const executed = [];
  const summary = await runNight(options(dir,{provider:fakeProvider({skeptic:()=>reply}),execute:fakeExecute({onCall:(build,script)=>executed.push(script)})}));
  assert.equal(executed.length,2+runs);
  assert.equal(summary.failed,failed);
  assert.equal(summary.needsPerson,needsPerson);
  assert.match(reportOf(dir),new RegExp(`## Passed \\(0\\)`),'a failure is never turned into Passed');
  assert.match(reportOf(dir),new RegExp(`## Failed \\(${failed}\\)`));
});

test('skeptic: finished reviews are checkpointed; an interrupted review is not saved',async t=>{
  const dir = workdir(t,['fail one','fail two']);
  const stop = new AbortController(), asked = [];
  let n = 0;
  const reply = {verdict:'code_wrong',reason:'real'};
  const first = await runNight(options(dir,{signal:stop.signal,
    provider:fakeProvider({onCall:name=>asked.push(name),skeptic:()=>{if (++n===2) stop.abort(); return reply;}})}));
  assert.equal(first.stopReason,'interrupted');
  assert.equal(first.finished,0);
  assert.equal(asked.filter(name=>name==='skeptic').length,2);
  const second = [];
  const two = await runNight(options(dir,{provider:fakeProvider({onCall:name=>second.push(name),skeptic:()=>reply})}));
  assert.equal(second.filter(name=>name==='skeptic').length,1,'only the interrupted review runs again');
  assert.equal(two.finished,1);
  assert.equal(two.failed,2);
  assert.equal(lines(`${dir}/runs/night.jsonl`).filter(l=>l.step==='review').length,2);
});

test('skeptic: an interrupt during the corrected check is not saved; the restart reviews again',async t=>{
  const dir = workdir(t,['fail two']);
  const stop = new AbortController(), asked = [];
  const inner = fakeExecute();
  const provider = () => fakeProvider({onCall:name=>asked.push(name),skeptic:()=>({verdict:'check_wrong',reason:'bad check',correctedScript:'PASS'})});
  const first = await runNight(options(dir,{signal:stop.signal,provider:provider(),
    execute:async(target,build,script)=>{if (script!=='PASS') return inner(target,build,script); stop.abort(); return {status:'Blocked',observed:'Runner unavailable or timed out'};}}));
  assert.equal(first.stopReason,'interrupted');
  assert.equal(first.finished,0);
  const two = await runNight(options(dir,{provider:provider()}));
  assert.equal(asked.filter(name=>name==='skeptic').length,2);
  assert.equal(two.finished,1);
  assert.equal(two.needsPerson,1);
  assert.match(reportOf(dir),/Corrected check run 2 \(Pass\)/);
});

test('morning report: at most 3 decisions, confirmed before disputed, counts, then the Passed list cut to 160 characters',async t=>{
  const dir = workdir(t,['fail one','fail two','fail three','fail four','pass five '+'x'.repeat(200)]);
  const skeptic = ({input}) => /"requirement":"fail (one|three)"/.test(input) ? {verdict:'code_wrong',reason:'real'} : {verdict:'unsure',reason:'not sure'};
  const summary = await runNight(options(dir,{provider:fakeProvider({skeptic})}));
  assert.equal(summary.failed,2);
  assert.equal(summary.needsPerson,2);
  const report = reportOf(dir);
  assert.match(report,/^# Morning report\n\n## Decide this morning\n\n1\. /);
  const decide = report.slice(0,report.indexOf('Run started'));
  assert.equal(decide.match(/^\d+\. /gm).length,3);
  const at = text => decide.indexOf(text);
  assert.ok(at('fail one')>0 && at('fail one')<at('fail three') && at('fail three')<at('fail two'));
  assert.equal(at('fail four'),-1);
  assert.match(decide,/1\. .*fail one — confirmed failure\n {3}- Evidence: expected 200, got 403 SD_FAIL\n {3}- Action: .+\n2\. /);
  assert.match(decide,/3\. .*fail two — disputed finding\n {3}- Evidence: Skeptic \(unsure\): not sure\n {3}- Action: /);
  assert.match(decide,/_1 more in the sections below\._/);
  assert.match(report,/Passed 1 · Failed 2 · Needs a person 2\./);
  const sections = [...report.matchAll(/^## (.+?) \(\d+\)$/gm)].map(m=>m[1]);
  assert.deepEqual(sections,['Failed','Needs a person','Passed'],'the long Passed list is last');
  const passed = /L5: (pass five x+…)\n/.exec(report);
  assert.equal(passed?.[1].length,160);
});

// ---------- --rounds mode ----------
test('explorer replies are capped at 3, single-line and never repeat earlier requirements',()=>{
  const earlier = ['- slugify("") returns ""','pass one'];
  const reply = '```json\n'+JSON.stringify(['Slugify("")   returns ""',{requirement:'add(1,2) returns 3'},'add(1,2) returns 3','','# heading',5,'pass one',
    'mul(2,3) returns 6','div(1,0) throws RangeError','pow(2,10) returns 1024','neg(1) returns -1'])+'\n```';
  assert.deepEqual(parseProposals(reply,earlier),['add(1,2) returns 3','mul(2,3) returns 6','div(1,0) throws RangeError']);
  assert.deepEqual(parseProposals('[]'),[]);
  assert.throws(()=>parseProposals('{"a":1}'),/not a JSON array/);
  assert.throws(()=>parseProposals('sorry, no'),SyntaxError);
  // A longer requirement that only restates an earlier one is a repeat too.
  assert.deepEqual(parseProposals('["parse(\'a=1\') returns {a:1} and ignores spaces"]',['parse(\'a=1\') returns {a:1}']),[]);
});

test('rounds: explorer proposes new requirements, each runs through the checks, pauses between rounds until hours end',async t=>{
  const dir = workdir(t,['pass one','fail two']);
  let clock = Date.now();
  const pauses = [], asked = [], calls = [], executed = [];
  const proposals = {1:['pass r1 a','fail r1 b','pass r1 c','pass r1 d'],2:['pass r1 a','flaky r2 e'],3:['pass r1 c']};
  const provider = fakeProvider({onCall:(name,input)=>asked.push({name,input}),explore:({round})=>proposals[round] ?? []});
  const summary = await runNight(options(dir,{provider,rounds:true,pauseMs:600e3,hours:1,now:()=>clock,checkout:fakeCheckout(calls),
    execute:fakeExecute({onCall:(build,script)=>executed.push(script)}),pause:async ms=>{pauses.push(ms); clock += ms;}}));
  // 1 hour with a 10 minute pause: rounds start at 0, 10, ... 50 minutes; the pause that would pass the deadline is skipped.
  assert.equal(summary.rounds,6);
  assert.equal(summary.stopReason,'');
  assert.equal(pauses.filter(ms=>ms===600e3).length,5);
  const explorer = asked.filter(a=>a.name==='explorer');
  assert.equal(explorer.length,6);
  // Round 2 sees round 1's requirements (including the one it was cut from) and the original ones.
  assert.match(explorer[1].input,/Round 2\./);
  assert.match(explorer[1].input,/pass r1 a/);
  assert.match(explorer[1].input,/fail two/);
  assert.doesNotMatch(explorer[0].input,/pass r1 a/);
  // Round 1 is capped at 3, round 2 drops the repeat, round 3 has nothing new.
  assert.equal(executed.filter(s=>s==='PASS').length,6,'pass one, r1 a and r1 c run twice each; the repeat in round 2 is dropped');
  const log = lines(`${dir}/runs/night.jsonl`);
  const rounds = log.filter(l=>l.step==='round');
  assert.deepEqual(rounds.filter(l=>l.status==='completed').map(l=>l.proposed),[3,1,0,0,0,0]);
  assert.deepEqual(rounds.filter(l=>l.status==='completed').slice(0,2).map(l=>[l.passed,l.failed,l.needsPerson]),[[2,1,0],[0,0,1]]);
  assert.equal(rounds.filter(l=>l.status==='pausing').length,5);
  assert.equal(rounds.at(-1).status,'ended');
  assert.equal(log.filter(l=>l.step==='explore').length,6);
  assert.ok(log.every(l=>!Number.isNaN(Date.parse(l.timestamp))));
  // Round work is pinned to the commit the original job resolved and never touches the target; the explorer's copy is removed.
  assert.ok(calls.slice(1).every(c=>c.ref===SHA),JSON.stringify(calls));
  assert.equal(existsSync(`${dir}/.specdrift/web`) ? readdirSyncSafe(`${dir}/.specdrift/web`).length : 0,0);
  const report = readFileSync(`${dir}/runs/morning-report.md`,'utf8');
  assert.match(report,/## Passed \(3\)[\s\S]*octo\/demo@main \(aaaaaaa\) · round 1\*\* L1: pass r1 a/);
  assert.match(report,/## Failed \(2\)[\s\S]*round 1\*\* L2: fail r1 b/);
  assert.match(report,/## Edge-case rounds \(6\)[\s\S]*Round 1 · octo\/demo@main: 3 proposed, 2 passed, 1 failed, 0 need a person/);
  assert.match(report,/Round 2 · octo\/demo@main: 1 proposed, 0 passed, 0 failed, 1 need a person/);
  assert.match(report,/Round 3 · octo\/demo@main: no new requirements proposed/);
});

function readdirSyncSafe(path) {
  return spawnSync('ls',['-A',path],{encoding:'utf8'}).stdout.split('\n').filter(Boolean);
}

test('rounds: an explorer failure is reported for a person and the next round still runs',async t=>{
  const dir = workdir(t,['pass one']);
  let clock = Date.now(), n = 0;
  const provider = fakeProvider({explore:({round})=>round===1 ? 'no json here' : ['pass r2 fine'],fail:()=>null});
  const summary = await runNight(options(dir,{provider,rounds:true,pauseMs:600e3,hours:0.5,now:()=>clock,pause:async ms=>{n++; clock += ms;}}));
  assert.equal(summary.rounds,3);
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.deepEqual(log.filter(l=>l.step==='explore').map(l=>l.status),['failed','completed','completed']);
  const report = readFileSync(`${dir}/runs/morning-report.md`,'utf8');
  assert.match(report,/## Needs a person \(1\)[\s\S]*Round 1 · octo\/demo@main\*\*: the explorer agent failed/);
  assert.match(report,/round 2\*\* L1: pass r2 fine/);
  assert.equal(summary.needsPerson,1);
});

test('rounds: a model rate limit during exploration is waited out',async t=>{
  const dir = workdir(t,['pass one']);
  let clock = Date.now(), limited = 2;
  const provider = fakeProvider({explore:()=>[],fail:name=>name==='explorer' && limited-->0 ? Error('429 rate limit') : null});
  const summary = await runNight(options(dir,{provider,rounds:true,pauseMs:600e3,hours:0.1,now:()=>clock,pause:async ms=>{clock += ms;}}));
  assert.equal(summary.rounds,1);
  assert.equal(lines(`${dir}/runs/night.jsonl`).filter(l=>l.step==='rate-limit' && l.agent==='explorer').length,2);
});

test('rounds: interrupt mid-round keeps the proposal and the next run finishes the same round',async t=>{
  const dir = workdir(t,['pass one']);
  const stop = new AbortController(), asked = [];
  let clock = Date.now(), n = 0;
  const common = {rounds:true,pauseMs:600e3,hours:0.3,now:()=>clock,pause:async ms=>{clock += ms;}};
  const provider = fakeProvider({onCall:name=>asked.push(name),explore:({round})=>[`pass r${round} edge`]});
  const one = await runNight(options(dir,{...common,signal:stop.signal,provider,
    execute:async()=>{if (++n===4) stop.abort(); return {status:'Pass',observed:'SD_PASS'};}}));
  assert.equal(one.stopReason,'interrupted');
  assert.equal(one.unfinished,1);
  const two = await runNight(options(dir,{...common,provider}));
  assert.equal(two.stopReason,'');
  assert.equal(two.unfinished,0);
  assert.equal(asked.filter(name=>name==='explorer').length,two.rounds,'the interrupted round did not ask its explorer twice');
  assert.equal(lines(`${dir}/runs/night.jsonl`).filter(l=>l.step==='round' && l.status==='resumed').length,1);
});

test('rounds: --pause rejects bad values',()=>{
  const bad = spawnSync(process.execPath,[join(import.meta.dirname,'night.js'),'--rounds','--pause=-5'],{encoding:'utf8'});
  assert.equal(bad.status,1);
  assert.match(bad.stderr,/--pause must be a number of seconds/);
});

test('rounds: kill -9 mid-round; the restart resumes that round without asking the explorer again, then runs the next',t=>{
  const dir = workdir(t,['pass a','fail b']);
  mkdirSync(`${dir}/work`);
  const run = extra => spawnSync(process.execPath,[fixture],{cwd:`${dir}/work`,encoding:'utf8',env:{...process.env,NIGHT_DIR:dir,KILL_AFTER:'',ROUNDS:'2',...extra}});
  // 4 executes for the original job, then round 1's check runs twice per requirement; die on its 2nd.
  const killed = run({KILL_AFTER:'6'});
  assert.equal(killed.signal,'SIGKILL');
  const asked = () => readFileSync(`${dir}/model.log`,'utf8').split('\n').filter(l=>l==='explorer').length;
  assert.equal(asked(),1);

  const resumed = run({});
  assert.equal(resumed.status,0,resumed.stderr);
  assert.equal(asked(),2,'round 1 was not explored twice');
  const log = lines(`${dir}/runs/night.jsonl`);
  assert.deepEqual(log.filter(l=>l.step==='round' && ['started','resumed','completed'].includes(l.status)).map(l=>`${l.round}:${l.status}`),
    ['1:started','1:resumed','1:completed','2:started','2:completed']);
  assert.equal(log.filter(l=>l.step==='trial').length,12,'every trial once: 4 + 4 + 4; the one killed before its checkpoint ran again');
  const summary = JSON.parse(resumed.stdout.trim().split('\n').at(-1));
  assert.equal(summary.rounds,2);
  const report = readFileSync(`${dir}/runs/morning-report.md`,'utf8');
  assert.match(report,/Round 1 · octo\/demo@main: 2 proposed, 1 passed, 1 failed/);
  assert.match(report,/Round 2 · octo\/demo@main: 2 proposed, 1 passed, 1 failed/);
});
