"""Fail-closed structural and musical equivalence checks. No implicit golden updates."""
import argparse, hashlib, json, re, subprocess, tempfile
from pathlib import Path
import xml.etree.ElementTree as ET

def svg_signature(path):
    root = ET.parse(path).getroot()
    if root.tag != '{http://www.w3.org/2000/svg}svg' or not len(root) or 'viewBox' not in root.attrib:
        raise ValueError(f'Invalid SVG: {path}')
    def walk(e):
        # XML prefixes, attribute ordering, indentation are serialization details.
        # Preserve text, IDs, references, every geometry/style attribute and child order.
        return [e.tag, sorted(e.attrib.items()), e.text if e.text and e.text.strip() else '',
                [walk(c) for c in e], e.tail if e.tail and e.tail.strip() else '']
    return walk(root)

def midi_signature(path):
    b = path.read_bytes()
    if len(b)<14 or b[:8]!=b'MThd\x00\x00\x00\x06':
        raise ValueError('Invalid MIDI header')
    fmt, count, division = (int.from_bytes(b[i:i+2], 'big') for i in (8,10,12))
    if fmt not in (0,1,2) or not count or not division:
        raise ValueError('Invalid MIDI format')
    pos=14; tracks=[]
    for _ in range(count):
        if b[pos:pos+4]!=b'MTrk' or pos+8>len(b): raise ValueError('Invalid MIDI track')
        end=pos+8+int.from_bytes(b[pos+4:pos+8],'big');pos+=8
        if end>len(b): raise ValueError('Truncated MIDI track')
        tick=0;running=None;events=[]
        def take(n):
            nonlocal pos
            if pos+n>end: raise ValueError('Truncated event')
            data=b[pos:pos+n];pos+=n;return data
        def vlq():
            x=0
            for _ in range(4):
                v=take(1)[0];x=(x<<7)|(v&127)
                if v<128:return x
            raise ValueError('Invalid VLQ')
        while pos<end:
            tick+=vlq();status=take(1)[0]
            if status<128:
                if running is None: raise ValueError('Missing running status')
                pos-=1;status=running
            if status==255:
                running=None;typ=take(1)[0];data=take(vlq())
                events.append([tick,status,typ,data.hex()])
                if typ==47:
                    if data or pos!=end: raise ValueError('Invalid end of track')
                    break
            elif status in (240,247):
                running=None;events.append([tick,status,take(vlq()).hex()])
            elif 128<=status<240:
                running=status;data=take(1 if status>>4 in (12,13) else 2)
                if any(v>=128 for v in data):raise ValueError('Invalid channel data')
                # MIDI note-on with zero velocity is semantically note-off.
                if status>>4==9 and data[1]==0:status=128|(status&15)
                events.append([tick,status,data.hex()])
            else: raise ValueError('Unsupported MIDI event')
        if not events or events[-1][1:3]!=[255,47]:raise ValueError('Missing end of track')
        tracks.append(events)
    if pos!=len(b):raise ValueError('Trailing MIDI bytes')
    return [fmt,division,tracks]

def pdf_signature(path):
    def cmd(*args):return subprocess.check_output(args, stderr=subprocess.STDOUT)
    info=cmd('pdfinfo',str(path)).decode()
    pages=int(re.search(r'^Pages:\s+(\d+)',info,re.M).group(1))
    boxes=cmd('pdfinfo','-f','1','-l',str(pages),'-box',str(path)).decode().splitlines()
    geometry=[line.strip() for line in boxes if re.match(r'^Page\s+\d+\s+(size|rot|MediaBox|CropBox|BleedBox|TrimBox|ArtBox):',line)]
    fonts=cmd('pdffonts',str(path)).decode().splitlines()[2:]
    # PDF font subset prefix and object numbers are volatile, all other columns retained.
    fonts=sorted(re.sub(r'^[A-Z]{6}\+','',re.sub(r'\s+\d+\s+\d+\s*$','',line)).split() for line in fonts)
    text=cmd('pdftotext','-layout',str(path),'-').decode('utf-8')
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['pdftoppm','-r','72','-gray',str(path),str(Path(d)/'page')],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
        raster=[hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(Path(d).glob('*.pgm'))]
    if pages<1 or len(raster)!=pages:raise ValueError('Invalid PDF page raster count')
    return dict(pages=pages,geometry=geometry,fonts=fonts,text=text,raster72dpi=raster)

def outputs(directory, fmt):
    exts={'svg':{'.svg'},'pdf':{'.pdf'},'midi':{'.mid','.midi'}}[fmt]
    paths=sorted(p for p in directory.iterdir() if p.suffix.lower() in exts)
    signature={'svg':svg_signature,'pdf':pdf_signature,'midi':midi_signature}[fmt]
    return [(p.stem,signature(p)) for p in paths]

