"""The compiler worker's CSP admits its own static imports and nothing cross-origin."""
import re, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMPILER = ROOT / 'packages' / 'compiler'
STATIC_IMPORT = re.compile(r"^\s*import\s[^'\"]*?from\s*['\"]([^'\"]+)['\"]", re.M)


def closure(entry):
    seen, todo = set(), [entry]
    while todo:
        for spec in STATIC_IMPORT.findall((COMPILER / todo.pop()).read_text()):
            if spec not in seen:
                seen.add(spec); todo.append(spec.removeprefix('./'))
    return seen


class WorkerCSP(unittest.TestCase):
    def test_worker_policy(self):
        sw = (ROOT / 'scripts' / 'phase08' / 'sw.js').read_text()
        policy = re.search(r"headers\['Content-Security-Policy'\]=\"([^\"]+)\"", sw).group(1)
        directives = {d.split()[0]: d.split()[1:] for d in policy.split('; ')}
        # Module worker static imports are checked against worker-src: it must admit 'self'.
        self.assertEqual(directives['worker-src'], ["'self'"])
        self.assertEqual(directives['script-src'], ["'self'", "'wasm-unsafe-eval'"])
        self.assertEqual(directives['connect-src'], ["'self'"])
        self.assertEqual(directives['default-src'], ["'none'"])
        # Every static import is same-directory relative, hence same-origin under 'self'.
        imports = closure('worker.mjs')
        self.assertTrue(imports)
        for spec in imports:
            self.assertRegex(spec, r'^\./[\w.-]+\.mjs$')


if __name__ == '__main__':
    unittest.main()
