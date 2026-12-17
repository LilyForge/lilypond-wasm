#!/usr/bin/env python3
"""Measure real Chrome loopback HTTP transfers; require pinned staged engine assets."""
import argparse
import functools
import json
import math
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts/phase01"))
from browser_test import call, port
from http_server import ASSETS, ENGINES, MARKER, Handler, Server, prepare

MARKERS = ["cold-start","cold-preloaded","cold-end","cached-start","cached-preloaded","cached-end"]

def path_of(row):
    return urlsplit(row["path"]).path

def summarize(rows, engine, representations):
    markers = [(parse_qs(urlsplit(r["path"]).query).get("phase",[""])[0],r["sequence"])
               for r in rows if path_of(r)==MARKER and r["status"]==200 and r["complete"]]
    if [m[0] for m in markers] != MARKERS:
        raise ValueError(f"Wrong HTTP phase markers: {markers}")
    indexes = dict(markers)
    own = {ENGINES[engine]+n for n in ASSETS}
    all_assets = set(representations)
    for row in rows:
        path = path_of(row)
        if path not in all_assets:
            continue
        if path not in own:
            raise ValueError(f"Non-selected engine asset requested: {path}")
        rep = representations[path]
        if (row["method"]!="GET" or not row["complete"] or row["status"] not in (200,304)
                or row["contentEncoding"]!=("identity" if rep.encoding=="raw" else rep.encoding)
                or (row["status"]==200 and (row["bodyBytes"]!=rep.encoded_bytes or row["contentLength"]!=rep.encoded_bytes))
                or (row["status"]==304 and row["bodyBytes"]!=0)):
            raise ValueError(f"Invalid measured asset response: {row}")
        if (indexes["cold-end"] < row["sequence"] < indexes["cached-start"]
                or row["sequence"] > indexes["cached-end"]):
            raise ValueError(f"Asset response outside measured phases: {row}")
    def phase(start, stop):
        subset = [r for r in rows if start<r["sequence"]<stop and path_of(r)!=MARKER]
        ok = [r for r in subset if r["complete"] and r["status"] in (200,304) and r["method"]=="GET"]
        core = [r for r in ok if path_of(r) in own]
        per_asset = {}
        for path in sorted(own):
            rr = [r for r in core if path_of(r)==path]
            per_asset[path] = {"requests":len(rr),"statuses":[r["status"] for r in rr],
                               "bodyBytes":sum(r["bodyBytes"] for r in rr),
                               "responseHeaderBytes":sum(r["responseHeaderBytes"] for r in rr)}
        return {"assets":per_asset,"coreRequests":len(core),
                "coreBodyBytes":sum(r["bodyBytes"] for r in core),
                "coreResponseHeaderBytes":sum(r["responseHeaderBytes"] for r in core),
                "successfulStaticBodyBytes":sum(r["bodyBytes"] for r in ok),
                "successfulStaticResponseHeaderBytes":sum(r["responseHeaderBytes"] for r in ok),
                "nonSuccessOrIncompleteRequests":[r for r in subset if r not in ok]}
    cold = phase(0,indexes["cold-end"])
    cached = phase(indexes["cached-start"],indexes["cached-end"])
    for asset, r in cold["assets"].items():
        if 200 not in r["statuses"]:
            raise ValueError(f"Fresh profile did not download core asset: {asset}")
    cached["observedCacheOutcome"] = ("no-core-requests" if cached["coreRequests"]==0
                                      else "revalidation-only" if cached["coreBodyBytes"]==0
                                      else "core-body-transferred")
    return {"cold":cold,"cached":cached,
            "coldBeforeWorker":phase(0,indexes["cold-start"]),
            "coldWorkerPreload":phase(indexes["cold-start"],indexes["cold-preloaded"]),
            "coldFirstCompile":phase(indexes["cold-preloaded"],indexes["cold-end"]),
            "cachedWorkerPreload":phase(indexes["cached-start"],indexes["cached-preloaded"]),
            "cachedFirstCompile":phase(indexes["cached-preloaded"],indexes["cached-end"])}

def run_trial(driver_base, browser, stage, representations, engine, record, timeout):
    sid = None
    with Server(("127.0.0.1",0), functools.partial(Handler,directory=str(stage)), representations) as server:
        thread = threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        try:
            v = call(driver_base,"/session","POST",{"capabilities":{"alwaysMatch":{"browserName":"chrome","goog:chromeOptions":{"binary":browser,"args":["--headless=new","--disable-dev-shm-usage"]}}}})
            sid=v["sessionId"]; session="/session/"+sid
            record["capabilities"]=v["capabilities"]
            call(driver_base,session+"/timeouts","POST",{"pageLoad":240000,"script":240000})
            call(driver_base,session+"/url","POST",{"url":f"http://127.0.0.1:{server.server_port}/browser.html?engine={engine}"})
            deadline=time.monotonic()+timeout
            while time.monotonic()<deadline:
                state=call(driver_base,session+"/execute/sync","POST",{"script":"const e=document.getElementById('result');return {status:e?.dataset.status,text:e?.textContent};","args":[]})
                if state.get("status") in ("PASS","FAIL"):
                    record["browser"]=json.loads(state["text"])
                    if state["status"]!="PASS":
                        raise RuntimeError(state["text"])
                    if [p["name"] for p in record["browser"]["phases"]]!=["cold","cached"]:
                        raise RuntimeError("Missing browser phases")
                    # All marker requests were awaited by the page. Wait for
                    # the server-side completion row to be published as well.
                    for _ in range(50):
                        if any(r["complete"] and r["path"]==MARKER+"?phase=cached-end" for r in server.snapshot()):
                            break
                        time.sleep(.02)
                    else:
                        raise RuntimeError("Missing completed end marker")
                    record["transfer"]=summarize(server.snapshot(),engine,representations)
                    record["status"]="PASS"
                    return
                time.sleep(.25)
            raise RuntimeError("Actual browser timed out")
        finally:
            if sid:
                try: call(driver_base,"/session/"+sid,"DELETE")
                except OSError: pass
            server.shutdown();thread.join()
            record["requests"]=server.snapshot()

