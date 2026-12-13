"""Run with python -m unittest discover -s tests -p test_engines.py"""
from pathlib import Path
import json
import tempfile
import unittest
from unittest.mock import patch
from studio import engines as e


class EngineContract(unittest.TestCase):
    def test_safe_input(self):
        for value in ["file:///private", "https://example.org/12345678901", "--help", ""]:
            with self.assertRaises(ValueError):
                e.command("open", value, "", Path("test"))
        with self.assertRaises(ValueError):
            e.command("unknown", "abcdefghijk", "", Path("test"))

    def test_five_engines(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(e, "BASE", Path(tmp)):
            self.assertEqual(set(e.ENGINES), {"kitty", "mint", "chop", "open", "purffle"})
            for key in e.ENGINES:
                with self.subTest(key=key):
                    folder = Path(tmp)/key
                    folder.mkdir()
                    out = folder/"output"
                    src = e.root(key)/"src"
                    src.mkdir(parents=True)
                    args = e.command(key, "https://youtu.be/abcdefghijk?t=2" if key != "purffle"
                                     else "two words", "hello", out)
                    if key == "purffle":
                        self.assertIn("--no-upload", args)
                        self.assertIn("--topic=two words", args)
                    else:
                        self.assertIn("https://www.youtube.com/watch?v=abcdefghijk", args)
                    if key == "chop":
                        self.assertEqual(args[args.index("--out")+1], str(out))
                        self.assertIn("--semantic", args)
                    if key == "mint":
                        self.assertEqual(args[args.index("--mode")+1], "local")
                    def render(argv, **kw):
                        self.assertEqual(kw["cwd"], src)
                        self.assertNotIn("shell", kw)
                        self.assertEqual(argv, [str(e.python(key)), *args])
                        dest = src/"data"/"clips" if key == "kitty" else out
                        dest.mkdir(parents=True, exist_ok=True)
                        (dest/"clip.mp4").write_bytes(b"mock")
                        (dest/"skip.txt").write_text("skip")
                        return e.subprocess.CompletedProcess(argv, 0)
                    with patch.object(e.subprocess, "run", side_effect=render):
                        self.assertTrue(e.LOCK.acquire(False))
                        e.process(folder, {"engine":key}, args)
                        self.assertFalse(e.LOCK.locked())
                    result = json.loads((folder/"state.json").read_text())
                    self.assertEqual(result["status"], "Finished")
                    self.assertEqual([Path(x).name for x in result["files"]], ["clip.mp4"])
