"""Staging-only restricted data renderer. Never execute code from content revisions."""
import hashlib, html, json, os, pathlib, re, subprocess, unicodedata
from pathlib import Path

def require(ok):
    if not ok:
        raise ValueError("Rejected staging data or build reference")

def unique(items):
    require(len(items)==len(dict(items)))
    return dict(items)

def text(value):
    require(isinstance(value,str) and 0<len(value.strip())<=160)
    require(all(unicodedata.category(c)[0]!='C' and c not in '<>{}\\' for c in value))
    require(not re.search(r'(?:https?:|javascript:|data:|github_pat_|gh[pousr]_|private key|bearer |password|token[=:]|secret[=:])',value,re.I))
    return html.escape(value)

def build(content_sha=None,picture=False):
    sha=os.environ['GITHUB_SHA']
    require(re.fullmatch('[0-9a-f]{40}',sha) and os.environ.get('GITHUB_REPOSITORY')=='haidn-BHLD/minh-hai-admin-staging')
    require(subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==sha)
    trusted=sha
    sha=content_sha or trusted
    require(re.fullmatch('[0-9a-f]{40}',sha))
    def load(key):
        f=Path('data',key+'.json')
        require(f.is_file() and not f.is_symlink() and f.stat().st_size<16384)
        return json.loads(f.read_text(encoding='utf8'),object_pairs_hook=unique)
    def indexed(key,fields):
        raw=load(key)
        require(type(raw)==dict and set(raw)=={key} and type(raw[key])==list and len(raw[key])<=40)
        out={}
        for row in raw[key]:
            require(type(row)==dict and set(row)==fields)
            k=row['id']
            require(type(k)==str and re.fullmatch('[a-z][a-z0-9-]{0,31}',k) and k not in out and k not in ['constructor','prototype'])
            text(row['name'])
            out[k]=row
        return out
    site=load('site')
    require(type(site)==dict and set(site)=={'title','description'})
    categories=indexed('categories',{'id','name'})
    products=indexed('products',{'id','name','categories'})
    cards=[]
    for product in products.values():
        ids=product['categories']
        require(type(ids)==list and 0<len(ids)==len(set(ids)) and set(ids)<=categories.keys())
        cards.append('<li>'+text(product['name'])+' · '+', '.join(text(categories[k]['name']) for k in ids)+'</li>')
    result=('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">'
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\'; base-uri \'none\'; form-action \'none\'">'
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin Studio · Staging</title>'
        '<main><strong>MÔI TRƯỜNG THỬ NGHIỆM</strong><h1>'+text(site['title'])+'</h1><p>'+text(site['description'])+'</p><ul>'+
        ''.join(cards)+'</ul>'+('<img src="sample.png" width="96" height="64" alt="Ảnh mẫu thử nghiệm">' if picture else '')+'<p>Phiên bản <code>'+sha+'</code></p></main></html>')
    out=Path('_site')
    out.mkdir()
    (out/'index.html').write_text(result,encoding='utf8')
    (out/'version.json').write_text(json.dumps(dict(environment='staging',sha=sha,trusted_sha=trusted,image=picture,html_sha256=hashlib.sha256(result.encode()).hexdigest())))
if __name__=='__main__':
    build()
