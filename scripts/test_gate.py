"""Exercise the actual gate with anonymous commits in a disposable local repo."""
import json,os,shutil,sys,tempfile,subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from gate import CHANGE,IMAGE_BYTES,IMAGE,validate,git,main
from build_fixture import build

def commit():
    git('add','-A')
    git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture')
    return git('rev-parse','HEAD').decode().strip()

def reject(fn):
    try: fn()
    except (ValueError,subprocess.CalledProcessError): return
    raise AssertionError('Gate incorrectly accepted fixture')

with tempfile.TemporaryDirectory() as d:
    for name in ('data','scripts'): shutil.copytree(name,Path(d,name),ignore=shutil.ignore_patterns('__pycache__'))
    os.chdir(d)
    git('init','-q','-b','staging')
    pic=Path(IMAGE)
    pic.parent.mkdir(parents=True)
    f=Path('data/site.json')
    old=f.read_bytes()
    root=commit()
    git('update-ref','refs/remotes/origin/staging',root)
    os.environ.update(GITHUB_SHA=root,GITHUB_EVENT_NAME='push',GITHUB_REF='refs/heads/staging',GITHUB_REPOSITORY='haidn-BHLD/minh-hai-admin-staging',RUNNER_TEMP=d)
    main()
    def clean():
        shutil.rmtree('_site')
        Path('artifact.tar').unlink()
    clean()
    f.write_text(json.dumps(CHANGE,ensure_ascii=False,separators=(',',':'))+'\n')
    pic.write_bytes(IMAGE_BYTES)
    candidate=commit()
    pic.unlink()
    f.write_bytes(old)
    restore=commit()
    negatives=[]
    for path,value in [(f,'<html>'),(f,'{"__proto__":1}'),(f,'{"title":"secret=invalid"}'),(pic,'invalid'),(Path('scripts/gate.py'),'changed')]:
        git('checkout','-q','--detach',root)
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(value)
        negatives.append(commit())
    git('checkout','-q','--detach',root)
    for n in negatives: reject(lambda:validate(root,root,n))
    reject(lambda:validate(root,root,restore))
    for base,sha in [(root,candidate),(candidate,restore)]:
        git('update-ref','refs/remotes/origin/content-staging',sha)
        os.environ.update(GITHUB_EVENT_NAME='repository_dispatch',BASE=base,CANDIDATE=sha)
        main()
        assert Path('_site/sample.png').exists()==(sha==candidate)
        assert sha in Path('_site/index.html').read_text()
        clean()
    Path('data/categories.json').write_text('{"categories":[]}')
    reject(build)
    print('PASS: trusted build, publication, reverse commit, wrong base, content, media, scope, relations')
