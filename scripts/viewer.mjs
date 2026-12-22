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
   return `<details><summary>${esc(name)} · First observation</summary><img width="100%" alt="${esc(name)} browser evidence" src="data:image/png;base64,${bytes.toString('base64')}"></details>`
  }catch{return 'Screenshot unavailable'}
 }).join('')
}
function mark(s){
 const key=tone(s)
 const path={bad:'M7 7l6 6M13 7l-6 6',good:'M5.5 10l3 3 6-6',unknown:'M10 5v6m0 3v.2'}[key]
 return `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" class="${key}"><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="${path}" stroke="white" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`
}
function requirement(r,i){
 const rows=r.checks.map(c=>`<details class="trial ${tone(c.current)}"><summary><span>${esc(c.name)}<small>${esc(c.change)}</small></span>${[c.baseline,c.current,c.candidate].map(s=>`<span>${mark(s)}${esc(s)}</span>`).join('')}<span class="arrow">›</span></summary>
 <section><b>Inspect evidence</b><pre>${esc(c.replay)}\n\n${esc(c.evidence)}</pre>${pictures(c)}</section></details>`).join('')
 return `<article id="item${i}" ${i?'hidden':''}><header>${esc(r.id)} <span>·</span> ${mark(r.status)} ${esc(r.status)} ${r.lines?' · Line '+esc(r.lines.join(', ')):''}</header>
 <h2>${esc(r.quote.replace(/^R-\d+\. /,''))}</h2>
 ${r.question||r.exclusion?'<p>'+esc(r.question||r.exclusion)+'</p>':''}
 ${rows?'<div class="cols"><b>Verification checks</b><span>Baseline</span><span>Current</span><span>Candidate</span></div>'+rows:''}</article>`
}
export function render(report){
 const list=[...report.requirements].sort((a,b)=>['bad','unknown','good'].indexOf(tone(a.status))-['bad','unknown','good'].indexOf(tone(b.status)))
 const hold=report.recommendation?report.recommendation==='Hold':list.some(r=>tone(r.status)==='bad')
 const title=hold?'Hold this release':list.length&&list.every(r=>tone(r.status)==='good')&&!report.stale?'Verified within scope':'Review required'
 const css=readFileSync(new URL('./viewer.css',import.meta.url),'utf8')
 const names={'R-07':'CSV export after downgrade','R-05':'Dashboard speed','R-03':'Archived projects'}
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
 <title>SpecDrift · ${esc(report.runId)}</title><style>${css}</style>
 <body><header class="bar"><strong><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path fill="#08785d" d="M12 1h13l-8 10H4zM9 15h13l-8 10H1z"/></svg>SpecDrift</strong><span>Release review</span><details class="meta"><summary>Run ${esc(report.runId.slice(0,8))} ⌄</summary><pre>${esc({id:report.runId,source:report.sourceRevision,builds:report.builds,image:report.image,stale:report.stale})}</pre></details></header>
 <main><aside><h1>${title}</h1>
 <p>${list.length} requirements · ${list.reduce((n,r)=>n+r.checks.length,0)} checks</p>
 <nav>${[['all','All'],['bad','Failed'],['unknown','Review'],['good','Passed']].map(([k,n])=>`<button data-filter="${k}" aria-pressed="${k==='all'}" ${k==='all'||list.some(r=>tone(r.status)===k)?'':'disabled'}>${n}</button>`).join('')}</nav>
 ${list.map((r,i)=>`<button class="item" data-tone="${tone(r.status)}" data-ref="item${i}" aria-pressed="${!i}">${mark(r.status)}<span><small>${esc(r.id)}</small>${esc(r.exclusion?r.quote.replace(/^R-\d+\. /,''):names[r.id]||r.quote)}</span></button>`).join('')}
 </aside><div class="content">${report.stale?'<p>Inputs changed. Run verification again.</p>':''}${list.map((r,i)=>requirement(r,i)).join('')}
 <details class="patch"><summary>Candidate patch <span>${esc(report.verification||'Not attempted')}</span></summary>
 <pre>${esc(report.patch||'No patch available')}</pre><p>SonarQube · ${esc(report.sonar)}</p></details></div></main>
 <script>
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
