"""Deterministic adaptations of the exact pinned Sightread build recipe."""
import sys
from pathlib import Path

def adapt(text):
    # GLib needs the already pinned PCRE2 wrap cache. Other explicit nofallback
    # switches are preserved; the container also has no network interface.
    old='meson_devel_build glib "$SRC/glib-2.82.5"'
    if text.count(old)!=1: raise ValueError('upstream GLib recipe changed')
    return text.replace(old,old+' --wrap-mode=nodownload')

if __name__=='__main__':
    path=Path(sys.argv[1]);path.write_text(adapt(path.read_text()))
