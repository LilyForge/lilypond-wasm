"""Summarize measured phase05 profiles, preserving failures and strict native parity."""
import argparse
import json
import math
from pathlib import Path

PROFILES = ('baseline', 'link-o3', 'link-oz', 'memory-128')


def distribution(values):
    if not values or any(not isinstance(x, (int,float)) or not math.isfinite(x) or x < 0 for x in values):
        raise ValueError('Missing or invalid timing samples')
    a = sorted(values)
    return {'n':len(a), 'min':a[0], 'p50':a[math.ceil(.5*len(a))-1],
            'p95':a[math.ceil(.95*len(a))-1], 'max':a[-1]}


def read(path):
    return json.loads(path.read_text())


def state(root, name):
    f = root / (name+'-status.txt')
    return f.read_text().strip() if f.exists() else 'NOT RUN'


def browser_signature(row):
    fmt = row['format']
    # PDF byte hashes may include nondeterministic metadata; actual strict PDF
    # geometry/text/font/raster comparison is performed in the pinned container.
    artifacts = sorted((a['path'], a['sha256'] if fmt in ('svg','midi') else None) for a in row['artifacts'])
    diagnostics = [s for s in row['logs'] if any(x in s.lower() for x in ('warning:', 'error:'))]
    return [row['status'], artifacts, diagnostics]


def matched(path):
    result=read(path)['result']
    if result['status']!='PASS': raise ValueError('Browser corpus failed')
    rows=[r for r in result['corpusResults'] if r['engine']=='candidate']
    if len(rows)!=37: raise ValueError(f'Incorrect browser corpus count {len(rows)}')
    links=result['pointAndClick']['links']
    return {(r['fixture'],r['format']):browser_signature(r) for r in rows},links


def review(root):
    rows={}; baseline_signature=None
    interleaved_file=root/'interleaved/browser.json'
    interleaved=read(interleaved_file)['result'] if interleaved_file.exists() else {}
    for profile in PROFILES:
        d=root/profile
        row={'build':state(d,'build'),'corpus':state(d,'corpus'),'browser':state(d,'browser'),'eligibility':'REJECTED_OR_NOT_RUN'}
        rows[profile]=row
        try:
            if row['build']!='PASS' or row['corpus']!='PASS' or row['browser']!='PASS': continue
            manifest=read(d/'manifest.json')['files']
            row['assetBytes']={'raw':sum(x['bytes'] for x in manifest),'gzipEstimate':sum(x['gzipBytes'] for x in manifest),
                               'expandedRuntime':next(x['unpackedBytes'] for x in manifest if x['path']=='runtime.data.bin')}
            row['linkMs']=int((d/'link-ms.txt').read_text())
            if profile=='baseline':
                comparison=read(d/'corpus/comparison.json')
                row['strictNativeParity']=comparison['strictParity']
                if comparison['regressionGate']['status']!='PASS': raise ValueError('Immutable baseline drift')
            else:
                comparison=read(d/'corpus/variant-comparison.json')
                row['strictNativeParity']=comparison['strictNativeParity']
                if comparison['exactVariantRegression']!='PASS': raise ValueError('Strict variant regression')
            signature=matched(d/'matched/browser.json')
            if profile=='baseline': baseline_signature=signature
            elif signature!=baseline_signature: raise ValueError('Browser output/diagnostic/point-and-click regression')
            stress=read(d/'stress/browser.json')['result']
            if stress['status']!='PASS' or len(stress['trials'])!=1000: raise ValueError('Missing full stress trials')
            passes=[s for r in stress['profile'] if r['scenario']=='warm' for s in r['samples'] if s['phase']=='pass']
            if len(passes)!=30: raise ValueError('Missing linear memory profiles')
            row['allocatedLinearMemory']={'initial':distribution([s['initialLinearBytes'] for s in passes]),'peak':distribution([s['finalLinearBytes'] for s in passes])}
            row['profileSamples']=stress['profile']  # phase timing raw, unchanged metric definitions
            row['stress']=stress['summary']
            http=read(d/'http/summary.json')
            if http['status']!='PASS' or http['trialsPerEngineEncoding']!=5: raise ValueError('Missing real HTTP transfer evidence')
            row['brotliActualHTTP']=http['groups']['br/candidate']
            cold=[]; cached=[]
            for i in range(5):
                r=read(d/'http'/f'br-candidate-{i}.json')
                if r['status']!='PASS': raise ValueError('Failed HTTP trial')
                a,b=r['browser']['phases'];cold.append(a);cached.append(b)
            row['startup']={label:{m:distribution([r[m] for r in trials]) for m in ('preloadMs','compileMs','decodeMs')} for label,trials in [('cold',cold),('cachedNewWorker',cached)]}
            if interleaved.get('status')!='PASS': raise ValueError('No valid same-browser interleaved warm benchmark')
            row['warm']={f:interleaved['summary'][profile+'/'+f] for f in ('monody','quartet')}
            if any(row['warm'][f]['compile']['n']!=30 for f in row['warm']):raise ValueError('Incomplete warm trials')
            row['eligibility']='MEASURED_DESKTOP_NO_NEW_REGRESSION'
        except Exception as e:
            row['reason']=str(e)
    def dimensions(r):
        return [r['brotliActualHTTP']['cold']['coreBodyBytes']['p50'],r['allocatedLinearMemory']['peak']['max'],
                *[r['warm'][f]['compile'][q] for f in ('monody','quartet') for q in ('p50','p95')],
                r['startup']['cold']['preloadMs']['p50'],r['startup']['cold']['compileMs']['p95']]
    eligible={k:dimensions(r) for k,r in rows.items() if r['eligibility']=='MEASURED_DESKTOP_NO_NEW_REGRESSION'}
    def dominates(a,b): return all(x<=y for x,y in zip(a,b)) and any(x<y for x,y in zip(a,b))
    frontier=[k for k,v in eligible.items() if not any(dominates(w,v) for j,w in eligible.items() if k!=j)]
    completed='baseline' in eligible and len(eligible)>=3
    return {'status':'PASS' if completed else 'FAIL','scope':'Measurement gate only; not strict native parity, mobile readiness or release approval.',
            'profiles':rows,'paretoFrontier':frontier,'releaseProfile':'baseline (unchanged; no automated promotion)',
            'strictNativeParity':rows['baseline'].get('strictNativeParity','NOT RUN'),
            'mobileMemory':'NOT RUN (no physical mobile device; desktop allocated linear memory only)',
            'decision':'Human review required: compare raw trials/variability and native discrepancies; no release promotion from CI.'}


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('evidence',type=Path);a=p.parse_args()
    r=review(a.evidence);(a.evidence/'review.json').write_text(json.dumps(r,indent=2)+'\n')
    print(json.dumps({k:v for k,v in r.items() if k!='profiles'},indent=2));raise SystemExit(r['status']!='PASS')

if __name__=='__main__':main()
