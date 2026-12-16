"""Native page names, page count, embedded image and font verification."""
import base64, json, re, subprocess, sys
from pathlib import Path
import xml.etree.ElementTree as ET
root=Path(sys.argv[1])
svgs=sorted((root/'resources-svg').glob('*.svg'))
pdfs=sorted((root/'resources-pdf').glob('*.pdf'))
assert len(svgs)>=3 and len(pdfs)==1, 'Expected multipage bookpart outputs'
png=base64.b64encode((root/'resources-project/assets/é image.png').read_bytes()).decode()
assert any(png in re.sub(r'\s+','',p.read_text()) for p in svgs), 'Native SVG missing embedded PNG'
for p in svgs:
    assert ET.parse(p).getroot().tag=='{http://www.w3.org/2000/svg}svg'
info=subprocess.check_output(['pdfinfo',str(pdfs[0])],text=True)
pages=int(re.search(r'^Pages:\s*(\d+)',info,re.M).group(1))
assert pages==len(svgs), 'Native SVG/PDF page counts differ'
fontlist=subprocess.check_output(['pdffonts',str(pdfs[0])],text=True)
assert 'LilyForgeFixture' in fontlist, 'Native PDF missing custom font'
for d in ('resources-svg','resources-pdf'):
    assert 'PHASE03_FONT=' in (root/d/'compile.log').read_text(), 'No native font selection marker'
(root/'resources-expected.json').write_text(json.dumps({'svgNames':[p.name for p in svgs],'pdfNames':[p.name for p in pdfs],'pages':pages},indent=2)+'\n')
print('Native font/image/bookpart oracle PASS',pages,'pages')
