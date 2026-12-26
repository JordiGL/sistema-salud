"""Poner la wifi de la base desde el móvil, sin acceso a la Raspberry (MEJORAS-22, punto 4).

Sin wifi (o cuando se pide desde la web), la base crea su propia red «Vitalai base» y sirve una
página: se escribe el código de la base, que se ve en Ajustes → Bases, se elige la wifi y se
pone su contraseña. Sin wifi la base no puede preguntar a vitalai.cat quién es quién, por eso
la llave es ese código, que conocen la web y la base (viene del token).

Usa NetworkManager (`nmcli`). Probado en una Raspberry real (17 dic 2026).
"""

import asyncio
import hashlib
import hmac
import html
import logging
import secrets
import time
from urllib.parse import parse_qs

from .wifi_page import OTHER, TEXT, page, pick_lang

log = logging.getLogger("vitalai")

SSID = "Vitalai base"
CONNECTION = "vitalai-setup"
#: La wifi que se pone desde la página: aparte de las que ya hubiera, que no se tocan.
PROFILE = "vitalai-wifi"
PORTAL_IP = "10.42.0.1"
#: Intentos de código antes de bloquear, y cuánto dura el bloqueo.
MAX_ATTEMPTS = 5
LOCK_SECONDS = 300
MAX_BODY = 2000


class WifiError(Exception):
    pass


def wifi_code(token: str) -> str:
    """El código que ve la web (api-app, `wifiCode`): el principio del SHA-256 del token."""
    return hashlib.sha256(token.encode()).hexdigest()[:6].upper()


def split_terse(line: str) -> list[str]:
    """Una línea de `nmcli -t`: campos separados por «:», con «\\:» y «\\\\» escapados."""
    fields, current, escaped = [], "", False
    for char in line:
        if escaped:
            current, escaped = current + char, False
        elif char == "\\":
            escaped = True
        elif char == ":":
            fields.append(current)
            current = ""
        else:
            current += char
    return fields + [current]