def distribution(values):
    values=sorted(values)
    return {"n":len(values),"min":values[0],"p50":values[math.ceil(len(values)*.5)-1],
            "p95":values[math.ceil(len(values)*.95)-1],"max":values[-1]}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage",type=Path);parser.add_argument("evidence",type=Path)
    parser.add_argument("--trials",type=int,default=5);parser.add_argument("--timeout",type=int,default=180)
    parser.add_argument("--encodings",nargs="+",choices=("raw","gzip","br"),default=("raw","gzip","br"))
    a=parser.parse_args()
    if a.trials<1 or a.timeout<1 or len(set(a.encodings))!=len(a.encodings):
        parser.error("Invalid trial count, timeout or repeated encoding")
    driver=shutil.which("chromedriver");browser=shutil.which("google-chrome") or shutil.which("chromium")
    if not driver or not browser:
        raise SystemExit("BLOCKED: matching Chrome and ChromeDriver required")
    if "br" in a.encodings and not shutil.which("brotli"):
        raise SystemExit("BLOCKED: brotli encoder required; no silent substitution")
    stage=a.stage.resolve()
    for path in ("browser.html","browser.mjs","phase-marker.txt"):
        if not (stage/path).is_file():
            raise SystemExit(f"Missing staged file: {path}")
    a.evidence.mkdir(parents=True,exist_ok=False)
    driver_port=port();base=f"http://127.0.0.1:{driver_port}"
    records=[];profiles=set();encoded={}
    with (a.evidence/"chromedriver.log").open("w") as log, tempfile.TemporaryDirectory() as tmp:
        proc=subprocess.Popen([driver,f"--port={driver_port}"],stdout=log,stderr=subprocess.STDOUT)
        try:
            for _ in range(50):
                try: call(base,"/status"); break
                except OSError: time.sleep(.2)
            else: raise RuntimeError("ChromeDriver did not start")
            for encoding in a.encodings:
                reps=prepare(stage,Path(tmp)/encoding,encoding)
                encoded[encoding]={p:{"rawBytes":x.raw_bytes,"encodedBytes":x.encoded_bytes,"sha256":x.sha256}
                                   for p,x in reps.items()}
                (a.evidence/"representations.json").write_text(json.dumps(encoded,indent=2))
                for i in range(a.trials):
                    order=("candidate","reference") if i%2==0 else ("reference","candidate")
                    for engine in order:
                        record={"encoding":encoding,"engine":engine,"trial":i,"status":"FAIL"}
                        dest=a.evidence/f"{encoding}-{engine}-{i}.json"
                        try:
                            run_trial(base,browser,stage,reps,engine,record,a.timeout)
                            profile=record["capabilities"].get("chrome",{}).get("userDataDir")
                            if not profile or profile in profiles:
                                raise RuntimeError("Independent Chrome profile identity not demonstrated")
                            profiles.add(profile)
                            print(encoding,engine,i,record["transfer"]["cached"]["observedCacheOutcome"],flush=True)
                        except Exception as e:
                            record.update(status="FAIL",error=str(e))
                            raise
                        finally:
                            dest.write_text(json.dumps(record,indent=2))
                        records.append(record)
            result={}
            for encoding in a.encodings:
                for engine in ENGINES:
                    selected=[r for r in records if r["encoding"]==encoding and r["engine"]==engine]
                    result[f"{encoding}/{engine}"]={name:{metric:distribution([r["transfer"][name][metric] for r in selected])
                        for metric in ("coreRequests","coreBodyBytes","coreResponseHeaderBytes","successfulStaticBodyBytes","successfulStaticResponseHeaderBytes")}
                        for name in ("cold","cached")}
                    result[f"{encoding}/{engine}"]["cacheOutcomes"]=[r["transfer"]["cached"]["observedCacheOutcome"] for r in selected]
            scope="Actual loopback HTTP response bytes successfully written: main engine assets separately from all successful static file responses. Header and body counts separate; excludes request bytes, TCP/TLS overhead and error bodies. Raw/gzip-9/Brotli-11 representations precomputed; not WAN delivery or mobile network latency. Cold includes navigation, fresh profile and first compile; cached uses a newly created worker in the same profile. No core request plus successful compile demonstrates payload reuse; it does not distinguish disk, memory or browser internal cache."
            (a.evidence/"summary.json").write_text(json.dumps({"status":"PASS","scope":scope,"trialsPerEngineEncoding":a.trials,"groups":result},indent=2))
        finally:
            if proc.poll() is None: proc.terminate();proc.wait(timeout=10)

if __name__=="__main__":
    main()