def signature_digest(value):
    """Fingerprint the existing strict signature; do not normalize any new field."""
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(',',':'), sort_keys=True).encode()).hexdigest()

def assess_review(report, review, context):
    """Known baseline is evidence, not an absolute compatibility waiver.

    Every changed signature, critical failure or context mismatch fails closed.
    Strict status remains unchanged. A reviewed baseline cannot be auto-updated.
    """
    differences=report['differences']
    if not differences:
        return dict(status='PASS',reason='Strict native parity')
    if any(d.get('severity')!='unclassified' or d.get('format') not in ('svg','pdf')
           or not d.get('nativeSignatureSha256') or not d.get('engineSignatureSha256') for d in differences):
        return dict(status='FAIL',reason='Critical, MIDI or non-fingerprinted difference')
    rows=sorted([d['fixture'],d['format'],d['engine'],d['nativeSignatureSha256'],d['engineSignatureSha256']]
                for d in differences)
    digest=signature_digest(rows)
    matches=(review.get('schemaVersion')==1 and context==review.get('context')
             and len(rows)==review.get('differenceCount') and digest==review.get('differenceDigest'))
    return dict(status='PASS' if matches else 'FAIL',
                reason='Exact recorded graphical deviations reproduced; strict parity remains FAIL'
                       if matches else 'Unreviewed change in deviations or environment; strict parity remains FAIL',
                observedDifferenceDigest=digest, expectedDifferenceDigest=review.get('differenceDigest'),
                observedContext=context, expectedContext=review.get('context'),
                sourceRunId=review.get('sourceRunId'), differenceCount=len(rows))

def compare(corpus,out):
    differences=[]; checks=[]
    for case in json.loads((corpus/'corpus.json').read_text()):
        for fmt in case['formats']:
            signatures={}
            for name in ('native','reference','candidate'):
                directory=out/name/case['id']/fmt
                label=dict(fixture=case['id'],format=fmt,engine=name)
                try:
                    row=json.loads((directory/'result.json').read_text())
                    log='\n'.join(row['logs'])
                    expected=case['expect']
                    if expected=='error':
                        if row['exitCode']==0 or not re.search(r'\berror:',log,re.I):raise ValueError('Expected actual compiler error')
                        sig=[]
                    else:
                        if row['exitCode']!=0:raise ValueError('Unexpected compiler error')
                        if expected=='warning' and 'Phase04 intentional warning' not in log:raise ValueError('Missing expected warning')
                        sig=outputs(directory,fmt)
                        if not sig:raise ValueError('Missing requested output')
                        if case.get('multipage') and fmt=='svg' and len(sig)<2:raise ValueError('Expected multiple SVG pages')
                        if case.get('multipage') and fmt=='pdf' and sum(s['pages'] for _,s in sig)<2:raise ValueError('Expected multiple PDF pages')
                    signatures[name]=sig
                    checks.append(dict(**label,status='PASS',artifacts=len(sig)))
                except Exception as e:
                    differences.append(dict(**label,severity='critical',reason=str(e)))
                    checks.append(dict(**label,status='FAIL'))
            if case['expect']!='error' and 'native' in signatures:
                for name in ('reference','candidate'):
                    if name in signatures and signatures[name]!=signatures['native']:
                        # Keep the full signatures for review; do not silently discard geometry or pixels.
                        differences.append(dict(fixture=case['id'],format=fmt,engine=name,severity='unclassified',reason='Native signature differs',
                                                nativeSignatureSha256=signature_digest(signatures['native']),
                                                engineSignatureSha256=signature_digest(signatures[name])))
                        (out/f'diff-{case["id"]}-{fmt}-{name}.json').write_text(json.dumps({'native':signatures['native'],name:signatures[name]},ensure_ascii=False))
    return dict(status='FAIL' if differences else 'PASS',checks=checks,differences=differences)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('corpus',type=Path);p.add_argument('out',type=Path);p.add_argument('--reviewed-baseline',type=Path);a=p.parse_args()
    result=compare(a.corpus,a.out)
    result['strictParity']=result['status']
    if a.reviewed_baseline:
        review=json.loads(a.reviewed_baseline.read_text())
        context={'engineHashesSha256':hashlib.sha256((a.out/'engines.sha256').read_bytes()).hexdigest(),
                 'corpusHashesSha256':hashlib.sha256((a.out/'corpus.sha256').read_bytes()).hexdigest(),
                 'hostImageId':json.loads((a.out/'engine-provenance.json').read_text())['hostImageId']}
        result['regressionGate']=assess_review(result,review,context)
    (a.out/'comparison.json').write_text(json.dumps(result,indent=2))
    print(json.dumps(result['differences'],indent=2))
    if a.reviewed_baseline:
        print(json.dumps({'strictParity':result['strictParity'],'regressionGate':result['regressionGate']},indent=2))
    raise SystemExit((result['regressionGate']['status'] if a.reviewed_baseline else result['strictParity'])!='PASS')
