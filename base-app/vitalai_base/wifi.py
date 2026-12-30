"""Poner la wifi de la base y enlazarla desde el móvil, sin acceso a la Raspberry (MEJORAS-22, punto 4).

Sin wifi, si la API ya no la acepta o cuando se pide desde la web, la base crea su propia red
«Vitalai base» y sirve una página donde se elige la wifi o se escribe el código de enlace. Sin wifi
la base no puede preguntar a vitalai.cat quién es quién: la llave es la contraseña de esa red,
siempre la misma, que la base cuenta a la web y se ve en Ajustes → Bases. Además cifra lo que se
escribe en la página.

Usa NetworkManager (`nmcli`). Probado en una Raspberry real (17 dic 2026).
"""

import asyncio
import hashlib
import logging
import os
import re
import secrets
import time
from collections.abc import Awaitable, Callable
from pathlib import Path
from urllib.parse import parse_qs

from .wifi_page import OTHER, page, pick_lang

log = logging.getLogger("vitalai")

SSID = "Vitalai base"
CONNECTION = "vitalai-setup"
#: La wifi que se pone desde la página: aparte de las que ya hubiera, que no se tocan.
PROFILE = "vitalai-wifi"
PORTAL_IP = "10.42.0.1"
MAX_BODY = 2000
#: Letras de la contraseña de la red: minúsculas, y sin las que se confunden (i, l, o). Se teclean en el móvil.
PASSWORD_LETTERS = "abcdefghjkmnpqrstuvwxyz"
PASSWORD_LENGTH = 12
#: Las de un código de enlace, sin contar el guion.
CODE_LENGTH = 8
#: Lo que se espera a volver a la wifi de siempre antes de enlazar.
RETURN_SECONDS = 45


class WifiError(Exception):
    pass


def wifi_password(token: str) -> str:
    """La que se usaba antes de tener una fija; la web la calcula igual (api-app, `wifiPassword`)."""
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    digest = hashlib.sha256(f"wifi:{token_hash}".encode()).digest()
    return "".join(PASSWORD_LETTERS[byte % len(PASSWORD_LETTERS)] for byte in digest[:PASSWORD_LENGTH])


