"""Run only from trusted staging HEAD. Read candidate blobs, never check them out."""
import base64, hashlib, json, os, re, subprocess, sys, tarfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_content_scope import check, git, OID
from build_fixture import build, require

IMAGE='assets/products/sample.png'
ALLOWED={'data/site.json', IMAGE}
CHANGE={'title':'Trang thử nghiệm Admin Studio','description':'Bản thử xuất bản nội dung và ảnh từ Minh Hải Admin Studio.'}
IMAGE_BYTES=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAA3ElEQVR42u3Zuw0CUQxFwe2EVqAdqqBTWiFFLOzP9go9j+T4BBNeT5fb/dg9H9f5Ha79bX8CVALURAdQDVAfHUAFQK10AGUDddMBlArUUAdQHlBPHUBJQG11AGUAddYBFAZqrgMoBkQHUACIDqAAEB1AASA6gAJAdAAFgOgACgDRARQAogMoAEQHUACIDqBsIDrvfUA7geh89AHtAaIz7wPaDETnax/QNiA6v/qANgDRWegDWgOis9wHdBbQqLMJoFOABl7dANUDjT3aAioGGn7zB1QJ1OFlBGil/wIsRk+aagkA8AAAAABJRU5ErkJggg==',validate=True)

def read(sha,path):
    target=sha+':'+path
    require(int(git('cat-file','-s',target))<=16384)
    return git('cat-file','blob',target)

def validate(trusted,base,sha):
    require(all(OID.fullmatch(k) for k in [trusted,base,sha]))
    require(git('rev-parse','HEAD').decode().strip()==trusted)
    require(not check(base,sha))
    subprocess.run(['git','merge-base','--is-ancestor',trusted,base],check=True)
    for rev in [base,sha]:
        paths=git('diff','--no-renames','--name-only','-z',trusted,rev,'--').split(b'\0')[:-1]
        # Pin catalog, dependencies, workflows, scripts and all unrelated paths.
        require({p.decode() for p in paths}<=ALLOWED)
        for key in ALLOWED:
            entry=git('ls-tree',rev,'--',key)
            if entry: require(entry.startswith(b'100644 blob '))
        picture=bool(git('ls-tree',rev,'--',IMAGE))
        if picture:
            require(read(rev,IMAGE)==IMAGE_BYTES)
            require(read(rev,'data/site.json')==(json.dumps(CHANGE,ensure_ascii=False,separators=(',',':'))+'\n').encode())
        else:
            require(read(rev,'data/site.json')==read(trusted,'data/site.json'))
    return read(sha,'data/site.json'), picture

def main():
    trusted=os.environ['GITHUB_SHA']
    sha=trusted
    picture=False
    event=os.environ['GITHUB_EVENT_NAME']
    require(os.environ['GITHUB_REF']=='refs/heads/staging' and OID.fullmatch(trusted))
    require(git('rev-parse','origin/staging').decode().strip()==trusted)
    if event=='repository_dispatch':
        sha=os.environ['CANDIDATE']
        require(OID.fullmatch(sha) and git('rev-parse','origin/content-staging').decode().strip()==sha)
        site,picture=validate(trusted,os.environ['BASE'],sha)
        Path('data/site.json').write_bytes(site)
    else:
        require(event=='push')
    build(sha,picture)
    files=['index.html','version.json']
    if picture:
        files.append('sample.png')
        Path('_site/sample.png').write_bytes(IMAGE_BYTES)
    root=Path('_site')
    require(set(p.name for p in root.iterdir())==set(files))
    manifest=json.loads((root/'version.json').read_bytes())
    require(manifest['sha']==sha and manifest['trusted_sha']==trusted and
            manifest['html_sha256']==hashlib.sha256((root/'index.html').read_bytes()).hexdigest())
    archive=Path(os.environ['RUNNER_TEMP'])/'artifact.tar'
    with tarfile.open(archive,'x',format=tarfile.USTAR_FORMAT) as tar:
        for name in files:
            f=root/name
            require(f.is_file() and not f.is_symlink())
            tar.add(f,arcname='./'+name,recursive=False)
    with tarfile.open(archive,'r:') as tar:
        require(tar.getnames()==['./'+n for n in files])
        for member in tar:
            require(member.isfile() and tar.extractfile(member).read()==(root/member.name).read_bytes())
    print('Verified content SHA',sha,'trusted gate',trusted,'artifact SHA256',hashlib.sha256(archive.read_bytes()).hexdigest())

if __name__=='__main__': main()
