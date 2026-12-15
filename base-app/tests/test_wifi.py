import asyncio
import unittest

from vitalai_base.wifi import (LOCK_SECONDS, MAX_ATTEMPTS, PROFILE, Setup, Wifi, WifiError, page,
                               split_terse, wifi_code)

TOKEN = "vtl_ejemplo"


class FakeNmcli:
    """Responde como NetworkManager y apunta lo que se le pide."""

    def __init__(self, known=("Casa",), fails_for=()):
        self.calls: list[tuple] = []
        self.known = set(known)
        self.fails_for = set(fails_for)
        self.ssids: dict[str, str] = {}

    async def __call__(self, *args):
        self.calls.append(args)
        if args[:3] == ("-t", "-f", "DEVICE,TYPE"):
            return "lo:loopback\nwlan0:wifi"
        if args[:3] == ("-t", "-f", "SSID,SIGNAL"):
            return "Vecino:40\nCasa Abuela:80\n:70\nVitalai base:99\nVecino:60\nCon\\:dos:30"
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
    def test_the_code_matches_the_web(self):
        # api-app: createHash('sha256').update(token).digest('hex').slice(0, 6).toUpperCase()
        import hashlib
        self.assertEqual(wifi_code(TOKEN), hashlib.sha256(TOKEN.encode()).hexdigest()[:6].upper())
        self.assertRegex(wifi_code(TOKEN), r"^[0-9A-F]{6}$")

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

    async def test_the_open_network_is_shared_and_without_password(self):
        nmcli = FakeNmcli()
        await Wifi(nmcli).open_network()
        added = next(call for call in nmcli.calls if call[:2] == ("connection", "add"))
        self.assertIn("ipv4.method", added)
        self.assertIn("shared", added)
        self.assertNotIn("802-11-wireless-security.psk", added)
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
        self.setup = Setup(TOKEN, Wifi(FakeNmcli()))
        self.setup.networks = ["Casa"]
        self.code = wifi_code(TOKEN)
        self.setup.enter({"code": self.code})
        self.key = self.setup.key

    def test_the_page_lists_the_networks_or_asks_for_the_name(self):
        shown = page(["Casa", "Vecino"])
        self.assertIn('<select name="ssid">', shown)
        self.assertIn('<option value="Casa">Casa</option>', shown)
        self.assertIn('value="__other__"', shown)
        self.assertNotIn("<select", page([]))
        self.assertIn('name="other"', page([]))
        self.assertNotIn("O escriu", shown)

    def test_the_language_is_chosen_with_the_switch_or_taken_from_the_phone(self):
        from vitalai_base.wifi_page import pick_lang

        self.assertEqual(pick_lang("es"), "es")
        self.assertEqual(pick_lang(None, "es-ES,es;q=0.9,en;q=0.8"), "es")
        self.assertEqual(pick_lang(None, "en-US,en;q=0.9"), "ca")
        self.assertEqual(pick_lang("fr", ""), "ca")
        spanish, catalan = page(["Casa"], lang="es"), page(["Casa"], lang="ca")
        self.assertIn("Elige la wifi de la casa", spanish)
        self.assertNotIn("Tria la wifi", spanish)
        self.assertIn("Tria la wifi de la casa", catalan)
        self.assertIn('name="lang" value="es"', spanish)
        self.assertIn('<a href="/wifi?lang=es" aria-current="true">ES</a>', spanish)
        # El idioma elegido se mantiene en las respuestas.
        answer = Setup(TOKEN, Wifi(FakeNmcli())).enter({"code": "ZZZZZZ", "lang": "es"})
        self.assertIn("Código incorrecto", answer)

    def test_the_network_comes_from_the_list_or_is_typed(self):
        key = {"key": self.key}
        self.setup.submit({**key, "ssid": "Casa", "other": "resto de antes"})
        self.assertEqual(self.setup.pending, ("Casa", ""))
        self.setup.submit({**key, "ssid": "__other__", "other": " Otra "})
        self.assertEqual(self.setup.pending, ("Otra", ""))
        self.setup.submit({**key, "other": "Sin lista"})
        self.assertEqual(self.setup.pending, ("Sin lista", ""))
        self.assertIn("Falta", self.setup.submit({**key, "ssid": "__other__", "other": " "}))

    async def test_without_a_new_scan_the_known_list_is_used(self):
        class Limited(FakeNmcli):
            async def __call__(self, *args):
                if "--rescan" in args and args[args.index("--rescan") + 1] == "yes":
                    raise WifiError("Scanning not allowed immediately following previous scan")
                return await super().__call__(*args)

        self.assertEqual(await Wifi(Limited()).networks(), ["Casa Abuela", "Vecino", "Con:dos"])

    def test_the_page_escapes_what_it_shows(self):
        shown = page(['"><script>alert(1)</script>'])
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", shown)
        self.assertNotIn("<script>alert(1)", shown)
        self.assertNotIn('value=""><script>', shown)

    def test_a_wrong_code_is_refused_and_five_lock_it(self):
        setup = Setup(TOKEN, Wifi(FakeNmcli()))
        for _ in range(MAX_ATTEMPTS - 1):
            self.assertIn("incorrecte", setup.enter({"code": "ZZZZZZ"}, now=100))
        self.assertIn("Massa intents", setup.enter({"code": "ZZZZZZ"}, now=100))
        # Bloqueada, ni el código bueno vale...
        self.assertIn("Massa intents", setup.enter({"code": self.code}, now=100 + 10))
        self.assertEqual(setup.key, "")
        # ...hasta que pasa el tiempo.
        self.assertIn("Opcions de la base", setup.enter({"code": self.code}, now=100 + LOCK_SECONDS + 1))
        self.assertNotEqual(setup.key, "")

    def test_without_the_key_nothing_is_changed_or_shown(self):
        setup = Setup(TOKEN, Wifi(FakeNmcli()))
        self.assertIn('action="/entrar"', setup.view(None, "es"))
        self.assertIn('action="/entrar"', setup.submit({"ssid": "Casa", "key": "falsa"}))
        self.assertIsNone(setup.pending)
        setup.enter({"code": self.code.lower() + " "})  # sin mayúsculas ni espacios también vale
        self.assertIn('href="/wifi?', setup.view(setup.key, "es"))

    def test_the_wifi_needs_a_network(self):
        self.assertIn("Falta", self.setup.submit({"key": self.key, "ssid": ""}))

    async def test_a_whole_session_over_http(self):
        import httpx

        nmcli = FakeNmcli(known=())
        setup = Setup(TOKEN, Wifi(nmcli))
        task = asyncio.create_task(setup.session(30, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        port = setup.server.sockets[0].getsockname()[1]
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}") as client:
            # Cualquier dirección pide el código; sin él no se ve ni se cambia nada.
            gate = await client.get("/generate_204", headers={"Accept-Language": "es-ES,es;q=0.9"})
            self.assertIn('action="/entrar"', gate.text)
            self.assertNotIn("Casa Abuela", (await client.get("/wifi")).text)
            menu = await client.post("/entrar", data={"code": wifi_code(TOKEN), "lang": "es"})
            self.assertIn("Opciones de la base", menu.text)
            key = setup.key
            self.assertIn(f'href="/wifi?lang=es&amp;key={key}"'.replace("&amp;", "&"), menu.text)
            self.assertIn("Casa Abuela", (await client.get(f"/wifi?key={key}")).text)
            spanish = await client.get(f"/wifi?lang=es&key={key}", headers={"Accept-Language": "ca"})
            self.assertIn("Elige la wifi", spanish.text)
            self.assertIn(f'class="back" href="/?lang=es&key={key}"', spanish.text)
            answer = await client.post("/conectar", data={"key": key, "ssid": "Casa Abuela", "password": "abc"})
            self.assertIn("Connectant", answer.text)
        self.assertTrue(await asyncio.wait_for(task, 20))
        added = next(call for call in nmcli.calls if call[:2] == ("connection", "add") and PROFILE in call)
        self.assertEqual(added[added.index("ssid") + 1], "Casa Abuela")
        self.assertEqual(added[added.index("wifi-sec.psk") + 1], "abc")
        self.assertIsNone(setup.server)

    async def test_exit_closes_the_network_without_changing_anything(self):
        import httpx

        nmcli = FakeNmcli()
        setup = Setup(TOKEN, Wifi(nmcli))
        task = asyncio.create_task(setup.session(60, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        port = setup.server.sockets[0].getsockname()[1]
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}") as client:
            await client.post("/entrar", data={"code": wifi_code(TOKEN)})
            self.assertIn('action="/salir"', (await client.get(f"/?key={setup.key}")).text)
            answer = await client.post("/salir", data={"lang": "es"})
            self.assertIn("Red cerrada", answer.text)
        self.assertFalse(await asyncio.wait_for(task, 10))
        self.assertIsNone(setup.server)
        self.assertFalse(any(call[:2] == ("connection", "add") and PROFILE in call for call in nmcli.calls))

    async def test_when_it_cannot_connect_the_network_opens_again_with_the_reason(self):
        import httpx

        nmcli = FakeNmcli(known=(), fails_for=("Mala",))
        setup = Setup(TOKEN, Wifi(nmcli))
        task = asyncio.create_task(setup.session(60, host="127.0.0.1", port=0))
        while setup.server is None:
            await asyncio.sleep(0.05)
        port = setup.server.sockets[0].getsockname()[1]
        async with httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}") as client:
            await client.post("/entrar", data={"code": wifi_code(TOKEN)})
            form = {"key": setup.key, "password": "x"}
            await client.post("/conectar", data={**form, "ssid": "Mala"})
            while sum(call[:2] == ("connection", "add") for call in nmcli.calls) < 2:
                await asyncio.sleep(0.1)  # la red se abre otra vez
            # Se ve aunque el móvil vuelva a pedir la página por su cuenta (con el código ya puesto).
            for _ in range(2):
                self.assertIn("No s&#x27;ha pogut connectar", (await client.get(f"/?key={setup.key}")).text)
            self.assertIn('action="/entrar"', (await client.get("/")).text)
            await client.post("/conectar", data={**form, "ssid": "Buena"})
        self.assertTrue(await asyncio.wait_for(task, 30))
        self.assertEqual(nmcli.ssids[PROFILE], "Buena")
        self.assertIn(PROFILE, nmcli.known)


if __name__ == "__main__":
    unittest.main()
