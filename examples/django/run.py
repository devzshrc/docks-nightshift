import urllib.request as u,json,time,sys
host='http://127.0.0.1:4173'
def api(path,data=None):
 try:return json.load(u.urlopen(u.Request(host+'/api/'+path,data=json.dumps(data).encode() if data else None,headers={'Origin':host,'Content-Type':'application/json'}),timeout=110))
 except u.HTTPError as e:print(e.read());raise
tests=[
('An ISO leap day must parse to February 29, 2024.',"from django.utils.dateparse import parse_date\nx=parse_date('2024-02-29')\nok=str(x)=='2024-02-29'"),
('Formatting a duration must preserve days and fractional seconds.',"from datetime import timedelta\nfrom django.utils.duration import duration_string\nx=duration_string(timedelta(days=2,seconds=65,microseconds=123456))\nok=x=='2 00:01:05.123456'"),
('MultiValueDict must preserve all values and return the last on a direct lookup.',"from django.utils.datastructures import MultiValueDict\nd=MultiValueDict({'tag':['a','b']})\nx=(d['tag'],d.getlist('tag'))\nok=x==('b',['a','b'])")]
p=api('plan',dict(repo='django/django',head='5.2',name='Django 5.2 · Core utilities',image='specdrift-django:5.2',source='\n'.join(t[0] for t in tests),ai=False))
print(p['builds'],p['token'],flush=True)
scripts=["python - <<'PYTHON'\nimport django\nprint(django.__file__,django.get_version())\n"+t[1]+"\nprint(repr(x))\nprint('SD_PASS' if ok else 'SD_FAIL')\nraise SystemExit(0 if ok else 42)\nPYTHON" for t in tests]
r=api('start',dict(token=p['token'],approved=True,repair=False,scripts=scripts))
print(r,flush=True)
while True:
 time.sleep(2);d=api('runs/'+r['id'])
 if d['status']!='running':break
print(d['status'],d['error'])
for q in d['report']['requirements']:print(q['status'],q['checks'][0]['evidence'][:380])
