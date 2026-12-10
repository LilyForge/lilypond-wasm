// A real baseline smoke, not a LilyForge engine test. The CI audit verifies dist before use.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createReusableCompiler } from '../work/sightread/src/index.mjs';
const compiler = createReusableCompiler();
const source = await readFile(new URL('../tests/fixtures/scale.ly', import.meta.url), 'utf8');
try {
  const { files, logs } = await compiler.compile(source, { format: 'svg', signal: AbortSignal.timeout(90_000) });
  const svg = Object.entries(files).find(([name]) => name.endsWith('.svg'));
  assert.ok(svg && new TextDecoder().decode(svg[1]).includes('<svg'), 'missing SVG output');
  console.log(JSON.stringify({status:'PASS', node:process.version, outputs:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.length])), logs}, null, 2));
} finally { compiler.dispose(); }
