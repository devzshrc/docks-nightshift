import {randomUUID} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {UUID} from '../specdrift/safe.js'
import {areas,states} from './task-model.js'

function reject(status,message){throw Object.assign(Error(message),{status})}
function field(value,max){
  if(typeof value!=='string'||!value.trim()||value.length>max)reject(400,'Check the task title and assignee.')
  return value.trim()
}
export function taskStore(file,reportFor){
  const list=()=>existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[]
  function save(input){
    const tasks=list()
    const {run,requirement,area,status,id,version}=input
    if(typeof run!=='string'||!UUID.test(run)||typeof requirement!=='string'||!areas.includes(area)||!states.includes(status))
      reject(400,'Invalid task details.')
    const old=tasks.find(t=>t.id===id)
    if(id!==undefined && (!old||old.run!==run||old.requirement!==requirement))reject(404,'Task not found.')
    if(old && old.version!==version)reject(409,'This task changed. Reload before editing.')
    if(!old && !reportFor(run)?.requirements.some(r=>r.id===requirement))reject(404,'Finding not found.')
    const owner=field(input.owner,80)
    const task={id:old?.id??randomUUID(),run,requirement,area,status,title:field(input.title,300),
      owner:tasks.find(t=>t.owner.toLowerCase()===owner.toLowerCase())?.owner??owner,version:(old?.version??0)+1}
    const next=[task,...tasks.filter(t=>t.id!==task.id)]
    const tmp=file+'.'+randomUUID()
    writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600})
    renameSync(tmp,file)
    return next
  }
  return {list,save}
}
