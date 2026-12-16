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
