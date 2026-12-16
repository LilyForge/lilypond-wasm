"""Stage real SVG outputs for a same-browser visual comparison, no external assets."""
import json, shutil, sys
from pathlib import Path
corpus, evidence, out = map(Path,sys.argv[1:])
out.mkdir(parents=True,exist_ok=False)
cases=[]
for case in json.loads((corpus/'corpus.json').read_text()):
    if case['expect']=='error':continue
    case_id=case['id']
    names=sorted(p.name for p in (evidence/'native'/case_id/'svg').glob('*.svg'))
    if not names:raise ValueError(f'No native SVG for {case_id}')
    for engine in ('native','candidate','reference'):
        origin=evidence/engine/case_id/'svg'
        if sorted(p.name for p in origin.glob('*.svg'))!=names:
            raise ValueError(f'SVG page inventory differs: {engine}/{case_id}')
        dest=out/'scores'/engine/case_id;dest.mkdir(parents=True)
        for name in names:shutil.copyfile(origin/name,dest/name)
    cases.append(dict(id=case_id,pages=names))
(out/'cases.json').write_text(json.dumps(cases))
