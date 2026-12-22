import {hash} from './runner.js';
import {checks,scrub} from './contract.js';

export function verdict(pair) {
  if (!pair.some(Boolean)) return 'Untested';
  if (pair.some(r=>!r || r.status==='Blocked')) return 'Blocked';
  if (pair.every(r=>r.status==='Pass')) return 'Pass';
  if (pair.every(r=>r.status==='Fail') && JSON.stringify(pair[0].observed)===JSON.stringify(pair[1].observed)) return 'Fail';
  return 'Inconsistent';
}
function compare(a,b) {
  if (![a,b].every(s=>['Pass','Fail'].includes(s))) return 'Comparison unavailable';
  if (a==='Pass') return b==='Fail'?'Regression':'Still passing';
  return b==='Fail'?'Existing defect':'Recovered';
}
export function report(runId,pin,get,stale=false) {
  const repair = get('repair');
  const requirements = pin.rows.map(row=>{
    const {id,question} = row;
    const exclusion = pin.excluded[id];
    const list = Object.entries(checks[id]??{}).map(([key,name])=>{
      const observations = {};
      const result = {};
      for (const build of ['baseline','current','candidate']) {
        const pair = [1,2].map(n=>get(`${id}-${build}-${n}`)?.results[key]);
        observations[build] = pair;
        result[build] = verdict(pair);
      }
      const evidence = Object.entries(observations).flatMap(([build,pair])=>pair.map((r,i)=>r && `${build} #${i+1}: ${JSON.stringify(r.observed)} ${r.screenshot??''}`)).filter(Boolean).join('\n');
      const scenario = `${id}-${key}`;
      return {name,scenario,...result,change:compare(result.baseline,result.current),evidence,observations,replay:`npm run specdrift -- replay --run ${runId} --scenario ${scenario}`};
    });
    const statuses = list.map(c=>c.current);
    const status = exclusion?'Excluded':question?'Needs clarification':statuses.includes('Fail')?'Failed':
      statuses.includes('Inconsistent')?'Inconsistent':statuses.includes('Blocked')?'Blocked':
      !list.length || statuses.includes('Untested')?'Untested':'Passed';
    return {id,quote:scrub(row.quote),lines:row.citations.map(c=>c.line),status,question,exclusion,checks:list,passed:list.filter(c=>c.current==='Pass').length};
  });
  const scope = requirements.filter(r=>r.status!=='Excluded');
  const recommendation = scope.some(r=>r.id==='R-07' && r.status==='Failed')?'Hold':
    stale || !scope.length || scope.some(r=>r.status!=='Passed')?'Review required':'Verified within scope';
  const candidate = scope.flatMap(r=>r.checks.map(c=>c.candidate));
  const verification = !repair?.policy ? repair?.status??'Not attempted' : candidate.includes('Fail')?'Rejected':
    candidate.length && candidate.every(v=>v==='Pass')?'Verified within tested scope':'Unverified';
  return {runId,requirements,recommendation,verification,patch:repair?.patch??'',stale,sourceRevision:pin.revision,
    counts:{source:requirements.length,inScope:scope.length,passed:scope.filter(r=>r.status==='Passed').length,
      scenarios:scope.reduce((n,r)=>n+r.checks.length,0),excluded:requirements.length-scope.length},
    image:pin.image,contract:pin.contract,builds:{...pin.builds,...(repair?.policy?{candidate:hash(pin.server+repair.policy)}:{})},
    profile:'workspace',seed:7,sonar:'Unavailable for candidate revision'};
}
