import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts/phase05'))
from equivalence import evaluate

class VariantEquivalence(unittest.TestCase):
    def test_exact_baseline_only_not_native_waiver(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); corpus=root/'corpus'; corpus.mkdir()
            (corpus/'corpus.json').write_text(json.dumps([{'id':'one','formats':['svg'],'expect':'success'}]))
            b=root/'baseline'; c=root/'variant'
            def svg(x):return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path transform="translate({x} 1)" d="M0 0L4 4"/></svg>'
            for run in (b,c):
                for name in ('native','reference','candidate'):
                    d=run/name/'one/svg';d.mkdir(parents=True)
                    (d/'result.json').write_text(json.dumps({'exitCode':0,'logs':[]}))
                    (d/'score.svg').write_text(svg(2 if name=='candidate' else 1))
            r=evaluate(corpus,b,c)
            self.assertEqual(r['exactVariantRegression'],'PASS')
            self.assertEqual(r['strictNativeParity'],'FAIL')
            path=c/'candidate/one/svg/score.svg';path.write_text(svg(3))
            self.assertEqual(evaluate(corpus,b,c)['exactVariantRegression'],'FAIL')
            path.write_text(svg(2))
            (path.parent/'result.json').write_text(json.dumps({'exitCode':0,'logs':['score.ly:2:1: warning: unexpected']}))
            self.assertEqual(evaluate(corpus,b,c)['exactVariantRegression'],'FAIL')
            path.unlink()
            self.assertEqual(evaluate(corpus,b,c)['exactVariantRegression'],'FAIL')

if __name__=='__main__':unittest.main()
