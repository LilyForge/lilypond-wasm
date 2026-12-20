import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts/ci'))
import wasm_locals  # noqa: E402


def leb(n):
    out = bytearray()
    while True:
        b, n = n & 127, n >> 7
        out.append(b | (128 if n else 0))
        if not n:
            return bytes(out)


def section(number, body):
    return bytes([number]) + leb(len(body)) + body


def module(*local_groups):
    """One imported function, then one (i32,i32)->() function per list of local counts."""
    types = section(1, b'\2' + b'\x60\0\0' + b'\x60\2\x7f\x7f\0')
    imports = section(2, b'\1' + b'\1m' + b'\1f' + b'\0\0')
    defined = section(3, leb(len(local_groups)) + b'\1' * len(local_groups))
    code = b''
    for groups in local_groups:
        body = leb(len(groups)) + b''.join(leb(n) + b'\x7f' for n in groups) + b'\x0b'
        code += leb(len(body)) + body
    names = section(0, b'\4name' + section(1, b'\1' + b'\1' + b'\5first'))
    return b'\0asm\1\0\0\0' + types + imports + defined + section(10, leb(len(local_groups)) + code) + names


class WasmLocals(unittest.TestCase):
    def test_counts_parameters_and_all_local_groups(self):
        self.assertEqual(wasm_locals.functions(module([], [300, 5])), [(2, 'first'), (307, '#2')])

    def test_bound_is_enforced(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'a.wasm'
            path.write_bytes(module([10], [254]))
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()) as err:
                self.assertEqual(wasm_locals.main([str(path), '--max', '256']), 0)
                self.assertEqual(wasm_locals.main([str(path), '--max', '255']), 1)
            self.assertIn('1 function(s) above 255', err.getvalue())

    def test_rejects_other_files(self):
        with self.assertRaises(ValueError):
            wasm_locals.functions(b'not wasm')


if __name__ == '__main__':
    unittest.main()
