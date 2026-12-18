"""Summarise what differs inside the comparator's diff-<fixture>-<format>-<engine>.json files.

Diagnostic only: reads the strict signatures compare.py already wrote and prints which SVG
elements or PDF signature fields differ. Changes no comparator, threshold or baseline.
"""
import collections, difflib, json, subprocess, sys, tempfile
from pathlib import Path

def flatten(node, path, out):
    tag, attrs, text, children, tail = node
    out.append((path + '/' + tag.split('}')[-1], tuple(map(tuple, attrs)), text, tail))
    for i, c in enumerate(children):
        flatten(c, f'{path}/{i}', out)

def summarise_svg(native, engine, limit):
    kinds = collections.Counter(); samples = []
    for (pa, a), (pb, b) in zip(native, engine):
        fa, fb = [], []; flatten(a, pa, fa); flatten(b, pb, fb)
        if len(fa) != len(fb):
            kinds['element count'] += 1; samples.append(f'{pa}: {len(fa)} vs {len(fb)} elements')
        for x, y in zip(fa, fb):
            if x == y:
                continue
            da, db = dict(x[1]), dict(y[1])
            keys = sorted(k for k in set(da) | set(db) if da.get(k) != db.get(k))
            label = x[0].rsplit('/', 1)[-1] + ':' + ','.join(keys) if keys else x[0].rsplit('/', 1)[-1] + ':text'
            kinds[label] += 1
            if len(samples) < limit:
                samples.append(f'{pa} {x[0]} ' + '; '.join(f'{k}: {da.get(k)!r} -> {db.get(k)!r}' for k in keys)
                               + ('' if keys else f' text {x[2]!r} -> {y[2]!r}'))
    return kinds, samples

def order_insensitive(native, engine):
    """Same drawing up to paint order: equal multisets of top-level page children."""
    def bag(page):
        return collections.Counter(json.dumps(c, sort_keys=True) for c in page[3])
    rows = []
    for (pa, a), (pb, b) in zip(native, engine):
        ba, bb = bag(a), bag(b)
        rows.append((pa, a[:3] == b[:3] and ba == bb, sum((ba - bb).values()), sum((bb - ba).values()),
                     [k[:200] for k in list((ba - bb).elements())[:2]], [k[:200] for k in list((bb - ba).elements())[:2]]))
    return rows

def pgm(path):
    b = path.read_bytes(); parts = b.split(maxsplit=4)
    w, h = int(parts[1]), int(parts[2]); return w, h, parts[4][-w*h:]

def raster_delta(a_pdf, b_pdf, dpi=72):
    with tempfile.TemporaryDirectory() as d:
        for tag, f in (('a', a_pdf), ('b', b_pdf)):
            subprocess.run(['pdftoppm', '-r', str(dpi), '-gray', str(f), f'{d}/{tag}'], check=True)
        out = []
        for pa, pb in zip(sorted(Path(d).glob('a*.pgm')), sorted(Path(d).glob('b*.pgm'))):
            wa, ha, xa = pgm(pa); wb, hb, xb = pgm(pb)
            if (wa, ha) != (wb, hb):
                out.append(f'{pa.stem}: size {wa}x{ha} vs {wb}x{hb}'); continue
            diff = [abs(x - y) for x, y in zip(xa, xb) if x != y]
            out.append(f'page {pa.stem[2:]}: {len(diff)} of {wa*ha} pixels differ, max delta {max(diff) if diff else 0}/255')
        return out

def summarise_pdf(native, engine, limit):
    kinds = collections.Counter(); samples = []
    for (pa, a), (pb, b) in zip(native, engine):
        for key in a:
            if a[key] != b.get(key):
                kinds[key] += 1
                if key == 'text':
                    d = [l for l in difflib.unified_diff(a[key].splitlines(), b[key].splitlines(), lineterm='', n=0)
                         if l[:1] in '+-' and l[:3] not in ('+++', '---')]
                    samples += [f'{pa} text {l!r}' for l in d[:limit]]
                elif key == 'raster72dpi':
                    samples.append(f'{pa} raster pages differing: {[i+1 for i,(x,y) in enumerate(zip(a[key], b[key])) if x != y]}')
                else:
                    samples.append(f'{pa} {key}: {a[key]!r} -> {b.get(key)!r}'[:300])
    return kinds, samples

def main():
    out, engine = Path(sys.argv[1]), sys.argv[2]
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 6
    total = collections.Counter()
    for f in sorted(out.glob(f'diff-*-{engine}.json')):
        d = json.loads(f.read_text()); fmt = f.stem.split('-')[-2]
        kinds, samples = (summarise_svg if fmt == 'svg' else summarise_pdf)(d['native'], d[engine], limit)
        total.update({f'{fmt} {k}': v for k, v in kinds.items()})
        print(f'== {f.name}: ' + ', '.join(f'{k} x{v}' for k, v in kinds.most_common())[:400])
        if fmt == 'svg':
            rows = order_insensitive(d['native'], d[engine])
            same = all(r[1] for r in rows)
            total['svg pages'] += len(rows); total['svg pages equal up to paint order'] += sum(r[1] for r in rows)
            print(f'    paint-order-only: {same} ({sum(r[1] for r in rows)}/{len(rows)} pages)')
            for r in rows:
                if not r[1]:
                    print(f'    {r[0]}: {r[2]} native-only, {r[3]} {engine}-only top-level elements')
                    for k in r[4]: print('      native-only ', k)
                    for k in r[5]: print(f'      {engine}-only', k)
            continue
        fixture = f.stem[len('diff-'):-len(f'-{fmt}-{engine}')]
        pdfs = [sorted((out / e / fixture / 'pdf').glob('*.pdf')) for e in ('native', engine)]
        for a_pdf, b_pdf in zip(*pdfs):
            for dpi in (72, 300):
                for line in raster_delta(a_pdf, b_pdf, dpi):
                    print(f'    raster {dpi} dpi', line)
        for s in samples[:limit]:
            print('   ', s[:260])
    print('== totals'); [print(f'   {k}: {v}') for k, v in total.most_common()]

if __name__ == '__main__':
    main()
