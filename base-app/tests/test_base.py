import tempfile
import unittest
from pathlib import Path
from unittest import mock

try:
    import bleak  # noqa: F401
    import httpx  # noqa: F401
except ImportError:  # sin las dependencias solo se prueba la lógica
    bleak = None

REMOTE = {
    "measures": ["pulse"],
    "options": {"historyMinutes": 15, "sustainedMinutes": 1},
    "thresholds": {"pulse": {"warning": {"min": 60, "max": 100}, "danger": {"min": 45, "max": 120}}},
}


@unittest.skipIf(bleak is None, "hacen falta las dependencias (requirements.txt)")
class BaseTest(unittest.TestCase):
    def setUp(self):
        from vitalai_base.__main__ import Base

        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        config = Path(folder.name) / "base.toml"
        database = (Path(folder.name) / "cola.db").as_posix()
        config.write_text(f'api_url = "https://api.test"\ntoken = "vtl_x"\ndata_path = "{database}"\n')
        self.base = Base(str(config))
        self.addCleanup(self.base.store.db.close)

    def feed(self, seconds, bpm):
        for second in range(seconds):
            with mock.patch("time.time", return_value=1_800_000_000 + second):
                self.base.on_data(None, bytearray([0x06, bpm]))

    def test_readings_reach_the_queue(self):
        from vitalai_base.config import settings_from

        self.base.monitor.settings = settings_from(REMOTE)
        self.base.synced = True
        self.base.band_name = "H6M 123"
        self.feed(61, 130)
        self.assertEqual([(m["pulse"], m["alert"]) for m in self.base.store.pending()], [(130, True)])

    def test_the_band_chosen_in_the_web_wins(self):
        self.assertTrue(self.base.wanted("AA", "H6M 1"))
        self.base.apply({**REMOTE, "band": {"address": "BB", "name": "TICKR 2"}})
        self.assertFalse(self.base.wanted("AA", "H6M 1"))
        self.assertTrue(self.base.wanted("BB", ""))
        self.assertTrue(self.base.wanted("CC", "tickr 2"))
        self.assertEqual(self.base.store.load_config()["band"]["address"], "BB")
        self.base.apply({**REMOTE, "band": {"address": "", "name": "5581"}})
        self.assertTrue(self.base.wanted("DD", "TICKR FIT 5581"))
        self.assertFalse(self.base.wanted("DD", "H6M 1"))

    def test_nothing_until_the_clock_is_synced(self):
        self.feed(120, 130)
        self.assertEqual(self.base.store.pending(), [])

    def test_the_token_never_travels_unencrypted(self):
        from vitalai_base.config import load_local

        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "base.toml"
            path.write_text('api_url = "http://api.test"\ntoken = "vtl_x"\n')
            with self.assertRaises(ValueError):
                load_local(str(path))


if __name__ == "__main__":
    unittest.main()
