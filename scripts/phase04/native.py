"""Compile the same trusted fixture corpus using the pinned native executable."""
import hashlib, json, os, subprocess, sys, time
from pathlib import Path
native, corpus, out = map(Path, sys.argv[1:])
rows = []
for case in json.loads((corpus/'corpus.json').read_text()):
    project = corpus/'fixtures'/case['id']
    for fmt in case['formats']:
        dest = out/'native'/case['id']/fmt
        dest.mkdir(parents=True, exist_ok=True)
        args = {'svg':['-dbackend=svg','--svg'], 'pdf':['-dbackend=cairo','--pdf'],
                'midi':['-dbackend=svg','--svg','-dno-print-pages']}[fmt]
        start = time.monotonic()
        result = subprocess.run([str(native), '-dno-point-and-click', '-o', str(dest/'score'), *args, case['entry']],
                                cwd=project, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=180)
        row = dict(kind='compile', engine='native', fixture=case['id'], format=fmt,
                   scenario='native-fresh-process', elapsedMs=(time.monotonic()-start)*1000,
                   exitCode=result.returncode, logs=result.stdout.decode(errors='replace').splitlines(),
                   outputs=[dict(path=p.name, bytes=p.stat().st_size, sha256=hashlib.sha256(p.read_bytes()).hexdigest())
                            for p in sorted(dest.iterdir()) if p.is_file()])
        (dest/'result.json').write_text(json.dumps(row, indent=2))
        rows.append(row)
(out/'native.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in rows))
