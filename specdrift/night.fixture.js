// Synthetic stand-ins for the model, GitHub and Docker so night.js tests run offline.
// Run as a script, this is the child process the kill-and-resume test terminates.
import {appendFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {runNight} from './night.js';

export const SHA = 'a'.repeat(40);
/** Requirement lines starting with pass, fail or flaky get a check; anything else gets none. */
// The skeptic reviews a Failed check; `skeptic({input})` returns the reply object (default: the code is wrong).
export function fakeProvider({onCall=()=>{},fail=()=>null,explore=()=>[],skeptic=()=>({verdict:'code_wrong',reason:'The output shows a real mismatch.'})}={}) {
  return {id:'fake',supports:['text'],async generate(request) {
    const input = request.messages.filter(m=>m.role==='user').at(-1).content;
    const prd = /PRD: (\[.*\])\n/.exec(input);
    // The explorer proposes edge-case requirements; `explore({round,input})` returns the array it replies with.
    const round = /^Explorer task\. Round (\d+)\./.exec(input);
    const review = input.startsWith('Skeptic review.');
    const agent = round ? 'explorer' : review ? 'skeptic' : prd ? 'analyst' : 'triage';
    onCall(agent,input);
    const error = fail(agent);
    if (error) throw error;
    if (round) {
      const reply = explore({round:Number(round[1]),input});
      return {content:typeof reply==='string' ? reply : JSON.stringify(reply)};
    }
    if (review) {
      const reply = skeptic({input});
      return {content:typeof reply==='string' ? reply : JSON.stringify(reply)};
    }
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
  // ROUNDS=n runs rounds mode and stops after the n-th pause between rounds (the pause is faked, never slept).
  const rounds = Number(process.env.ROUNDS ?? 0), stop = new AbortController();
  let pauses = 0;
  const summary = await runNight({queue:`${dir}/queue.jsonl`,state:`${dir}/state`,out:`${dir}/runs`,quiet:true,retryDelays:[0],
    provider:fakeProvider({onCall:name=>appendFileSync(`${dir}/model.log`,name+'\n'),
      explore:({round})=>[`pass r${round} alpha edge`,`fail r${round} beta edge`]}),
    checkout:fakeCheckout(),execute:run,imageDigest:async()=>'sha256:test',
    ...(rounds>0 ? {rounds:true,pauseMs:7000,signal:stop.signal,pause:async ms=>{if (ms===7000 && ++pauses>=rounds) stop.abort();}} : {})});
  console.log(JSON.stringify(summary));
}
