"""Guarded, controlled link experiments on the pinned phase01 source build."""
import argparse
from pathlib import Path

PROFILES = {'baseline': ('-O2', '256MB'), 'link-o3': ('-O3', '256MB'),
            'link-oz': ('-Oz', '256MB'), 'memory-128': ('-O2', '128MB'),
            'oz-memory-128': ('-Oz', '128MB'),
            'oz-memory-128-locals': ('-Oz', '128MB')}
LINK = 'em++ -O2 -g2 -fwasm-exceptions -sSUPPORT_LONGJMP=wasm'
MEMORY = '-sSTACK_SIZE=32MB -sINITIAL_MEMORY=256MB -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=4GB'
GC = '-sBINARYEN_EXTRA_PASSES=--spill-pointers'
# spill-pointers must see the final code and leaves thousands of locals behind. WebKit's Wasm
# interpreter keeps every declared local on the native stack, so those frames exhaust an iPadOS
# worker. These passes only share, sort and drop local slots: they run after the spill, and no
# pass that moves code across a call (which could hide a pointer from the GC) may be added here.
EXTRA = {'oz-memory-128-locals': ',--coalesce-locals,--reorder-locals,--vacuum'}


def recipe(text, profile):
    opt, memory = PROFILES[profile]
    for anchor in (LINK, MEMORY, GC):
        if text.count(anchor) != 1:
            raise ValueError(f'Pinned upstream recipe changed: {anchor}')
    # Never touch compile flags, runtime flags, GC pointer spills or EH.
    return text.replace(LINK, LINK.replace('-O2', opt)).replace(
        MEMORY, MEMORY.replace('256MB', memory)).replace(GC, GC + EXTRA.get(profile, ''))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('profile', choices=PROFILES)
    p.add_argument('original', type=Path)
    p.add_argument('destination', type=Path)
    a = p.parse_args()
    a.destination.write_text(recipe(a.original.read_text(), a.profile))

if __name__ == '__main__':
    main()
