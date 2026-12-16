#!/usr/bin/env python3
"""Read immutable phase-04 CI ZIP; derive diagnostic summaries, never a parity gate."""
import argparse
import collections
import csv
import hashlib
import json
import math
import pathlib
import xml.etree.ElementTree as ET
import zipfile

P = "phase01-runs/worker-1/evidence/phase04/"
ENGINES = ("candidate", "reference")

def stats(values):
    values = sorted(values)
    if not values:
        return None
    return {"n": len(values), "min": values[0],
            "p50": values[math.ceil(len(values)*.5)-1],
            "p95": values[math.ceil(len(values)*.95)-1], "max": values[-1]}

def svg_counts(data):
    root = ET.fromstring(data)
    paths, placed_paths, texts, placed_texts = [collections.Counter() for _ in range(4)]
    def walk(el, transforms):
        tag = el.tag.rsplit("}", 1)[-1]
        if "transform" in el.attrib:
            transforms += (el.attrib["transform"],)
        if tag == "path":
            d = el.attrib.get("d", "")
            paths[d] += 1
            placed_paths[(d, transforms)] += 1
        if tag == "text":
            label = "".join(el.itertext()).strip()
            texts[label] += 1
            placed_texts[(label, transforms)] += 1
        for child in el:
            walk(child, transforms)
    walk(root, ())
    return dict(root.attrib), paths, placed_paths, texts, placed_texts

