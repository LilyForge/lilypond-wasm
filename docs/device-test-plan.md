# Device test plan (phase 10)

How to reproduce the phase 10 measurements and how to close the checks that need a person. Results and current gates: [phase 10 report](reports/10-validazione-mobile.md). Only synthetic fixtures are compiled; nothing is uploaded.

## Build the harness site

Fetch and verify the pinned engine (README, "Pinned engine"), then:

    python3 scripts/phase10/build.py EVIDENCE/phase07-browser/dist work/phase10/site

For the same-device Sightread comparison add `--reference work/sightread/src work/phase10/sightread-dist` (pinned source from `scripts/checkout_baseline.sh`; release assets listed in `build/sightread-baseline.json`, verified by the script). Serve it on an origin that never installed the offline release.

## Automated runs

| Target | Command |
|---|---|
| Desktop Chrome, Firefox | `node scripts/phase10/run.mjs playwright chrome\|firefox URL OUT.json` |
| Safari on macOS or iPad | `safaridriver -p 4723`, then `node scripts/phase10/run.mjs webdriver 4723 CAPS URL OUT.json` |
| Android Chrome | `adb reverse tcp:P tcp:P`, then `node scripts/phase10/run.mjs cdp SERIAL chrome URL OUT.json` |
| Android System WebView | `bash scripts/phase10/android/build.sh SITE OUT`, `adb install OUT/phase10harness.apk`, then `run.mjs cdp SERIAL webview https://appassets.androidplatform.net/harness.html#… OUT.json` |
| WKWebView on macOS | `swiftc -parse-as-library scripts/phase10/wkwebview/Harness.swift -o wkharness`, then `./wkharness SITE 'harness.html#auto=1&profile=full' OUT.json` |
| PWA / offline | `node scripts/phase10/offline.mjs …` (see the file header) |
| Summary | `python3 scripts/phase10/summarize.py EVIDENCE --export DIR` |

`URL` is `…/harness.html#auto=1&profile=smoke|quick|full&device=LABEL&run=UNIQUE-ID`; add `&engine=reference` or `&only=startup,editing`. iPad capabilities: `{"browserName":"Safari","platformName":"iOS","safari:useSimulator":false}`. The iPad needs *Settings → Apps → Safari → Advanced → Remote Automation*. Android needs USB or wireless debugging. A run must use a new `run` value: a reloaded tab with the same one does not restart, it reports the interrupted run.

Device service workers need HTTPS. Without a public host, create a short-lived local CA restricted by name constraints to the Mac's LAN address, serve with `server.py --cert --key --host`, install and trust the CA on the iPad, and **remove it afterwards** (*Settings → General → VPN & Device Management*). Never reuse it or keep its private key.

## Manual checks (no developer tools)

Open `harness.html` on the device, type a device label, and tick each box on the page after doing it; the export records the time.

1. **Home Screen app (iPad: Share → Add to Home Screen; Android: menu → Install app).** First press *Install for offline use* and wait for "Offline ready". Open the icon, run the *quick* profile.
2. **Airplane Mode.** With the app installed, enable Airplane Mode, close it from the app switcher, reopen it, run *quick*. Expected: it finishes.
3. **Background / foreground.** Start a run, switch to another app for 60 s, return. Note whether it continued, restarted or reported an interrupted run.
4. **Rotation.** Rotate twice during a run; the buttons and log stay usable.
5. **Low Power Mode / Battery Saver.** Enable it, run *quick*, disable it.
6. **Editor workflow** (`index.html`, after installation): type with the on-screen or hardware keyboard, *Compile*, tap a note (the cursor moves to its source), *PDF*, save the project, close, reopen.
7. **Export.** *Share / save JSON* (or *Copy JSON*) and send the file; it contains the user agent, screen and storage figures, no score other than the fixtures.

## iPad and iPhone WKWebView (not yet run)

Needs: Developer Mode enabled on the device, an Xcode release that supports its OS version, and a signing team. Create an empty iOS App target, add `scripts/phase10/wkwebview/Harness.swift` in place of the template sources, add the staged site directory as a folder reference named `site`, run on the device, and use the page's *Share* button for the JSON. The same checklist applies.
