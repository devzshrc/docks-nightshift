import {render} from '../scripts/viewer.mjs';
import {taskStore} from './task-store.mjs';
import {prepare} from '../specdrift/project.js';
import {createServer} from 'node:http';
import {execFile,spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,readdirSync,renameSync,statSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {promisify} from 'node:util';
import {chromium} from 'playwright';
import {approve,checks,markdown,read,scrub,snapshot} from '../specdrift/contract.js';
import {hash} from '../specdrift/runner.js';
import {docker as dockerBin,runId,within} from '../specdrift/safe.js';

process.chdir(import.meta.dirname + '/..');
const host = '127.0.0.1', port = Number(process.env.PORT ?? 4173);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const files = new Map([['/','index.html'],['/index.html','index.html'],['/app.js','app.js'],['/style.css','style.css']]);
for(const name of ['tasks.js','tasks.css','task-model.js']) files.set('/'+name,name);
files.set('/tasks','tasks.html');
const storage = '.specdrift/web';
mkdirSync(storage,{recursive:true,mode:0o700});
const write = (path,text)=>writeFileSync(within('.specdrift',path),text,{mode:0o600,flag:'wx'});
const json = path=>existsSync(path) ? JSON.parse(read(path)) : null;
function fail(status,message) { throw Object.assign(Error(message),{status}); }
const tasks=taskStore(storage+'/tasks.json',id=>json('runs/'+id+'/report.json'));
let job;

async function setup() {
  const pin = snapshot('specdrift/product.md');
  const docker = await promisify(execFile)(dockerBin,['image','inspect','node:24-alpine','--format','{{.Id}}'],{timeout:3000}).then(()=>true,()=>false);
  return {source:pin.source,docker,browser:existsSync(chromium.executablePath()),
    baseline:hash(pin.server+pin.baseline),current:hash(pin.server+pin.current)};
}

function plan({name,source}) {
  if (typeof name!=='string' || !name.trim() || name.length>200 || typeof source!=='string' || !source.trim()) fail(400,'Expected name and source');
  const token = randomUUID(), dir = `${storage}/${token}`;
  mkdirSync(dir,{mode:0o700});
  write(`${dir}/source.md`,source);
  const pin = snapshot(`${dir}/source.md`);
  write(`${dir}/plan.json`,JSON.stringify({name:name.trim(),text:markdown(pin)}));
  return {token,rows:pin.rows.map(({id,citations,question})=>({id,question,
    quote:citations.map(c=>scrub(c.quote)).join('\n'),checks:question ? [] : Object.values(checks[id]??{})}))};
}

function run(id,detail=false) {
  const dir = `runs/${id}`;
  if (!existsSync(dir)) fail(404,'Run not found');
  const meta = json(`${storage}/${id}.json`);
  const report = json(`${dir}/report.json`);
  const path = `${dir}/events.jsonl`;
  // Only consume complete records while the CLI is appending.
  const events = existsSync(path) ? read(path).split('\n').slice(0,-1).filter(Boolean).map(line=>JSON.parse(line)) : [];
  const status = job?.id===id ? 'running' : meta?.status==='error' ? 'error' :
    meta?.status==='stopped' ? 'stopped' : events.findLast(e=>['planner','reporter'].includes(e.stage))?.stage==='reporter' || (!events.length && report) ? 'completed' : 'stopped';
  const started = meta?.started ?? events[0]?.timestamp ?? statSync(dir).birthtime.toISOString();
  const summary = {id,name:meta?.name??`Run ${id.slice(0,8)}`,status,started,recommendation:report?.recommendation??null};
  return detail ? {...summary,events,report,error:meta?.error??''} : summary;
}

function launch(args,{name,started=new Date().toISOString()},entry='specdrift/cli.js') {
  const child = spawn(process.execPath,[entry,...args],{stdio:['ignore','pipe','pipe']});
  const active = job = {child};
  let stderr = '';
  child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-4096);});
  child.on('error',error=>{stderr=error.message;});
  function save(status,error='') {
    const path = within(storage,`${storage}/${runId(active.id)}.json`), tmp = `${path}.${randomUUID()}`;
    write(tmp,JSON.stringify({name,started,status,error}));
    renameSync(tmp,path);
  }
  return new Promise((resolve,reject)=>{
    createInterface({input:child.stdout}).on('line',line=>{
      if (active.id || !line.startsWith('Run ') || !uuid.test(line.slice(4))) return;
      active.id=line.slice(4);
      try { save('running'); resolve({id:active.id}); }
      catch(error) { child.kill(); reject(error); }
    });
    active.done = new Promise(done=>child.once('close',code=>{
      job=null;
      const error = scrub(stderr.trim()) || `CLI exited with code ${code}`;
      // Exit 2 is a finished report with blocked checks.
      const status = active.stopping ? 'stopped' : [0,2].includes(code) ? 'completed' : 'error';
      try {
        if (active.id) save(status,status==='error'?error:'');
        else reject(Object.assign(Error(error),{status:422}));
      } catch(err) { console.error(err.message); }
      done();
    }));
  });
}

