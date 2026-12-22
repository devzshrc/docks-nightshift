import pathlib,subprocess,json,sys
base=pathlib.Path(__file__).parent
lines=(base/'requirements.md').read_text().splitlines()
out=pathlib.Path('.specdrift/django100');out.mkdir(exist_ok=True,parents=True)
assert len(lines)==100
for start in range(0,100,25):
 path=out/f'{start}.py'
 if path.exists():continue
 prompt="""No tools. Generate actual executable Python acceptance tests for Django 5.2 checked out at repository root on Python 3.12 with asgiref and sqlparse. Return ONLY Python source, no markdown, no top-level imports. One independent function def test_N(): per numbered requirement with exact integer N, each imports its own required Django objects locally. Harness already calls settings.configure(USE_I18N=False,SECRET_KEY='test',DEFAULT_CHARSET='utf-8') and django.setup(). Use actual calls, at least one meaningful assert per function; for expected exceptions use with unittest.TestCase().assertRaises(SpecificError): with local import unittest. No filesystem, no network, no shell, no pip, no other libraries. No shared helpers. Concise. Requirements:\n"""+'\n'.join(f'{i+1}. {lines[i]}' for i in range(start,start+25))
 p=subprocess.run(['tirion','--deny-tool','*','--prompt',prompt],capture_output=True,text=True,cwd=out,timeout=240)
 print(start,p.returncode,p.stderr[-220:],flush=True)
 if p.returncode:sys.exit(1)
 path.write_text(p.stdout.strip().removeprefix('```python').removesuffix('```').strip()+'\n')
