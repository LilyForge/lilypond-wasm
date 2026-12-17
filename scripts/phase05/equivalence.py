"""Strict variant-to-baseline signatures, with original native parity separately reported."""
import argparse
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'phase04'))
from compare import compare, outputs, signature_digest


def evaluate(corpus, baseline, candidate):
    report = compare(corpus, candidate)
    rows = []
    for case in json.loads((corpus / 'corpus.json').read_text()):
        for fmt in case['formats']:
            rel = Path('candidate') / case['id'] / fmt
            row = {'fixture': case['id'], 'format': fmt}
            try:
                before = json.loads((baseline / rel / 'result.json').read_text())
                after = json.loads((candidate / rel / 'result.json').read_text())
                def signature(root, result):
                    # No geometry/raster/MIDI normalizations beyond phase04.
                    # Compare exact diagnostic text/locations, not progress messages.
                    diagnostics = [s for s in result['logs'] if any(x in s.lower() for x in ('error:', 'warning:'))]
                    return [result['exitCode'], diagnostics, outputs(root / rel, fmt)]
                a = signature_digest(signature(baseline, before))
                b = signature_digest(signature(candidate, after))
                row.update(baselineSignatureSha256=a, candidateSignatureSha256=b,
                           status='PASS' if a == b else 'FAIL')
            except Exception as e:
                row.update(status='FAIL', reason=str(e))
            rows.append(row)
    critical = any(d['severity'] == 'critical' or d['format'] == 'midi' for d in report['differences'])
    return {'strictNativeParity': report['status'], 'nativeComparison': report,
            'exactVariantRegression': 'PASS' if not critical and all(r['status']=='PASS' for r in rows) else 'FAIL',
            'checks': rows}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for name in ('corpus', 'baseline', 'candidate'):
        p.add_argument(name, type=Path)
    a = p.parse_args()
    report = evaluate(a.corpus, a.baseline, a.candidate)
    (a.candidate / 'variant-comparison.json').write_text(json.dumps(report, indent=2)+'\n')
    print(report['exactVariantRegression'], 'variant-to-baseline; strict native:', report['strictNativeParity'])
    raise SystemExit(report['exactVariantRegression'] != 'PASS')

if __name__ == '__main__':
    main()
