const $=s=>document.querySelector(s)
const main=$('main')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const stamp=v=>new Date(v).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
const short=id=>esc(id?.slice(0,8))
let timer,epoch=0,plan,draft,filter=''
// DOM builders: untrusted values only ever become text nodes or plain attributes.
const PROPS=new Set(['id','value','hidden','checked','type','required','href','disabled','target'])
const keep=k=>k!=null&&k!==false
const h=(tag,attrs={},...kids)=>{
 const e=document.createElement(tag)
 for(const [k,v] of Object.entries(attrs)){
 if(k==='class')e.className=v
 else if(PROPS.has(k))e[k]=v
 else e.setAttribute(k,v)
 }
 e.append(...kids.flat().filter(keep))
 return e
}
const put=(el,...kids)=>el.replaceChildren(...kids.flat().filter(keep))
const pillTone=s=>({running:'live',completed:'pass',Passed:'pass',Failed:'fail',Hold:'fail',error:'fail'})[s]||'other'
const pillEl=s=>h('span',{class:'pill '+pillTone(s)},h('i'),String(s??''))
function warn(e){const box=$('[role=alert]');box.hidden=!e;box.textContent=e?.message||''}
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const endpoints={setup:'/api/setup',plan:'/api/plan',start:'/api/start',stop:'/api/stop',resume:'/api/resume',runs:'/api/runs'}
// Same-origin API URLs are built only from fixed endpoints plus a validated run ID.
function endpoint(path){
 const [name,id,...extra]=path.split('/')
 if(!Object.hasOwn(endpoints,name)||extra.length||(id!==undefined&&(name!=='runs'||!uuid.test(id))))throw Error('Invalid request')
 return id?endpoints.runs+'/'+id:endpoints[name]
}
async function api(path,data){
 const r=await fetch(endpoint(path),data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'})
 const value=await r.json()
 if(!r.ok)throw Error(value.error||'Request failed')
 return value
}
function pill(s){
 const tone=pillTone(s)
 return `<span class="pill ${tone}"><i></i>${esc(s)}</span>`
}
function runList(runs){
 const active=runs.find(r=>r.status==='running')
 main.innerHTML=`<div class="top"><h1>Verification runs</h1><a class="primary" href="#setup">＋ New run</a></div>
 ${active?`<a class="banner" href="#run/${active.id}">${pill('running')} ${esc(active.name)} <b>Open monitor →</b></a>`:''}
 <div class="top filters"><input type="search" aria-label="Search runs" placeholder="Search project or run ID" value="${esc(filter)}"><select aria-label="Run status"><option value="">All statuses</option><option>running</option><option>completed</option><option>stopped</option><option>error</option></select></div>
 <div class="row labels"><span>Project</span><span>Status</span><span>Decision</span><span>Started</span></div><div id="results"></div>`
 function match(){
 filter=$('input').value
 const visible=runs.filter(r=>(r.name+' '+r.id).toLowerCase().includes(filter.toLowerCase())&&(!$('select').value||r.status===$('select').value))
 $('#results').innerHTML=visible.map(r=>`<a class="row" href="#run/${r.id}"><span><b>${esc(r.name)}</b><small>${short(r.id)}</small></span><span>${pill(r.status)}</span><span>${esc(r.recommendation||'Pending')}</span><span>${stamp(r.started)}  ›</span></a>`).join('')||'<p>No matching runs.</p>'
 }
 $('input').oninput=match;$('select').onchange=match;match()
}
function setup(s){
 const field=(text,input,cls)=>h('label',cls?{class:cls}:{},text,input)
 const sampleInfo=[h('h3',{},'Test environment'),h('p',{},'Workspace sample · Chromium'),
 ...[['Docker',s.docker],['Browser',s.browser]].map(([k,v])=>h('div',{class:'line'},k,pillEl(v?'Passed':'Unavailable'))),
 h('h3',{},'Compare builds'),h('div',{class:'line'},'Baseline',h('code',{},s.baseline?.slice(0,8))),h('div',{class:'line'},'Current',h('code',{},s.current?.slice(0,8))),
 h('p',{},'Each trial starts with fresh sessions and isolated sample data.')]
 const repoInfo=[h('h3',{},'Repository checks'),h('p',{},'Uses your local GitHub CLI access. Only use repositories you have permission to test.'),h('h3',{},'Isolated execution'),h('p',{},'Checks run without network access. Choose a trusted local image with your runtime and dependencies installed. Each check runs twice per revision.')]
 const hint='Use synthetic data. This pilot tests the sample app’s archive and downgrade flows. Other requirements stay visible for review.'
 put(main,h('a',{href:'#runs'},'← Runs'),h('h1',{},'What do you want to test?'),h('p',{class:'intro'},'1. Choose a project  →  2. Check the plan  →  3. See results'),h('div',{class:'grid'},
 h('form',{},
 field('Project type',h('select',{id:'mode'},h('option',{value:'sample'},'Workspace sample'),h('option',{value:'github'},'GitHub repository'))),
 h('p',{id:'guide'},'Try the prefilled sample or select GitHub repository to test your own code.'),h('div',{id:'git',hidden:true},
 field('GitHub repository',h('input',{id:'repo',placeholder:'owner/repository or https://github.com/owner/repository'})),
 h('div',{class:'refs'},field('Current version',h('input',{id:'head',placeholder:'Default branch'})),field('Earlier version',h('input',{id:'base',placeholder:'Optional branch, tag or SHA'}))),
 field('Local Docker image',h('input',{id:'image',list:'images',value:'node:24-alpine'})),
 h('datalist',{id:'images'},h('option',{},'node:24-alpine'),h('option',{},'python:3.12-alpine')),
 h('label',{class:'choice'},h('input',{id:'ai',type:'checkbox'}),'Send selected source files and the PRD to Tirion to draft checks. Review repository permissions first.')),
 field('Project name',h('input',{id:'name',required:true,maxlength:'60',value:draft?.name??'Team workspace'})),
 h('div',{class:'top'},h('label',{for:'source'},'Product requirements'),field('Import Markdown',h('input',{type:'file',accept:'.md,.txt',id:'file'}),'link')),
 h('textarea',{id:'source',required:true,maxlength:'32000',spellcheck:'false',value:draft?.source??s.source}),
 h('p',{id:'hint'},hint),
 h('button',{class:'primary'},'Review checks →')),
 h('aside',{id:'env'},sampleInfo)))
 $('#mode').onchange=()=>{
 const git=$('#mode').value==='github'
 $('#guide').hidden=git;$('#git').hidden=!git;$('#repo').required=git
 put($('#env'),git?repoInfo:sampleInfo)
 $('#hint').textContent=git?'Paste text or import Markdown. Each nonempty line appears for review. Avoid secrets.':hint
 if(git){$('#source').value='';$('#name').value=''}
 if(!git){$('#source').value=s.source;$('#name').value='Team workspace'}
 }
 if(!draft)$('#mode').onchange()
 if(draft?.repo){
 $('#mode').value='github';$('#mode').onchange()
 for(const k of ['repo','base','head','image','source','name'])$('#'+k).value=draft[k]
 $('#ai').checked=draft.ai
 }
 $('#file').onchange=async e=>{const f=e.target.files[0];if(f)$('#source').value=await f.text()}
 $('form').onsubmit=async e=>{
 e.preventDefault()
 draft={name:$('#name').value.trim(),source:$('#source').value}
 if(!$('#git').hidden)Object.assign(draft,{repo:$('#repo').value.trim(),base:$('#base').value,head:$('#head').value,image:$('#image').value,ai:$('#ai').checked})
 if(!$('#git').hidden&&!draft.repo)return warn(Error('Enter a repository'))
 if(!draft.name||!draft.source.trim())return warn(Error('Enter a name and requirements.'))
 await action($('form button'),async()=>{plan=await api('plan',draft);plan.ready=!!plan.repo||s.browser&&s.docker;location.hash='review'})
 }
}
async function action(button,task){
 const before=button.textContent;button.disabled=true;button.textContent=button.closest('form')&&$('#ai')?.checked?'Tirion is drafting checks…':'Working…';warn()
 try{await task()}catch(e){warn(e)}finally{button.disabled=false;button.textContent=before}
}
function review(){
 if(!plan){location.hash='setup';return}
 if(plan.repo)return reviewGit()
 const count=plan.rows.reduce((n,r)=>n+(r.question?0:r.checks.length),0)
 main.innerHTML=`<a href="#setup">← Edit setup</a><h1>Review checks</h1><p class="intro">Expand a requirement to see what we’ll test. Questions stay open for review.</p><div class="grid"><div>
 ${plan.rows.map(r=>`<section><b>${esc(r.quote)}</b>${r.question||!r.checks.length?`<p>${esc(r.question||'No supported check')}</p>`:`<details><summary>View checks (${r.checks.length})</summary><ul>${r.checks.map(c=>'<li>'+esc(c)+'</li>').join('')}</ul></details>`}</section>`).join('')}</div>
 <aside><h3>${esc(draft.name)}</h3><p>${count} checks · Two attempts per build</p>
 <label class="choice"><input type="checkbox" id="repair">Optional · Allow one Tirion request to repair the synthetic export policy. This uses your model account.</label>
 <label class="choice"><input type="checkbox" id="approve">I approve these checks and the listed gaps.</label>
 ${!count?'<p>Add a supported requirement.</p>':!plan.ready?'<p>Start Docker and install Chromium. Reopen setup to retry.</p>':''}
 <button class="primary" disabled>Start verification →</button></aside></div>`
 const button=$('aside button')
 $('#approve').onchange=e=>button.disabled=!e.target.checked||!count||!plan.ready
 button.onclick=()=>action(button,async()=>{const r=await api('start',{token:plan.token,repair:$('#repair').checked,approved:true});plan=null;location.hash='run/'+r.id})
}
function monitor(r){
 const live=r.status==='running',events=r.events||[],doc=r.report
 const finished=new Set(events.filter(e=>e.status==='completed').map(e=>e.trialId))
 const progress=events.findLast(e=>e.stage==='checkpoint'),last=events.at(-1), checkpoint=events.findLast(e=>e.status==='completed')
 const sec=Math.max(0,Math.floor(((live?Date.now():Date.parse(last?.timestamp||r.started))-Date.parse(r.started))/1000))
 const control=live?'Stop':r.status==='completed'?null:'Resume'
 const controls=[control?h('button',{id:'toggle'},control):null,doc?h('a',{class:'primary',href:'/reports/'+encodeURIComponent(r.id)},'Open report ↗'):null]
 if(!$('#monitor'))put(main,h('a',{href:'#runs'},'← Runs'),h('div',{id:'monitor',class:'top'},h('h1',{},r.name),h('div',{id:'controls'})),h('div',{id:'snapshot'}),h('div',{class:'grid'},h('div',{},h('div',{id:'outcome'}),h('details',{},h('summary',{},'Full activity log'),h('div',{id:'events'}))),h('aside',{id:'findings'})))
 if($('#controls').dataset.key!==r.status+!!doc){
 $('#controls').dataset.key=r.status+!!doc;put($('#controls'),controls)
 if(control)$('#toggle').onclick=e=>action(e.target,async()=>{await api(control.toLowerCase(),{id:r.id});await route()})
 }
 put($('#snapshot'),h('div',{class:'banner'},pillEl(r.status),h('span',{},'Run '+(r.id?.slice(0,8)??'')),h('span',{},`${Math.floor(sec/60)}m ${sec%60}s`),h('b',{},`${finished.size} completed trials`)),
 live&&progress?h('progress',{'aria-label':'Trial progress',value:Number(progress.completed),max:Number(progress.completed)+Number(progress.remaining)}):null,
 r.error?h('p',{},r.error):null)
 put($('#outcome'),h('h3',{},live?'Checking your requirements…':doc?'Results by requirement':'Verification paused'),live?h('p',{},'You can leave this page and return through Runs.'):null,
 ...(doc?.requirements||[]).map(q=>h('section',{},pillEl(q.status),h('p',{},q.quote))))
 const rows=events.slice(-100).reverse().map(e=>h('div',{class:'event'},h('time',{},new Date(e.timestamp).toLocaleTimeString()),h('span',{},h('b',{},e.stage),` · ${e.status}`,e.build?h('small',{},`${e.requirement} · ${e.build} · Attempt ${e.attempt}`):null)))
 put($('#events'),rows.length?rows:h('p',{},'Preparing the workspace…'))
 put($('#findings'),h('h3',{},live?'Live findings':r.recommendation||'Run details'),
 (doc?.requirements||[]).map(q=>h('div',{class:'line'},q.id+' ',pillEl(q.status))),
 h('h3',{},'Last completed trial'),
 h('p',{},checkpoint?[`${checkpoint.requirement} · ${checkpoint.build}`,h('br'),stamp(checkpoint.timestamp)]:'None yet'),
 h('h3',{},'Candidate repair'),h('p',{},doc?.verification||'Pending'),
 h('a',{class:'link',href:'/api/runs/'+encodeURIComponent(r.id),target:'_blank',rel:'noopener'},'View run JSON ↗'))
}
async function route(){
 const key=++epoch;clearTimeout(timer);warn()
 const [view,id]=(location.hash.slice(1)||'runs').split('/')
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(['setup','review'].includes(view)?'#setup':'#runs')))
 main.innerHTML='<p>Loading…</p>'
 if(view==='review')return review()
 async function refresh(){
 try{
 let data=await api(view==='setup'?'setup':view==='run'?'runs/'+encodeURIComponent(id):'runs')
 if(key!==epoch)return
 if(view==='run'){monitor(data);if(data.status==='running')timer=setTimeout(refresh,750)}
 else if(view==='setup')setup(data)
 else {
 runList(data)
 const refreshList=async()=>{
 if(key!==epoch)return
 try{
 const fresh=await api('runs')
 if(key!==epoch)return
 if(JSON.stringify(data)!==JSON.stringify(fresh)&&!$('input:focus, select:focus')){
 const selected=$('select').value
 runList(fresh);$('select').value=selected;$('select').onchange(); data=fresh
 }
 }catch(e){if(key===epoch)warn(e)}
 if(key===epoch)timer=setTimeout(refreshList,3000)
 }
 timer=setTimeout(refreshList,3000)
 }
 }catch(e){if(key===epoch){warn(e);main.innerHTML='<a href="#runs">Return to runs</a> <button id="retry">Retry</button>';$('#retry').onclick=route}}
 }
 await refresh()
}
window.onhashchange=route
route().catch(warn)

