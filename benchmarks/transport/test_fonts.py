import gzip
import json
import struct
import tempfile
import unittest
from pathlib import Path
from font_inventory import runtime,native,compare

def pack(path,files):
    entries=[];payload=b""
    for name,value in files:
        entries.append([name,len(payload),len(value)]);payload+=value
    header=json.dumps({"version":1,"lilypond":"2.26.0","entries":entries}).encode()
    path.write_bytes(gzip.compress(struct.pack("<I",len(header))+header+payload))

class FontProbeTests(unittest.TestCase):
    def test_inventory_and_hash_classes(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);packed=root/"runtime.data.bin"
            pack(packed,[("/lilypond/fonts/a.otf",b"same"),("/lilypond/fonts/b.otf",b"changed"),("/lilypond/fonts/c.ttf",b"only-wasm"),("/fonts.conf",b"<fontconfig/>")])
            nr=root/"native";nr.mkdir()
            (nr/"a.otf").write_bytes(b"same");(nr/"b.otf").write_bytes(b"different")
            (nr/"fonts.conf").write_bytes(b"<fontconfig/>")
            actual=runtime(packed)
            self.assertEqual(actual["fontConfig"][0]["text"],"<fontconfig/>")
            self.assertEqual(compare(actual["fonts"],native(nr)["fonts"])["counts"],
                             {"byte-identical":1,"same-name-different-bytes":1,"no-bundle-match":1})
    def test_reject_duplicate_paths(self):
        with tempfile.TemporaryDirectory() as d:
            packed=Path(d)/"runtime.data.bin"
            pack(packed,[("/lilypond/fonts/a.otf",b"first"),("/lilypond/fonts/a.otf",b"second")])
            with self.assertRaisesRegex(ValueError,"Invalid runtime entry"):runtime(packed)

if __name__=="__main__":
    unittest.main()
