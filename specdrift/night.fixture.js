// Synthetic stand-ins for the model, GitHub and Docker so night.js tests run offline.
// Run as a script, this is the child process the kill-and-resume test terminates.
import {appendFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {runNight} from './night.js';

export const SHA = 'a'.repeat(40);
/** Requirement lines starting with pass, fail or flaky get a check; anything else gets none. */
export function fakeProvider({onCall=()=>{},fail=()=>null}={}) {
  return {id:'fake',supports:['text'],async generate(request) {
    const input = request.messages.filter(m=>m.role==='user').at(-1).content;
    const prd = /PRD: (\[.*\])\n/.exec(input);
    onCall(prd ? 'analyst' : 'triage');
    const error = fail(prd ? 'analyst' : 'triage');
    if (error) throw error;
    if (!prd) return {content:'Start with the failing check.'};
    const rows = JSON.parse(prd[1]).filter(([,quote])=>/^(?:pass|fail|flaky)/.test(quote));
    return {content:JSON.stringify(rows.map(([id,quote])=>({id,name:`check ${id}`,script:quote.split(' ')[0].toUpperCase()})))};
  }};
}
export function fakeCheckout(calls=[]) {
  return async (repo,ref,dir) => {
    calls.push({repo,ref});
    mkdirSync(dir,{mode:0o700});
    return {repo,sha:SHA};
  };
}
export function fakeExecute({onCall=()=>{}}={}) {
  let flaky = 0;
  return async (target,build,script) => {
    onCall(build,script);
    if (script==='PASS') return {status:'Pass',observed:'SD_PASS'};
    if (script==='FLAKY') return flaky++%2 ? {status:'Fail',observed:'late'} : {status:'Pass',observed:'SD_PASS'};
    return {status:'Fail',observed:'expected 200, got 403\nSD_FAIL'};
  };
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const dir = process.env.NIGHT_DIR, killAfter = Number(process.env.KILL_AFTER ?? 0);
  let count = 0;
  const run = fakeExecute({onCall:(build,script)=>{
    appendFileSync(`${dir}/executed.log`,`${build} ${script}\n`);
    if (killAfter && ++count===killAfter) process.kill(process.pid,'SIGKILL');
  }});
  const summary = await runNight({queue:`${dir}/queue.jsonl`,state:`${dir}/state`,out:`${dir}/runs`,quiet:true,retryDelays:[0],
    provider:fakeProvider({onCall:name=>appendFileSync(`${dir}/model.log`,name+'\n')}),
    checkout:fakeCheckout(),execute:run,imageDigest:async()=>'sha256:test'});
  console.log(JSON.stringify(summary));
}
