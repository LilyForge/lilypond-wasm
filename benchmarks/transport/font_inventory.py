#!/usr/bin/env python3
"""Compare font resources in the exact hydrated WASM and native distributions.

A matching font hash proves byte identity only, not font selection, Pango/Cairo/
FreeType versions or glyph metric equality. No files are modified or extracted.
"""
import argparse
import collections
import gzip
import hashlib
import json
import struct
from pathlib import Path, PurePosixPath

FONT_EXTS={".otf",".ttf",".ttc",".pfb",".pfa",".afm",".woff",".woff2",".cff",".t1"}

def row(path,data):
    return {"path":path,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest()}

def is_font(path):
    return PurePosixPath(path).suffix.lower() in FONT_EXTS

def runtime(path):
    raw=gzip.decompress(path.read_bytes())
    if len(raw)<4:raise ValueError("Invalid runtime header")
    size,=struct.unpack_from("<I",raw)
    if size>len(raw)-4:raise ValueError("Invalid runtime manifest size")
    manifest=json.loads(raw[4:4+size]);data=memoryview(raw)[4+size:]
    fonts=[];config=[];end=0;seen=set()
    for name,start,length in manifest["entries"]:
        if name in seen or not isinstance(start,int) or not isinstance(length,int) or start!=end or length<0 or start+length>len(data):
            raise ValueError(f"Invalid runtime entry: {name}")
        seen.add(name);end=start+length;contents=data[start:end]
        if is_font(name):fonts.append(row(name,contents))
        if name.endswith("/fonts.conf") or name=="/fonts.conf":
            config.append({**row(name,contents),"text":contents.tobytes().decode("utf-8")})
    if end!=len(data) or not fonts:raise ValueError("Incomplete font runtime inventory")
    return {"fonts":sorted(fonts,key=lambda x:x["path"]),"fontConfig":config,
            "runtimeManifestVersion":manifest.get("version"),"runtimeLilyPond":manifest.get("lilypond")}

def native(root):
    fonts=[];configs=[]
    for p in sorted(root.rglob("*")):
        if not p.is_file():continue
        rel=p.relative_to(root).as_posix()
        if not (is_font(rel) or p.name=="fonts.conf"):continue
        if not p.resolve().is_relative_to(root.resolve()):
            raise ValueError(f"Font resource escapes native bundle: {rel}")
        content=p.read_bytes()
        if is_font(rel):fonts.append(row(rel,content))
        else:configs.append({**row(rel,content),"text":content.decode("utf-8",errors="replace")})
    if not fonts:raise ValueError("Native distribution font inventory empty")
    return {"fonts":fonts,"fontConfig":configs}

def compare(left,right):
    by_name=collections.defaultdict(list);by_hash=collections.defaultdict(list)
    for r in right:
        by_name[PurePosixPath(r["path"]).name].append(r)
        by_hash[r["sha256"]].append(r["path"])
    rows=[]
    for l in left:
        equal=by_hash[l["sha256"]];same=by_name[PurePosixPath(l["path"]).name]
        rows.append({"font":l,"sameBytesAt":equal,"sameBasename":same,
                     "classification":"byte-identical" if equal else "same-name-different-bytes" if same else "no-bundle-match"})
    return {"counts":dict(collections.Counter(r["classification"] for r in rows)),"rows":rows}

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("hydrated",type=Path);ap.add_argument("output",type=Path);a=ap.parse_args()
    roots={e:runtime(a.hydrated/e/"dist/runtime.data.bin") for e in ("candidate","reference")}
    roots["native"]=native(a.hydrated/"native")
    pairs={f"{a}/{b}":compare(roots[a]["fonts"],roots[b]["fonts"])
           for a,b in (("candidate","native"),("reference","native"),("candidate","reference"),("native","candidate"))}
    a.output.write_text(json.dumps({"scope":__doc__,"distributions":roots,"comparisons":pairs},indent=2))
if __name__=="__main__":
    main()
