import asyncio
import tempfile
import unittest
from pathlib import Path

from vitalai_base.wifi import PROFILE, Setup, Wifi, WifiError, network_password, page, split_terse, wifi_password

TOKEN = "vtl_ejemplo"
PASSWORD = "abcdefghjkmn"


async def no_link(code):
    raise AssertionError("no tenía que enlazarse")


class FakeNmcli:
    """Responde como NetworkManager y apunta lo que se le pide."""

    def __init__(self, known=("Casa",), fails_for=(), connected=False):
        self.calls: list[tuple] = []
        self.connected = connected
        self.known = set(known)
        self.fails_for = set(fails_for)
        self.ssids: dict[str, str] = {}

    async def __call__(self, *args):
        self.calls.append(args)
        if args[:3] == ("-t", "-f", "DEVICE,TYPE"):
            return "lo:loopback\nwlan0:wifi"
        if args[:3] == ("-t", "-f", "SSID,SIGNAL"):
            return "Vecino:40\nCasa Abuela:80\n:70\nVitalai base:99\nVecino:60\nCon\\:dos:30"
        if args[:3] == ("-t", "-f", "IN-USE,SSID"):
            return " :Vecino\n*:Casa" if self.connected else " :Vecino"
        if args[:3] == ("-t", "-f", "TYPE,STATE"):
            return "wifi:connected" if self.connected else "wifi:disconnected"
        if args[:2] == ("connection", "delete"):
            if args[2] not in self.known:
                raise WifiError("no existe")
            self.known.discard(args[2])
        if args[:2] == ("connection", "add"):
            name = args[args.index("con-name") + 1]
            self.known.add(name)
            self.ssids[name] = args[args.index("ssid") + 1]
        if args[:3] == ("-w", "45", "connection") and self.ssids.get(args[4]) in self.fails_for:
            raise WifiError("Secrets were required")
        return ""


class WifiTest(unittest.IsolatedAsyncioTestCase):
    def test_the_password_matches_the_web(self):
        # El mismo ejemplo que en api-app, devices.service.spec.ts.
        self.assertEqual(wifi_password(TOKEN), "psfauebtzqcx")
        self.assertRegex(wifi_password(TOKEN), r"^[a-hjkmnp-z]{12}$")
        self.assertNotEqual(wifi_password(TOKEN), wifi_password("vtl_otro"))

    def test_its_network_keeps_the_same_password_even_with_another_token(self):
        with tempfile.TemporaryDirectory() as folder:
            # Una base ya enlazada sigue con la que enseñaba la web.
            self.assertEqual(network_password(folder, TOKEN), "psfauebtzqcx")
            self.assertEqual(network_password(folder, "vtl_otro"), "psfauebtzqcx")
            (Path(folder) / "red").write_text("a medias")
            random = network_password(folder, None)
            self.assertRegex(random, r"^[a-hjkmnp-z]{12}$")
            self.assertEqual(network_password(folder, TOKEN), random)

    async def test_the_current_wifi_is_the_one_in_use(self):
        self.assertEqual(await Wifi(FakeNmcli(connected=True)).current(), "Casa")
        self.assertEqual(await Wifi(FakeNmcli()).current(), "")

    def test_terse_lines_unescape_colons(self):
        self.assertEqual(split_terse("Con\\:dos:30"), ["Con:dos", "30"])
        self.assertEqual(split_terse("a:b\\\\c:"), ["a", "b\\c", ""])

    async def test_networks_are_sorted_without_repeats_or_its_own(self):
        wifi = Wifi(FakeNmcli())
        self.assertEqual(await wifi.networks(), ["Casa Abuela", "Vecino", "Con:dos"])

    async def test_connected_reads_the_wifi_state(self):
        async def states(*_):
            return "ethernet:connected\nwifi:connected"
        self.assertTrue(await Wifi(states).connected())

        async def off(*_):
            return "wifi:disconnected\nwifi-p2p:disconnected"
        self.assertFalse(await Wifi(off).connected())

        async def missing(*_):
            raise FileNotFoundError
        self.assertIsNone(await Wifi(missing).connected())

    async def test_its_network_is_shared_and_encrypted_with_the_password(self):
        nmcli = FakeNmcli()
        await Wifi(nmcli).open_network("clave-de-la-red")
        added = next(call for call in nmcli.calls if call[:2] == ("connection", "add"))
        self.assertIn("ipv4.method", added)
        self.assertIn("shared", added)
        for option, value in (("wifi-sec.key-mgmt", "wpa-psk"), ("wifi-sec.proto", "rsn"),
                              ("wifi-sec.pairwise", "ccmp"), ("wifi-sec.psk", "clave-de-la-red")):
            self.assertEqual(added[added.index(option) + 1], value)
        self.assertEqual(nmcli.calls[-1], ("connection", "up", "vitalai-setup"))

    async def test_a_new_password_is_tried_without_touching_the_saved_networks(self):
        nmcli = FakeNmcli(known=("Casa", "preconfigured"))
        self.assertTrue(await Wifi(nmcli).join("Casa", "nueva"))
        self.assertFalse(any(call[:2] == ("connection", "delete") and call[2] != PROFILE for call in nmcli.calls))
        added = next(call for call in nmcli.calls if call[:2] == ("connection", "add"))
        self.assertEqual(added[added.index("ssid") + 1], "Casa")
        self.assertEqual(added[added.index("wifi-sec.psk") + 1], "nueva")
        self.assertIn("connection.autoconnect-priority", added)
        self.assertEqual(nmcli.calls[-1], ("-w", "45", "connection", "up", PROFILE))
        self.assertEqual(nmcli.known, {"Casa", "preconfigured", PROFILE})

    async def test_a_wrong_password_keeps_the_old_networks_and_saves_nothing_new(self):
        nmcli = FakeNmcli(known=("Casa", "preconfigured"), fails_for=("Casa",))
        self.assertFalse(await Wifi(nmcli).join("Casa", "mala"))
        self.assertEqual(nmcli.known, {"Casa", "preconfigured"})

    async def test_an_open_network_needs_no_password(self):
        nmcli = FakeNmcli(known=())
        await Wifi(nmcli).join("Cafe", "")
        added = next(call for call in nmcli.calls if call[:2] == ("connection", "add"))
        self.assertNotIn("wifi-sec.psk", added)


class SetupTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.setup = Setup(PASSWORD, no_link, Wifi(FakeNmcli()))
        self.setup.networks = ["Casa"]

    def test_the_page_lists_the_networks_or_asks_for_the_name(self):
        shown = page("wifi", networks=["Casa", "Vecino"])
        self.assertIn('<select name="ssid">', shown)
        self.assertIn('<option value="Casa">Casa</option>', shown)
        self.assertIn('value="__other__"', shown)
        self.assertNotIn("<select", page("wifi"))
        self.assertIn('name="other"', page("wifi"))
        self.assertNotIn("O escriu", shown)

    def test_the_language_is_chosen_with_the_switch_or_taken_from_the_phone(self):
        from vitalai_base.wifi_page import pick_lang

        self.assertEqual(pick_lang("es"), "es")
        self.assertEqual(pick_lang(None, "es-ES,es;q=0.9,en;q=0.8"), "es")
        self.assertEqual(pick_lang(None, "en-US,en;q=0.9"), "ca")
        self.assertEqual(pick_lang("fr", ""), "ca")
        spanish, catalan = page("wifi", "es", ["Casa"]), page("wifi", "ca", ["Casa"])
        self.assertIn("Elige la wifi de la casa", spanish)
        self.assertNotIn("Tria la wifi", spanish)
        self.assertIn("Tria la wifi de la casa", catalan)
        self.assertIn('name="lang" value="es"', spanish)
        self.assertIn('<a href="/wifi?lang=es" aria-current="true">ES</a>', spanish)
        # El idioma elegido se mantiene en las respuestas.
        self.assertIn("Falta la red wifi", self.setup.submit({"ssid": "", "lang": "es"}))

    def test_the_network_comes_from_the_list_or_is_typed(self):
        self.setup.submit({"ssid": "Casa", "other": "resto de antes"})
        self.assertEqual(self.setup.pending, ("Casa", ""))
        self.setup.submit({"ssid": "__other__", "other": " Otra "})
        self.assertEqual(self.setup.pending, ("Otra", ""))
        self.setup.submit({"other": "Sin lista"})
        self.assertEqual(self.setup.pending, ("Sin lista", ""))
        self.assertIn("Falta", self.setup.submit({"ssid": "__other__", "other": " "}))

    async def test_without_a_new_scan_the_known_list_is_used(self):
        class Limited(FakeNmcli):
            async def __call__(self, *args):
                if "--rescan" in args and args[args.index("--rescan") + 1] == "yes":
                    raise WifiError("Scanning not allowed immediately following previous scan")
                return await super().__call__(*args)

        self.assertEqual(await Wifi(Limited()).networks(), ["Casa Abuela", "Vecino", "Con:dos"])

    def test_the_page_escapes_what_it_shows(self):
        shown = page("wifi", networks=['"><script>alert(1)</script>'])
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", shown)
        self.assertNotIn("<script>alert(1)", shown)
        self.assertNotIn('value=""><script>', shown)

    def test_the_wifi_needs_a_network(self):
        self.assertIn("Falta", self.setup.submit({"ssid": ""}))

    async def test_a_whole_session_over_http(self):
        import httpx

        nmcli = FakeNmcli(known=())
        setup = Setup(PASSWORD, no_link, Wifi(nmcli))
        task = asyncio.create_task(setup.session(30, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        port = setup.server.sockets[0].getsockname()[1]
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}") as client:
            # Cualquier dirección enseña las opciones: así el móvil abre la página solo.
            menu = await client.get("/generate_204", headers={"Accept-Language": "es-ES,es;q=0.9"})
            self.assertIn("Opciones de la base", menu.text)
            self.assertIn('href="/enlazar?lang=es"', menu.text)
            self.assertIn('href="/wifi?lang=es"', menu.text)
            self.assertIn("Casa Abuela", (await client.get("/wifi")).text)
            spanish = await client.get("/wifi?lang=es", headers={"Accept-Language": "ca"})
            self.assertIn("Elige la wifi", spanish.text)
            self.assertIn('class="back" href="/menu?lang=es"', spanish.text)
            answer = await client.post("/conectar", data={"ssid": "Casa Abuela", "password": "abc"})
            self.assertIn("Connectant", answer.text)
        self.assertTrue(await asyncio.wait_for(task, 20))
        added = next(call for call in nmcli.calls if call[:2] == ("connection", "add") and PROFILE in call)
        self.assertEqual(added[added.index("ssid") + 1], "Casa Abuela")
        self.assertEqual(added[added.index("wifi-sec.psk") + 1], "abc")
        self.assertIsNone(setup.server)

    async def test_exit_closes_the_network_without_changing_anything(self):
        import httpx

        nmcli = FakeNmcli()
        setup = Setup(PASSWORD, no_link, Wifi(nmcli))
        task = asyncio.create_task(setup.session(60, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        port = setup.server.sockets[0].getsockname()[1]
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}") as client:
            self.assertIn('action="/salir"', (await client.get("/")).text)
            answer = await client.post("/salir", data={"lang": "es"})
            self.assertIn("Red cerrada", answer.text)
        self.assertFalse(await asyncio.wait_for(task, 10))
        self.assertIsNone(setup.server)
        self.assertFalse(any(call[:2] == ("connection", "add") and PROFILE in call for call in nmcli.calls))

    async def test_when_it_cannot_connect_the_network_opens_again_with_the_reason(self):
        import httpx

        nmcli = FakeNmcli(known=(), fails_for=("Mala",))
        setup = Setup(PASSWORD, no_link, Wifi(nmcli))
        task = asyncio.create_task(setup.session(60, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        port = setup.server.sockets[0].getsockname()[1]
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}") as client:
            await client.post("/conectar", data={"password": "x", "ssid": "Mala"})
            while sum(call[:2] == ("connection", "add") for call in nmcli.calls) < 2:
                await asyncio.sleep(0.1)  # la red se abre otra vez
            # Se ve aunque el móvil vuelva a pedir la página por su cuenta.
            for _ in range(2):
                self.assertIn("No s&#x27;ha pogut connectar", (await client.get("/")).text)
            self.assertIn("Opcions de la base", (await client.get("/menu")).text)  # «Enrere» sí vuelve al menú
            await client.post("/conectar", data={"password": "x", "ssid": "Buena"})
        self.assertTrue(await asyncio.wait_for(task, 30))
        self.assertEqual(nmcli.ssids[PROFILE], "Buena")
        self.assertIn(PROFILE, nmcli.known)

    def test_a_code_needs_its_eight_characters_and_a_wifi(self):
        self.assertIn("Falta la xarxa", self.setup.submit({"code": "K7MQ-3XPD"}, linking=True))
        self.assertIn('value="K7MQ-3XPD"', self.setup.show("link", "ca"))  # no hay que repetirlo
        self.assertIn("8 lletres", self.setup.submit({"ssid": "Casa", "code": "K7MQ"}, linking=True))
        self.assertEqual((self.setup.pending, self.setup.pending_code), (None, ""))
        self.setup.submit({"ssid": "Casa", "password": "x", "code": "k7mq3xpd"}, linking=True)
        self.assertEqual((self.setup.pending, self.setup.pending_code), (("Casa", "x"), "k7mq3xpd"))

    async def linking_session(self, nmcli, answers, linked=True):
        """Una sesión con la API de mentira: `answers` es lo que va diciendo de cada código."""
        import httpx

        codes = []

        async def link(code):
            codes.append(code)
            return answers.pop(0)

        setup = Setup(PASSWORD, link, Wifi(nmcli))
        task = asyncio.create_task(setup.session(60, linked, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        client = httpx.AsyncClient(base_url=f"http://127.0.0.1:{setup.server.sockets[0].getsockname()[1]}")
        self.addAsyncCleanup(client.aclose)
        return client, task, codes

    async def test_it_is_linked_with_the_wifi_it_has_and_a_wrong_code_says_so(self):
        nmcli = FakeNmcli(connected=True)
        client, task, codes = await self.linking_session(nmcli, ["bad_code", ""], linked=False)
        # Sin enlace no hay opciones: solo el código, sin volver a pedir la wifi.
        shown = (await client.get("/generate_204")).text
        self.assertIn("Enllaçar la base", shown)
        self.assertIn("<b>Casa</b>", shown)
        self.assertNotIn('name="password"', shown)
        self.assertNotIn("/menu", shown)
        self.assertIn("Enllaçant", (await client.post("/enlazar", data={"code": "ZZZZ-ZZZZ"})).text)
        while sum(call[:2] == ("connection", "up") for call in nmcli.calls) < 2:
            await asyncio.sleep(0.1)  # la red se abre otra vez
        shown = (await client.get("/")).text
        self.assertIn("El codi no val", shown)
        self.assertNotIn("ZZZZ", shown)
        await client.post("/enlazar", data={"code": "K7MQ-3XPD"})
        self.assertTrue(await asyncio.wait_for(task, 20))
        self.assertEqual(codes, ["ZZZZ-ZZZZ", "K7MQ-3XPD"])
        self.assertFalse(any(PROFILE in call for call in nmcli.calls))  # la wifi no se toca

    async def test_without_wifi_both_are_asked_and_the_code_waits_for_the_wifi(self):
        nmcli = FakeNmcli(known=(), fails_for=("Mala",))
        client, task, codes = await self.linking_session(nmcli, [""])
        self.assertIn('name="password"', (await client.get("/enlazar")).text)
        await client.post("/enlazar", data={"ssid": "Mala", "password": "x", "code": "K7MQ-3XPD"})
        while sum(call[:2] == ("connection", "up") for call in nmcli.calls) < 2:
            await asyncio.sleep(0.1)
        shown = (await client.get("/")).text
        self.assertIn("No s&#x27;ha pogut connectar", shown)
        self.assertIn('value="K7MQ-3XPD"', shown)
        self.assertEqual(codes, [])
        await client.post("/enlazar", data={"ssid": "Buena", "password": "x", "code": "K7MQ-3XPD"})
        self.assertTrue(await asyncio.wait_for(task, 20))
        self.assertEqual((codes, nmcli.ssids[PROFILE]), (["K7MQ-3XPD"], "Buena"))


if __name__ == "__main__":
    unittest.main()
