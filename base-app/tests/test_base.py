import asyncio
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
                self.base.on_heart_data("AA", bytes([0x06, bpm]))

    def test_readings_reach_the_queue(self):
        self.base.apply(REMOTE)
        self.base.synced = True
        self.base.names["AA"] = "H6M 123"
        self.feed(61, 130)
        self.assertEqual([(m["pulse"], m["alert"], m["sourceName"], m["address"])
                          for m in self.base.store.pending()], [(130, True, "H6M 123", "AA")])

    def test_only_what_is_added_in_the_web_is_read(self):
        self.assertFalse(self.base.wanted("AA", "H6M 1"))
        self.assertFalse(self.base.searching())
        band = {"type": "heart", "address": "BB", "name": "TICKR 2"}
        self.base.apply({**REMOTE, "peripherals": [band]})
        self.assertFalse(self.base.wanted("AA", "H6M 1"))
        self.assertTrue(self.base.wanted("BB", ""))
        self.assertTrue(self.base.wanted("CC", "tickr 2"))
        self.assertTrue(self.base.searching())
        self.base.connected["BB"] = band
        self.assertFalse(self.base.searching())
        self.assertEqual(self.base.store.load_config()["peripherals"], [band])
        self.base.apply({**REMOTE, "peripherals": [{"type": None, "address": "", "name": "5581"}]})
        self.assertTrue(self.base.wanted("DD", "TICKR FIT 5581"))
        self.assertFalse(self.base.wanted("DD", "H6M 1"))

    def test_a_saved_measurement_is_not_queued_twice(self):
        self.base.apply({**REMOTE, "measures": ["weight"]})
        self.base.synced = True
        self.base.on_measurement("scale", "AA", bytes([0x00, 0x20, 0x4E]))
        self.base.on_measurement("scale", "AA", bytes([0x00, 0x20, 0x4E]))
        self.assertEqual([m["weight"] for m in self.base.store.pending()], [100.0])

    def test_an_oximeter_left_on_does_not_fill_the_history(self):
        self.base.apply({**REMOTE, "measures": ["spo2", "pulse"]})
        self.base.synced = True
        for turn in range(11):  # 15 minutos: cada vuelta, un paquete distinto
            with mock.patch("time.time", return_value=1_800_000_000 + turn * 90):
                self.base.on_measurement("oximeter", "OX", bytes([0x00, 97, 0, 60 + turn, 0]), sending=True)
        self.assertEqual([m["pulse"] for m in self.base.store.pending()], [60, 70])

    def test_body_composition_goes_with_the_weight(self):
        self.base.apply({**REMOTE, "measures": ["weight", "bodyFat"]})
        self.base.synced = True
        body = bytes([0x00, 0x00, 0xC8, 0x00])
        self.base.on_measurement("scale", "AA", bytes([0x00, 0x20, 0x4E]), body)
        sent = self.base.store.pending()
        self.assertEqual([(m["weight"], m["values"]) for m in sent], [(100.0, {"bodyFat": 20.0})])

    def test_only_the_measures_of_the_profile_are_sent(self):
        self.base.apply({**REMOTE, "measures": ["bloodPressure"]})
        self.base.synced = True
        self.base.on_measurement("blood_pressure", "CC", bytes([0x04, 120, 0, 80, 0, 93, 0, 70, 0]))
        [sent] = self.base.store.pending()
        self.assertEqual(sent["bloodPressure"], "120/80")
        self.assertNotIn("pulse", sent)

    def test_new_measures_go_together_in_values_and_only_if_the_profile_has_them(self):
        date = bytes([0xEA, 0x07, 12, 15, 9, 30, 0])
        glucose = bytes([0x02, 1, 0]) + date + bytes([100, 0xB0, 0x11])
        self.base.synced = True
        self.base.apply({**REMOTE, "measures": ["pulse"]})
        self.base.on_measurement("glucose", "GG", glucose)
        self.assertEqual(self.base.store.pending(), [])
        self.base.apply({**REMOTE, "measures": ["pulse", "glucose"]})
        self.base.on_measurement("glucose", "GG", glucose)
        [sent] = self.base.store.pending()
        self.assertEqual(sent["values"], {"glucose": 100})

    def test_a_blood_pressure_monitor_is_read_once_and_released(self):
        import asyncio

        from vitalai_base import __main__ as main

        class Client:
            """Envía dos mediciones guardadas, la última es la buena, y calla."""

            is_connected = True
            released = False

            def __init__(self, device):
                self.services = mock.Mock()

            async def connect(self):
                pass

            async def disconnect(self):
                Client.released = True

            async def start_notify(self, _, on_data):
                for systolic in (150, 120):
                    on_data(None, bytearray([0x00, systolic, 0, 80, 0, 93, 0]))

        self.base.apply({**REMOTE, "measures": ["bloodPressure"], "peripherals": [
            {"type": "blood_pressure", "address": "CC", "name": "BP 7"}]})
        self.base.synced = True
        device = mock.Mock(address="CC")
        self.base.names["CC"] = "BP 7"
        self.base.connected["CC"] = {"type": "blood_pressure", "address": "CC", "name": "BP 7"}
        with mock.patch.object(main, "BleakClient", Client), mock.patch.object(main, "SETTLED_SECONDS", 0):
            asyncio.run(self.base.read_device(device, "blood_pressure", {}))
        self.assertEqual([m["bloodPressure"] for m in self.base.store.pending()], ["120/80"])
        self.assertTrue(Client.released)
        self.assertEqual(self.base.connected, {})

    def watch(self, linked_from_the_phone=False):
        """Mira la wifi unas vueltas y devuelve con qué se ha abierto su red cada vez."""
        from vitalai_base import __main__ as program

        opened = []

        class Enough(BaseException):
            pass

        async def session(_, linked):
            opened.append(linked)
            self.base.relinked = linked_from_the_phone

        async def connected():
            return True

        rounds = iter(range(4))

        async def sleep(_):
            if next(rounds, None) is None:
                raise Enough

        self.base.setup.session = session
        self.base.setup.wifi.connected = connected
        with mock.patch.object(program.asyncio, "sleep", sleep):
            try:
                asyncio.run(self.base.watch_wifi())
            except Enough:
                pass
        return opened

    def test_a_base_the_api_rejects_offers_to_link_it_from_a_phone(self):
        from vitalai_base.__main__ import Restart

        self.assertEqual(self.watch(), [])
        self.base.api.rejections = 2
        # Una vez: después vuelve a preguntar a la API.
        self.assertEqual(self.watch(), [False])
        self.assertEqual(self.base.api.rejections, 1)
        self.base.wifi_requested = True
        self.assertEqual(self.watch(), [True])
        # Enlazada: se reinicia para usar el token nuevo.
        self.base.api.rejections = 2
        with self.assertRaises(Restart):
            self.watch(linked_from_the_phone=True)

    def test_linking_retries_without_connection_but_not_a_wrong_code(self):
        from vitalai_base import __main__ as program

        async def sleep(_):
            pass

        def link(*results):
            with mock.patch.object(program, "pair", side_effect=results) as pair, \
                    mock.patch.object(program.asyncio, "sleep", sleep):
                return asyncio.run(self.base.link("K7MQ-3XPD")), pair.call_count

        offline = program.PairingError("sin red")
        self.assertEqual(link(offline, offline, offline), ("no_api", 3))
        self.assertEqual(link(program.PairingError("no vale", "bad_code")), ("bad_code", 1))
        self.assertFalse(self.base.relinked)
        self.assertEqual(link(offline, "token"), ("", 2))
        self.assertTrue(self.base.relinked)

    def test_each_wifi_request_opens_the_network_once(self):
        self.base.apply({**REMOTE, "wifiRequest": "2026-12-17T10:00:00.000Z"})
        self.assertTrue(self.base.wifi_requested)
        self.base.wifi_requested = False
        self.base.apply({**REMOTE, "wifiRequest": "2026-12-17T10:00:00.000Z"})
        self.assertFalse(self.base.wifi_requested)
        self.base.apply({**REMOTE, "wifiRequest": "2026-12-17T11:00:00.000Z"})
        self.assertTrue(self.base.wifi_requested)
        self.base.wifi_requested = False
        self.base.apply({**REMOTE, "wifiRequest": None})
        self.assertFalse(self.base.wifi_requested)

    def test_each_update_order_is_obeyed_once(self):
        update = {"kind": "update", "at": "2026-12-22T10:00:00.000Z"}
        self.base.apply({**REMOTE, "command": update})
        self.assertEqual((self.base.software.folder / "actualizar").read_text().strip(), update["at"])
        (self.base.software.folder / "actualizar").unlink()
        self.base.apply({**REMOTE, "command": update})  # la base se reinicia a media actualización: no vuelve a pedirla
        self.assertFalse((self.base.software.folder / "actualizar").exists())
        self.assertFalse(self.base.restart_requested)

    def test_a_restart_order_closes_the_base_after_recording_it(self):
        self.base.apply({**REMOTE, "command": {"kind": "restart", "at": "2026-12-22T11:00:00.000Z"}})
        self.assertTrue(self.base.restart_requested)
        self.assertEqual(self.base.software.last()["kind"], "restart")
        self.base.restart_requested = False
        self.base.apply({**REMOTE, "command": {"kind": "restart", "at": "2026-12-22T11:00:00.000Z"}})
        self.assertFalse(self.base.restart_requested)
        self.base.apply({**REMOTE, "command": None})
        self.assertFalse(self.base.restart_requested)

    def test_it_updates_itself_only_if_asked_only_at_night_and_once_per_version(self):
        asked = self.base.software.folder / "actualizar"
        self.base.software.available = lambda: "def5678"
        # Apagado de entrada.
        self.base.auto_update(1_800_000_000, hour=3)
        self.assertFalse(asked.exists())
        # Activado en la web, llega con la configuración.
        self.base.apply({**REMOTE, "autoUpdate": True})
        self.base.auto_update(1_800_000_000, hour=14)  # de día, no
        self.assertFalse(asked.exists())
        self.base.auto_update(1_800_000_000, hour=3)
        self.assertTrue(asked.exists())
        asked.unlink()
        self.base.auto_update(1_800_000_100, hour=3)  # la misma versión no se vuelve a intentar
        self.assertFalse(asked.exists())
        self.base.software.available = lambda: "aaa1111"  # otra distinta, sí
        self.base.auto_update(1_800_000_200, hour=4)
        self.assertTrue(asked.exists())
        asked.unlink()
        self.base.apply({**REMOTE, "autoUpdate": False})
        self.base.software.available = lambda: "bbb2222"
        self.base.auto_update(1_800_000_300, hour=3)
        self.assertFalse(asked.exists())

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
