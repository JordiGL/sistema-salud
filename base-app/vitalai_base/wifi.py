"""Poner la wifi de la base desde el móvil, sin acceso a la Raspberry (MEJORAS-22, punto 4).

Sin wifi (o cuando se pide desde la web), la base crea su propia red «Vitalai base» y sirve una
página: se escribe el código de la base, que se ve en Ajustes → Bases, se elige la wifi y se
pone su contraseña. Sin wifi la base no puede preguntar a vitalai.cat quién es quién, por eso
la llave es ese código, que conocen la web y la base (viene del token).

Usa NetworkManager (`nmcli`). Sin probar en una Raspberry real.
"""

import asyncio
import hashlib
import hmac
import html
import logging
import time
from urllib.parse import parse_qs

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


TEXT = {
    "title": "Vitalai · wifi",
    "intro": "Tria la wifi de la casa · Elige la wifi de la casa",
    "code": "Codi de la base · Código de la base",
    "ssid": "Wifi",
    "password": "Contrasenya · Contraseña",
    "send": "Connectar · Conectar",
    "choose": "Tria una xarxa · Elige una red",
    "other": "O escriu-ne el nom · O escribe su nombre",
    "none": "No s'ha trobat cap xarxa: escriu-ne el nom · No se ha encontrado ninguna red: escribe su nombre",
    "wrong": "Codi incorrecte · Código incorrecto",
    "locked": "Massa intents. Espera uns minuts · Demasiados intentos. Espera unos minutos",
    "failed": "No s'ha pogut connectar. Revisa la contrasenya · No se ha podido conectar. Revisa la contraseña",
    "missing": "Falta el codi o la wifi · Falta el código o la wifi",
    "connecting": "Connectant… Si la xarxa «Vitalai base» torna a aparèixer, no ha funcionat · "
                  "Conectando… Si vuelve a aparecer la red «Vitalai base», no ha funcionado",
}


def page(networks: list[str], message: str = "", connecting: bool = False) -> str:
    e = html.escape
    if connecting:
        body = f"<p>{e(TEXT['connecting'])}</p>"
    else:
        options = "".join(f'<option value="{e(name)}">{e(name)}</option>' for name in networks)
        chooser = (f"""<label>{e(TEXT['ssid'])}<select name="ssid"><option value="">{e(TEXT['choose'])}</option>{options}</select></label>"""
                   if networks else f"<p>{e(TEXT['none'])}</p>")
        notice = f'<p class="error">{e(message)}</p>' if message else ""
        body = f"""<p>{e(TEXT['intro'])}</p>{notice}
<form method="post" action="/conectar">
<label>{e(TEXT['code'])}<input name="code" autocomplete="off" autocapitalize="characters" maxlength="12" required></label>
{chooser}
<label>{e(TEXT['other'])}<input name="other" autocomplete="off" autocapitalize="off" maxlength="32"></label>
<label>{e(TEXT['password'])}<input name="password" type="password" autocomplete="off" maxlength="63"></label>
<button>{e(TEXT['send'])}</button></form>"""
    return f"""<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(TEXT['title'])}</title>
<style>body{{font:16px system-ui;margin:0;padding:24px;max-width:420px}}label{{display:block;margin:14px 0 4px}}
input{{display:block;width:100%;box-sizing:border-box;padding:10px;font:inherit;margin-top:4px}}
button{{margin-top:20px;padding:12px 20px;font:inherit;width:100%}}.error{{color:#b00020}}</style></head>
<body><h1>Vitalai</h1>{body}</body></html>"""


class Setup:
    def __init__(self, token: str, wifi: Wifi | None = None):
        self.code = wifi_code(token)
        self.wifi = wifi or Wifi()
        self.networks: list[str] = []
        self.message = ""
        self.attempts = 0
        self.locked_until = 0.0
        #: (ssid, contraseña) que se acaban de recibir.
        self.pending: tuple[str, str] | None = None
        self.server: asyncio.AbstractServer | None = None

    def submit(self, form: dict[str, str], now: float | None = None) -> str:
        """Lo que llega del formulario. Devuelve la página que se responde."""
        now = time.time() if now is None else now
        self.message = ""  # el del intento anterior ya se vio
        if now < self.locked_until:
            return page(self.networks, TEXT["locked"])
        # Escrita a mano o elegida de la lista.
        code = form.get("code", "").strip().upper()
        ssid = form.get("other", "").strip() or form.get("ssid", "").strip()
        if not code or not ssid:
            return page(self.networks, TEXT["missing"])
        if not hmac.compare_digest(code, self.code):
            self.attempts += 1
            if self.attempts >= MAX_ATTEMPTS:
                self.attempts, self.locked_until = 0, now + LOCK_SECONDS
                return page(self.networks, TEXT["locked"])
            return page(self.networks, TEXT["wrong"])
        self.attempts = 0
        self.pending = (ssid, form.get("password", ""))
        return page(self.networks, connecting=True)

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10)
            lines = head.decode(errors="replace").split("\r\n")
            method = lines[0].split(" ")[0]
            length = next((int(l.split(":", 1)[1]) for l in lines if l.lower().startswith("content-length:")), 0)
            body = await asyncio.wait_for(reader.readexactly(min(length, MAX_BODY)), timeout=10) if length else b""
            if method == "POST":
                form = {k: v[0] for k, v in parse_qs(body.decode(errors="replace")).items()}
                content = self.submit(form)
            else:
                # Cualquier dirección da la página: así el móvil la abre solo como «iniciar sesión».
                content = page(self.networks, self.message)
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
        joined = False
        try:
            await self.wifi.open_network()
            self.server = await asyncio.start_server(self.handle, host, port)
            log.info("Red «%s» abierta para cambiar la wifi", SSID)
            deadline = time.time() + max_seconds
            while time.time() < deadline and not joined:
                await asyncio.sleep(1)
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