async def nmcli(*args: str) -> str:
    """Ejecuta nmcli. WifiError si falla; FileNotFoundError si no está instalado."""
    process = await asyncio.create_subprocess_exec(
        "nmcli", *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    out, _ = await asyncio.wait_for(process.communicate(), timeout=90)
    text = out.decode(errors="replace").strip()
    if process.returncode != 0:
        raise WifiError(text)
    return text


class Wifi:
    """Lo que se le pide a NetworkManager."""

    def __init__(self, run=nmcli):
        self.run = run

    async def device(self) -> str | None:
        for line in (await self.run("-t", "-f", "DEVICE,TYPE", "device")).splitlines():
            name, kind = (split_terse(line) + [""])[:2]
            if kind == "wifi":
                return name
        return None

    async def connected(self) -> bool | None:
        """Si hay wifi conectada. None: esto no es una Raspberry con NetworkManager."""
        try:
            lines = (await self.run("-t", "-f", "TYPE,STATE", "device")).splitlines()
        except FileNotFoundError:
            return None
        return any(f[0] == "wifi" and f[1].startswith("connected")
                   for f in map(split_terse, lines) if len(f) > 1)

    async def networks(self) -> list[str]:
        """Las wifis que se ven, de más a menos señal y sin repetir."""
        out = ""
        # NetworkManager no deja buscar de nuevo si se acaba de hacer: entonces vale la lista que ya tiene.
        for rescan in ("yes", "no"):
            try:
                out = await self.run("-t", "-f", "SSID,SIGNAL", "device", "wifi", "list", "--rescan", rescan)
                break
            except WifiError as error:
                log.warning("No se pudieron buscar redes (rescan %s): %s", rescan, error)
        found: dict[str, int] = {}
        for line in out.splitlines():
            fields = split_terse(line)
            if len(fields) > 1 and fields[0] and fields[0] != SSID:
                found[fields[0]] = max(found.get(fields[0], 0), int(fields[1] or 0))
        log.info("Redes wifi vistas: %d", len(found))
        return sorted(found, key=lambda name: -found[name])[:30]

    async def open_network(self) -> None:
        """Crea la red abierta «Vitalai base» (y la página, con los DNS, la lleva el móvil sola)."""
        device = await self.device()
        if not device:
            raise WifiError("no hay tarjeta wifi")
        await self.forget(CONNECTION)
        await self.run("connection", "add", "type", "wifi", "ifname", device, "con-name", CONNECTION,
                       "autoconnect", "no", "ssid", SSID, "802-11-wireless.mode", "ap",
                       "802-11-wireless.band", "bg", "ipv4.method", "shared",
                       "ipv4.addresses", f"{PORTAL_IP}/24")
        await self.run("connection", "up", CONNECTION)

    async def close_network(self) -> None:
        try:
            await self.run("connection", "down", CONNECTION)
        except WifiError:
            pass  # ya estaba apagada

    async def forget(self, name: str) -> None:
        try:
            await self.run("connection", "delete", name)
        except WifiError:
            pass  # no existía

    async def join(self, ssid: str, password: str) -> bool:
        """Prueba la wifi con un perfil propio, de más prioridad que los que ya había.

        Las redes guardadas no se borran: si esta falla, la base sigue pudiendo volver a ellas.
        """
        await self.forget(PROFILE)
        args = ["connection", "add", "type", "wifi", "con-name", PROFILE, "ssid", ssid,
                "connection.autoconnect-priority", "10"]
        if password:
            args += ["wifi-sec.key-mgmt", "wpa-psk", "wifi-sec.psk", password]
        try:
            await self.run(*args)
            await self.run("-w", "45", "connection", "up", PROFILE)
            return True
        except WifiError as error:
            log.warning("No se pudo conectar a «%s»: %s", ssid, error)
            await self.forget(PROFILE)
            return False


class Setup:
    def __init__(self, token: str, wifi: Wifi | None = None):
        self.code = wifi_code(token)
        self.wifi = wifi or Wifi()
        self.networks: list[str] = []
        self.message: tuple[str, str] | str = ""
        self.attempts = 0
        self.locked_until = 0.0
        #: (ssid, contraseña) que se acaban de recibir.
        self.pending: tuple[str, str] | None = None
        #: La clave que se da al acertar el código: con ella se ven las opciones. Vacía hasta entonces.
        self.key = ""
        #: Se ha pulsado «Salir»: se cierra la red sin cambiar nada.
        self.leaving = False
        self.server: asyncio.AbstractServer | None = None

    def allowed(self, key: str | None) -> bool:
        return bool(self.key) and hmac.compare_digest(key or "", self.key)

    def enter(self, form: dict[str, str], now: float | None = None) -> str:
        """El código de la base, una sola vez para todas las opciones. Si es bueno, se ven las opciones."""
        now = time.time() if now is None else now
        lang = pick_lang(form.get("lang"))
        if now < self.locked_until:
            return page(self.networks, TEXT["locked"], lang=lang, gate=True)
        code = form.get("code", "").strip().upper()
        if not code or not hmac.compare_digest(code, self.code):
            self.attempts += 1
            if self.attempts >= MAX_ATTEMPTS:
                self.attempts, self.locked_until = 0, now + LOCK_SECONDS
                return page(self.networks, TEXT["locked"], lang=lang, gate=True)
            return page(self.networks, TEXT["wrong"], lang=lang, gate=True)
        self.attempts = 0
        self.key = self.key or secrets.token_urlsafe(9)
        return self.view(self.key, lang)

    def view(self, key: str | None, lang: str, wifi: bool = False) -> str:
        """Las opciones (o la wifi, si es lo que se pide o hay un fallo que enseñar) y, sin clave, el código."""
        if not self.allowed(key):
            return page(self.networks, lang=lang, gate=True)
        return page(self.networks, self.message, lang=lang, key=self.key, menu=not (wifi or self.message))

    def submit(self, form: dict[str, str]) -> str:
        """Lo que llega del formulario de la wifi. Devuelve la página que se responde."""
        self.message = ""  # el del intento anterior ya se vio
        lang = pick_lang(form.get("lang"))
        if not self.allowed(form.get("key")):
            return page(self.networks, lang=lang, gate=True)
        # Elegida de la lista o, con «otra red» (o sin lista), escrita a mano.
        chosen = form.get("ssid", "").strip()
        ssid = form.get("other", "").strip() if chosen in ("", OTHER) else chosen
        if not ssid:
            return page(self.networks, TEXT["missing"], lang=lang, key=self.key)
        self.pending = (ssid, form.get("password", ""))
        return page(self.networks, connecting=True, lang=lang, key=self.key)

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10)
            lines = head.decode(errors="replace").split("\r\n")
            method, _, rest = lines[0].partition(" ")
            query = parse_qs(rest.split(" ")[0].partition("?")[2])
            accept = next((l.split(":", 1)[1] for l in lines if l.lower().startswith("accept-language:")), "")
            length = next((int(l.split(":", 1)[1]) for l in lines if l.lower().startswith("content-length:")), 0)
            body = await asyncio.wait_for(reader.readexactly(min(length, MAX_BODY)), timeout=10) if length else b""
            if method == "POST" and rest.startswith("/salir"):
                self.leaving = True
                content = page(self.networks, lang=pick_lang(parse_qs(body.decode(errors="replace")).get("lang", [None])[0]),
                               bye=True)
            elif method == "POST":
                form = {k: v[0] for k, v in parse_qs(body.decode(errors="replace")).items()}
                content = self.enter(form) if rest.startswith("/entrar") else self.submit(form)
            else:
                # Cualquier dirección da una página: así el móvil la abre solo como «iniciar sesión».
                content = self.view(query.get("key", [None])[0], pick_lang(query.get("lang", [None])[0], accept),
                                    wifi=rest.startswith("/wifi"))
            data = content.encode()
            writer.write(b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n"
                         b"Cache-Control: no-store\r\nConnection: close\r\n"
                         + f"Content-Length: {len(data)}\r\n\r\n".encode() + data)
            await writer.drain()
        except Exception as error:  # una petición rara no tumba la página
            log.debug("Página de la wifi: %s", error)
        finally:
            writer.close()

    async def session(self, max_seconds: float, host: str = "0.0.0.0", port: int = 80) -> bool:
        """Abre la red y la página hasta que se conecta a una wifi o se acaba el tiempo."""
        self.networks = await self.wifi.networks()  # antes de abrir la red: abierta no puede buscar
        self.pending = None
        self.leaving = False
        self.key = ""
        joined = False
        try:
            await self.wifi.open_network()
            self.server = await asyncio.start_server(self.handle, host, port)
            log.info("Red «%s» abierta para cambiar la wifi", SSID)
            deadline = time.time() + max_seconds
            while time.time() < deadline and not joined:
                await asyncio.sleep(1)
                if self.leaving:
                    await asyncio.sleep(2)  # que le llegue la respuesta al móvil
                    log.info("Opciones cerradas desde el móvil")
                    break
                if self.pending:
                    ssid, password = self.pending
                    self.pending = None
                    await asyncio.sleep(2)  # que le llegue la respuesta al móvil
                    log.info("Cerrando la red de la base para conectar a «%s»", ssid)
                    await self.wifi.close_network()
                    joined = await self.wifi.join(ssid, password)
                    if joined:
                        log.info("Conectada a la wifi «%s»", ssid)
                    else:
                        self.message = TEXT["failed"]
                        log.info("Abriendo otra vez la red de la base")
                        await self.wifi.open_network()
        except (WifiError, OSError) as error:
            log.warning("No se pudo abrir la red de la base: %s", error)
        finally:
            if self.server:
                self.server.close()
                await self.server.wait_closed()
                self.server = None
            if not joined:
                await self.wifi.close_network()  # vuelve a las redes que conoce
        return joined
