// Two engine builds, the same compiler code and corpus: status, exit code, diagnostics and every
// output file must be equal. Only the PDF creation date and printed durations are ignored.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadEngine, runJob} from '../../packages/compiler/engine.mjs';

const [first, second, corpus] = process.argv.slice(2).map(p => resolve(p));
if (!corpus) throw Error('usage: engine_equivalence.mjs DIST_A DIST_B CORPUS_DIR');
globalThis.fetch = async url => new Response(await readFile(new URL(url)));
const engines = [];
for (const dist of [first, second]) engines.push(await loadEngine(pathToFileURL(dist + '/').href, () => {}));
const sha = b => createHash('sha256').update(b).digest('hex');
const content = a =>
  a.format === 'pdf'
    ? Buffer.from(a.bytes).toString('latin1').replace(/\/CreationDate \([^)]*\)/g, '')
    : Buffer.from(a.bytes);
let failures = 0, files = 0;
const cases = JSON.parse(await readFile(join(corpus, 'corpus.json'), 'utf8'));
for (const c of cases) {
  const inputs = await Promise.all(
    c.files.map(async path => ({path, bytes: new Uint8Array(await readFile(join(corpus, 'fixtures', c.id, path)))})),
  );
  const seen = [];
  for (const engine of engines) {
    const r = await runJob(
      engine,
      {files: inputs, entry: c.entry, includePaths: [], formats: ['svg', 'pdf', 'midi'], pointAndClick: false},
      () => {},
    );
    seen.push({
      status: r.status,
      exitCode: r.exitCode,
      logs: r.logs.map(l => l.replace(/\d+\.\d+ seconds/g, 'N seconds')),
      outputs: r.artifacts.map(a => [a.path, sha(content(a))]),
    });
  }
  const same = JSON.stringify(seen[0]) === JSON.stringify(seen[1]);
  if (!same) failures++;
  files += seen[0].outputs.length;
  console.log(`${same ? 'PASS' : 'FAIL'} ${c.id}: ${seen[0].status}, ${seen[0].outputs.length} files`);
  if (!same) console.log(JSON.stringify(seen, null, 1));
}
console.log(`${failures ? 'FAIL' : 'PASS'} ${cases.length} cases, ${files} output files compared`);
process.exit(failures || !files ? 1 : 0);
