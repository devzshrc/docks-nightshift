const $=s=>document.querySelector(s)
const main=$('main')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const stamp=v=>new Date(v).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
const short=id=>esc(id?.slice(0,8))
let timer,epoch=0,plan,draft,filter=''
function warn(e){const box=$('[role=alert]');box.hidden=!e;box.textContent=e?.message||''}
async function api(path,data){
 const r=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'})
 const value=await r.json()
 if(!r.ok)throw Error(value.error||'Request failed')
 return value
}
function pill(s){
 const tone=({running:'live',completed:'pass',Passed:'pass',Failed:'fail',Hold:'fail',error:'fail'})[s]||'other'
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
 main.innerHTML=`<a href="#runs">← Runs</a><h1>Set up verification</h1><div class="grid"><form>
 <label>Project type<select id="mode"><option value="sample">Workspace sample</option><option value="github">GitHub repository</option></select></label>
 <div id="git" hidden>
 <label>GitHub repository<input id="repo" placeholder="owner/repository or https://github.com/owner/repository"></label>
 <div class="refs"><label>Current ref<input id="head" placeholder="Default branch"></label><label>Baseline ref<input id="base" placeholder="Optional branch, tag or SHA"></label></div>
 <label>Local Docker image<input id="image" list="images" value="node:24-alpine"></label><datalist id="images"><option>node:24-alpine</option><option>python:3.12-alpine</option></datalist>
 <label class="choice"><input id="ai" type="checkbox">Send selected source files and the PRD to Tirion to draft checks. Review repository permissions first.</label>
 </div>
 <label>Project name<input id="name" required maxlength="60" value="${esc(draft?.name??'Team workspace')}"></label>
 <div class="top"><label for="source">Product requirements</label><label class="link">Import Markdown<input type="file" accept=".md,.txt" id="file"></label></div>
 <textarea id="source" required maxlength="32000" spellcheck="false">${esc(draft?.source??s.source)}</textarea>
 <p id="hint">Use synthetic data. This pilot tests the sample app’s archive and downgrade flows. Other requirements stay visible for review.</p>
 <button class="primary">Review checks →</button></form>
 <aside id="env"><h3>Test environment</h3><p>Workspace sample · Chromium</p>
 ${[['Docker',s.docker],['Browser',s.browser]].map(([k,v])=>`<div class="line">${k}${pill(v?'Passed':'Unavailable')}</div>`).join('')}
 <h3>Compare builds</h3><div class="line">Baseline<code>${short(s.baseline)}</code></div><div class="line">Current<code>${short(s.current)}</code></div>
 <p>Each trial starts with fresh sessions and isolated sample data.</p></aside></div>`
 const sampleInfo=$('#env').innerHTML
 const hint=$('#hint').textContent
 $('#mode').onchange=()=>{
 const git=$('#mode').value==='github'
 $('#git').hidden=!git;$('#repo').required=git
 $('#env').innerHTML=git?'<h3>Repository checks</h3><p>Uses your local GitHub CLI access. Only use repositories you have permission to test.</p><h3>Isolated execution</h3><p>Checks run without network access. Choose a trusted local image with your runtime and dependencies installed. Each check runs twice per revision.</p>':sampleInfo
 $('#hint').textContent=git?'Paste text or import Markdown. Each nonempty line appears for review. Avoid secrets.':hint
 if(git){$('#source').value='';$('#name').value=''}
 if(!git){$('#source').value=s.source;$('#name').value='Team workspace'}
 }
 if(!draft){$('#mode').value='github';$('#mode').onchange()}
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
 main.innerHTML=`<a href="#setup">← Edit setup</a><h1>Review checks</h1><div class="grid"><div>
 ${plan.rows.map(r=>`<section><b>${esc(r.quote)}</b>${r.question||!r.checks.length?`<p>${esc(r.question||'No supported check')}</p>`:`<ul>${r.checks.map(c=>'<li>'+esc(c)+'</li>').join('')}</ul>`}</section>`).join('')}</div>
 <aside><h3>${esc(draft.name)}</h3><p>${count} checks · Two attempts per build</p>
 <label class="choice"><input type="checkbox" id="repair">Allow one Tirion request to repair the synthetic export policy. This uses your model account.</label>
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
 const controls=`${control?'<button id="toggle">'+control+'</button>':''}${doc?'<a class="primary" href="/reports/'+r.id+'">Open report ↗</a>':''}`
 if(!$('#monitor'))main.innerHTML=`<a href="#runs">← Runs</a><div id="monitor" class="top"><h1>${esc(r.name)}</h1><div id="controls"></div></div><div id="snapshot"></div><div class="grid"><div><h3>Activity</h3><div id="events"></div></div><aside id="findings"></aside></div>`
 if($('#controls').dataset.key!==r.status+!!doc){
 $('#controls').dataset.key=r.status+!!doc;$('#controls').innerHTML=controls
 if(control)$('#toggle').onclick=e=>action(e.target,async()=>{await api(control.toLowerCase(),{id:r.id});await route()})
 }
 $('#snapshot').innerHTML=`<div class="banner">${pill(r.status)}<span>Run ${short(r.id)}</span><span>${Math.floor(sec/60)}m ${sec%60}s</span><b>${finished.size} completed trials</b></div>${live&&progress?'<progress aria-label="Trial progress" value="'+progress.completed+'" max="'+(progress.completed+progress.remaining)+'"></progress>':''}${r.error?'<p>'+esc(r.error)+'</p>':''}`
 $('#events').innerHTML=events.slice(-100).reverse().map(e=>`<div class="event"><time>${new Date(e.timestamp).toLocaleTimeString()}</time><span><b>${esc(e.stage)}</b> · ${esc(e.status)}${e.build?`<small>${esc(e.requirement)} · ${esc(e.build)} · Attempt ${esc(e.attempt)}</small>`:''}</span></div>`).join('')||'<p>Preparing the workspace…</p>'
 $('#findings').innerHTML=`<h3>${live?'Live findings':esc(r.recommendation||'Run details')}</h3>${(doc?.requirements||[]).map(q=>`<div class="line">${esc(q.id)} ${pill(q.status)}</div>`).join('')}
 <h3>Last completed trial</h3><p>${checkpoint?esc(checkpoint.requirement)+' · '+esc(checkpoint.build)+'<br>'+stamp(checkpoint.timestamp):'None yet'}</p>
 <h3>Candidate repair</h3><p>${esc(doc?.verification||'Pending')}</p><a class="link" href="/api/runs/${r.id}" target="_blank">View run JSON ↗</a>`
}
async function route(){
 const key=++epoch;clearTimeout(timer);warn()
 const [view,id]=(location.hash.slice(1)||'runs').split('/')
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(['setup','review'].includes(view)?'#setup':'#runs')))
 main.innerHTML='<p>Loading…</p>'
 if(view==='review')return review()
 async function refresh(){
 try{
 const data=await api(view==='setup'?'setup':view==='run'?'runs/'+encodeURIComponent(id):'runs')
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
route()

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