async function action(path,body) {
  if (path==='/api/tasks') return tasks.save(body);
  if (path==='/api/plan') {
    if(!body.repo)return plan(body)
    try{return await prepare(body)}catch(e){fail(422,scrub(e.message).slice(0,280))}
  }
  const {id,token,repair,approved} = body;
  if (path==='/api/stop' || path==='/api/resume') {
    if (typeof id!=='string' || !uuid.test(id)) fail(400,'Invalid run ID');
    if (path==='/api/stop') {
      if (job?.id!==id) fail(409,'Run is not active');
      job.stopping=true;
      job.child.kill('SIGKILL');
      await job.done;
      return {id};
    }
    if (job) fail(409,'A run is active');
    if(existsSync('.specdrift/'+id+'/project.json'))return launch([id],run(id),'specdrift/project-worker.js')
    return launch(['resume','--run',id],run(id));
  }
  if (path!=='/api/start') fail(404,'Not found');
  if (job) fail(409,'A run is active');
  if (approved!==true || typeof repair!=='boolean' || typeof token!=='string' || !uuid.test(token)) fail(400,'Expected plan token, explicit approval and repair choice');
  const dir = `${storage}/${token}`, frozen = json(`${dir}/plan.json`);
  if (!frozen) fail(404,'Plan not found');
  if(frozen.repo){
    if(repair||!Array.isArray(body.scripts)||body.scripts.length!==frozen.rows.length)fail(400,'Review the project checks first')
    frozen.rows.forEach((row,i)=>{
      const script=body.scripts[i]
      if(typeof script!=='string'||script.length>12000||script.includes('\0'))fail(400,'Invalid check')
      row.script=script.trim()
    })
    if(!frozen.rows.some(r=>r.script))fail(400,'Enter at least one executable check')
    const runId=randomUUID()
    mkdirSync('.specdrift/'+runId,{mode:0o700})
    write('.specdrift/'+runId+'/project.json',JSON.stringify(frozen))
    return launch([runId],frozen,'specdrift/project-worker.js')
  }
  let text = frozen.text.replace('- [ ] Approve','- [x] Approve');
  if (repair) text=text.replace('- [ ] Allow one Tirion','- [x] Allow one Tirion');
  try { if (approve(text).repair!==repair) throw Error('Repair choice mismatch'); }
  catch(error) { fail(409,error.message); }
  const pathName = `${dir}/${randomUUID()}.md`;
  write(pathName,text);
  return launch(['start','--plan',pathName],frozen);
}

async function payload(req) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')) fail(415,'Expected application/json');
  let text='';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    text+=chunk;
    if (text.length>262144) fail(413,'Request too large');
  }
  let body;
  try { body=JSON.parse(text); } catch { fail(400,'Invalid JSON'); }
  if (!body || typeof body!=='object' || Array.isArray(body)) fail(400,'Expected JSON object');
  return body;
}

const server = createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  function send(value,status=200) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(value));
  }
  function serve(path) {
    const content=read(path);
    const type=path.endsWith('.js')?'javascript':path.endsWith('.css')?'css':'html';
    res.setHeader('Content-Type',`text/${type}; charset=utf-8`);
    res.end(content);
  }
  try {
    const authority = `${host}:${server.address().port}`;
    const {method,headers,url:path} = req;
    if (headers.host!==authority || ((method==='POST' || headers.origin!==undefined) && headers.origin!==`http://${authority}`)) fail(403,'Invalid host or origin');
    if (method==='POST') return send(await action(path,await payload(req)));
    if (method!=='GET') fail(405,'Method not allowed');
    if (files.has(path)) return serve(`web/${files.get(path)}`);
    if (path==='/api/tasks') return send(tasks.list());
    if (path==='/api/setup') return send(await setup());
    if (path==='/api/runs') {
      const ids = existsSync('runs') ? readdirSync('runs',{withFileTypes:true}).filter(e=>e.isDirectory() && uuid.test(e.name)) : [];
      return send(ids.map(e=>run(e.name)).sort((a,b)=>b.started.localeCompare(a.started)));
    }
    const match = path.match(/^\/(api\/runs|reports)\/([^/]+)$/);
    if (!match || !uuid.test(match[2])) fail(404,'Not found');
    if (match[1]==='reports') {
      const report=json('runs/'+match[2]+'/report.json');
      if(!report) fail(404,'Report not found');
      res.setHeader('Content-Type','text/html; charset=utf-8');
      return res.end(render(report,true));
    }
    send(run(match[2],true));
  } catch(error) {
    const status = error.status ?? (error.code==='ENOENT'?404:500);
    send({error:error.status?error.message:status===404?'Not found':'Server error'},status);
  }
});
server.listen(port,host,()=>console.log(`http://${host}:${server.address().port}`));
