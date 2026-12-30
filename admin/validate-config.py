"""Mirrors the rules Sveltia enforces. Fails loudly instead of at /admin/."""
import yaml,sys,collections,re
c=yaml.safe_load(open('admin/config.yml',encoding='utf-8'))
STRINGY={'string','text','markdown','select','image','file','datetime','hidden',None}
NAME=re.compile(r'^[A-Za-z0-9_-]+$')
bad=[]
def walk(fs,p):
    names=[f.get('name') for f in fs if isinstance(f,dict)]
    for n,k in collections.Counter(names).items():
        if k>1: bad.append(f'{p}: duplicate field name {n!r}')
    for f in fs:
        if not isinstance(f,dict): continue
        q=f'{p}/{f.get("name")}'
        if not f.get('name') or not NAME.match(str(f['name'])): bad.append(f'{q}: illegal field name')
        if f.get('widget') in STRINGY:
            for key in ('label','default','hint'):
                if key in f and f[key] is not None and not isinstance(f[key],str):
                    bad.append(f'{q}: {key} is {type(f[key]).__name__}, must be a string')
        o=f.get('options')
        if isinstance(o,list) and o:
            kinds={type(x).__name__ for x in o}
            if len(kinds)>1: bad.append(f'{q}: options mix {kinds}')
            for x in o:
                if isinstance(x,dict) and not ({'label','value'} <= set(x)):
                    bad.append(f'{q}: option missing label/value')
        if isinstance(f.get('fields'),list): walk(f['fields'],q)
        if isinstance(f.get('field'),dict): walk([f['field']],q)
seen=collections.Counter()
for col in c['collections']:
    seen[col['name']]+=1
    for fl in col.get('files',[]):
        seen[(col['name'],fl['name'])]+=1
        walk(fl.get('fields',[]),f'{col["name"]}/{fl["name"]}')
    if isinstance(col.get('fields'),list): walk(col['fields'],col['name'])
for k,v in seen.items():
    if v>1: bad.append(f'duplicate collection/file id {k!r}')

# Fields marked required but empty in the live data make the CMS report
# "N entries are missing" and block saving.
import json, os
def _req(f): return f.get('required', True) is not False
def _scan(data, fields, src, out):
    for f in fields:
        if not isinstance(f, dict) or not isinstance(data, dict): continue
        v = data.get(f.get('name'))
        if _req(f) and (v is None or v == ''):
            out[f'{src}: {f.get("name")}'] = out.get(f'{src}: {f.get("name")}', 0) + 1
        if isinstance(f.get('fields'), list):
            if isinstance(v, dict): _scan(v, f['fields'], src, out)
            elif isinstance(v, list):
                for it in v:
                    if isinstance(it, dict): _scan(it, f['fields'], src, out)
missing = {}
for col in c['collections']:
    for fl in col.get('files', []):
        pth = fl.get('file')
        if pth and os.path.exists(pth):
            _scan(json.load(open(pth, encoding='utf-8')), fl.get('fields', []), fl['name'], missing)
for k, n in missing.items():
    bad.append(f'{k}: required but empty in {n} record(s) -> set required: false')

print(f'  CMS config problems: {len(bad)}')
for b in bad[:20]: print('   ',b)
sys.exit(1 if bad else 0)
