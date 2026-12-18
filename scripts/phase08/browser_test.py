"""Actual Chrome + ChromeDriver, real static server, CDP offline with SW and persisted reload."""
import argparse, functools, json, shutil, socket, subprocess, sys, threading, time
from http.server import ThreadingHTTPServer
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'phase01'))
from browser_test import call,port
from serve import Handler

class ServerHandler(Handler):
    def do_GET(self):
        self.server.requests.append(self.path)
        self.server.request_details.append({'path':self.path,'serviceWorker':self.headers.get('Service-Worker'),'fetchDest':self.headers.get('Sec-Fetch-Dest'),'denied':self.server.blocked})
        if self.server.blocked:
            self.server.blocked_requests.append(self.path)
            self.connection.shutdown(socket.SHUT_RDWR);self.connection.close();return
        super().do_GET()
    def log_message(self,*args): pass

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path);parser.add_argument('upgrade',type=Path);parser.add_argument('evidence',type=Path)
    a=parser.parse_args();a.root=a.root.resolve();a.upgrade=a.upgrade.resolve()
    a.evidence.mkdir(parents=True,exist_ok=True)
    (a.root/'activation.html').write_text('<!doctype html><title>Uncontrolled lifecycle probe</title>')
    driver=shutil.which('chromedriver');browser=shutil.which('google-chrome') or shutil.which('chromium')
    if not driver or not browser:raise SystemExit('BLOCKED: matched Chrome and ChromeDriver required')
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(ServerHandler,directory=str(a.root)))
    server.requests=[];server.request_details=[];server.blocked_requests=[];server.blocked=False;threading.Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}';dp=port();base=f'http://127.0.0.1:{dp}'
    log=(a.evidence/'chromedriver.log').open('w');proc=subprocess.Popen([driver,f'--port={dp}'],stdout=log,stderr=subprocess.STDOUT)
    session=None;checks=[];info={}
    def check(value,label):
        if not value:raise AssertionError(label)
        checks.append(label);print(label,flush=True)
    try:
        for i in range(50):
            try:call(base,'/status');break
            except OSError:time.sleep(.2)
        info=call(base,'/session','POST',{'capabilities':{'alwaysMatch':{'browserName':'chrome','goog:chromeOptions':{'binary':browser,'args':['--headless=new','--disable-dev-shm-usage']}}}})
        session='/session/'+info['sessionId']
        def command(path,body):return call(base,session+path,'POST',body)
        def js(script,*args):return command('/execute/sync',{'script':script,'args':list(args)})
        def asyncjs(script,*args):return command('/execute/async',{'script':script,'args':list(args)})
        def navigate(url):command('/url',{'url':url})
        def reload():command('/refresh',{})
        def close_client_reopen(url):
            old_handle=call(base,session+'/window')
            fresh=command('/window/new',{'type':'tab'})['handle']
            command('/window',{'handle':old_handle});call(base,session+'/window','DELETE')
            command('/window',{'handle':fresh})
            # Remain outside the app scope until the waiting worker really activates.
            # Reopening immediately can race the SW activation task and acquire the old controller.
            navigate(origin+'/activation.html')
            end=time.monotonic()+30
            while time.monotonic()<end:
                activated=asyncjs("""
const done=arguments[arguments.length-1];navigator.serviceWorker.getRegistration(arguments[0]).then(r=>done(!!r?.active&&r.active.state==='activated'&&!r.waiting&&!r.installing)).catch(()=>done(false));
""",origin+'/app/')
                if activated:break
                time.sleep(.2)
            else:raise AssertionError('Waiting service worker did not activate after old client closed')
            navigate(url)
        def wait(script,timeout=180):
            end=time.monotonic()+timeout
            while time.monotonic()<end:
                result=js(script)
                if result:return result
                time.sleep(.25)
            raise AssertionError('Timeout: '+script+' '+str(js('return document.body?.innerText.slice(0,2000)')))
        command('/timeouts',{'pageLoad':240000,'script':240000})
        def offline(value):
            command('/goog/cdp/execute',{'cmd':'Network.enable','params':{}})
            command('/goog/cdp/execute',{'cmd':'Network.emulateNetworkConditions','params':{'offline':value,'latency':0,'downloadThroughput':-1,'uploadThroughput':-1}})
        def ready():return wait("return document.querySelector('#offline-state')?.dataset.ready==='true' && document.querySelector('#offline-state').dataset.release")
        navigate(origin+'/consumer/index.html')
        check(wait("return document.body.dataset.result")=='PASS','clean npm package: actual SVG/PDF/MIDI')
        navigate(origin+'/vite/')
        check(wait("return document.body.dataset.result")=='PASS','Vite build: actual local SVG')
        navigate(origin+'/native/host.html')
        check(wait("return document.querySelector('#result').dataset.status")=='PASS','bundled host probe in Chromium, without service worker')
        navigate(origin+'/native/memory.html?ceilingMiB=1024')
        check(wait("return document.querySelector('#result').dataset.status")=='PASS','memory probe: engine declaration, fresh instances, growth to 1 GiB')
        print('memory probe',js("return document.querySelector('#result').textContent")[:600].replace('\n',' '))
        navigate(origin+'/app/')
        release=ready();check(len(release)==64,'fresh verified offline install')
        # Save a real two-file project through demo UI.
        js("""const upload=document.querySelector('input[aria-label="Add source files"]');
        const transfer=new DataTransfer();transfer.items.add(new File(["melody = { c'4 d' e' f' }"],'music.ily'));
        upload.files=transfer.files;upload.dispatchEvent(new Event('change'));
        """)
        wait("return [...document.querySelector('select[aria-label=\"Source file\"]').options].some(o=>o.value==='music.ily')")
        js("""const s=document.querySelector('#source');
        s.value='\\\\version "2.26.0"\\n#(ly:message "offline Scheme executed")\\n\\\\include "music.ily"\\n\\\\score { \\\\melody \\\\layout {} \\\\midi {} }';
        s.dispatchEvent(new Event('input'));document.querySelector('#save').click();""")
        wait("return document.querySelector('#storage-state').textContent.startsWith('Saved locally')")
        project=js("return document.querySelector('#source').value")
        # Reload offline with a fresh JS/worker instance. Verify real formats and no static requests during jobs.
        server.blocked=True;offline(True);reload();check(ready()==release,'offline reload controlled by same release with static origin disconnected')
        check(js("return document.querySelector('#source').value")==project,'IndexedDB snapshot restored after offline reload')
        # Chrome may independently check sw.js after navigation, even when CDP
        # emulates page offline. Its request is denied by the disconnected origin.
        # Let that navigation-triggered check settle before measuring jobs.
        time.sleep(8)
        before=len(server.request_details)
        for id,magic in [('compile','<svg'),('pdf','%PDF-'),('midi','MThd'),('svg','<svg')]:
            js("document.querySelector('#'+arguments[0]).click()",id)
            wait("return document.querySelector('#status').textContent!=='Compiling…'")
            check(js("return document.querySelector('#status').textContent.startsWith('succeeded')"),'offline multifile '+id+' compilation')
            if id=='compile':
                check(js("return document.querySelector('#logs').textContent.includes('offline Scheme executed')"),'Scheme evaluated during offline engraving')
            if id!='compile':
                b=asyncjs("""const done=arguments[arguments.length-1];const a=document.querySelector('#downloads a');fetch(a.href).then(r=>r.text()).then(s=>done(s.includes(arguments[0]))).catch(e=>done(false));""",magic)
                check(b,id+' signature')
        during=server.request_details[before:]
        def browser_sw_update(r):
            return r['denied'] and r['path']=='/app/sw.js' and (r['serviceWorker']=='script' or r['fetchDest']=='serviceworker')
        # Browser-managed service worker script checks are not engine fetches.
        # They must be identified by the actual browser headers and denied.
        # Every other HTTP request, including any compiler assets, fails the gate.
        check(all(browser_sw_update(r) for r in during),'zero compiler/app HTTP requests during offline jobs: '+str(during))
        check(all(browser_sw_update(r) for r in server.request_details if r['denied']),'only browser-managed SW script check attempted at disconnected origin')
        # Simulate eviction of one required asset, not the projects database.
        deleted=asyncjs("""const done=arguments[arguments.length-1];(async()=>{const key=(await caches.keys()).find(x=>x.endsWith(arguments[0]));return (await caches.open(key)).delete(new URL('dist/runtime.data.bin',location.href))})().then(done).catch(()=>done(false));""",release)
        check(deleted,'eviction fixture removed runtime asset')
        reload()
        check(wait("return document.querySelector('#offline-state')?.textContent.startsWith('Not offline ready')"),'partial cache rejects readiness offline')
        check(js("return document.querySelector('main').inert"),'compile blocked on missing asset')
        server.blocked=False;offline(False);js("document.querySelector('#recover').click()")
        check(ready()==release,'online asset repair')
        check(js("return document.querySelector('#source').value")==project,'repair retains saved project')
        # Publish new version with one corrupted file. Old cache must remain active.
        current=a.root/'app';old=a.root/'old-app'
        current.rename(old);shutil.copytree(a.upgrade,current)
        damaged=current/'dist/lilypond.mjs';original=damaged.read_bytes();damaged.write_bytes(original+b'\n')
        check(asyncjs("""const done=arguments[arguments.length-1];navigator.serviceWorker.getRegistration().then(async r=>{r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>{if(w.state==='redundant')done(true);if(w.state==='installed')done(false);});});await r.update();setTimeout(()=>done(false),120000);}).catch(()=>done(false));"""),'corrupt update fails installation')
        check(ready()==release,'previous release still active after failed upgrade')
        damaged.write_bytes(original)
        check(asyncjs("""const done=arguments[arguments.length-1];navigator.serviceWorker.getRegistration().then(async r=>{await r.update();const end=Date.now()+150000;while(Date.now()<end){if(r.waiting)return done(true);await new Promise(r=>setTimeout(r,200));}done(false);}).catch(()=>done(false));"""),'corrected upgrade waiting, no forced update')
        check(ready()==release,'old release remains active in open client')
        close_client_reopen(origin+'/app/')
        upgraded=ready();check(upgraded!=release,'new release activates after old client closes')
        check(js("return document.querySelector('#source').value")==project,'upgrade retains project')
        # Restore the previous immutable version to simulate rollback.
        shutil.rmtree(current);old.rename(current)
        check(asyncjs("""const done=arguments[arguments.length-1];navigator.serviceWorker.getRegistration().then(async r=>{await r.update();const end=Date.now()+150000;while(Date.now()<end){if(r.waiting)return done(true);await new Promise(r=>setTimeout(r,200));}done(false);}).catch(()=>done(false));"""),'previous release verifies as rollback')
        close_client_reopen(origin+'/app/')
        check(ready()==release,'rollback activates previous version')
        check(js("return document.querySelector('#source').value")==project,'rollback retains project')
        # Actual download from portable backup control, then independent IndexedDB loss.
        download_dir=a.root.parent/'downloads';download_dir.mkdir()
        command('/goog/cdp/execute',{'cmd':'Browser.setDownloadBehavior','params':{'behavior':'allow','downloadPath':str(download_dir)}})
        js("document.querySelector('#backup').click()")
        backup=download_dir/'lilyforge-project.json'
        end=time.monotonic()+20
        while not backup.is_file() and time.monotonic()<end:time.sleep(.2)
        check(backup.is_file(),'actual portable project download')
        snapshot=backup.read_text()
        check(any(f['text']==project for f in json.loads(snapshot)['files']),'export contains saved multifile source')
        check(asyncjs("""const done=arguments[arguments.length-1];const r=indexedDB.deleteDatabase('lilyforge-projects-v1');r.onsuccess=()=>done(true);r.onerror=r.onblocked=()=>done(false);"""),'simulated project database eviction')
        server.blocked=True;offline(True);reload();check(ready()==release,'release still loads after project storage loss')
        check(js("return document.querySelector('#source').value")!=project,'evicted project does not falsely appear restored')
        js("""const input=document.querySelector('#restore');const t=new DataTransfer();t.items.add(new File([arguments[0]],'lilyforge-project.json',{type:'application/json'}));input.files=t.files;input.dispatchEvent(new Event('change'));""",snapshot)
        wait("return document.querySelector('#storage-state').textContent.startsWith('Project imported')")
        check(js("return document.querySelector('#source').value")==project,'portable backup restores project without network')
        js("""const input=document.querySelector('#restore');const t=new DataTransfer();t.items.add(new File(['{}'],'invalid.json',{type:'application/json'}));input.files=t.files;input.dispatchEvent(new Event('change'));""")
        wait("return document.querySelector('#storage-state').textContent.startsWith('Import failed')")
        check(js("return document.querySelector('#source').value")==project,'invalid import preserves restored project')
        js("document.querySelector('#save').click()");wait("return document.querySelector('#storage-state').textContent.startsWith('Saved locally')")
        server.blocked=False;offline(False)
        # Fresh origin scope with corrupt manifest, fails closed.
        broken=a.root/'broken';shutil.copytree(current,broken);(broken/'release.json').write_text('{}')
        navigate(origin+'/broken/')
        check(wait("return document.querySelector('#offline-state')?.textContent.includes('failed')"),'fresh manifest mismatch refuses install')
        check(js("return !document.querySelector('#offline-state').dataset.ready && document.querySelector('main').inert"),'fresh install never claims readiness')
        verdict='PASS'
    except Exception as e:
        verdict='FAIL';checks.append(str(e));raise
    finally:
        (a.evidence/'browser.json').write_text(json.dumps({'status':locals().get('verdict','FAIL'),'capabilities':info.get('capabilities',{}),'checks':checks,'requests':server.requests,'blockedRequests':server.blocked_requests,'requestDetails':server.request_details},indent=2))
        if session:
            try:call(base,session,'DELETE')
            except OSError:pass
        proc.terminate();proc.wait(timeout=10);log.close();server.shutdown()

if __name__=='__main__':main()
