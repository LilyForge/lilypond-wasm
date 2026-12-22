"""Summarize phase 10 evidence and write a copy without device identifiers.

  summarize.py EVIDENCE_DIR [--export DIR]

Reads the JSON written by run.mjs, the wkwebview host, offline.mjs, or exported by the
harness itself. Percentiles are nearest rank. --export writes sanitized copies plus
summary.md and summary.csv (device serials, UDIDs, names and LAN addresses removed).
"""
import argparse
import csv
import io
import json
import math
import re
from pathlib import Path

PRIVATE_KEYS = {'safari:deviceUDID', 'safari:deviceName', 'serial', 'sessionId'}
LAN = re.compile(r'\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b')


def sanitize(value):
    if isinstance(value, dict):
        return {k: sanitize(v) for k, v in value.items() if k not in PRIVATE_KEYS}
    if isinstance(value, list):
        return [sanitize(v) for v in value]
    if isinstance(value, str):
        return LAN.sub('LAN-HOST', value)
    return value


def percentile(values, p):
    ordered = sorted(values)
    return ordered[max(0, math.ceil(p / 100 * len(ordered)) - 1)] if ordered else None


def hashes(records):
    """{fixture/format: [sha256, ...]} of corpus outputs, for cross-target comparison."""
    return {r['case']: [o['sha256'] for o in r['outputs']] for r in records
            if r['scenario'] == 'corpus' and r.get('outputs')}


def summarize(name, data):
    result = data.get('result') or (data if 'records' in data else None)
    if not result:
        return None
    rows = result['records']

    def pick(scenario, case=None):
        return [r for r in rows if r['scenario'] == scenario and (case is None or r['case'] == case)]

    def stats(scenario, case, key='ms'):
        values = [r[key] for r in pick(scenario, case) if r.get(key) is not None and r['ok']]
        return (percentile(values, 50), percentile(values, 95), len(values))

    large = [r for r in rows if r['scenario'] == 'large' and re.fullmatch(r'\d+bars', r['case'])]
    alloc = [r for r in rows if r['scenario'] == 'alloc' and re.fullmatch(r'\d+MiB', r['case'])]
    session = next(iter(pick('session', 'sequential')), {})
    peaks = [r['peakLinearBytes'] for r in rows if r.get('peakLinearBytes')]
    gaps = [r['maxGapMs'] for r in pick_all(rows, 'ui-heartbeat') if not r.get('wasHidden')]
    corpus = [r for r in pick('corpus') if '/' in r['case']]
    environment = result.get('environment') or {}
    return {
        'file': name,
        'engine': result.get('engine'),
        'profile': result.get('profile'),
        'finished': not result.get('running', False) and data.get('driverError') is None,
        'userAgent': environment.get('userAgent'),
        'records': len(rows),
        'failed': [f"{r['scenario']} {r['case']} {r.get('status') or r.get('error', '')}".strip()
                   for r in rows if not r['ok']],
        'preload': stats('startup', 'preload'),
        'firstCompile': stats('startup', 'first-compile'),
        'firstPageCold': stats('startup', 'first-compile', 'firstPageMs'),
        'warmMonody': stats('warm', 'monody'),
        'warmQuartet': stats('warm', 'quartet'),
        'firstPageMonody': stats('warm', 'monody', 'firstPageMs'),
        'corpus': (sum(r['ok'] for r in corpus), len(corpus)),
        'orchestra': {r['case'].split('/')[1]: (r.get('ms'), r['status']) for r in corpus
                      if r['case'].startswith('orchestra/')},
        'largeOk': max((int(r['case'][:-4]) for r in large if r['ok']), default=None),
        'largeFirstFailure': next((f"{r['case']}: {r.get('status')}" for r in large if not r['ok']), None),
        'allocOkMiB': max((int(r['case'][:-3]) for r in alloc if r['ok']), default=None),
        'session': {k: session.get(k) for k in ('jobs', 'failures', 'p50Ms', 'p95Ms', 'firstTenthP50Ms', 'lastTenthP50Ms')},
        'peakLinearMiB': round(max(peaks) / 1048576) if peaks else None,
        'maxUiGapMs': max(gaps) if gaps else None,
        'processMemory': data.get('processMemory'),
        'hashes': hashes(rows),
    }


