import importlib.util
import tempfile
import unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('phase04_compare',Path(__file__).resolve().parents[1]/'scripts/phase04/compare.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class Phase04Comparison(unittest.TestCase):
    def test_svg_geometry_and_serialization(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'x.svg'
            def sig(body):
                p.write_text(body);return m.svg_signature(p)
            a=sig('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0L1 1"/></svg>')
            b=sig('<svg viewBox="0 0 2 2" xmlns="http://www.w3.org/2000/svg">\n<path d="M0 0L1 1" />\n</svg>')
            c=sig('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0L2 1"/></svg>')
            self.assertEqual(a,b);self.assertNotEqual(a,c)
    def test_midi_pitch_timing_and_invalid(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'x.midi'
            def sig(track):
                data=bytes.fromhex(track);p.write_bytes(bytes.fromhex('4d54686400000006000000010060')+b'MTrk'+len(data).to_bytes(4,'big')+data)
                return m.midi_signature(p)
            a=sig('00903c4060803c0000ff2f00')
            self.assertEqual(a,sig('00903c40603c0000ff2f00'))
            self.assertNotEqual(a,sig('00903d4060803d0000ff2f00'))
            self.assertNotEqual(a,sig('00903c4030803c0000ff2f00'))
            with self.assertRaises(ValueError):sig('00903c40')


    def test_exact_recorded_deviation_gate(self):
        diff=dict(fixture='score',format='svg',engine='candidate',severity='unclassified',
                  nativeSignatureSha256='a',engineSignatureSha256='b')
        report=dict(status='FAIL',differences=[diff])
        context={'hostImageId':'test'}
        review=dict(schemaVersion=1,context=context,differenceCount=1,
                    differenceDigest=m.signature_digest([['score','svg','candidate','a','b']]))
        self.assertEqual(m.assess_review(report,review,context)['status'],'PASS')
        self.assertEqual(report['status'],'FAIL')
        for change in (dict(engineSignatureSha256='c'),dict(nativeSignatureSha256='c'),
                       dict(severity='critical'),dict(format='midi'),dict(fixture='other')):
            altered=dict(report,differences=[dict(diff,**change)])
            self.assertEqual(m.assess_review(altered,review,context)['status'],'FAIL')
        self.assertEqual(m.assess_review(report,review,{'hostImageId':'other'})['status'],'FAIL')
        self.assertEqual(m.assess_review(dict(report,differences=[diff,diff]),review,context)['status'],'FAIL')
        self.assertEqual(m.assess_review(dict(report,differences=[]),review,context)['status'],'PASS')
