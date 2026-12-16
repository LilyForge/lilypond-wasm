"""Explicit offline inspection command for a downloaded phase04 evidence directory.

Print the exact strict deviation fingerprint. Never edits the checked-in review.
Inspect raw differences and environment before manually proposing any replacement.
"""
import argparse, json
from pathlib import Path
from compare import signature_digest

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('evidence',type=Path);a=p.parse_args()
    report=json.loads((a.evidence/'comparison.json').read_text())
    rows=[]
    for d in report['differences']:
        if d['severity']!='unclassified' or d['format'] not in ('svg','pdf'):
            raise SystemExit('Critical or non-graphical differences cannot enter reviewed baseline')
        case,fmt,engine=(d[k] for k in ('fixture','format','engine'))
        signatures=json.loads((a.evidence/f'diff-{case}-{fmt}-{engine}.json').read_text())
        rows.append([case,fmt,engine,signature_digest(signatures['native']),signature_digest(signatures[engine])])
    print(json.dumps({'differenceCount':len(rows),'differenceDigest':signature_digest(sorted(rows)),
                      'pairs':sorted(rows)},indent=2))
if __name__=='__main__':main()
