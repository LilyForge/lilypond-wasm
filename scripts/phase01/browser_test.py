"""Run actual Chromium via WebDriver; no Selenium package or browser download.

--browser chrome (default) keeps this ChromeDriver path. chromium, firefox and webkit
delegate to scripts/browsers/run.mjs (Playwright desktop engines, same page contract).
"""
import argparse, json, shutil, socket, subprocess, sys, time, urllib.request
from pathlib import Path

def port():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); return s.getsockname()[1]

def call(base,path,method='GET',body=None):
    req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers={'Content-Type':'application/json'},method=method)
    with urllib.request.urlopen(req,timeout=240) as r: return json.load(r)['value']

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('root',type=Path);p.add_argument('evidence',type=Path);p.add_argument('--offline-after-preload',action='store_true');p.add_argument('--timeout',type=int,default=300);p.add_argument('--query',default='');p.add_argument('--cache',action='store_true');p.add_argument('--browser',choices=('chrome','chromium','firefox','webkit'),default='chrome');a=p.parse_args()
    if a.browser!='chrome':
        args=['node',str(Path(__file__).resolve().parents[1]/'browsers'/'run.mjs'),a.browser,str(a.root),str(a.evidence),'--timeout',str(a.timeout)]
        args+=(['--offline-after-preload'] if a.offline_after_preload else [])+(['--query',a.query] if a.query else [])+(['--cache'] if a.cache else [])
        raise SystemExit(subprocess.run(args).returncode)
    driver=shutil.which('chromedriver'); browser=shutil.which('google-chrome') or shutil.which('chromium')
    if not driver or not browser: raise SystemExit('BLOCKED: install matched Chromium/Chrome and ChromeDriver')
    a.evidence.mkdir(parents=True,exist_ok=True)
    dp,sp=port(),port();base=f'http://127.0.0.1:{dp}'; sid=None
    with (a.evidence/'chromedriver.log').open('w') as log:
        proc=subprocess.Popen([driver,f'--port={dp}'],stdout=log,stderr=subprocess.STDOUT)
        server=subprocess.Popen([sys.executable,str(Path(__file__).with_name('serve.py')),str(a.root),'--port',str(sp),*(['--cache'] if a.cache else [])])
        try:
            for i in range(50):
                try: call(base,'/status');break
                except OSError: time.sleep(.2)
            else: raise RuntimeError('ChromeDriver did not start')
            # Wait until the static server responds before starting navigation.
            for i in range(50):
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{sp}/browser.html',timeout=1) as r: r.read(1)
                    break
                except OSError: time.sleep(.2)
            else: raise RuntimeError('Static server did not start')
            version=call(base,'/session','POST',{'capabilities':{'alwaysMatch':{'browserName':'chrome','goog:chromeOptions':{'binary':browser,'args':['--headless=new','--disable-dev-shm-usage']}}}})
            sid=version['sessionId']; path='/session/'+sid
            call(base,path+'/timeouts','POST',{'pageLoad':240000,'script':240000})
            call(base,path+'/url','POST',{'url':f'http://127.0.0.1:{sp}/browser.html'+('?' + a.query if a.query else '')})
            deadline=time.monotonic()+a.timeout; offline=False
            while time.monotonic()<deadline:
                result=call(base,path+'/execute/sync','POST',{'script':'const e=document.getElementById("result");return {status:e?.dataset.status,text:e?.textContent,network:e?.dataset.network};','args':[]})
                if a.offline_after_preload and not offline and result.get('network')=='ready':
                    server.terminate();server.wait(timeout=10);offline=True
                    call(base,path+'/execute/sync','POST',{'script':'document.getElementById("result").dataset.network="offline";','args':[]})
                    print('Static HTTP server stopped after Worker preload')
                if result.get('status') in ('PASS','FAIL'):
                    (a.evidence/'browser.json').write_text(json.dumps({'capabilities':version['capabilities'],'result':json.loads(result['text'])},indent=2))
                    if result['status']!='PASS': raise RuntimeError(result['text'])
                    if a.offline_after_preload and not offline: raise RuntimeError('Offline handshake not exercised')
                    print('Actual browser smoke PASS');return
                time.sleep(1)
            (a.evidence/'timeout.json').write_text(json.dumps(result,indent=2))
            raise RuntimeError('Browser smoke timed out')
        finally:
            if sid:
                try: call(base,'/session/'+sid,'DELETE')
                except OSError: pass
            for child in (proc,server):
                if child.poll() is None: child.terminate(); child.wait(timeout=10)
if __name__=='__main__': main()
