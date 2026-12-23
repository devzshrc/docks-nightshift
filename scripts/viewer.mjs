import {suggestions} from '../web/task-model.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {inside} from '../specdrift/safe.js'
const esc = value => String(typeof value==='object' && value ? JSON.stringify(value,null,2) : value ?? '—')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tone = s => /^(fail(ed)?|regression|hold)$/i.test(s)?'bad':/^(pass(ed)?|verified)$/i.test(s)?'good':'unknown'
function pictures(c){
 return Object.entries(c.observations??{}).map(([name,pair])=>{
  const shot=pair[0]
  if(!shot?.screenshot)return ''
  if(!/^\.specdrift\/[a-f0-9-]+\/artifacts\/[a-f0-9-]+\/[a-z-]+\.png$/.test(shot.screenshot))return ''
  try{
   const bytes=readFileSync(shot.screenshot)
   if(createHash('sha256').update(bytes).digest('hex')!==shot.sha256)return 'Evidence digest mismatch'
   return `<details><summary>${esc(name)} · View first screenshot</summary><img width="100%" alt="${esc(name)} browser evidence" src="data:image/png;base64,${bytes.toString('base64')}"></details>`
  }catch{return 'Screenshot unavailable'}
 }).join('')
}
function mark(s){
 const key=tone(s)
 const path={bad:'M7 7l6 6M13 7l-6 6',good:'M5.5 10l3 3 6-6',unknown:'M10 5v6m0 3v.2'}[key]
 return `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" class="${key}"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="${path}" stroke="white" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`
}
function requirement(r,i,local){
 const failed=r.checks.filter(c=>tone(c.current)==='bad')
 const other=r.checks.filter(c=>tone(c.current)!=='bad')
 const leaked=failed.some(c=>c.name.startsWith('Existing member: first export')&&c.observations?.current?.some(o=>o.observed?.downloads?.length))
 const headline=leaked?'An existing member could still export CSV files after the downgrade.':failed.length?failed.length+' of '+r.checks.length+' checks failed':tone(r.status)==='good'?'All checks passed':'This requirement needs review'
 const rows=checks=>checks.map(c=>`<details class="trial ${tone(c.current)}"><summary><span>${esc(c.name)}<small>${esc(c.change)}</small></span>${[c.baseline,c.current,c.candidate].map(s=>`<span>${mark(s)}${esc(s)}</span>`).join('')}<span class="arrow">›</span></summary>
 <section>${pictures(c)}<details><summary>Replay command and raw evidence</summary><pre>${esc(c.replay)}\n\n${esc(c.evidence)}</pre></details></section></details>`).join('')
 const table=checks=>checks.length?'<div class="cols"><b>Check</b><span>Baseline</span><span>Current</span><span>Candidate</span></div>'+rows(checks):''
 return `<article id="item${i}" ${i?'hidden':''}><header>${esc(r.id)} <span>·</span> ${mark(r.status)} ${esc(r.status)} ${r.lines?' · Line '+esc(r.lines.join(', ')):''}</header>
 <div class="headline">${headline}</div>
 ${leaked?'<p class="advice">Block exports for existing sessions when the plan changes to Free, then test again.</p>':''}
 ${local?`<div class="work" data-requirement="${esc(r.id)}">
 <div class="work-head"><b>Follow-up</b><button class="assign">Assign task</button></div>
 <div class="assigned"></div>
 ${suggestions(r).map(([area,title])=>`<div class="idea"><span class="tag">${esc(area)}</span><span>${esc(title)}</span><button>Assign</button></div>`).join('')}
 </div>`:''}
 <b class="label">Requirement</b><h2>${esc(r.quote.replace(/^R-\d+\. /,''))}</h2>
 ${r.question||r.exclusion?'<p>'+esc(r.question||r.exclusion)+'</p>':''}
 ${r.checks.length?'<p>Select a check to see evidence. Baseline is the earlier version. Candidate is a proposed fix.</p>':''}
 ${table(failed)}
 ${failed.length&&other.length?`<details class="more"><summary>${other.length} ${other.every(c=>tone(c.current)==='good')?'passing':'other'} checks</summary>${table(other)}</details>`:table(other)}</article>`
}
export function render(report,local=false){
 const list=[...report.requirements].sort((a,b)=>['bad','unknown','good'].indexOf(tone(a.status))-['bad','unknown','good'].indexOf(tone(b.status)))
 const hold=report.recommendation?report.recommendation==='Hold':list.some(r=>tone(r.status)==='bad')
 const title=hold?'Hold this release':list.length&&list.every(r=>tone(r.status)==='good')&&!report.stale?'Verified within scope':'Review required'
 const css=readFileSync(new URL('./viewer.css',import.meta.url),'utf8')
 const names={'R-07':'CSV export after downgrade','R-05':'Dashboard speed','R-03':'Archived projects'}
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; ${local?"connect-src 'self';":''} img-src data:; style-src 'unsafe-inline' ${local?"'self'":''}; script-src 'unsafe-inline' ${local?"'self'":''}">
 <title>SpecDrift · ${esc(report.runId)}</title><style>${css}</style>
 ${local?'<link rel="stylesheet" href="/tasks.css"><script type="module" src="/tasks.js"></script>':''}
 <body><header class="bar"><strong><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path fill="#08785d" d="M12 1h13l-8 10H4zM9 15h13l-8 10H1z"/></svg>SpecDrift</strong><a hidden id="runs" href="/#runs">← All runs</a>${local?'<a href="/tasks">Tasks</a>':''}<details class="meta"><summary>Run ${esc(report.runId.slice(0,8))} ⌄</summary><pre>${esc({id:report.runId,source:report.sourceRevision,builds:report.builds,image:report.image,stale:report.stale})}</pre></details></header>
 <main><aside><h1>${title}</h1>
 <p>${list.length} requirements · ${list.reduce((n,r)=>n+r.checks.length,0)} checks</p>
 <nav>${[['all','All'],['bad','Failed'],['unknown','Review'],['good','Passed']].map(([k,n])=>`<button data-filter="${k}" aria-pressed="${k==='all'}" ${k==='all'||list.some(r=>tone(r.status)===k)?'':'disabled'}>${n}</button>`).join('')}</nav>
 ${list.map((r,i)=>`<button class="item" data-tone="${tone(r.status)}" data-ref="item${i}" aria-pressed="${!i}">${mark(r.status)}<span><small>${esc(r.id)} · ${esc(r.status)}</small>${esc(r.exclusion?r.quote.replace(/^R-\d+\. /,''):names[r.id]||r.quote)}</span></button>`).join('')}
 </aside><div class="content">${report.stale?'<p>Inputs changed. Run verification again.</p>':''}${list.map((r,i)=>requirement(r,i,local)).join('')}
 <details class="patch"><summary>Proposed fix <span>${esc(report.verification||'Not attempted')}</span></summary>
 <pre>${esc(report.patch||'No patch available')}</pre><p>SonarQube · ${esc(report.sonar)}</p></details></div></main>
 <script>
 if(location.protocol==="http:" && location.pathname.startsWith("/reports/"))document.getElementById("runs").hidden=false
 const items=document.querySelectorAll('.item'),filters=document.querySelectorAll('[data-filter]')
 function choose(b){for(const item of items){item.setAttribute('aria-pressed',item===b);document.getElementById(item.dataset.ref).hidden=item!==b}}
 for(const b of items)b.onclick=()=>choose(b)
 for(const b of filters)b.onclick=()=>{
 for(const el of filters)el.setAttribute('aria-pressed',el===b)
 for(const item of items)item.hidden=b.dataset.filter!=='all'&&item.dataset.tone!==b.dataset.filter
 choose(document.querySelector('.item:not([hidden])'))
 }
 </script></body></html>`
}
export function build(dir){
 const html=render(JSON.parse(readFileSync(join(dir,'report.json'),'utf8')))
 writeFileSync(join(dir,'index.html'),html)
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)build(inside(process.argv[2]))
