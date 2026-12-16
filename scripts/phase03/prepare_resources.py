"""Materialize original pinned resource fixture; no dependencies beyond Python."""
import base64, hashlib, json, shutil, sys
from pathlib import Path
src=Path(__file__).resolve().parents[2]/'tests/phase03/fixtures/resources'
dst=Path(sys.argv[1])
dst.mkdir(parents=True,exist_ok=False)
shutil.copyfile(src/'main.ly',dst/'main.ly')
(dst/'assets').mkdir()
shutil.copyfile(src/'helpers.scm',dst/'assets/helpers.scm')
for name, row in json.loads((src/'binary.json').read_text()).items():
    path=dst/name
    if path.parent!=dst/'assets' or path.suffix not in ('.ttf','.png'):
        raise ValueError(f'Unexpected resource path {name}')
    data=base64.b64decode(row['base64'],validate=True)
    if hashlib.sha256(data).hexdigest()!=row['sha256']:
        raise ValueError(f'Fixture digest mismatch {name}')
    path.write_bytes(data)
print('Verified original font and PNG fixtures')
