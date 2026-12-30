import tempfile
import unittest
from pathlib import Path

try:
    import httpx
except ImportError:  # sin las dependencias solo se prueba la lógica
    httpx = None


@unittest.skipIf(httpx is None, "hacen falta las dependencias (requirements.txt)")
class PairingTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.config = self.folder / "base.toml"
        database = (self.folder / "vitalai.db").as_posix()
        self.write_config(f'api_url = "https://api.test"\ndata_path = "{database}"\n')

    def write_config(self, text: str):
        self.config.write_text(text)

    def api(self, status: int, body: dict | None = None):
        self.requests = []

        def handler(request):
            self.requests.append(request)
            return httpx.Response(status, json=body or {})

        return httpx.MockTransport(handler)

    def test_a_valid_code_saves_the_token_only_the_owner_can_read(self):
        from vitalai_base.config import load_local
        from vitalai_base.pairing import pair

        pair(str(self.config), "K7MQ-3XPD", self.api(200, {"token": "vtl_nuevo"}))
        self.assertEqual(self.requests[0].url, "https://api.test/devices/pair")
        self.assertIn(b"K7MQ-3XPD", self.requests[0].content)
        self.assertEqual(load_local(str(self.config)).token, "vtl_nuevo")
        self.assertEqual([p.name for p in self.folder.iterdir() if p.name.startswith(".")], [])  # sin restos

    def test_the_paired_token_wins_over_the_old_one_in_base_toml(self):
        from vitalai_base.config import load_local
        from vitalai_base.pairing import pair

        text = self.config.read_text()
        self.write_config(text + 'token = "vtl_viejo"\n')
        self.assertEqual(load_local(str(self.config)).token, "vtl_viejo")  # las ya instaladas siguen igual
        pair(str(self.config), "K7MQ-3XPD", self.api(200, {"token": "vtl_nuevo"}))
        self.assertEqual(load_local(str(self.config)).token, "vtl_nuevo")

    def test_without_any_token_the_base_is_not_paired(self):
        from vitalai_base.config import load_local

        self.assertIsNone(load_local(str(self.config)).token)

    def test_a_bad_code_says_so_and_saves_nothing(self):
        from vitalai_base.pairing import PairingError, pair

        with self.assertRaisesRegex(PairingError, "caducado") as caught:
            pair(str(self.config), "ZZZZ-ZZZZ", self.api(400))
        self.assertEqual(caught.exception.notice, "bad_code")
        self.assertFalse((self.folder / "token").exists())
        with self.assertRaisesRegex(PairingError, "Demasiados"):
            pair(str(self.config), "ZZZZ-ZZZZ", self.api(429))

    def test_without_connection_it_says_so(self):
        from vitalai_base.pairing import PairingError, pair

        def fail(request):
            raise httpx.ConnectError("sin red")

        with self.assertRaisesRegex(PairingError, "No se ha podido hablar"):
            pair(str(self.config), "K7MQ-3XPD", httpx.MockTransport(fail))


if __name__ == "__main__":
    unittest.main()
