// Stand-ins so the team tests run offline: a local shell sandbox instead of Docker, and the scripted model.
// Run as a script, this is the child process the kill-and-resume test terminates.
import {appendFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {root} from '../project.js';
import {runTeam} from './team.js';
import {scriptedModel} from './fake-model.js';

export const SHOP = resolve(import.meta.dirname,'../../examples/shop');
export const EVENTS = resolve(import.meta.dirname,'../../examples/shop-events.mock.jsonl');
const run = promisify(execFile);

/** Same contract as project.execute (Pass, Fail or Blocked from the last line and exit code) but runs the script locally in the copy. */
export function localExecute({onCall=()=>{}}={}) {
  return async (target,build,script) => {
    onCall(build,script);
    const cwd = `${root(target.token)}/${build}`;
    let code = 0, output = '';
    try {output = (await run('/bin/sh',['-ec',script],{cwd,timeout:60000,maxBuffer:65536,env:{PATH:process.env.PATH,HOME:cwd}})).stdout;}
    catch (error) {code = typeof error.code==='number' ? error.code : -1; output = (error.stdout||'')+'\n'+(error.stderr||'');}
    const marker = output.trim().split(/\r?\n/).at(-1);
    return {status:code===0&&marker==='SD_PASS'?'Pass':code===42&&marker==='SD_FAIL'?'Fail':'Blocked',observed:output.trim().slice(-1500)};
  };
}
export const baseOptions = (dir,extra={}) => ({events:EVENTS,target:SHOP,state:`${dir}/state`,out:`${dir}/runs`,quiet:true,retryDelays:[0],
  provider:scriptedModel(),execute:localExecute(),imageDigest:async()=>'sha256:test',...extra});

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const dir = process.env.TEAM_DIR, killAfter = Number(process.env.KILL_AFTER ?? 0);
  let count = 0;
  const execute = localExecute({onCall:(build,script)=>{
    appendFileSync(`${dir}/executed.log`,`${build} ${script.length}\n`);
    if (killAfter && ++count===killAfter) process.kill(process.pid,'SIGKILL');
  }});
  const summary = await runTeam(baseOptions(dir,{events:process.env.EVENTS_FILE ?? EVENTS,execute,
    provider:scriptedModel({onCall:agent=>appendFileSync(`${dir}/model.log`,agent+'\n')})}));
  console.log(JSON.stringify(summary));
}
