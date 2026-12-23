import {readFileSync,writeFileSync,mkdirSync,existsSync,renameSync,appendFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {workflow,scrub,digest} from './contract.js'
import {execute} from './project.js'
import {verdict} from './report.js'
import {build} from '../scripts/viewer.mjs'
import {DatabaseSync} from 'node:sqlite'
import {runId,within} from './safe.js'
const id=process.argv[2]?runId(process.argv[2]):randomUUID(),dir=within('.specdrift','.specdrift/'+id),out=within('runs','runs/'+id)
const plan=JSON.parse(readFileSync(dir+'/project.json','utf8'))
const db=new DatabaseSync(dir+'/lease.sqlite')
db.exec('BEGIN EXCLUSIVE')
mkdirSync(out,{recursive:true})
const start=Date.now()
function log(stage,status,data={}){
 appendFileSync(out+'/events.jsonl',JSON.stringify({timestamp:new Date().toISOString(),runId:id,stage,status,elapsedMs:Date.now()-start,...data})+'\n')
}
const trials=plan.rows.filter(r=>r.script).flatMap(r=>Object.keys(plan.builds).flatMap(build=>[1,2].map(attempt=>({build,attempt,requirement:r.id,trialId:digest([r.script,r.id,plan.builds,build,attempt,plan.digest])}))))
const file=t=>dir+'/'+t.trialId+'.json'
const completed=()=>trials.filter(t=>existsSync(file(t))).length
function save(path,value){writeFileSync(path+'.tmp',JSON.stringify(value));renameSync(path+'.tmp',path)}
function publish(){
 const requirements=plan.rows.map(row=>{
 const observations={}
 for(const key of Object.keys(plan.builds))observations[key]=trials.filter(t=>t.requirement===row.id&&t.build===key).map(t=>existsSync(file(t))?JSON.parse(readFileSync(file(t))):null)
 const current=verdict(observations.current),baseline=observations.baseline?verdict(observations.baseline):'Untested'
 const status=!row.script?'Untested':current==='Fail'?'Failed':current==='Pass'?'Passed':current
 const change=baseline==='Pass'&&current==='Fail'?'Regression':baseline==='Fail'&&current==='Pass'?'Recovered':baseline==='Fail'&&current==='Fail'?'Existing failure':''
 return {id:row.id,quote:scrub(row.quote),lines:[Number(row.id.slice(1))],status,question:row.script?'':'No approved check for this line.',checks:row.script?[{name:row.checks[0]||'Custom check',baseline,current,candidate:'Untested',change,evidence:JSON.stringify(observations,null,2),replay:scrub(row.script)}]:[]}
 })
 const recommendation=requirements.some(r=>r.status==='Failed')?'Hold':requirements.every(r=>r.status==='Passed')?'Verified within scope':'Review required'
 save(out+'/report.json',{runId:id,requirements,recommendation,sourceRevision:digest(plan.source),image:plan.digest,builds:plan.builds,verification:'Manual review only',sonar:'Not scanned'})
 build(out)
 return recommendation
}
console.log('Run '+id)
await workflow({
 planner:()=>{log('planner',completed()?'resuming':'approved');publish()},
 runner:async()=>{
 for(const t of trials){
 if(existsSync(file(t)))continue
 log('runner','started',t)
 const result=await execute(plan,t.build,plan.rows.find(r=>r.id===t.requirement).script)
 save(file(t),result)
 log('runner',result.status==='Blocked'?'blocked':'completed',t)
 log('checkpoint','saved',{completed:completed(),remaining:trials.length-completed()})
 publish()
 }
 },
 reporter:()=>log('reporter',publish())
})
db.close()
