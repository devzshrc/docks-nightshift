from pathlib import Path
import json, collections, datetime
run=Path('.specdrift/django100/run').read_text().strip()
folder=Path('runs')/run
report=json.loads((folder/'report.json').read_text())
events=[json.loads(s) for s in (folder/'events.jsonl').read_text().splitlines()]
rows=report['requirements']
print(run,collections.Counter(r['status'] for r in rows),events[-1]['elapsedMs'])
if events[-1]['stage']=='reporter':
 trials=[e['trialId'] for e in events if e['status'] in ('completed','blocked')]
 assert len(set(trials))==len(trials)==200
 lines=['# Django 5.2 · Tirion acceptance check audit','',f"Commit `{report['builds']['current']}` · {len(trials)} isolated trials · {events[-1]['elapsedMs']/1000:.1f} seconds",'','| ID | Requirement | Attempt 1 | Attempt 2 | Verdict |','|---|---|---|---|---|']
 for r in rows:
  c=r['checks'][0]
  a,b=json.loads(c['evidence'])['current']
  lines.append(f"| {r['id']} | {r['quote']} | {a['status']} | {b['status']} | {r['status']} |")
  if r['status']!='Passed':print(r['id'],r['quote'],a['observed'][-350:])
 (folder/'audit.md').write_text('\n'.join(lines)+'\n')
