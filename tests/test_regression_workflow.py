"""Guards for the single per-push regression entry point (.github/workflows/regression.yml)."""
import fnmatch
import os
import re
import subprocess
import unittest
from pathlib import Path

try:
    import yaml
except ImportError:  # Required (and enforced) in regression.yml's unit job only.
    if os.environ.get('REGRESSION_REQUIRE_YAML') == '1':
        raise
    yaml = None

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / '.github/workflows'
CALLED = ('phase07-e2e', 'phase08-offline', 'phase09-security')


def setUpModule():
    if yaml is None:
        raise unittest.SkipTest('PyYAML unavailable; enforced by REGRESSION_REQUIRE_YAML=1 in regression.yml')


def load(name):
    data = yaml.safe_load((WORKFLOWS / f'{name}.yml').read_text())
    return data, data[True]  # PyYAML parses the `on:` key as boolean True


def tracked(pattern):
    out = subprocess.run(['git', 'ls-files', pattern], cwd=ROOT, check=True, capture_output=True, text=True).stdout
    return [line for line in out.splitlines() if line]


def unit_commands():
    data, _ = load('regression')
    return '\n'.join(step.get('run', '') for step in data['jobs']['unit']['steps'])


class EntryPoint(unittest.TestCase):
    def test_runs_on_every_phase_branch_and_pr(self):
        _, on = load('regression')
        self.assertEqual(on['push']['branches'], ['phase[0-9]*'])
        self.assertEqual(on['pull_request']['branches'], ['main', 'phase[0-9]*'])
        for branch in ('phase09-security', 'phase10-validation'):
            self.assertTrue(fnmatch.fnmatchcase(branch, 'phase[0-9]*'))

    def test_engine_acceptance_workflows_are_called_after_unit(self):
        data, _ = load('regression')
        for name in CALLED:
            job = data['jobs'][name.split('-')[0]]
            self.assertEqual(job['uses'], f'./.github/workflows/{name}.yml')
            self.assertEqual(job['needs'], 'unit')

    def test_called_workflows_have_no_duplicate_push_trigger(self):
        for name in CALLED:
            _, on = load(name)
            self.assertIn('workflow_call', on, name)
            self.assertNotIn('push', on, name)
            self.assertNotIn('pull_request', on, name)


class Coverage(unittest.TestCase):
    """A new test file must not silently fall outside the per-push regression."""

    def test_every_node_test_file_is_run(self):
        node = [l for l in unit_commands().splitlines() if l.strip().startswith('node --test')]
        self.assertEqual(len(node), 1)
        patterns = node[0].split()[2:]
        for path in tracked('*.test.mjs'):
            self.assertTrue(any(fnmatch.fnmatchcase(path, p) for p in patterns), f'{path} not in regression')

    def test_every_python_test_directory_is_discovered(self):
        started = set(re.findall(r'unittest discover -s (\S+)', unit_commands()))
        for path in tracked('*test_*.py'):
            self.assertIn(str(Path(path).parent), started, f'{path} not in regression')


class ActionPinning(unittest.TestCase):
    def test_every_external_action_is_pinned_to_a_commit(self):
        loose = []
        for wf in sorted(WORKFLOWS.glob('*.yml')):
            data = yaml.safe_load(wf.read_text())
            for job_name, job in (data.get('jobs') or {}).items():
                refs = [job['uses']] if 'uses' in job else []
                refs += [step['uses'] for step in job.get('steps', []) if 'uses' in step]
                for ref in refs:
                    if ref.startswith('./'):
                        continue
                    if not re.fullmatch(r'[\w.-]+/[\w./-]+@[0-9a-f]{40}', ref):
                        loose.append(f'{wf.name} {job_name}: {ref}')
        self.assertEqual(loose, [])


if __name__ == '__main__':
    unittest.main()
