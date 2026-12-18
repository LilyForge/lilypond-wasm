"""The service worker's worker-src allowlist equals the compiler worker's static import closure."""
import re, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMPILER = ROOT / 'packages' / 'compiler'
STATIC_IMPORT = re.compile(r"^\s*import\s[^'\"]*?from\s*['\"]\./([\w.-]+\.mjs)['\"]", re.M)


def closure(entry):
    seen, todo = set(), [entry]
    while todo:
        for name in STATIC_IMPORT.findall((COMPILER / todo.pop()).read_text()):
            if name not in seen:
                seen.add(name); todo.append(name)
    return seen


class WorkerCSP(unittest.TestCase):
    def test_allowlist_matches_static_imports(self):
        sw = (ROOT / 'scripts' / 'phase08' / 'sw.js').read_text()
        listed = re.search(r"const workerImports=\[([^\]]*)\]", sw).group(1)
        self.assertEqual(set(re.findall(r"'([\w.-]+\.mjs)'", listed)), closure('worker.mjs'))
        self.assertNotIn("worker-src 'self'", sw)
        self.assertNotIn("'unsafe-eval'", sw.replace("'wasm-unsafe-eval'", ''))


if __name__ == '__main__':
    unittest.main()
