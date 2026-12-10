import copy,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import verify_phase00_lock as v
class Phase00LockTests(unittest.TestCase):
    def test_metadata(self): self.assertEqual(v.validate(v.read_json(v.LOCK)),[])
    def test_missing_font(self):
        lock=v.read_json(v.LOCK);lock['native']['fontClassifications'].pop();self.assertIn('font classification incomplete or inconsistent',v.validate(lock))
    def test_missing_archive(self):
        lock=v.read_json(v.LOCK);lock['sdk']['archives'].pop();self.assertIn('SDK archive lock incomplete',v.validate(lock))
