"""Diagnose text-width differences between two sets of LilyPond SVG outputs.

For every <text> placed by a translate() group, pair the same string/size/weight between a
reference tree and a candidate tree and report the position delta. For page-centred texts
(titles, headers, tagline) also report the width implied by the centring and the unhinted,
unkerned width from the font's own hmtx table, to show which side departs from font metrics.
Diagnostic only: no thresholds, no pass/fail on parity.
"""
import argparse, collections, json, re, struct
from pathlib import Path

TEXT = re.compile(r'<g transform="translate\(([-\d.]+), ?([-\d.]+)\)">\s*<text([^>]*)>\s*<tspan>([^<]*)</tspan>')
VIEW = re.compile(r'viewBox="[-\d.]+ [-\d.]+ ([\d.]+) [\d.]+"')

def texts(path):
    s = path.read_text(encoding='utf-8')
    rows = []
    for x, y, attrs, t in TEXT.findall(s):
        size = re.search(r'font-size="([\d.]+)"', attrs).group(1)
        style = 'bold' if 'bold' in attrs else 'italic' if 'italic' in attrs else 'regular'
        rows.append({'text': t, 'x': float(x), 'y': float(y), 'size': size, 'style': style})
    width = float(VIEW.search(s).group(1))
    return rows, width

def font_metrics(path):
    b = path.read_bytes()
    tables = {}
    for i in range(struct.unpack('>H', b[4:6])[0]):
        tag, _, off, ln = struct.unpack('>4sIII', b[12+16*i:28+16*i])
        tables[tag.decode()] = b[off:off+ln]
    upm = struct.unpack('>H', tables['head'][18:20])[0]
    nh = struct.unpack('>H', tables['hhea'][34:36])[0]
    adv = [struct.unpack('>H', tables['hmtx'][4*i:4*i+2])[0] for i in range(nh)]
    c = tables['cmap']; cmap = {}
    for i in range(struct.unpack('>H', c[2:4])[0]):
        pid, _, off = struct.unpack('>HHI', c[4+8*i:12+8*i]); sub = c[off:]
        if pid not in (0, 3) or struct.unpack('>H', sub[:2])[0] != 4:
            continue
        seg = struct.unpack('>H', sub[6:8])[0] // 2
        ends = struct.unpack('>%dH' % seg, sub[14:14+2*seg]); o = 16 + 2*seg
        starts = struct.unpack('>%dH' % seg, sub[o:o+2*seg])
        deltas = struct.unpack('>%dh' % seg, sub[o+2*seg:o+4*seg]); ro = o + 4*seg
        ranges = struct.unpack('>%dH' % seg, sub[ro:ro+2*seg])
        for k, (s_, e_, d_, r_) in enumerate(zip(starts, ends, deltas, ranges)):
            for ch in range(s_, e_ + 1):
                if ch == 0xFFFF:
                    continue
                if r_ == 0:
                    g = (ch + d_) & 0xFFFF
                else:
                    ga = ro + 2*k + r_ + 2*(ch - s_); g = struct.unpack('>H', sub[ga:ga+2])[0]
                    g = (g + d_) & 0xFFFF if g else 0
                cmap.setdefault(ch, g)
    return upm, adv, cmap

FONTS = {'regular': 'C059-Roman.otf', 'bold': 'C059-Bold.otf', 'italic': 'C059-Italic.otf'}

def natural_width(fonts, row):
    upm, adv, cmap = fonts[row['style']]
    units = sum(adv[min(cmap.get(ord(ch), 0), len(adv) - 1)] for ch in row['text'])
    return units / upm * float(row['size'])

def compare(reference, candidate, fonts):
    pairs, centred = [], []
    for ref in sorted(reference.rglob('*.svg')):
        rel = ref.relative_to(reference); cand = candidate / rel
        if not cand.exists():
            continue
        (a, width), (b, _) = texts(ref), texts(cand)
        groups = collections.defaultdict(lambda: ([], []))
        for r in a: groups[(r['text'], r['size'], r['style'])][0].append(r)
        for r in b: groups[(r['text'], r['size'], r['style'])][1].append(r)
        for key, (ra, rb) in groups.items():
            for p, q in zip(sorted(ra, key=lambda r: (r['y'], r['x'])), sorted(rb, key=lambda r: (r['y'], r['x']))):
                row = {'page': str(rel), 'text': key[0], 'size': key[1], 'style': key[2],
                       'dx': round(q['x'] - p['x'], 4), 'dy': round(q['y'] - p['y'], 4)}
                pairs.append(row)
                # Page-centred: symmetric about the page centre within 0.5 % in the reference.
                if fonts and (p['y'] < 20 or p['y'] > 150):
                    nat = natural_width(fonts, p)
                    implied = (2*(width/2 - p['x']), 2*(width/2 - q['x']))
                    if nat and abs(implied[1] - nat) / nat < 0.15 and abs(implied[0] - nat) / nat < 0.15:
                        centred.append({**row, 'naturalWidth': round(nat, 4), 'referenceWidth': round(implied[0], 4),
                                        'candidateWidth': round(implied[1], 4),
                                        'referenceVsNaturalPct': round((implied[0]/nat - 1)*100, 2),
                                        'candidateVsNaturalPct': round((implied[1]/nat - 1)*100, 2)})
    moved = [p for p in pairs if p['dx'] or p['dy']]
    return {'pairs': len(pairs), 'identicalPositions': len(pairs) - len(moved), 'moved': moved, 'pageCentred': centred}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('reference', type=Path); p.add_argument('candidate', type=Path)
    p.add_argument('--fonts', type=Path, help='directory containing C059-*.otf')
    p.add_argument('--json', type=Path)
    a = p.parse_args()
    fonts = {k: font_metrics(a.fonts / v) for k, v in FONTS.items()} if a.fonts else None
    result = compare(a.reference, a.candidate, fonts)
    if a.json:
        a.json.write_text(json.dumps(result, indent=1, ensure_ascii=False))
    print(f"{a.reference} vs {a.candidate}: {result['pairs']} texts, {result['identicalPositions']} identical positions")
    for c in result['pageCentred']:
        print(f"  {c['page']:28} {c['text'][:22]!r:24} natural {c['naturalWidth']:8.3f}  reference {c['referenceVsNaturalPct']:+6.2f}%  candidate {c['candidateVsNaturalPct']:+6.2f}%")

if __name__ == '__main__':
    main()
