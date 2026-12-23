export const areas = ['UI','Backend','Database','Performance','QA','Product','Other']
export const states = ['To do','In progress','Done']

export function category(text) {
  const rules = [
    ['Database',/\b(sql|queries|query|schema|migration|database|index|table|postgres|sqlite)\b/i],
    ['Performance',/\b(latency|quickly|speed|load time|performance|slow)\b/i],
    ['UI',/\b(ui|css|layout|button|form|screen|modal|mobile|display|frontend|dashboard)\b/i],
    ['Backend',/\b(api|endpoint|export|access|permissions?|session|server|auth|403|401)\b/i],
    ['QA',/\b(test|coverage|fixture)\b/i]
  ]
  return rules.find(([,pattern])=>pattern.test(text))?.[0] ?? 'Product'
}

export function suggestions(r) {
  const failed=r.checks.filter(c=>/^(fail(ed)?|regression)$/i.test(c.current))
  const result=[]
  for(const c of failed){
    if(c.name.startsWith('Existing member: first export') && c.observations?.current?.some(o=>o.observed?.downloads?.length)){
      result.push(['Backend','Check the current plan before allowing each CSV export.'],
        ['UI','Disable CSV export for signed-in members when the plan changes to Free.'],
        ['QA','Retest the downgrade with an existing session and a separate Pro workspace.'])
    }else result.push([category(c.name+' '+r.quote),'Investigate the failed check — '+c.name])
  }
  if(!result.length && !/^pass(ed)?$/i.test(r.status))
    result.push([category(r.quote),r.question || 'Review coverage for '+r.quote])
  return result
}
