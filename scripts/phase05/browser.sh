#!/usr/bin/env bash
# Real browser integration/benchmark of each equivalent candidate, same runner.
set -euo pipefail
run=${1:?source build}; p=${2:?profile}
case "$p" in baseline|link-o3|link-oz|memory-128|oz-memory-128) ;; *) exit 2;; esac
root=$run/profiles/$p
out=$run/phase05-evidence/$p
stage=$run/browser-$p
mkdir "$stage"
# All earlier real Worker / VFS / offline tests, no production changes.
bash scripts/phase02/stage.sh "$root" "$stage/worker"
python3 scripts/phase01/browser_test.py "$stage/worker" "$out/worker"
bash scripts/phase02/stage.sh "$root" "$stage/vfs"
cp scripts/phase03/browser.mjs "$stage/vfs/browser.mjs"
mkdir "$stage/vfs/fixtures"
cp -a tests/phase03/fixtures/dynamic "$stage/vfs/fixtures/"
cp "$run/evidence/phase03-native/score.midi" "$stage/vfs/fixtures/dynamic/native.midi"
python3 scripts/phase01/browser_test.py "$stage/vfs" "$out/vfs"
bash scripts/phase02/stage.sh "$root" "$stage/resources"
cp scripts/phase03/resources.mjs "$stage/resources/browser.mjs"
mv "$stage/resources/packages/compiler/worker.mjs" "$stage/resources/packages/compiler/worker-under-test.mjs"
cp scripts/phase03/worker-network-probe.mjs "$stage/resources/packages/compiler/worker.mjs"
mkdir "$stage/resources/fixtures"
cp -a "$run/evidence/phase03-native/resources-project" "$stage/resources/fixtures/resources"
cp "$run/evidence/phase03-native/resources-expected.json" "$stage/resources/fixtures/resources/expected.json"
python3 scripts/phase01/browser_test.py "$stage/resources" "$out/resources" --offline-after-preload
# Full actual browser corpus and source links, plus reference as a runner control.
bash scripts/phase02/stage.sh "$root" "$stage/matched"
cp scripts/phase04/{comparative.mjs,measure.mjs} "$stage/matched/"
cp "$stage/matched/comparative.mjs" "$stage/matched/browser.mjs"
mkdir "$stage/matched/reference"
cp -a "$run/reference/"{src,dist} "$stage/matched/reference/"
cp -a tests/phase04 "$stage/matched/corpus"
python3 scripts/phase01/browser_test.py "$stage/matched" "$out/matched" --timeout 2400
# Same real linear-memory observer and full 1000-job stress, not a reduced gate.
bash scripts/phase02/stage.sh "$root" "$stage/stress"
cp scripts/phase04/{stress.mjs,profile-worker.mjs,measure.mjs} "$stage/stress/"
cp "$stage/stress/stress.mjs" "$stage/stress/browser.mjs"
python3 scripts/phase01/browser_test.py "$stage/stress" "$out/stress" --timeout 2400
# Reuse phase04 server/measurement; raw and gzip sizes remain separate estimates,
# Brotli loopback is actually transferred, five independent profiles per engine.
cp benchmarks/transport/browser.mjs "$stage/matched/browser.mjs"
printf 'static benchmark marker\n' > "$stage/matched/phase-marker.txt"
python3 benchmarks/transport/run.py "$stage/matched" "$out/http" --trials 5 --encodings br
printf 'PASS\n' > "$out/browser-status.txt"
rm -rf "$stage" # preserve results, not duplicated staged binary packages
