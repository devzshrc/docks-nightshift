import {areas,states} from './task-model.js'

const board=document.querySelector('#board')
const run=location.pathname.split('/')[2]
const blocks=[...document.querySelectorAll('.work')]
const filters=[...document.querySelectorAll('#filters select')]
let tasks=[]
function el(tag,text,cls){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(cls)node.className=cls
  return node
}
const error=el('p','','task-error')
error.setAttribute('role','alert')
document.querySelector('main').before(error)
async function request(task){
  const response=await fetch('/api/tasks',task?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(task)}:{})
  const data=await response.json()
  if(!response.ok)throw Error(data.error||'Could not load tasks.')
  tasks=data
}
function members(){return [...new Set(tasks.map(t=>t.owner))].sort((a,b)=>a.localeCompare(b))}
function options(select,values,all){
  const current=select.value
  select.replaceChildren(...values.map(v=>new Option(v,v)))
  if(all)select.prepend(new Option(all,''))
  select.value=values.includes(current)?current:all?'':values[0]
}
function edit(initial){
  const dialog=el('dialog','','task-dialog')
  dialog.setAttribute('aria-label',initial.id?'Edit task':'Assign task')
  const form=el('form')
  dialog.append(form)
  form.append(el('h2',initial.id?'Edit task':'Assign task'),el('small',initial.requirement+' · Run '+initial.run.slice(0,8)))
  function field(label,type,value,max){
    const wrap=el('label',label)
    const input=el(type)
    if(max)input.maxLength=max
    input.required=true
    input.value=value||''
    wrap.append(input)
    form.append(wrap)
    return input
  }
  const title=field('Task','textarea',initial.title?.slice(0,300),300)
  const area=field('Category','select')
  options(area,areas)
  area.value=initial.area||'Other'
  const owner=field('Assigned to','input',initial.owner,80)
  owner.placeholder='Enter a name or choose a member'
  const names=el('datalist')
  names.id='members'
  names.append(...members().map(name=>new Option(name,name)))
  owner.setAttribute('list',names.id)
  form.append(names,el('small','Saved locally. No notification will be sent.'))
  const status=field('Status','select')
  options(status,states)
  status.value=initial.status||states[0]
  const actions=el('div','','work-head')
  const cancel=el('button','Cancel')
  cancel.type='button'
  cancel.onclick=()=>dialog.close()
  const submit=el('button',initial.id?'Save changes':'Assign task','assign')
  actions.append(cancel,submit)
  const warning=el('p','','task-error')
  warning.setAttribute('role','alert')
  form.append(warning,actions)
  form.onsubmit=async e=>{
    e.preventDefault()
    submit.disabled=true
    try{
      await request({...initial,title:title.value,owner:owner.value,area:area.value,status:status.value})
      dialog.close()
      if(board)filters.forEach(f=>f.value='')
      draw()
    }catch(err){warning.textContent=err.message;submit.disabled=false}
  }
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
  if(title.value)owner.focus()
}
function row(task){
  const line=el('div','','task-line')
  const info=el('div')
  info.append(el('span',task.title),el('small',task.owner+' · '+task.status))
  if(board){
    const link=el('a',task.requirement+' · Run '+task.run.slice(0,8)+' ↗')
    link.href='/reports/'+task.run+'#'+encodeURIComponent(task.requirement)
    info.append(link)
  }
  const button=el('button','Edit')
  button.onclick=()=>edit(task)
  line.append(el('span',task.area,'tag'),info,button)
  return line
}
function draw(){
  if(board){
    options(filters[0],areas,'All categories')
    options(filters[1],members(),'All members')
    options(filters[2],states,'All statuses')
    const list=tasks.filter(t=>[t.area,t.owner,t.status].every((v,i)=>!filters[i].value||filters[i].value===v))
    const results=document.querySelector('#results')
    results.replaceChildren(...list.map(row))
    if(!list.length){
      results.append(el('p',tasks.length?'No tasks match these filters.':'Open a report and choose Assign task to get started.'))
      const link=el('a','View runs →')
      link.href='/#runs'
      if(!tasks.length)results.append(link)
    }
    return
  }
  for(const block of blocks){
    const requirement=block.dataset.requirement
    const matches=tasks.filter(t=>t.run===run&&t.requirement===requirement)
    block.querySelector('.assigned').replaceChildren(...matches.map(row))
    block.querySelector('.assign').onclick=()=>edit({run,requirement})
    for(const idea of block.querySelectorAll('.idea')){
      const [tag,label,button]=idea.children
      const title=label.textContent.slice(0,300)
      idea.hidden=matches.some(t=>t.title===title)
      button.onclick=()=>edit({run,requirement,title,area:tag.textContent})
    }
  }
}
filters.forEach(f=>f.onchange=draw)
const target=blocks.find(b=>'#'+encodeURIComponent(b.dataset.requirement)===location.hash)
if(target)document.querySelector('[data-ref="'+target.closest('article').id+'"]').click()
async function refresh(){
  try{await request();draw();error.textContent=''}
  catch(err){error.textContent='Tasks unavailable. '+err.message}
}
window.addEventListener('pageshow',e=>{if(e.persisted)void refresh()})
window.addEventListener('focus',()=>{if(!document.querySelector('.task-dialog'))void refresh()})
await refresh()
