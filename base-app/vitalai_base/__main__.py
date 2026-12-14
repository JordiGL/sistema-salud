"""La base: lee la banda sin parar, decide qué enviar y lo envía (MEJORAS-11).

    python -m vitalai_base /etc/vitalai/base.toml
    python -m vitalai_base --scan        muestra las bandas que se ven
"""

import asyncio
import logging
import subprocess
import sys
import time

from bleak import BleakClient, BleakScanner

from .api import Api
from .config import load_local, settings_from
from .heart_rate import is_usable, parse
from .monitor import Monitor
from .store import Store, iso

HEART_RATE_SERVICE = "0000180d-0000-1000-8000-00805f9b34fb"
HEART_RATE_MEASUREMENT = "00002a37-0000-1000-8000-00805f9b34fb"
BATTERY_LEVEL = "00002a19-0000-1000-8000-00805f9b34fb"

SEND_SECONDS = 20
HEARTBEAT_SECONDS = 5 * 60
CONFIG_SECONDS = 60 * 60
#: Conectada pero sin ninguna notificación: se vuelve a conectar.
SILENCE_SECONDS = 60

log = logging.getLogger("vitalai")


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


class Base:
    def __init__(self, path: str):
        self.local = load_local(path)
        self.store = Store(self.local.data_path)
        self.api = Api(self.local.api_url, self.local.token)
        self.monitor = Monitor(settings_from(self.store.load_config()))
        self.band_name = ""
        self.battery: int | None = None
        self.last_reading: float | None = None
        self.last_data = 0.0
        self.synced = False

    def save(self, measurements) -> None:
        for m in measurements:
            self.store.add(m.at, m.pulse, m.alert, self.band_name)
            log.info("En cola: %s ppm%s", m.pulse, " (aviso)" if m.alert else "")

    def on_data(self, _, data: bytearray) -> None:
        self.last_data = time.time()
        reading = parse(bytes(data))
        if reading is None or not self.synced:
            return
        if is_usable(reading):
            self.last_reading = self.last_data
        self.save(self.monitor.add(reading, self.last_data))

    def matches(self, device, advertisement) -> bool:
        if HEART_RATE_SERVICE not in advertisement.service_uuids:
            return False
        wanted = self.local.band.lower()
        name = (advertisement.local_name or device.name or "").lower()
        return not wanted or wanted in name or wanted == device.address.lower()

    async def read_band(self) -> None:
        while True:
            try:
                device = await BleakScanner.find_device_by_filter(self.matches, timeout=15)
                if device is None:
                    await asyncio.sleep(10)
                    continue
                async with BleakClient(device) as client:
                    self.band_name = device.name or "Banda"
                    log.info("Conectada: %s", self.band_name)
                    self.last_data = time.time()
                    await client.start_notify(HEART_RATE_MEASUREMENT, self.on_data)
                    await self.read_battery(client)
                    while client.is_connected and time.time() - self.last_data < SILENCE_SECONDS:
                        await asyncio.sleep(5)
                log.info("Banda desconectada")
            except Exception as error:  # el Bluetooth falla de muchas maneras: se reintenta
                log.warning("Bluetooth: %s", error)
            await asyncio.sleep(5)

    async def read_battery(self, client) -> None:
        try:
            self.battery = (await client.read_gatt_char(BATTERY_LEVEL))[0]
            log.info("Batería de la banda: %s %%", self.battery)
        except Exception:  # no todas la informan
            self.battery = None

    async def talk_to_api(self) -> None:
        next_config = next_heartbeat = 0.0
        while True:
            now = time.time()
            if not self.synced and clock_is_synced():
                self.synced = True
                log.info("Hora sincronizada")
            if self.synced:
                self.save(self.monitor.tick(now))
            if now >= next_config and (remote := await self.api.config()):
                self.store.save_config(remote)
                self.monitor.settings = settings_from(remote)
                next_config = now + CONFIG_SECONDS
            if now >= next_heartbeat:
                body = {}
                if self.last_reading:
                    body["lastReadingAt"] = iso(self.last_reading)
                if self.battery is not None:
                    body["battery"] = self.battery
                await self.api.heartbeat(body)
                next_heartbeat = now + HEARTBEAT_SECONDS
            await self.api.flush(self.store)
            await asyncio.sleep(SEND_SECONDS)

    async def run(self) -> None:
        await asyncio.gather(self.read_band(), self.talk_to_api())


async def scan() -> None:
    found = await BleakScanner.discover(timeout=10, return_adv=True)
    for device, adv in found.values():
        if HEART_RATE_SERVICE in adv.service_uuids:
            print(f"{adv.local_name or device.name}  {device.address}")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    # httpx escribe cada petición en INFO: no aporta nada.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    if sys.argv[1:] == ["--scan"]:
        asyncio.run(scan())
    else:
        asyncio.run(Base(sys.argv[1] if len(sys.argv) > 1 else "/etc/vitalai/base.toml").run())


if __name__ == "__main__":
    main()
