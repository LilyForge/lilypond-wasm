"""Documentation hygiene: local links resolve, reports follow docs/reports/NN-*.md."""
import re
import subprocess
import unittest
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
LINK = re.compile(r'(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)')


def tracked_markdown():
    out = subprocess.run(['git', 'ls-files', '*.md'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return [ROOT / p for p in out.splitlines() if not p.startswith('third_party/')]


class DocsHygiene(unittest.TestCase):
    def test_local_links_resolve(self):
        broken = []
        for md in tracked_markdown():
            text = re.sub(r'```.*?```', '', md.read_text(encoding='utf-8'), flags=re.S)
            for target in LINK.findall(text):
                if re.match(r'^[a-z][a-z0-9+.-]*:', target) or target.startswith('#'):
                    continue
                path = unquote(target.split('#', 1)[0])
                if path and not (md.parent / path).exists():
                    broken.append(f'{md.relative_to(ROOT)} -> {target}')
        self.assertEqual(broken, [])

    def test_reports_naming(self):
        reports = ROOT / 'docs' / 'reports'
        bad = [p.name for p in reports.glob('*.md') if not re.fullmatch(r'\d\d-[a-z0-9-]+\.md', p.name)]
        self.assertEqual(bad, [])
        stray = [p.name for p in (ROOT / 'docs').glob('*.md') if 'report' in p.name.lower()]
        self.assertEqual(stray, [], 'phase reports belong in docs/reports/NN-*.md')

    def test_gate_matrix_states(self):
        rows = [l for l in (ROOT / 'docs' / 'gates.md').read_text(encoding='utf-8').splitlines()
                if l.startswith('| ') and not l.startswith('| Gate') and not l.startswith('|---')]
        self.assertEqual(len(rows), 17)
        for row in rows:
            state = row.split('|')[3]
            self.assertRegex(state, r'\b(PASS|FAIL|BLOCKED|NOT RUN)\b', row)


if __name__ == '__main__':
    unittest.main()
