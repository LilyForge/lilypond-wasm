"""Compare two clean build manifests. A nonidentical digest is an explicit FAIL."""
import argparse,json,sys
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__);p.add_argument('first',type=Path);p.add_argument('second',type=Path);a=p.parse_args()
def manifest(root):
    return {r['path']:r['sha256'] for r in json.loads((root/'candidate/dist/manifest.json').read_text())['files']}
a1,a2=manifest(a.first),manifest(a.second)
diffs={k:{'first':a1.get(k),'second':a2.get(k)} for k in sorted(a1.keys()|a2.keys()) if a1.get(k)!=a2.get(k)}
print(json.dumps({'byteIdentical':not diffs,'differences':diffs},indent=2));sys.exit(bool(diffs))
