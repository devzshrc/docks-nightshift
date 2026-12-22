php -d session.save_path=/tmp -S 127.0.0.1:8765 > /tmp/php.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
node <<'ENDJS'
const {chromium}=require('playwright-core')
const base='http://127.0.0.1:8765/'
async function main(){
 const response=await fetch(base)
 if(!response.ok)throw Error('Startup '+response.status+' '+(await response.text()).slice(0,150))
 require('child_process').execFileSync('php',['-r',`(new PDO("sqlite:data/db.sqlite"))->exec("UPDATE settings SET value='synthetic-test' WHERE option='api_token'");`])
 async function rpc(method,params){
 const r=await fetch(base+'jsonrpc.php',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('jsonrpc:synthetic-test').toString('base64')},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})
 const data=await r.json()
 if(data.error||!data.result)throw Error(method+' '+JSON.stringify(data.error||data.result))
 console.log(method,typeof data.result==='object'?'ok':data.result)
 return data.result
 }
 const password='sample-fixture-only'
 const member=Number(await rpc('createUser',{username:'astrid',password}))
 const peer=Number(await rpc('createUser',{username:'alex',password}))
 const project=Number(await rpc('createProject',{name:'Lunar mission'}))
 await rpc('addProjectUser',{project_id:project,user_id:member})
 await rpc('addProjectUser',{project_id:project,user_id:peer})
 const task=Number(await rpc('createTask',{project_id:project,title:'Pack lunar samples',owner_id:member}))
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process','--disable-software-rasterizer','--disable-crash-reporter']})
 try{
 const page=await browser.newPage()
 page.setDefaultTimeout(6000)
 await page.goto(base)
 await page.fill('[name=username]','astrid')
 await page.fill('[name=password]',password)
 await page.click('button[type=submit]')
 await page.waitForSelector('a[href*="Project"]:visible')
 const visit=async query=>{
 const r=await page.goto(base+'?'+query)
 if(!r.ok()||await page.locator('[name=username]').count())throw Error('Page unavailable '+r.status())
 console.log(await page.title())
 }
 const board=()=>visit('controller=BoardViewController&action=show&project_id='+project)
 const detail=()=>visit('controller=TaskViewController&action=show&project_id='+project+'&task_id='+task)
 const expect=(ok,msg)=>{console.log(ok?'Assertion passed':msg);if(!ok)throw new Error('ASSERT: '+msg)}
 const test=TEST_BODY
 await test({rpc,page,board,detail,task,member,peer,project,expect})
 console.log('SD_PASS')
 }finally{await browser.close()}
}
main().catch(e=>{console.log(e.message.slice(0,550));if(e.message.startsWith('ASSERT:')){console.log('SD_FAIL');process.exitCode=42}else process.exitCode=1})
ENDJS
