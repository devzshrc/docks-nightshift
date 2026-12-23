import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,cpSync,symlinkSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright'
import {taskStore} from '../web/task-store.mjs'
import {category} from '../web/task-model.js'

test('task updates preserve finding identity and reject stale edits',t=>{
  const dir=mkdtempSync(join(tmpdir(),'task-store-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const store=taskStore(join(dir,'tasks.json'),()=>({requirements:[{id:'R-01'}]}))
  const input={run:randomUUID(),requirement:'R-01',area:'Database',owner:'Sam',title:'Check query',status:'To do'}
  for(const invalid of [{owner:' '},{area:'unknown'},{requirement:'invalid'},{run:'../'},{status:'other'}])
    assert.throws(()=>store.save({...input,...invalid}))
  const [task]=store.save(input)
  store.save({...task,owner:'Lee'})
  assert.throws(()=>store.save(task),/changed/)
  assert.equal(store.list()[0].owner,'Lee')
  assert.equal(category('Slow database query'),'Database')
})

test('report assignments survive reload and link back from the filtered task list',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'report-tasks-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const name of ['web','scripts'])cpSync(name,join(dir,name),{recursive:true,filter:path=>!path.endsWith('.png')})
  for(const name of ['specdrift','node_modules'])symlinkSync(resolve(name),join(dir,name),'dir')
  const runId=randomUUID(),out=join(dir,'runs',runId)
  mkdirSync(out,{recursive:true})
  writeFileSync(join(out,'report.json'),JSON.stringify({runId,requirements:[
    {id:'R-01',quote:'Dashboard speed',status:'Blocked',checks:[]},
    {id:'R-07',quote:'Disable exports',status:'Failed',checks:[{name:'Existing member: first export',current:'Fail',observations:{current:[{observed:{downloads:['test.csv']}}]}}]}
  ]}))
  const server=spawn(process.execPath,['web/server.mjs'],{cwd:dir,env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']})
  t.after(()=>server.kill())
  const origin=String((await once(server.stdout,'data'))[0]).trim()
  const browser=await chromium.launch()
  t.after(()=>browser.close())
  const p=await browser.newPage({viewport:{width:390,height:844}})
  p.setDefaultTimeout(4000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(origin+'/reports/'+runId)
  const dialog=p.getByRole('dialog')
  for(const [area,owner] of [['Backend','Sam'],['UI','Lee']]){
    await p.locator('.idea').filter({hasText:area}).getByRole('button').click()
    assert.equal(await dialog.getByLabel('Category').inputValue(),area)
    await dialog.getByLabel('Assigned to').fill(owner)
    await dialog.getByRole('button',{name:'Assign task'}).click()
    await dialog.waitFor({state:'hidden'})
  }
  await p.reload()
  await p.getByText('Sam · To do').waitFor()
  assert.equal(await p.locator('.task-line').count(),2)
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),390)
  await p.getByRole('link',{name:'Tasks'}).click()
  await p.getByLabel('Member').selectOption('Lee')
  assert.equal(await p.locator('.task-line').count(),1)
  await p.getByText('Edit',{exact:true}).click()
  await dialog.getByLabel('Status').selectOption('In progress')
  await dialog.getByLabel('Category').selectOption('Database')
  await dialog.getByLabel('Assigned to').fill('Alex')
  await dialog.getByText('Save changes').click()
  await p.getByText('Alex · In progress').waitFor()
  await p.getByLabel('Category',{exact:true}).selectOption('Database')
  await p.locator('.task-line a').click()
  await p.getByText('Alex · In progress').waitFor()
  assert.deepEqual(errors,[])
})
