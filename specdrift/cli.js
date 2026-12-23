import {appendFileSync,existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {parseArgs} from 'node:util';
import {randomUUID} from 'node:crypto';
import {approve,digest,markdown,read,snapshot,workflow,checks} from './contract.js';
import {hash,bundle,container,trial} from './runner.js';
import {propose} from './repair.js';
import {build as buildViewer} from '../scripts/viewer.mjs';
import {report} from './report.js';
import {docker,inside} from './safe.js';

const [command,...args] = process.argv.slice(2);
const {values:opt} = parseArgs({args,options:Object.fromEntries(['spec','plan','run','scenario','base','head','profile','build'].map(k=>[k,{type:'string'}]))});
const planPath = inside(opt.plan ?? 'approved.md');
const mkdir = path => mkdirSync(path,{recursive:true,mode:0o700});
function atomic(path,value) {
  const tmp = `${path}.${randomUUID()}`;
  writeFileSync(tmp, JSON.stringify(value,null,2)+'\n',{mode:0o600,flush:true});
  renameSync(tmp,path);
}
function image(name) {
  try {return execFileSync(docker,['image','inspect',name,'--format','{{.Id}}'],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim();}
  catch {throw Error(`Docker or local image unavailable: ${name}`);}
}
async function main() {
  if (opt.profile && !['workspace','workspace.json'].includes(opt.profile)) throw Error('Only the built-in workspace profile is supported');
  if (command==='plan') {
    return workflow({analyst:()=>snapshot(inside(opt.spec??'specdrift/product.md')),planner:pin=>{
      writeFileSync(planPath,markdown(pin),{flag:'wx',mode:0o600});
      console.log(`Review ${planPath}, mark approvals [x], then npm run specdrift -- start --plan ${planPath}`);
    }});
  }
  if (!['start','resume','report','replay'].includes(command)) throw Error('Use plan [--spec file --plan approved.md], start [--plan approved.md], resume|report|replay --run ID [--scenario R-07-existing-member]');
  const start = command==='start';
  const id = start ? randomUUID() : opt.run;
  if (!id || !/^[a-f0-9-]{36}$/.test(id)) throw Error('Expected --run UUID');
  const root = `.specdrift/${id}`, out = `runs/${id}`, store = `${root}/state.sqlite`;
  let pin;
  if (start) {
    pin = approve(read(planPath));
    const builds = {baseline:hash(pin.server+pin.baseline),current:hash(pin.server+pin.current)};
    if ((opt.base && !['baseline',builds.baseline].includes(opt.base)) || (opt.head && !['current',builds.current].includes(opt.head))) throw Error('Build digest mismatch');
    pin = {...pin,contract:digest(pin),builds,image:image('node:24-alpine')};
    mkdir(`${root}/artifacts`); mkdir(out);
  } else if (!existsSync(store)) throw Error('Run not found');
  // An OS-backed SQLite writer lock releases on crash; checkpoint commits use a separate DB.
  const lease = new DatabaseSync(`${root}/lease.sqlite`);
  lease.exec('BEGIN EXCLUSIVE');
  const db = new DatabaseSync(store);
  db.exec('CREATE TABLE IF NOT EXISTS checkpoints (key TEXT PRIMARY KEY,value TEXT NOT NULL)');
  const get = key => JSON.parse(db.prepare('SELECT value FROM checkpoints WHERE key=?').get(key)?.value??'null');
  const save = (key,value) => db.prepare('INSERT OR REPLACE INTO checkpoints VALUES (?,?)').run(key,JSON.stringify(value));
  if (start) save('approved',pin); else pin=get('approved');
  const since = Date.now();
  function log(stage,status,extra={}) {
    const event = {timestamp:new Date().toISOString(),runId:id,stage,status,elapsedMs:Date.now()-since,...extra};
    appendFileSync(`${out}/events.jsonl`,JSON.stringify(event)+'\n',{mode:0o600});
    console.log(stage,status,extra.trialId??'');
  }
  function stale() {
    try {const now=snapshot(pin.spec); return now.revision!==pin.revision || now.engine!==pin.engine || now.server!==pin.server || now.current!==pin.current || now.baseline!==pin.baseline;}
    catch {return true;}
  }
  function publish() {
    const doc = report(id,pin,key=>{
      const entry = get(key);
      for (const result of Object.values(entry?.results??{})) {
        if (!result.screenshot) continue;
        try {
          if (hash(readFileSync(result.screenshot))===result.sha256) continue;
        } catch { /* Missing evidence cannot support a verdict. */ }
        result.status='Blocked'; result.observed='Missing or altered screenshot';
      }
      return entry;
    },stale());
    atomic(`${out}/report.json`,doc);
    buildViewer(out);
    return doc;
  }
  const scope = pin.rows.filter(r=>checks[r.id] && !r.question && !pin.excluded[r.id]);
  async function runTrial(row,build,n,replay=false) {
    const key = `${row.id}-${build}-${n}`;
    const policy = build==='candidate'?get('repair')?.policy:pin[build];
    if (!policy) throw Error('Build unavailable');
    const source = bundle(pin.server,policy);
    const trialId = digest([pin.contract,key,hash(source),pin.image,7]);
    const previous = get(key);
    if (previous && !replay && previous.complete) return previous;
    const dir = `${root}/artifacts/${trialId}-${randomUUID()}`;
    mkdir(dir);
    const meta = {trialId,build,attempt:n,requirement:row.id};
    log('runner','started',meta);
    let results = {}, complete = false;
    try {
      results = await trial(container(pin.image,source),dir,row.id==='R-03');
      for (const [name,result] of Object.entries(results)) {
        result.screenshot = `${dir}/${name}.png`;
        result.sha256 = hash(readFileSync(result.screenshot));
      }
      complete = true;
    } catch(error) {log('runner',error.name==='TimeoutError'?'timeout':'browser or isolated app unavailable',meta);}
    for (const name of Object.keys(checks[row.id])) results[name] ??= {status:'Blocked',observed:complete?'Pro export control failed':'Runner interrupted'};
    const record = {...meta,results,complete};
    atomic(`${dir}/observations.json`,record);
    save(key,record); log('runner',complete?'completed':'blocked',meta);
    if (!replay) {
      const done = scope.flatMap(r=>['baseline','current',...(get('repair')?.policy?['candidate']:[])].flatMap(b=>[1,2].map(i=>get(`${r.id}-${b}-${i}`)?.complete)));
      log('checkpoint','saved',{completed:done.filter(Boolean).length,remaining:done.filter(v=>!v).length,modelCallsRemaining:Number(pin.repair && !get('repair'))});
      publish();
    }
    return record;
  }
  async function suite(build) {
    for (const row of scope) for (const attempt of [1,2]) await runTrial(row,build,attempt);
    return build;
  }
  console.log(`Run ${id}`);
  try {
    if (command==='report') return console.log(publish().recommendation,`${out}/report.json`);
    if (command==='resume' || command==='replay') {
      if (image(pin.image)!==pin.image) throw Error('Pinned Docker image unavailable');
      if (snapshot('specdrift/product.md').engine!==pin.engine) throw Error('Pinned worker or Playwright version unavailable');
    }
    if (command==='replay') {
      const build = opt.build??'current';
      if (!['current','baseline','candidate'].includes(build)) throw Error('Invalid build');
      const row = scope.find(r=>Object.keys(checks[r.id]).some(k=>`${r.id}-${k}`===opt.scenario));
      if (!row) throw Error('Scenario not approved');
      const result = await runTrial(row,build,`replay-${randomUUID()}`,true);
      const observation = result.results[opt.scenario.slice(row.id.length+1)];
      console.log(JSON.stringify(observation));
      if (observation.status==='Blocked') process.exitCode=2;
      return;
    }
    log('planner',start?'approved':'resuming',{contract:pin.contract}); publish();
    await workflow({
      baseline:()=>suite('baseline'),current:()=>suite('current'),
      investigator:()=>{
        const finding = publish().requirements.flatMap(r=>r.checks).find(c=>c.scenario==='R-07-existing-member');
        const regression = finding?.change==='Regression' && finding.observations.current.every(r=>r.observed.http===200 && r.observed.downloads.length>0);
        save('diagnosis',{regression}); log('investigator',regression?'regression':'no confirmed target');
        return regression;
      },
      repair:async regression=>{
        if (!regression || !pin.repair) return false;
        if (!/^export function canExport\(session, workspace\) \{\n  return session\.cachedPlan === 'Pro';\n\}\n$/.test(pin.current)) {
          save('repair',{status:'Blocked: unrecognized export policy'}); return false;
        }
        if (!get('repair')) {
          save('repair',{status:'Uncertain; model budget reserved'});
          log('tirion','requested');
          try {
            const candidate = await propose(pin.current,root);
            save('repair',candidate??{status:'Rejected: outside allowed diff'});
          } catch {save('repair',{status:'Unverified: Tirion unavailable'});}
        }
        const candidate = get('repair');
        log('tirion',candidate.policy?'patch saved':candidate.status);
        publish(); return Boolean(candidate.policy);
      },
      verifier:async available=>{
        if (available) await suite('candidate');
        const status = publish().verification;
        save('verification',status); log('verifier',status); return status;
      },
      reporter:()=>{
        const doc = publish(); log('reporter',doc.recommendation);
        console.log(`${out}/report.json`);
        if (doc.requirements.some(r=>r.checks.some(c=>[c.current,c.baseline].includes('Blocked')))) process.exitCode=2;
      }
    });
  } finally {db.close(); lease.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
