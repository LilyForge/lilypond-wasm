| Evidence | Complete | Failed | Preload p50/p95 | First compile | Warm monody | Warm quartet | First page warm | Corpus | Orchestra SVG s | Large bars ok | Alloc ok MiB | Session p50/p95 | Peak linear MiB | Max UI gap ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| android-huawei-chrome-candidate.json | yes | 2 | 1846 / 1898 (n=3) | 13490 / 19092 (n=3) | 13206 / 13254 (n=10) | 14038 / 14890 (n=10) | 13230 / 13285 (n=10) | 36/37 | timed-out | 4 | 192 | 10305 / 10418 (n=25) | 382 | 173 |
| android-huawei-chrome-editing.json | yes | 0 | — | — | — | — | — | 0/0 | — | — | — | — | — | 68 |
| android-huawei-chrome-reference.json | yes | 3 | 1452 / 2370 (n=3) | 21604 / 21751 (n=3) | 12918 / 13384 (n=10) | 13790 / 13941 (n=10) | 12942 / 13415 (n=10) | 36/37 | runtime-error | 4 | — | 10260 / 10586 (n=25) | — | 135 |
| android-huawei-webview.json | yes | 2 | 1867 / 1952 (n=3) | 12152 / 21061 (n=3) | 12170 / 15887 (n=10) | 13270 / 13939 (n=10) | 12191 / 15912 (n=10) | 36/37 | timed-out | 4 | 192 | 9288 / 9409 (n=25) | 382 | 648 |
| android-xiaomi-chrome-candidate.json | NO | 0 | 720 / 8887 (n=5) | 1445 / 1783 (n=5) | 1304 / 1429 (n=30) | 1431 / 1543 (n=30) | 1317 / 1443 (n=30) | 37/37 | 108.3 | 4 | 384 | — | 649 | 159 |
| desktop-chrome-editing.json | yes | 0 | — | — | — | — | — | 0/0 | — | — | — | — | — | 53 |
| desktop-chrome-reference.json | yes | 0 | 134 / 139 (n=3) | 830 / 836 (n=3) | 524 / 542 (n=10) | 571 / 580 (n=10) | 525 / 544 (n=10) | 37/37 | 41.0 | 32 | — | 419 / 436 (n=25) | — | 53 |
| desktop-chrome.json | yes | 0 | 149 / 156 (n=5) | 486 / 616 (n=5) | 471 / 483 (n=30) | 520 / 528 (n=30) | 473 / 485 (n=30) | 37/37 | 39.1 | 128 | 384 | 378 / 385 (n=200) | 851 | 53 |
| desktop-firefox-reference.json | yes | 0 | 162 / 178 (n=3) | 656 / 659 (n=3) | 629 / 640 (n=10) | 662 / 677 (n=10) | 630 / 642 (n=10) | 37/37 | 38.6 | 32 | — | 511 / 528 (n=25) | — | 51 |
| desktop-firefox.json | yes | 0 | 214 / 341 (n=5) | 617 / 621 (n=5) | 584 / 602 (n=30) | 622 / 631 (n=30) | 585 / 603 (n=30) | 37/37 | 38.5 | 128 | 384 | 483 / 509 (n=200) | 851 | 56 |
| ipad-safari-candidate.json | yes | 0 | 383 / 5551 (n=5) | 549 / 550 (n=5) | 434 / 458 (n=30) | 456 / 587 (n=30) | 435 / 459 (n=30) | 37/37 | 27.6 | 128 | 384 | 353 / 424 (n=200) | 856 | 56 |
| ipad-safari-editing.json | yes | 0 | — | — | — | — | — | 0/0 | — | — | — | — | — | 54 |
| ipad-safari-reference.json | yes | 63 | 237 / 5203 (n=3) | — | — | — | — | 0/37 | runtime-error | — | — | 0 / 0 (n=25) | — | 55 |
| mac-safari-reference.json | yes | 0 | 101 / 113 (n=3) | 595 / 616 (n=3) | 435 / 472 (n=10) | 459 / 465 (n=10) | 436 / 473 (n=10) | 37/37 | 29.4 | 32 | — | 349 / 379 (n=25) | — | 998 |
| mac-safari.json | yes | 0 | 183 / 188 (n=5) | 610 / 633 (n=5) | 470 / 599 (n=30) | 502 / 641 (n=30) | 472 / 601 (n=30) | 37/37 | 30.9 | 128 | 384 | 445 / 461 (n=200) | 856 | 1002 |
| mac-wkwebview.json | yes | 1 | 171 / 186 (n=5) | 657 / 666 (n=5) | 490 / 519 (n=30) | 516 / 522 (n=30) | 492 / 522 (n=30) | 37/37 | 33.3 | 64 | 384 | 377 / 386 (n=200) | 649 | 1034 |

- android-huawei-chrome-candidate.json: 23/23 SVG/MIDI outputs byte-identical to desktop-chrome.json
- android-huawei-webview.json: 23/23 SVG/MIDI outputs byte-identical to desktop-chrome.json
- android-xiaomi-chrome-candidate.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome.json
- desktop-firefox.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome.json
- ipad-safari-candidate.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome.json
- mac-safari.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome.json
- mac-wkwebview.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome.json
- android-huawei-chrome-reference.json: 23/23 SVG/MIDI outputs byte-identical to desktop-chrome-reference.json
- desktop-firefox-reference.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome-reference.json
- mac-safari-reference.json: 24/24 SVG/MIDI outputs byte-identical to desktop-chrome-reference.json

- android-huawei-chrome-candidate.json failed: corpus orchestra/svg timed-out; large 8bars timed-out
- android-huawei-chrome-reference.json failed: corpus orchestra/svg runtime-error; large 8bars runtime-error; large 8bars/fresh-worker-next-job runtime-error
- android-huawei-webview.json failed: corpus orchestra/svg timed-out; large 8bars timed-out
- ipad-safari-reference.json failed: startup first-compile runtime-error; startup first-compile runtime-error; startup first-compile runtime-error; warm monody runtime-error; warm monody runtime-error; warm monody runtime-error; warm monody runtime-error; warm monody runtime-error
- mac-wkwebview.json failed: large 128bars timed-out
