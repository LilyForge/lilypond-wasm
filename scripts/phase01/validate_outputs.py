"""Independent XML/PDF structural validation for real smoke outputs."""
from pathlib import Path
import subprocess, sys
import xml.etree.ElementTree as ET
if sys.argv[1]=='--midi':
    root=Path(sys.argv[2]); files=sorted(list(root.glob('*.midi'))+list(root.glob('*.mid')))
    if not files: raise SystemExit('No MIDI outputs')
    for p in files:
        data=p.read_bytes()
        if len(data)<14 or data[:4]!=b'MThd' or int.from_bytes(data[4:8],'big')!=6: raise SystemExit(f'Invalid MIDI header {p}')
        n=int.from_bytes(data[10:12],'big');offset=14
        if not n: raise SystemExit(f'No MIDI tracks {p}')
        for _ in range(n):
            if offset+8>len(data) or data[offset:offset+4]!=b'MTrk': raise SystemExit(f'Invalid MIDI track {p}')
            size=int.from_bytes(data[offset+4:offset+8],'big');offset+=8+size
            if size<4 or offset>len(data) or data[offset-3:offset]!=b'\xff\x2f\x00': raise SystemExit(f'Invalid MIDI track end {p}')
        if offset!=len(data): raise SystemExit(f'Unexpected MIDI trailing bytes {p}')
    print('Independent MIDI structure PASS',root);raise SystemExit(0)
root=Path(sys.argv[1])
for fmt in ('svg','pdf'):
    files=list((root/fmt).glob('*.'+fmt))
    if not files: raise SystemExit(f'No {fmt} outputs')
    for p in files:
        if fmt=='svg':
            tree=ET.parse(p).getroot()
            if tree.tag!='{http://www.w3.org/2000/svg}svg' or not len(tree): raise SystemExit(f'Invalid SVG {p}')
        else:
            output=subprocess.check_output(['pdfinfo',str(p)],text=True)
            if not any(line.startswith('Pages:') and int(line.split(':')[1])>0 for line in output.splitlines()): raise SystemExit(f'Empty PDF {p}')
print('Independent SVG/PDF structure PASS',root)