def unmatched(a, b):
    return sum((a-b).values()) + sum((b-a).values())

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=pathlib.Path)
    parser.add_argument("--csv", type=pathlib.Path, help="write raw timed observations as a flat CSV")
    args = parser.parse_args()
    digest = hashlib.sha256(args.archive.read_bytes()).hexdigest()
    with zipfile.ZipFile(args.archive) as z:
        def read(name):
            return json.loads(z.read(name))
        def browser(name):
            return read(name)["result"]
        compare = read(P+"comparison.json")
        stress = browser("phase04-stress-evidence/browser.json")
        matched = browser("phase04-matched-evidence/browser.json")
        rasters = browser("phase04-raster-evidence/browser.json")["comparisons"]
        by_engine = {}
        timed = list(matched["trials"])
        for engine in ENGINES:
            start = [t for i in range(5) for t in browser(f"phase04-startup-evidence/{engine}-{i}/browser.json")["trials"]]
            timed.extend({**t, "trial":i} for i in range(5) for t in browser(f"phase04-startup-evidence/{engine}-{i}/browser.json")["trials"])
            warm = [t for t in matched["trials"] if t["engine"]==engine and t["scenario"]=="warm"]
            transfer = [t for t in read("phase04-matched-evidence/transport.json")["rows"] if t["engine"]==engine]
            pages = []
            for row in rasters:
                if row["engine"] != engine:
                    continue
                fixture, page = row["fixture"], row["page"]
                n, e = (svg_counts(z.read(P+f"{which}/{fixture}/svg/{page}")) for which in ("native",engine))
                pages.append({**row, "rootAttributesEqual": n[0]==e[0],
                              "pathDataUnmatched": unmatched(n[1],e[1]),
                              "pathAndAncestorTransformUnmatched": unmatched(n[2],e[2]),
                              "textUnmatched": unmatched(n[3],e[3]),
                              "textAndAncestorTransformUnmatched": unmatched(n[4],e[4])})
            pdfs=[]
            for d in compare["differences"]:
                if d["engine"]!=engine or d["format"]!="pdf":
                    continue
                raw=read(P+f'diff-{d["fixture"]}-pdf-{engine}.json')
                left,right=dict(raw["native"]),dict(raw[engine])
                changed=sorted({key for name in left.keys() & right.keys() for key in left[name].keys() | right[name].keys()
                                if left[name].get(key)!=right[name].get(key)})
                whitespace_only=all("".join(left[name]["text"].split())=="".join(right[name]["text"].split()) for name in left.keys() & right.keys())
                pdfs.append({"fixture":d["fixture"],"sameArtifactNames":left.keys()==right.keys(),"changedSignatureFields":changed,
                             "textEqualIgnoringWhitespace":whitespace_only})
            by_engine[engine]={
                "warm":{fixture:{key:stats([t[key] for t in warm if t["fixture"]==fixture])
                         for key in ("elapsedMs","hostReadyMs","decodeMs")} for fixture in ("monody","quartet")},
                "startup":{scenario:{"elapsedMs":stats([t["elapsedMs"] for t in start if t["scenario"]==scenario]),
                           "hostReadyMs":stats([t["hostReadyMs"] for t in start if t["scenario"]==scenario and "hostReadyMs" in t])}
                           for scenario in sorted({t["scenario"] for t in start})},
                "assetBytes":{key:sum(t[key] for t in transfer) if all(t[key] is not None for t in transfer) else None
                              for key in ("rawBytes","gzipBytes","brotliBytes")},
                "svgPages":pages,
                "svgRasterWeightedGrayDifferenceToNativeInk":sum(x["absoluteGrayDifference"] for x in pages)/sum(x["nativeInk"] for x in pages),
                "pdfDifferences":pdfs}
        samples=[s for t in stress["profile"] for s in t["samples"] if s["phase"]=="pass"]
        output={"archiveSha256":digest,"strictParity":compare["strictParity"],"regressionGate":compare["regressionGate"],
                "checkStatusCounts":dict(collections.Counter(x["status"] for x in compare["checks"])),
                "differenceCounts":dict(collections.Counter(f'{x["engine"]}/{x["format"]}' for x in compare["differences"])),
                "browser":matched["browser"],"hardwareConcurrency":matched["hardwareConcurrency"],
                "deviceMemoryGiB":matched["deviceMemoryGiB"],
                "stress":{"status":stress["status"],"summary":stress["summary"],"totalElapsedMs":sum(t["elapsedMs"] for t in stress["trials"]),
                          "profileCount":len(samples),"initialLinearBytes":stats([s["initialLinearBytes"] for s in samples]),
                          "finalLinearBytes":stats([s["finalLinearBytes"] for s in samples]),
                          "profileTimingMs":{key:stats([s[key] for s in samples]) for key in ("instantiateAndSetupMs","fsSetupMs","mainMs","extractMs")},
                          "scope":stress["memoryScope"]},
                "browserCorpusStatusCounts":dict(collections.Counter(t["status"] for t in matched["corpusResults"])),
                "pointAndClick":matched["pointAndClick"],"engines":by_engine,
                "diagnosticScope":"Counters compare exact path data, ordered ancestor transform strings, and text labels, but not visual order, clipping, style, or other geometry. Raster gray difference/native ink is not percentage of pixels or musical fidelity. PDF whitespace comparison is diagnostic only. This script does not change or replace the strict gate."}
        if args.csv:
            timed.extend({**t, "engine":"candidate", "fixture":"alternating-simple-svg-midi", "scenario":"stress", "trial":t["job"]} for t in stress["trials"])
            timed.extend({**t, **sample, "engine":"candidate", "fixture":"alternating-simple-svg-midi", "scenario":"internal-profile"}
                         for t in stress["profile"] for sample in t["samples"] if sample["phase"]=="pass")
            fields=("engine","fixture","scenario","trial","elapsedMs","hostReadyMs","decodeMs","outputBytes","hostCheckMs","midiSha256",
                    "instantiateAndSetupMs","fsSetupMs","mainMs","extractMs","initialLinearBytes","finalLinearBytes")
            with args.csv.open("w",encoding="utf-8",newline="") as out:
                writer=csv.DictWriter(out,fieldnames=fields,extrasaction="ignore",lineterminator="\n")
                writer.writeheader()
                writer.writerows(timed)
        print(json.dumps(output,indent=2,sort_keys=True,ensure_ascii=False))

if __name__=="__main__":
    main()