function reviewGit(){
 main.innerHTML=`<a href="#setup">← Edit setup</a><h1>Review repository checks</h1><div class="grid"><div>
 ${plan.warning?'<p>'+esc(plan.warning)+'</p>':''}
 ${plan.rows.map(r=>`<section><small>Line ${esc(r.id.slice(1))}</small><b>${esc(r.quote)}</b><p>${esc(r.checks[0]||'No proposed check')}</p><textarea class="script" aria-label="Check ${esc(r.id)}" placeholder="Optional shell check" maxlength="12000">${esc(r.script)}</textarea></section>`).join('')}
 </div><aside><h3>${esc(plan.repo)}</h3><p>Current · ${short(plan.builds.current)}<br>Baseline · ${short(plan.builds.baseline)||'None'}<br>${esc(plan.image)}</p>
 <h3>Check contract</h3><p>Run from the repository root with /bin/sh -e. Print SD_PASS and exit 0 on success. Print SD_FAIL and exit 42 for an assertion failure. Other outcomes are blocked. Blank checks stay untested.</p>
 <label class="choice"><input id="approve" type="checkbox">I reviewed these scripts and approve isolated execution.</label><button class="primary" disabled>Start verification →</button></aside></div>`
 const button=$('aside button')
 $('#approve').onchange=e=>button.disabled=!e.target.checked
 button.onclick=()=>action(button,async()=>{
 const r=await api('start',{token:plan.token,scripts:Array.from(document.querySelectorAll('.script'),el=>el.value),approved:true,repair:false})
 plan=null;location.hash='run/'+r.id
 })
}
