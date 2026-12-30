"""La base: lee los aparatos que haya cerca, decide qué enviar y lo envía (MEJORAS-11 y 22).

    python -m vitalai_base /etc/vitalai/base.toml
    python -m vitalai_base --scan        muestra los aparatos que se ven
    python -m vitalai_base --pair CODIGO empareja la base con la web (lo hace el instalador)
"""

import asyncio
import logging
import os
import subprocess
import sys
import time

from bleak import BleakClient, BleakScanner

from .api import Api
from .config import load_local, settings_from
from .health import BATTERY_LEVEL, BODY_COMPOSITION, GLUCOSE, OXIMETER, SCALE, parse_body_composition, HEART, KINDS, RECORD_ACCESS_CONTROL_POINT, PARSERS, has_timestamp, kind_of
from .heart_rate import is_usable, parse
from .monitor import Monitor
from .pairing import PairingError, pair
from .software import Software
from .store import Store, iso
from .stream import Stream
from .wifi import Setup, network_password

SEND_SECONDS = 20
HEARTBEAT_SECONDS = 2 * 60
#: Mientras falte algo por conectar se informa más a menudo: al añadirlo en la web, llega enseguida.
SEARCHING_SECONDS = 60
#: Cuánto se escucha para saber qué aparatos hay cerca.
NEARBY_SECONDS = 10
#: Cada búsqueda para conectar: corta, porque un tensiómetro se anuncia poco rato.
SEARCH_SECONDS = 5
#: Banda conectada pero sin ninguna notificación: se vuelve a conectar.
SILENCE_SECONDS = 60
BATTERY_SECONDS = 30 * 60  # cada cuánto se vuelve a leer la batería de una banda conectada
RETRY_SECONDS = 10
#: Sin wifi durante este tiempo, la base abre su red para que se ponga otra.
NO_WIFI_SECONDS = 90
#: Veces seguidas que la API no la acepta (revocada, o enlazada otra en su lugar) para ofrecer enlazarla.
REJECTIONS = 2
#: Recién conectada a una wifi puede que aún no llegue a la API.
LINK_TRIES = 3
LINK_RETRY_SECONDS = 5
#: Cuánto dura abierta cada vez, y cada cuánto se mira la wifi.
SETUP_SECONDS = 10 * 60
WIFI_CHECK_SECONDS = 10
#: Actualizarse sola (si se ha activado en la web): solo de madrugada, hora de la base.
AUTO_UPDATE_HOURS = (3, 4)
#: Aparato de una medición: la da por terminada tras este silencio...
SETTLED_SECONDS = 5
#: ...o, si no calla (pulsioxímetro), tras este rato de lectura.
STABLE_SECONDS = 30
#: Sin ninguna medición, se suelta.
IDLE_SECONDS = 5 * 60
COOLDOWN_SECONDS = 60
#: Sin fecha, un paquete idéntico dentro de este tiempo es la misma medición.
REPEAT_SECONDS = 10 * 60


log = logging.getLogger("vitalai")


class Restart(Exception):
    """Reiniciar pedido desde la web, o enlazada de nuevo desde un móvil: la base se cierra y systemd la vuelve a arrancar."""


def clock_is_synced() -> bool:
    """La Raspberry no tiene reloj: hasta que se sincroniza, la hora puede ser cualquiera."""
    try:
        out = subprocess.run(["timedatectl", "show", "-p", "NTPSynchronized", "--value"],
                             capture_output=True, text=True, check=True).stdout
    except FileNotFoundError:
        return True  # no es Linux (pruebas en el ordenador)
    except subprocess.CalledProcessError:
        return False
    return out.strip() == "yes"


def matches_entry(entry: dict, address: str, name: str) -> bool:
    """El aparato añadido en la web, por dirección o por nombre (algunos cambian de dirección).

    Escrito a mano no tiene dirección: vale una parte del nombre, o la dirección escrita.
    La API usa la misma regla (`isSame`).
    """
    text = entry["name"].lower()
    if entry["address"]:
        return address == entry["address"] or name.lower() == text
    return text in name.lower() or text == address.lower()


