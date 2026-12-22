from pathlib import Path
import json,urllib.request as u,sys
base=Path(__file__).parent
host='http://127.0.0.1:4173'
def api(path,data):
 req=u.Request(host+'/api/'+path,data=json.dumps(data).encode(),headers={'Origin':host,'Content-Type':'application/json'})
 try:return json.load(u.urlopen(req,timeout=90))
 except u.HTTPError as e:raise RuntimeError(e.read()) from e
code=(base/'generated.txt').read_text().strip()[1:-1].strip()
tests=[a.strip().rstrip(',') for a in code.replace('\n  async ({','\n@@async ({').split('@@')]
assert len(tests)==6
scripts=[(base/'fixture.sh').read_text().replace('TEST_BODY',body) for body in tests]
if 'pilot' in sys.argv:
 Path('.specdrift/kb.sh').write_text(scripts[0])
else:
 p=api('plan',dict(repo='kanboard/kanboard',head='07779a0cd9b6e087839e807f960b8a5a0b3a1866',name='Kanboard · Browser and API',image='sd-kanboard:1',source=(base/'requirements.md').read_text(),ai=False))
 r=api('start',dict(token=p['token'],approved=True,repair=False,scripts=scripts))
 print(r);Path('.specdrift/kb-run').write_text(r['id'])
