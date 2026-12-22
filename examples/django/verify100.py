"""Submit Tirion-generated Python checks to SpecDrift. Run from repo root."""
import ast,json,pathlib,urllib.request as u
base=pathlib.Path(__file__).parent
work=pathlib.Path('.specdrift/django100')
host='http://127.0.0.1:4173'
def api(route,data):
 req=u.Request(host+'/api/'+route,data=json.dumps(data).encode(),headers={'Origin':host,'Content-Type':'application/json'})
 try:return json.load(u.urlopen(req,timeout=120))
 except u.HTTPError as error:raise RuntimeError(error.read()) from error
source=(base/'requirements.md').read_text()
scripts={}
for start in range(0,100,25):
 code=(work/f'{start}.py').read_text()
 for fn in ast.parse(code).body:
  assert isinstance(fn,ast.FunctionDef) and not fn.decorator_list
  i=int(fn.name.removeprefix('test_'))
  assert start<i<=start+25 and i not in scripts and fn.name=='test_'+str(i)
  nodes=list(ast.walk(fn))
  assert any(isinstance(n,ast.Assert) or getattr(n,'attr','')=='assertRaises' for n in nodes),i
  for n in nodes:
   if isinstance(n,(ast.Import,ast.ImportFrom)):
    for name in ([n.module] if isinstance(n,ast.ImportFrom) else [a.name for a in n.names]):
     assert name.split('.')[0] in {'django','datetime','unittest','json','urllib','decimal','re','html','email','zoneinfo','time'},name
   if isinstance(n,ast.Name):assert n.id not in ('open','exec','eval','__import__','compile','exit','quit')
  body=ast.get_source_segment(code,fn)
  assert 'django.' in body and '\nSD_END' not in body
  scripts[i]="""python - <<'SD_END'
import django
from django.conf import settings
settings.configure(USE_I18N=False, SECRET_KEY='test', DEFAULT_CHARSET='utf-8')
django.setup()
print(django.get_version(), django.__file__)
"""+body+f"""
try:
    test_{i}()
except AssertionError as exc:
    print('Assertion mismatch', str(exc))
    print('SD_FAIL')
    raise SystemExit(42)
print('SD_PASS')
SD_END"""
assert len(scripts)==100
plan=api('plan',dict(repo='django/django',head='9e7cc2b628fe8fd3895986af9b7fc9525034c1b0',name='Django 5.2 · 100 Tirion checks',image='specdrift-django:5.2',source=source,ai=False))
assert len(plan['rows'])==100
result=api('start',dict(token=plan['token'],approved=True,repair=False,scripts=[scripts[i] for i in range(1,101)]))
print(result)
(work/'run').write_text(result['id'])