class Base:
    def __init__(self, path: str):
        self.path = path
        self.local = load_local(path)
        folder = os.path.dirname(os.path.abspath(self.local.data_path))
        password = network_password(folder, self.local.token)
        self.store = Store(self.local.data_path)
        self.api = Api(self.local.api_url, self.local.token)
        self.software = Software(folder, network_password=password)
        #: Reiniciar pedido: se hace al terminar de enviar lo que haya.
        self.restart_requested = False
        #: Lo último que se contó de la última orden (para avisar en cuanto cambie).
        self.reported_order = self.software.last()
        self.setup = Setup(password, self.link)
        #: Enlazada desde un móvil: se reinicia para usar el token nuevo.
        self.relinked = False
        #: Se ha pedido desde la web cambiar la wifi.
        self.wifi_requested = False
        config = self.store.load_config()
        self.settings = settings_from(config)
        #: Lo añadido en la web: [{type, address, name}].
        self.added: list[dict] = (config or {}).get("peripherals", [])
        #: Se actualiza sola de madrugada cuando hay una versión nueva (se activa en la web, apagado de entrada).
        self.auto_update_enabled: bool = bool((config or {}).get("autoUpdate"))
        #: Lo que la web permite apuntar del perfil.
        self.measures: list[str] | None = (config or {}).get("measures")
        #: Conectados ahora, por dirección: {type, address, name}.
        self.connected: dict[str, dict] = {}
        #: Vigilancia del pulso, una por banda.
        self.monitors: dict[str, Monitor] = {}
        #: Pulsioxímetros, por si se dejan puestos.
        self.streams: dict[str, Stream] = {}
        self.names: dict[str, str] = {}
        self.tasks: set[asyncio.Task] = set()
        # El adaptador no admite dos búsquedas a la vez, ni conectar mientras busca.
        self.radio = asyncio.Lock()
        # Batería (%) de cada dispositivo que la informa, por dirección.
        self.batteries: dict[str, tuple[str, int]] = {}
        self.last_reading: float | None = None
        self.synced = False

    def save(self, address: str, measurements) -> None:
        for m in measurements:
            self.store.add(m.at, m.pulse, m.alert, self.names.get(address, ""), address)
            log.info("En cola: %s ppm%s", m.pulse, " (aviso)" if m.alert else "")

    def monitor_of(self, address: str) -> Monitor:
        return self.monitors.setdefault(address, Monitor(self.settings))

    def on_heart_data(self, address: str, data: bytes) -> None:
        reading = parse(data)
        if reading is None or not self.synced:
            return
        now = time.time()
        if is_usable(reading):
            self.last_reading = now
        self.save(address, self.monitor_of(address).add(reading, now))

    def on_measurement(self, kind: str, address: str, data: bytes | None, body: bytes | None = None,
                       sending: bool = False) -> None:
        """La medición final de un tensiómetro, pulsioxímetro o báscula (con su composición corporal).

        `sending`: se ha soltado cuando aún enviaba (un pulsioxímetro que se deja puesto).
        """
        values = PARSERS[kind](data) if data is not None else None
        composition = parse_body_composition(body) if body is not None else None
        if composition:
            # El peso de la báscula manda; el del paquete de composición, si falta.
            values = {**composition, **(values or {})}
        if values is None or not self.synced:
            return
        # La API rechaza entera una medición con algo que el perfil no apunta.
        if self.measures is not None:
            # Las medidas nuevas van juntas en `values`: se filtran una a una.
            extra = {key: value for key, value in values.get("values", {}).items() if key in self.measures}
            values = {key: value for key, value in values.items() if key in self.measures}
            if extra:
                values["values"] = extra
        if not values:
            return
        now = time.time()
        if kind == OXIMETER and not self.streams.setdefault(address, Stream()).keep(
                now, sending, values.get("spo2"), self.settings.history_minutes * 60):
            return
        # Muchos vuelven a enviar la última que guardan cada vez que se conectan.
        seconds = float("inf") if data is not None and has_timestamp(kind, data) else REPEAT_SECONDS
        if self.store.is_repeated(f"{address} {(data or b'').hex()} {(body or b'').hex()}", now, seconds):
            return
        self.last_reading = now
        self.store.add_measurement(now, values, self.names.get(address, ""), address)
        log.info("En cola: %s", values)

    def wanted(self, address: str, name: str) -> bool:
        """Solo se lee lo que se haya añadido en la web."""
        return any(matches_entry(entry, address, name) for entry in self.added)

    def searching(self) -> bool:
        """Si falta por conectar algo de lo añadido."""
        return any(not any(matches_entry(entry, d["address"], d["name"]) for d in self.connected.values())
                   for entry in self.added)

    async def discover(self, seconds: float) -> list[tuple]:
        """Los aparatos de salud que se anuncian: (aparato, tipo, nombre). El resto se ignora."""
        async with self.radio:
            found = await BleakScanner.discover(timeout=seconds, return_adv=True)
        return [(device, kind, (adv.local_name or device.name or device.address)[:60])
                for device, adv in found.values() if (kind := kind_of(adv.service_uuids))]

    async def nearby(self) -> list[dict]:
        seen = {device.address: {"type": kind, "address": device.address, "name": name}
                for device, kind, name in await self.discover(NEARBY_SECONDS)}
        # Los conectados dejan de anunciarse, pero se están viendo.
        seen |= self.connected
        return list(seen.values())[:20]

    def apply(self, remote: dict) -> None:
        """La configuración que llega de la API."""
        self.store.save_config(remote)
        self.settings = settings_from(remote)
        for monitor in self.monitors.values():
            monitor.settings = self.settings
        self.added = remote.get("peripherals", [])
        self.measures = remote.get("measures")
        self.auto_update_enabled = bool(remote.get("autoUpdate"))
        self.obey(remote.get("command"))
        # Cada petición lleva su fecha: cada una abre la red una sola vez, aunque se reinicie.
        request = remote.get("wifiRequest")
        if request and not self.store.is_repeated(f"wifi {request}", time.time(), float("inf")):
            self.wifi_requested = True

    def obey(self, command: dict | None) -> None:
        """Actualizar o reiniciar, pedido desde la web. Cada orden lleva su fecha y se atiende una vez."""
        if not command or self.store.is_repeated(f"command {command['at']}", time.time(), float("inf")):
            return
        if command["kind"] == "update":
            self.software.request_update(command["at"])
        elif command["kind"] == "restart":
            log.info("Reinicio pedido desde la web")
            self.software.record("restart", command["at"])
            self.restart_requested = True

    def auto_update(self, now: float, hour: int | None = None) -> None:
        """Con la actualización automática activada, pide actualizarse sola cuando hay una versión nueva.

        Solo de madrugada, y una sola vez por cada versión: si una versión falla (y se vuelve atrás), no se
        reintenta cada noche; se prueba otra vez cuando salga otra.
        """
        if not self.auto_update_enabled:
            return
        if (time.localtime(now).tm_hour if hour is None else hour) not in AUTO_UPDATE_HOURS:
            return
        version = self.software.available()
        if not version or self.store.is_repeated(f"auto {version}", now, float("inf")):
            return
        log.info("Actualización automática a la versión %s", version)
        self.software.request_update(iso(now))

    async def connect_devices(self) -> None:
        """Busca mientras falte algo y atiende cada aparato por separado."""
        waiting: dict[str, float] = {}  # los sueltos, un rato sin volver a conectar
        while True:
            try:
                if self.searching():
                    for device, kind, name in await self.discover(SEARCH_SECONDS):
                        address = device.address
                        if (address in self.connected or time.time() < waiting.get(address, 0)
                                or not self.wanted(address, name)):
                            continue
                        self.connected[address] = {"type": kind, "address": address, "name": name}
                        self.names[address] = name
                        task = asyncio.create_task(self.read_device(device, kind, waiting))
                        self.tasks.add(task)
                        task.add_done_callback(self.tasks.discard)
            except Exception as error:  # el Bluetooth falla de muchas maneras: se reintenta
                log.warning("Bluetooth: %s", error)
            await asyncio.sleep(5)

    async def read_device(self, device, kind: str, waiting: dict[str, float]) -> None:
        address, name = device.address, self.names[device.address]
        last: list[bytes] = []
        body: list[bytes] = []
        last_data = time.time()
        sending = False

        def on_body(_, data: bytearray) -> None:
            if parse_body_composition(bytes(data)) is not None:
                body[:] = [bytes(data)]

        def on_data(_, data: bytearray) -> None:
            nonlocal last_data
            last_data = time.time()
            if kind == HEART:
                self.on_heart_data(address, bytes(data))
            elif PARSERS[kind](bytes(data)) is not None:
                # De las que lleguen seguidas, la última: antes van las que tenía guardadas
                # o, en el pulsioxímetro, las de mientras se estabiliza.
                last[:] = [bytes(data)]

        try:
            client = BleakClient(device)
            async with self.radio:
                await client.connect()
            try:
                log.info("Conectado: %s", name)
                await self.subscribe(client, kind, on_data)
                if kind == SCALE:
                    await self.subscribe_body(client, on_body)
                await self.read_battery(client, address, name)
                started = last_data = time.time()
                battery_at = started
                # También se suelta si en la web se quita.
                while client.is_connected and self.wanted(address, name):
                    quiet = time.time() - last_data
                    if kind == HEART and time.time() - battery_at >= BATTERY_SECONDS:
                        battery_at = time.time()
                        await self.read_battery(client, address, name)
                    if kind == HEART and quiet >= SILENCE_SECONDS:
                        break
                    if kind != HEART and (quiet >= IDLE_SECONDS or
                                          ((last or body) and (quiet >= SETTLED_SECONDS
                                                     or time.time() - started >= STABLE_SECONDS))):
                        sending = quiet < SETTLED_SECONDS
                        break
                    await asyncio.sleep(1)
            finally:
                await client.disconnect()
        except Exception as error:
            log.warning("Bluetooth (%s): %s", name, error)
        finally:
            if last or body:
                self.on_measurement(kind, address, last[0] if last else None, body[0] if body else None, sending)
            self.connected.pop(address, None)
            waiting[address] = time.time() + (RETRY_SECONDS if kind == HEART else COOLDOWN_SECONDS)
            log.info("Desconectado: %s", name)

    async def subscribe(self, client, kind: str, on_data) -> None:
        available = next(c for c in KINDS[kind].characteristics
                         if client.services.get_characteristic(c))
        try:
            await client.start_notify(available, on_data)
        except Exception:
            if kind == HEART:
                raise
            # Algunos tensiómetros exigen emparejarse antes.
            await client.pair()
            await client.start_notify(available, on_data)
        if kind == GLUCOSE:
            await self.request_last_glucose(client)

    async def subscribe_body(self, client, on_body) -> None:
        """Si la báscula también da composición corporal, se escucha junto al peso."""
        try:
            if client.services.get_characteristic(BODY_COMPOSITION):
                await client.start_notify(BODY_COMPOSITION, on_body)
        except Exception as error:  # sin composición corporal, solo el peso
            log.info("La báscula no da composición corporal: %s", error)

    async def request_last_glucose(self, client) -> None:
        """Un glucómetro guarda sus lecturas: se le pide la última (control de acceso a los registros)."""
        try:
            await client.start_notify(RECORD_ACCESS_CONTROL_POINT, lambda *_: None)
            await client.write_gatt_char(RECORD_ACCESS_CONTROL_POINT, bytes([0x01, 0x06]), response=True)
        except Exception as error:  # algunos solo envían al medir
            log.info("El glucómetro no da su última lectura: %s", error)

    async def read_battery(self, client, address: str, name: str) -> None:
        try:
            level = (await client.read_gatt_char(BATTERY_LEVEL))[0]
        except Exception:  # no todos la informan
            return
        if 0 <= level <= 100:
            self.batteries[address] = (name, level)
            log.info("Batería de %s: %s %%", name, level)

    async def link(self, code: str) -> str:
        """Canjea el código escrito en su página. Vacío si ha ido bien; si no, qué decir."""
        for attempt in range(LINK_TRIES):
            if attempt:
                await asyncio.sleep(LINK_RETRY_SECONDS)
            try:
                await asyncio.to_thread(pair, self.path, code)
            except PairingError as error:
                log.warning("%s", error)
                notice = error.notice
                if notice == "bad_code":
                    break
            else:
                log.info("Enlazada desde el móvil")
                self.relinked = True
                return ""
        return notice

    async def watch_wifi(self) -> None:
        """Abre la red de la base cuando no hay wifi, si la API ya no la acepta o cuando se pide desde la web."""
        offline_since: float | None = None
        while True:
            await asyncio.sleep(WIFI_CHECK_SECONDS)
            try:
                connected = await self.setup.wifi.connected()
                if connected is None:
                    return  # sin NetworkManager (pruebas en el ordenador)
                now = time.time()
                offline_since = None if connected else (offline_since or now)
                lost = bool(offline_since and now - offline_since > NO_WIFI_SECONDS)
                rejected = self.api.rejections >= REJECTIONS
                if self.wifi_requested or lost or rejected:
                    self.wifi_requested = False
                    log.info("Sin wifi" if lost else "La API no la acepta: se puede enlazar desde un móvil" if rejected
                             else "Opciones pedidas desde la web")
                    await self.setup.session(SETUP_SECONDS, linked=not rejected)
                    offline_since = None
                    # Al cerrarla se vuelve a preguntar a la API: con que la rechace una vez más, basta.
                    self.api.rejections = min(self.api.rejections, REJECTIONS - 1)
            except Exception as error:  # no se debe caer por esto
                log.warning("Wifi: %s", error)
            if self.relinked:
                raise Restart

    async def talk_to_api(self) -> None:
        configured = False
        next_heartbeat = 0.0
        while True:
            now = time.time()
            if not self.synced and clock_is_synced():
                self.synced = True
                log.info("Hora sincronizada")
            self.auto_update(now)
            if self.synced:
                for address, monitor in self.monitors.items():
                    self.save(address, monitor.tick(now))
            # Al arrancar; después llega con cada aviso de «sigo viva».
            if not configured and (remote := await self.api.config()):
                self.apply(remote)
                configured = True
            # También en cuanto se sabe cómo salió una actualización, sin esperar al aviso de 5 minutos.
            if now >= next_heartbeat or self.software.last() != self.reported_order:
                body = {"software": self.software.status()}
                self.reported_order = self.software.last()
                if self.last_reading:
                    body["lastReadingAt"] = iso(self.last_reading)
                if self.batteries:
                    body["batteries"] = [{"address": a, "name": n, "level": v}
                                         for a, (n, v) in list(self.batteries.items())[:20]]
                try:
                    body["nearby"] = await self.nearby()
                except Exception as error:  # sin la lista, el aviso va igual
                    log.warning("Bluetooth: %s", error)
                if remote := await self.api.heartbeat(body):
                    self.apply(remote)
                next_heartbeat = now + (SEARCHING_SECONDS if self.searching() else HEARTBEAT_SECONDS)
            await self.api.flush(self.store)
            if self.restart_requested:
                raise Restart
            await asyncio.sleep(SEND_SECONDS)

    async def run(self) -> None:
        await asyncio.gather(self.connect_devices(), self.talk_to_api(), self.watch_wifi())


