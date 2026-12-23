// Incident-handling agent team built on the night loop's pieces (checkpoint store, log, rate-limit retries, Docker sandbox).
//   events (JSON lines) -> plain-code priority -> orchestrator agent -> testing agent -> UI/SDE/SE specialist
//   -> plain-code comparator in the Docker sandbox -> decision cards in runs/morning-dashboard.html
// Read-only toward the target: patches are applied only to throw-away copies, and nothing is ever pushed or deployed.
import {appendFileSync,existsSync,mkdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {parseArgs,promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {dirname,relative,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {EchoModelProvider} from '@future-agi/omega-core';
import {Stopped,openStore,sleep,tirionProvider} from '../night.js';
import {context} from '../github.js';
import {execute,root} from '../project.js';
import {digest,scrub} from '../contract.js';
import {docker} from '../safe.js';
import {DOMAINS,EFFORTS,INSTRUCTIONS,dataLine,parseCheck,parseLabel,parsePatchReply,teamCaller} from './agents.js';
import {compareResults,existingChecks,settle} from './compare.js';
import {renderDashboard} from './dashboard.js';
import {readEvents} from './events.js';
import {PatchError,SCHEMA,applyPatchTo,copyTree,pathsIn,protectedDigest,treeDigest} from './patch.js';
import {rank} from './priority.js';
import {scriptedModel} from './fake-model.js';

const exec = promisify(execFile);
const TRIALS = [1,2];
const SPECIALISTS = ['ui','sde','se'];
const clip = (text,n=300) => scrub(String(text ?? '')).slice(-n);
const shq = text => /^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replace(/'/g,`'\\''`)}'`;
const posix = path => path.split(sep).join('/');

async function imageDigest(image) {
  try {return (await exec(docker,['image','inspect',image,'--format','{{.Id}}'],{timeout:10000})).stdout.trim();}
  catch {throw Error(`Docker or local image unavailable: ${image}`);}
}
function atomic(path,text) {
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const tmp = `${path}.${randomUUID()}`;
  writeFileSync(tmp,text,{mode:0o600,flush:true});
  renameSync(tmp,path);
}
/** What a model or the dashboard may see of an event. */
const publicEvent = ev => ({id:ev.id,type:ev.type,mock:ev.mock,time:ev.time,severity:ev.severity,affectedUsers:ev.affectedUsers,category:ev.category,source:ev.source,text:ev.text,files:ev.files,priority:ev.priority});
const modelEvent = ev => {const {priority,mock,...rest} = publicEvent(ev); return rest;};

async function withRetries(c,fn) {
  for (let n=0;;n++) {
    try {return await fn();}
    catch (error) {
      if (error instanceof Stopped || c.aborted() || n>=c.delays.length) throw error;
      await c.pause(c.delays[n],c.signal);
      if (c.aborted()) throw new Stopped('aborted');
    }
  }
}

/** Runs one event to a decision. Every step is checkpointed; a rerun continues at the first unfinished step. */
async function runEvent(c,ev) {
  const base = `team:${ev.id}:${ev.sig}`, k = name => `${base}:${name}`, token = `team-${ev.sig}`;
  const existing = c.store.get(k('decision'));
  if (existing) return existing;
  const dirOf = build => `${root(token)}/${build}`;
  const target = {token};
  c.log({event:ev.id,step:'event',status:c.store.get(k('prepare')) ? 'resumed' : 'started',rank:ev.priority.rank});

  const stage = async (name,fn,note=()=>({})) => {
    const have = c.store.get(k(name));
    if (have) return have;
    const value = await fn();
    // A step that ran into an interrupt is not a result: leave it unsaved so a restart reruns it.
    if (c.aborted()) throw new Stopped('interrupted during '+name);
    c.store.save(k(name),value);
    c.log({event:ev.id,step:name,status:value?.error?'failed':'completed',...note(value)});
    return value;
  };
  const ensureCurrent = () => {if (!existsSync(dirOf('current'))) copyTree(c.target,dirOf('current')); return dirOf('current');};
  const settled = (build,id) => settle(TRIALS.map(n=>c.store.get(k(`trial:${build}:${id}:${n}`))));
  /** Runs a check twice in the sandbox; each finished trial is checkpointed before the next starts. */
  const trials = async (build,id,script,digestOf) => {
    for (const n of TRIALS) {
      const name = k(`trial:${build}:${id}:${n}`);
      if (c.store.get(name)) continue;
      if (c.stopped()) throw new Stopped('interrupted');
      let result;
      try {result = await c.execute({token,digest:digestOf},build,script);}
      catch (error) {result = {status:'Blocked',observed:clip(error.message)};}
      // Ctrl+C kills the container too; a Blocked result then is an artifact of the interrupt, not a trial outcome.
      if (c.aborted() && result.status==='Blocked') throw new Stopped('interrupted during trial');
      c.store.save(name,{status:result.status,observed:clip(result.observed,1500)});
      c.log({event:ev.id,step:'trial',build,check:id,trial:n,status:result.status});
    }
    return settled(build,id);
  };
  const finish = (status,reason,extra={}) => {
    const decision = {id:ev.id,status,reason,event:publicEvent(ev),...extra};
    c.store.save(k('decision'),decision);
    c.log({event:ev.id,step:'decision',status,reason:reason || undefined,bot:extra.label?.label});
    rmSync(root(token),{recursive:true,force:true});
    return decision;
  };

  const prep = await stage('prepare',async()=>{
    const imageId = await withRetries(c,()=>c.imageDigest(c.image));
    copyTree(c.target,dirOf('current'));
    return {digest:imageId,protectedHash:protectedDigest(dirOf('current'))};
  });
  ensureCurrent();

  // 1. Orchestrator: label and difficulty. The model's answer is checked by plain code; doubt goes to a person.
  const label = await stage('orchestrate',async()=>{
    let result;
    try {result = parseLabel(await c.ask('orchestrator',INSTRUCTIONS.orchestrator,`Task: label this event.\n${dataLine({event:modelEvent(ev)})}`,{meta:{event:ev.id}}));}
    catch (error) {
      if (error instanceof Stopped) throw error;
      result = {label:'unsure',difficulty:'unknown',reason:`The orchestrator failed: ${clip(error.message,150)}`};
    }
    const schemaFiles = ev.files.filter(f=>SCHEMA.test(f));
    if (schemaFiles.length && result.label!=='database') result = {label:'database',difficulty:result.difficulty,forced:true,reason:`The push changes a database or schema file (${schemaFiles.join(', ')}), so it is a database change whatever the model said.`};
    return result;
  },v=>({label:v.label,difficulty:v.difficulty}));
  if (!SPECIALISTS.includes(label.label)) {
    return finish('needs_person',label.label==='database' ? `Database or schema changes always need a person. ${label.reason}` : `The orchestrator was unsure, so a person decides. ${label.reason}`,{label});
  }

  // 2. Testing agent: a check that fails on the current code.
  const check = await stage('test',async()=>{
    try {
      const reply = await c.ask('tester',INSTRUCTIONS.tester,`Task: write one failing check.\n${dataLine({event:modelEvent(ev),label:label.label,image:c.image})}\nSource:\n${c.context(ensureCurrent())}`,{meta:{event:ev.id}});
      return parseCheck(reply);
    } catch (error) {
      if (error instanceof Stopped) throw error;
      return {error:clip(error.message,200)};
    }
  },v=>({check:v.name}));
  if (check.error) return finish('needs_person',`The testing agent could not write a check: ${check.error}`,{label});
  const newVerdict = await trials('current','new',check.script,prep.digest);
  const newTrial = c.store.get(k('trial:current:new:1'));
  const shown = {name:check.name,script:check.script,observed:newTrial?.observed ?? ''};
  if (newVerdict!=='Fail') {
    return finish('needs_person',newVerdict==='Pass' ? 'No check fails on the current code, so there is nothing to verify a fix against.' : `The new check was ${newVerdict.toLowerCase()} on the current code instead of failing cleanly.`,
      {label,check:shown,current:{new:newVerdict}});
  }
  const suite = existingChecks(ensureCurrent());
  for (const item of suite) await trials('current',item.id,item.script,prep.digest);
  const current = {new:'Fail',...Object.fromEntries(suite.map(item=>[item.id,settled('current',item.id)]))};

  // 3. Specialist, then comparator. First attempt medium effort, one retry at high effort, then a person.
  const attempts = [];
  let winner = null, last = null;
  for (const [i,effort] of EFFORTS.entries()) {
    const n = i+1, name = `attempt:${n}`;
    let result = c.store.get(k(name));
    if (!result) {
      result = await attempt(n,effort);
      if (c.aborted()) throw new Stopped('interrupted during attempt');
      c.store.save(k(name),result);
      c.log({event:ev.id,step:'attempt',attempt:n,effort,status:result.status,reason:result.reason || undefined});
    }
    attempts.push({n,effort,status:result.status,reason:result.reason,summary:result.summary,files:result.files});
    last = result;
    if (result.status==='verified') {winner = result; break;}
    if (result.kind==='schema') break;
  }

  async function attempt(n,effort) {
    const entry = {n,effort,status:'rejected',reason:'',kind:'',summary:'',files:[],patch:'',comparison:null};
    let proposal = c.store.get(k(`proposal:${n}`));
    if (!proposal) {
      const earlier = attempts.map(a=>({attempt:a.n,effort:a.effort,outcome:a.status,reason:a.reason}));
      try {
        const reply = await c.ask(label.label,INSTRUCTIONS.specialist(DOMAINS[label.label]),
          `Task: propose a patch. Attempt ${n}.\n${dataLine({event:modelEvent(ev),label:label.label,difficulty:label.difficulty,check:shown,earlierAttempts:earlier})}\nSource:\n${c.context(ensureCurrent())}`,{effort,meta:{event:ev.id}});
        proposal = parsePatchReply(reply);
      } catch (error) {
        if (error instanceof Stopped) throw error;
        proposal = {error:`The specialist gave no usable patch: ${clip(error.message,200)}`};
      }
      if (c.aborted()) throw new Stopped('interrupted during specialist');
      // The proposal is saved before it is tried, so a restart tests the same patch instead of asking the model again.
      c.store.save(k(`proposal:${n}`),proposal);
      c.log({event:ev.id,step:'proposal',attempt:n,effort,status:proposal.error?'failed':'completed'});
    }
    if (proposal.error) return {...entry,reason:proposal.error};
    Object.assign(entry,{summary:proposal.summary});
    const build = `patched-${n}`, dir = dirOf(build);
    copyTree(ensureCurrent(),dir);
    let applied;
    try {
      applied = applyPatchTo(dir,proposal.patch);
      if (protectedDigest(dir)!==prep.protectedHash) throw new PatchError('protected','The patch changed checks or tests');
    } catch (error) {
      if (!(error instanceof PatchError)) throw error;
      return {...entry,reason:error.message,kind:error.kind,files:pathsIn(proposal.patch),patch:error.kind==='invalid' ? '' : String(proposal.patch).slice(0,8000)};
    }
    Object.assign(entry,{files:applied.files,patch:applied.patch});
    const verdicts = {new:await trials(build,'new',check.script,prep.digest)};
    for (const item of suite) verdicts[item.id] = await trials(build,item.id,item.script,prep.digest);
    const comparison = compareResults({target:'new',current,patched:verdicts});
    return {...entry,status:comparison.verified?'verified':'not_verified',reason:comparison.reasons.join(' '),comparison};
  }

  const common = {label,check:shown,current,attempts};
  if (winner) {
    const patchFile = `${c.out}/team/patches/${ev.id}.patch`;
    atomic(patchFile,winner.patch);
    return finish('verified','',{...common,comparison:winner.comparison,patch:winner.patch,
      patchFile:posix(relative(process.cwd(),resolve(patchFile))),
      command:`git apply --directory=${shq(posix(relative(process.cwd(),c.target)) || '.')} ${shq(posix(relative(process.cwd(),resolve(patchFile))))}`});
  }
  const why = last?.kind==='schema' ? `${last.reason}. Database or schema changes always need a person.`
    : `The specialist's attempts (${EFFORTS.join(', then ')} effort) did not produce a verified patch. Last result: ${last?.reason || 'no reason recorded'}`;
  return finish('needs_person',why,{...common,comparison:last?.comparison ?? null,patch:last?.patch ?? ''});
}

/**
 * Runs every event in priority order. Options: events, target, state, out, image, provider, signal, retryDelays, quiet, modelName.
 * Injectable for tests: execute, imageDigest, pause, now. Returns {events,verified,needsPerson,errors,rejected,stopReason,dashboard}.
 */
export async function runTeam(options={}) {
  const o = {events:'examples/shop-events.mock.jsonl',target:'examples/shop',state:'.specdrift/team',out:'runs',image:'node:24-alpine',retryDelays:[60e3,300e3],
    execute,imageDigest,pause:sleep,now:Date.now,modelName:'',...options};
  const signal = o.signal, started = o.now(), target = resolve(o.target);
  if (!existsSync(target)) throw Error(`Target folder not found: ${o.target}`);
  mkdirSync(o.out,{recursive:true,mode:0o700});
  const logPath = `${o.out}/night.jsonl`, dashboardPath = `${o.out}/morning-dashboard.html`;
  const store = openStore(o.state);
  const log = entry => {
    appendFileSync(logPath,JSON.stringify({timestamp:new Date(o.now()).toISOString(),team:'incident',...entry})+'\n',{mode:0o600});
    if (!o.quiet) console.log(entry.event??'team',entry.step,entry.status??'');
  };
  const provider = o.provider ?? new EchoModelProvider();
  const c = {store,log,target,out:o.out,image:o.image,execute:o.execute,imageDigest:o.imageDigest,context,pause:o.pause,signal,delays:o.retryDelays,
    aborted:()=>Boolean(signal?.aborted),stopped:()=>Boolean(signal?.aborted),
    ask:teamCaller({provider,pause:o.pause,signal,delays:o.retryDelays,onWait:wait=>log({event:wait.event,step:'rate-limit',status:'waiting',agent:wait.agent,attempt:wait.attempt,waitMs:wait.waitMs})})};
  let stopReason = '', decisions = [], rejected = [];
  const errors = new Map();
  const write = ranked => {
    decisions = ranked.map(ev=>store.get(`team:${ev.id}:${ev.sig}:decision`) ?? (errors.has(ev.id) ? {id:ev.id,status:'error',reason:errors.get(ev.id),event:publicEvent(ev)} : {id:ev.id,status:'pending',reason:'',event:publicEvent(ev)}));
    atomic(dashboardPath,renderDashboard({decisions,rejected,meta:{model:o.modelName || provider.id,image:o.image,log:logPath,started:new Date(started).toISOString(),updated:new Date(o.now()).toISOString(),stopReason}}));
  };
  let ranked = [];
  try {
    const read = readEvents(o.events);
    rejected = read.rejected;
    const sourceHash = treeDigest(target);
    ranked = rank(read.events).map(ev=>({...ev,sig:digest([modelEvent(ev),ev.mock,sourceHash,o.image]).slice(0,12)}));
    for (const item of rejected) if (!store.get(`team:rejected:${item.id}`)) {store.save(`team:rejected:${item.id}`,item); log({step:'events',status:'rejected',line:item.line,error:item.error});}
    log({step:'run',status:'started',events:ranked.length,order:ranked.map(ev=>ev.id)});
    write(ranked);
    for (const ev of ranked) {
      if (c.stopped()) {stopReason = 'interrupted'; break;}
      try {await runEvent(c,ev);}
      catch (error) {
        if (error instanceof Stopped || c.aborted()) {stopReason = 'interrupted'; break;}
        // A broken event must not take the night down. It is shown for a person and rerun next time (nothing is checkpointed for it).
        errors.set(ev.id,clip(error.message,300));
        log({event:ev.id,step:'event',status:'failed',error:clip(error.message,300)});
      }
      write(ranked);
    }
  } finally {
    try {write(ranked); log({step:'run',status:stopReason ? 'stopped' : 'finished',reason:stopReason || undefined});} finally {store.close();}
  }
  const count = status => decisions.filter(d=>d.status===status).length;
  return {events:ranked.length,verified:count('verified'),needsPerson:count('needs_person'),errors:count('error'),pending:count('pending'),rejected:rejected.length,stopReason,dashboard:dashboardPath};
}

async function main() {
  const {values:v} = parseArgs({options:{events:{type:'string'},target:{type:'string'},state:{type:'string'},out:{type:'string'},image:{type:'string'},model:{type:'string'}}});
  const model = v.model ?? process.env.TEAM_MODEL ?? 'demo';
  if (!['demo','tirion','echo'].includes(model)) throw Error('--model must be demo, tirion or echo');
  const abort = new AbortController();
  for (const name of ['SIGINT','SIGTERM']) process.on(name,()=>abort.abort());
  const provider = model==='tirion' ? tirionProvider({signal:abort.signal}) : model==='echo' ? new EchoModelProvider() : scriptedModel();
  const summary = await runTeam({signal:abort.signal,provider,modelName:model==='demo' ? 'scripted demo model (no real model was called)' : model,
    ...Object.fromEntries(['events','target','state','out','image'].filter(k=>v[k]).map(k=>[k,v[k]]))});
  console.log(JSON.stringify(summary));
  if (summary.stopReason==='interrupted') process.exitCode = 130;
  else if (summary.errors) process.exitCode = 2;
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error=>{console.error(error.message); process.exitCode = 1;});
}
