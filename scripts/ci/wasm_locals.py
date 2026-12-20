#!/usr/bin/env python3
"""Report, and optionally bound, the parameters plus locals declared by each Wasm function.

WebKit's Wasm interpreter keeps every declared local on the native stack (about 22 bytes
each, measured on iPadOS 27.2), and a worker there has roughly 512 KiB. Functions with
thousands of locals overflowed it, so the engine build fails above --max.
"""
import argparse
import sys
from pathlib import Path


class Reader:
    def __init__(self, data):
        self.data, self.pos = data, 0

    def byte(self):
        self.pos += 1
        return self.data[self.pos - 1]

    def u(self):
        value = shift = 0
        while True:
            b = self.byte()
            value |= (b & 127) << shift
            shift += 7
            if b < 128:
                return value

    def name(self):
        size = self.u()
        self.pos += size
        return self.data[self.pos - size:self.pos].decode('utf-8', 'replace')

    def limits(self):
        flags = self.u()
        self.u()
        if flags & 1:
            self.u()


def functions(data):
    """Return [(slots, name)] for every defined function, in module order."""
    if data[:8] != b'\0asm\1\0\0\0':
        raise ValueError('Invalid Wasm magic')
    r = Reader(data)
    r.pos = 8
    params, signatures, local_counts, names, imported = [], [], [], {}, 0
    while r.pos < len(data):
        section, size = r.byte(), r.u()
        end = r.pos + size
        if section == 1:
            for _ in range(r.u()):
                if r.byte() != 0x60:
                    raise ValueError('Unsupported type form')
                count = r.u()
                r.pos += count
                params.append(count)
                results = r.u()
                r.pos += results
        elif section == 2:
            for _ in range(r.u()):
                r.name(), r.name()
                kind = r.byte()
                if kind == 0:
                    signatures.append(r.u())
                    imported += 1
                elif kind == 1:
                    r.byte()
                    r.limits()
                elif kind == 2:
                    r.limits()
                elif kind == 3:
                    r.pos += 2
                elif kind == 4:
                    r.byte()
                    r.u()
                else:
                    raise ValueError('Unsupported import kind')
        elif section == 3:
            signatures += [r.u() for _ in range(r.u())]
        elif section == 10:
            for _ in range(r.u()):
                size = r.u()
                after, total = r.pos + size, 0
                for _ in range(r.u()):
                    total += r.u()
                    r.byte()
                local_counts.append(total)
                r.pos = after
        elif section == 0 and r.name() == 'name':
            while r.pos < end:
                kind, size = r.byte(), r.u()
                after = r.pos + size
                if kind == 1:
                    for _ in range(r.u()):
                        index = r.u()
                        names[index] = r.name()
                r.pos = after
        r.pos = end
    if len(local_counts) != len(signatures) - imported:
        raise ValueError('Function and code sections disagree')
    return [(count + params[signatures[imported + i]], names.get(imported + i, f'#{imported + i}'))
            for i, count in enumerate(local_counts)]


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('wasm', type=Path)
    p.add_argument('--max', type=int, help='fail if any function declares more')
    a = p.parse_args(argv)
    rows = sorted(functions(a.wasm.read_bytes()), key=lambda x: (-x[0], x[1]))
    print(f'{len(rows)} functions; most parameters plus locals:')
    for slots, name in rows[:10]:
        print(f'{slots:6} {name[:100]}')
    if a.max is not None and rows and rows[0][0] > a.max:
        print(f'error: {sum(s > a.max for s, _ in rows)} function(s) above {a.max}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