def pick_all(rows, case):
    return [r for r in rows if r['case'] == case]


def markdown(summaries):
    def pair(s):
        return '—' if not s[2] else f'{s[0]:.0f} / {s[1]:.0f} (n={s[2]})'

    head = ['Evidence', 'Complete', 'Failed', 'Preload p50/p95', 'First compile', 'Warm monody', 'Warm quartet',
            'First page warm', 'Corpus', 'Orchestra SVG s', 'Large bars ok', 'Alloc ok MiB', 'Session p50/p95',
            'Peak linear MiB', 'Max UI gap ms']
    lines = ['| ' + ' | '.join(head) + ' |', '|' + '---|' * len(head)]
    for s in summaries:
        orchestra = s['orchestra'].get('svg')
        session = s['session']
        lines.append('| ' + ' | '.join(str(v) for v in (
            s['file'], 'yes' if s['finished'] else 'NO', len(s['failed']), pair(s['preload']), pair(s['firstCompile']),
            pair(s['warmMonody']), pair(s['warmQuartet']), pair(s['firstPageMonody']),
            f"{s['corpus'][0]}/{s['corpus'][1]}",
            '—' if not orchestra else (f'{orchestra[0] / 1000:.1f}' if orchestra[1].startswith('succeeded') else orchestra[1]),
            s['largeOk'] or '—', s['allocOkMiB'] or '—',
            '—' if session['p50Ms'] is None else f"{session['p50Ms']:.0f} / {session['p95Ms']:.0f} (n={session['jobs']})",
            s['peakLinearMiB'] or '—', '—' if s['maxUiGapMs'] is None else f"{s['maxUiGapMs']:.0f}")) + ' |')
    return '\n'.join(lines) + '\n'


def compare_hashes(summaries, baseline_name='desktop-chrome.json'):
    """Cross-target output identity per engine, against the desktop Chrome run of that engine."""
    out = []
    for engine, base_file in (('candidate', baseline_name), ('reference', 'desktop-chrome-reference.json')):
        base = next((s for s in summaries if s['file'] == base_file), None)
        if not base:
            continue
        for s in summaries:
            if s['engine'] != engine or s is base or not s['hashes']:
                continue
            # PDF bytes change between two runs of one browser (embedded metadata): not comparable.
            shared = [k for k in s['hashes'] if k in base['hashes'] and not k.endswith('/pdf')]
            differ = [k for k in shared if s['hashes'][k] != base['hashes'][k]]
            out.append(f"- {s['file']}: {len(shared) - len(differ)}/{len(shared)} SVG/MIDI outputs byte-identical to {base_file}"
                       + (f"; differ: {', '.join(differ)}" if differ else ''))
    return '\n'.join(out) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('evidence', type=Path)
    parser.add_argument('--export', type=Path)
    args = parser.parse_args()
    documents = {p.name: sanitize(json.loads(p.read_text())) for p in sorted(args.evidence.glob('*.json'))}
    summaries = [s for s in (summarize(n, d) for n, d in documents.items()) if s]
    report = markdown(summaries) + '\n' + compare_hashes(summaries) + '\n'
    for s in summaries:
        if s['failed']:
            report += f"- {s['file']} failed: " + '; '.join(s['failed'][:8]) + '\n'
    print(report)
    if args.export:
        args.export.mkdir(parents=True, exist_ok=True)
        for name, document in documents.items():
            (args.export / name).write_text(json.dumps(document, separators=(',', ':')) + '\n')
        (args.export / 'summary.md').write_text(report)
        buffer = io.StringIO()
        fields = ['file', 'engine', 'scenario', 'case', 'trial', 'ok', 'status', 'ms', 'decodeMs', 'firstPageMs', 'peakLinearBytes', 'maxGapMs']
        writer = csv.DictWriter(buffer, fields, extrasaction='ignore', lineterminator='\n')
        writer.writeheader()
        for name, document in documents.items():
            result = document.get('result') or document
            for row in result.get('records', []):
                writer.writerow({**row, 'file': name})
        (args.export / 'trials.csv').write_text(buffer.getvalue())


if __name__ == '__main__':
    main()