def network_password(folder: str, token: str | None) -> str:
    """La contraseña de la red «Vitalai base»: siempre la misma, aunque se vuelva a enlazar.

    Una base ya enlazada se queda con la que tenía, que es la que enseña la web.
    """
    path = Path(folder) / "red"
    try:
        saved = path.read_text().strip()
        if re.fullmatch(f"[{PASSWORD_LETTERS}]{{{PASSWORD_LENGTH}}}", saved):
            return saved
    except OSError:
        pass
    password = wifi_password(token) if token else "".join(
        secrets.choice(PASSWORD_LETTERS) for _ in range(PASSWORD_LENGTH))
    try:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
            file.write(password + "\n")
    except OSError as error:
        log.warning("No se ha podido guardar la contraseña de la red de la base: %s", error)
    return password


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

    async def current(self) -> str:
        """La wifi a la que está conectada, o vacío."""
        try:
            lines = (await self.run("-t", "-f", "IN-USE,SSID", "device", "wifi", "list", "--rescan", "no")).splitlines()
        except WifiError:
            return ""
        return next((f[1] for f in map(split_terse, lines) if len(f) > 1 and f[0] == "*" and f[1] != SSID), "")

    async def wait_connected(self, seconds: float) -> bool:
        """Cerrada su red, NetworkManager vuelve solo a la de siempre."""
        deadline = time.time() + seconds
        while time.time() < deadline:
            if await self.connected():
                return True
            await asyncio.sleep(1)
        return False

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

    async def open_network(self, password: str) -> None:
        """Crea la red «Vitalai base», con WPA2 (la página, con los DNS, la abre el móvil solo)."""
        device = await self.device()
        if not device:
            raise WifiError("no hay tarjeta wifi")
        await self.forget(CONNECTION)
        await self.run("connection", "add", "type", "wifi", "ifname", device, "con-name", CONNECTION,
                       "autoconnect", "no", "ssid", SSID, "802-11-wireless.mode", "ap",
                       "802-11-wireless.band", "bg",
                       # Solo WPA2 con AES. Sin PMF, que la Raspberry no hace bien como punto de acceso.
                       "wifi-sec.key-mgmt", "wpa-psk", "wifi-sec.proto", "rsn", "wifi-sec.pairwise", "ccmp",
                       "wifi-sec.group", "ccmp", "wifi-sec.pmf", "disable", "wifi-sec.psk", password,
                       "ipv4.method", "shared",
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
    def __init__(self, password: str, link: Callable[[str], Awaitable[str]], wifi: Wifi | None = None):
        """`link` canjea un código; devuelve vacío o el texto (de wifi_page) de lo que ha ido mal."""
        self.password = password
        self.link = link
        self.wifi = wifi or Wifi()
        self.networks: list[str] = []
        #: La wifi que tenía al abrir su red: con ella se enlaza sin preguntar por otra.
        self.current = ""
        #: Si la API la acepta. Si no, lo único que se ofrece es enlazarla.
        self.linked = True
        #: Lo que falló la última vez, y si fue al enlazar o al poner la wifi.
        self.notice = ""
        self.linking = False
        #: El código escrito, para no repetirlo si lo que falla es la wifi.
        self.code = ""
        #: (ssid, contraseña) y código que se acaban de recibir.
        self.pending: tuple[str, str] | None = None
        self.pending_code = ""
        #: Se ha pulsado «Salir»: se cierra la red sin cambiar nada.
        self.leaving = False
        self.server: asyncio.AbstractServer | None = None

    def view_of(self, path: str) -> str:
        if not self.linked:
            return "link"
        for start, view in (("/menu", "menu"), ("/wifi", "wifi"), ("/enlazar", "link")):
            if path.startswith(start):
                return view
        # Cualquier otra dirección: el fallo que haya que enseñar o, si no, las opciones.
        return "menu" if not self.notice else "link" if self.linking else "wifi"

    def show(self, view: str, lang: str) -> str:
        notice = self.notice if view == ("link" if self.linking else "wifi") else ""
        return page(view, lang, self.networks, notice, self.linked, self.current, self.code)

    def submit(self, form: dict[str, str], linking: bool = False) -> str:
        """Lo que llega del formulario de la wifi o del de enlazar. Devuelve la página que se responde."""
        self.notice = ""  # el del intento anterior ya se vio
        self.linking = linking
        lang = pick_lang(form.get("lang"))
        view = "link" if linking else "wifi"
        # Elegida de la lista o, con «otra red» (o sin lista), escrita a mano.
        chosen = form.get("ssid", "").strip()
        ssid = form.get("other", "").strip() if chosen in ("", OTHER) else chosen
        if linking:
            self.code = form.get("code", "").strip()[:12]
        if not ssid and not (linking and self.current):
            self.notice = "missing"
        elif linking and len(re.sub(r"[^A-Za-z0-9]", "", self.code)) != CODE_LENGTH:
            self.notice = "short_code"
        if self.notice:
            return self.show(view, lang)
        self.pending = (ssid, form.get("password", "")) if ssid else None
        self.pending_code = self.code if linking else ""
        return self.show("linking" if linking else "connecting", lang)

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10)
            lines = head.decode(errors="replace").split("\r\n")
            method, _, rest = lines[0].partition(" ")
            path, _, query_text = rest.split(" ")[0].partition("?")
            query = parse_qs(query_text)
            accept = next((l.split(":", 1)[1] for l in lines if l.lower().startswith("accept-language:")), "")
            length = next((int(l.split(":", 1)[1]) for l in lines if l.lower().startswith("content-length:")), 0)
            body = await asyncio.wait_for(reader.readexactly(min(length, MAX_BODY)), timeout=10) if length else b""
            form = {k: v[0] for k, v in parse_qs(body.decode(errors="replace")).items()}
            if method == "POST" and path.startswith("/salir"):
                self.leaving = True
                content = self.show("bye", pick_lang(form.get("lang")))
            elif method == "POST":
                content = self.submit(form, linking=path.startswith("/enlazar"))
            else:
                # Cualquier dirección da una página: así el móvil la abre solo como «iniciar sesión».
                content = self.show(self.view_of(path), pick_lang(query.get("lang", [None])[0], accept))
            data = content.encode()
            writer.write(b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n"
                         b"Cache-Control: no-store\r\nConnection: close\r\n"
                         + f"Content-Length: {len(data)}\r\n\r\n".encode() + data)
            await writer.drain()
        except Exception as error:  # una petición rara no tumba la página
            log.debug("Página de la wifi: %s", error)
        finally:
            writer.close()

    async def attempt(self) -> bool:
        """Con su red cerrada: pone la wifi elegida (o vuelve a la de siempre) y, si se pidió, se enlaza."""
        wifi, code = self.pending, self.pending_code
        self.pending, self.pending_code = None, ""
        if wifi:
            log.info("Cerrando la red de la base para conectar a «%s»", wifi[0])
            await self.wifi.close_network()
            connected = await self.wifi.join(*wifi)
        else:
            log.info("Cerrando la red de la base para enlazarla")
            await self.wifi.close_network()
            connected = await self.wifi.wait_connected(RETURN_SECONDS)
        if not connected:
            self.current = ""
            self.notice = "failed"
            return False
        if wifi:
            self.current = wifi[0]
            log.info("Conectada a la wifi «%s»", wifi[0])
        if code:
            self.notice = await self.link(code)
            if self.notice == "bad_code":
                self.code = ""
        return not self.notice

    async def session(self, max_seconds: float, linked: bool = True, host: str = PORTAL_IP, port: int = 80) -> bool:
        """Abre la red y la página hasta que se hace lo pedido o se acaba el tiempo."""
        self.current = await self.wifi.current()
        self.networks = await self.wifi.networks()  # antes de abrir la red: abierta no puede buscar
        self.linked = linked
        self.pending, self.pending_code, self.leaving = None, "", False
        self.notice, self.code = "", ""
        done = False
        try:
            await self.wifi.open_network(self.password)
            # Solo en la dirección de su red: quien entra ha puesto la contraseña.
            self.server = await asyncio.start_server(self.handle, host, port)
            log.info("Red «%s» abierta para cambiar sus opciones", SSID)
            deadline = time.time() + max_seconds
            while time.time() < deadline and not done:
                await asyncio.sleep(1)
                if self.leaving:
                    await asyncio.sleep(2)  # que le llegue la respuesta al móvil
                    log.info("Opciones cerradas desde el móvil")
                    break
                if self.pending or self.pending_code:
                    await asyncio.sleep(2)  # que le llegue la respuesta al móvil
                    done = await self.attempt()
                    if not done:
                        log.info("Abriendo otra vez la red de la base")
                        await self.wifi.open_network(self.password)
        except (WifiError, OSError) as error:
            log.warning("No se pudo abrir la red de la base: %s", error)
        finally:
            if self.server:
                self.server.close()
                await self.server.wait_closed()
                self.server = None
            if not done:
                await self.wifi.close_network()  # vuelve a las redes que conoce
        return done
