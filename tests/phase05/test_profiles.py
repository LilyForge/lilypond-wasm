import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts/phase05'))
from profiles import recipe, PROFILES, LINK, MEMORY, GC, EXTRA
from review import distribution, browser_signature

class Profiles(unittest.TestCase):
    def setUp(self):
        self.source='export CFLAGS="-O2 -fwasm-exceptions"\n'+LINK+' \\\n'+GC+' \\\n'+MEMORY+'\n'

    def test_exact_baseline(self): self.assertEqual(recipe(self.source,'baseline'),self.source)
    def test_controlled_profiles(self):
        for p,(opt,mem) in PROFILES.items():
            got=recipe(self.source,p)
            self.assertEqual(got,self.source.replace(LINK,LINK.replace('-O2',opt)).replace(MEMORY,MEMORY.replace('256MB',mem)).replace(GC,GC+EXTRA.get(p,'')))
            self.assertIn(GC,got)
            self.assertIn('CFLAGS="-O2 -fwasm-exceptions"',got)
    def test_combined_profile(self):
        self.assertEqual(PROFILES['oz-memory-128'], ('-Oz', '128MB'))
        self.assertIn('-sINITIAL_MEMORY=128MB', recipe(self.source, 'oz-memory-128'))
        self.assertIn('em++ -Oz', recipe(self.source, 'oz-memory-128'))
    def test_only_the_locals_profile_adds_passes_after_the_spill(self):
        self.assertEqual(list(EXTRA), ['oz-memory-128-locals'])
        got = recipe(self.source, 'oz-memory-128-locals')
        passes = GC + ',--coalesce-locals,--reorder-locals,--vacuum'
        self.assertEqual(got.replace(passes, GC), recipe(self.source, 'oz-memory-128'))
    def test_reject_drift(self):
        for anchor in (LINK,MEMORY,GC):
            with self.assertRaises(ValueError):recipe(self.source.replace(anchor,''),'link-o3')
            with self.assertRaises(ValueError):recipe(self.source+'\n'+anchor,'link-oz')
    def test_distribution(self):
        self.assertEqual(distribution(list(range(1,31)))['p95'],29)
        with self.assertRaises(ValueError):distribution([])
        with self.assertRaises(ValueError):distribution([float('nan')])
    def test_svg_hash_not_ignored(self):
        r={'format':'svg','status':'succeeded','logs':[],'artifacts':[{'path':'score.svg','sha256':'a'}]}
        s=browser_signature(r);r['artifacts'][0]['sha256']='b';self.assertNotEqual(s,browser_signature(r))
        r['format']='pdf';s=browser_signature(r);r['artifacts'][0]['sha256']='c';self.assertEqual(s,browser_signature(r))

if __name__=='__main__':unittest.main()