async def scan() -> None:
    found = await BleakScanner.discover(timeout=10, return_adv=True)
    for device, adv in found.values():
        if kind := kind_of(adv.service_uuids):
            print(f"{KINDS[kind].name}: {adv.local_name or device.name}  {device.address}")


UNPAIRED_SECONDS = 30


def wait_until_paired(path: str) -> None:
    """Sin token no hay nada que hacer: se espera a que se empareje, sin reiniciar el servicio en bucle."""
    warned = False
    while not load_local(path).token:
        if not warned:
            warned = True
            log.warning("Sin emparejar: pide un código en la web (Ajustes → Bases → Nueva base) y ejecuta la orden")
        time.sleep(UNPAIRED_SECONDS)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    # httpx escribe cada petición en INFO: no aporta nada.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    if sys.argv[1:] == ["--scan"]:
        asyncio.run(scan())
    elif sys.argv[1:2] == ["--pair"]:
        if len(sys.argv) < 3:
            sys.exit("Falta el código: python -m vitalai_base --pair CODIGO [base.toml]")
        try:
            print("Emparejada. Token guardado en", pair(sys.argv[3] if len(sys.argv) > 3 else "/etc/vitalai/base.toml", sys.argv[2]))
        except PairingError as error:
            sys.exit(f"Error: {error}")
    else:
        config = sys.argv[1] if len(sys.argv) > 1 else "/etc/vitalai/base.toml"
        wait_until_paired(config)
        try:
            asyncio.run(Base(config).run())
        except Restart:
            log.info("Reiniciando")  # sale bien: `Restart=always` la vuelve a arrancar


if __name__ == "__main__":
    main()
