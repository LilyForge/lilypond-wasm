"""Deterministic adaptations of the exact pinned Sightread build recipe."""
import sys
from pathlib import Path

def adapt(text):
    # GLib needs the already pinned PCRE2 wrap cache. Other explicit nofallback
    # switches are preserved; the container also has no network interface.
    old='meson_devel_build glib "$SRC/glib-2.82.5"'
    if text.count(old)!=1: raise ValueError('upstream GLib recipe changed')
    text = text.replace(old,old+' --wrap-mode=nodownload')
    # The upstream Linux default /usr/include is unsafe for a wasm compiler:
    # it puts native libc headers ahead of the Emscripten sysroot.
    old = 'local tools="$HERE/stubs/bin" flex_include="" make_command="make"'
    if text.count(old)!=1: raise ValueError('upstream FlexLexer discovery changed')
    return text.replace(old, 'local tools="$HERE/stubs/bin" flex_include="${PHASE01_FLEX_INCLUDE:?missing isolated FlexLexer include}" make_command="make"')

def adapt_scrubber(text):
    # The upstream scrubber must preserve byte length (including Wasm offsets).
    # Our fixed container paths are shorter than its default replacement.
    old = "const clean = Buffer.from('/build/lilypond-wasm'.padEnd(needle.length, '_'))"
    new = ("const canonical = needle.length >= 19 ? '/build/lilypond-wasm' : '/build/wasm'\n"
           "    const clean = Buffer.from(canonical.padEnd(needle.length, '_'))")
    if text.count(old)!=1: raise ValueError('upstream path scrubber changed')
    return text.replace(old,new)

if __name__=='__main__':
    path=Path(sys.argv[1]);path.write_text(adapt(path.read_text()))
    if len(sys.argv)==3:
        scrub=Path(sys.argv[2]);scrub.write_text(adapt_scrubber(scrub.read_text()))
