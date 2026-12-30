"""La placa ESP32 tiene que decidir lo mismo que la Raspberry.

Mete los mismos datos en su lógica (lib/vital, en C++) y en el programa de base-app (Python) y
compara los resultados: miles de paquetes Bluetooth, la vigilancia, la cola y la página de la base.

    python tests/comparar.py        con g++ o, si no hay, con Docker
"""

import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
import types
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True  # no dejar nada en base-app
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
BASE_APP = ROOT.parent / "base-app"
JSON_VERSION = "v7.4.3"  # la de platformio.ini
SEED = 33

# La lógica no usa ni el Bluetooth ni la red: no hace falta tenerlos instalados.
for name, attributes in {"bleak": ("BleakClient", "BleakScanner"), "httpx": ("AsyncBaseTransport", "BaseTransport", "Response")}.items():
    module = types.ModuleType(name)
    for attribute in attributes:
        setattr(module, attribute, object)
    sys.modules[name] = module
sys.path.insert(0, str(BASE_APP))

from vitalai_base import __main__ as program, health, heart_rate, wifi  # noqa: E402

rng = random.Random(SEED)
KINDS = [k for k in health.KINDS if k != health.HEART]


# --- Compilar y ejecutar -------------------------------------------------------------------

def run_cpp(cases: list[dict]) -> list[dict]:
    build = HERE / "build"
    build.mkdir(exist_ok=True)
    if not (build / "ArduinoJson").exists():
        subprocess.run(["git", "clone", "-q", "--depth", "1", "--branch", JSON_VERSION,
                        "https://github.com/bblanchon/ArduinoJson.git", str(build / "ArduinoJson")], check=True)
    (build / "casos.txt").write_text("".join(json.dumps(c) + "\n" for c in cases), "utf-8", newline="\n")
    # Con los comprobadores de memoria: en la placa, un acceso indebido es un reinicio.
    script = ("set -e; mkdir -p /tmp/vital; ls lib/vital/*.cpp tests/programa.cpp | xargs -P 4 -I F sh -c '"
              "g++ -std=gnu++20 -O1 -g -Wall -Wextra -Werror -Wno-maybe-uninitialized -fsanitize=address,undefined "
              "-fno-sanitize-recover -Ilib/vital -isystem tests/build/ArduinoJson/src -c F -o /tmp/vital/$(basename F).o'; "
              "g++ -fsanitize=address,undefined /tmp/vital/*.o -o /tmp/vital/programa; "
              "/tmp/vital/programa propias >&2; "
              "/tmp/vital/programa < tests/build/casos.txt > tests/build/salida.txt")
    if shutil.which("g++") and sys.platform != "win32":
        command = ["sh", "-c", script]
    else:
        command = ["docker", "run", "--rm", "-v", f"{ROOT}:/app", "-w", "/app", "gcc:14", "sh", "-c", script]
    if subprocess.run(command, cwd=ROOT).returncode:
        sys.exit("El programa en C++ no compila o falla.")
    return [json.loads(line) for line in (build / "salida.txt").read_text("utf-8").splitlines()]


# --- Lo que hace la Raspberry con cada caso ------------------------------------------------

def python_result(case: dict) -> dict:
    op = case["op"]
    if op == "heart":
        reading = heart_rate.parse(bytes.fromhex(case["data"]))
        if reading is None:
            return {}
        return {"bpm": reading.bpm, "contact": reading.contact, "usable": heart_rate.is_usable(reading)}
    if op == "parse":
        data = bytes.fromhex(case["data"])
        return {"result": health.PARSERS[case["kind"]](data) or {}, "stamp": health.has_timestamp(case["kind"], data)}
    if op == "body":
        return {"result": health.parse_body_composition(bytes.fromhex(case["data"])) or {}}
    if op == "page":
        return python_page(case)
    if op == "base":
        return python_base(case)
    if op == "text":
        import hashlib
        return {"sha": hashlib.sha256(case["text"].encode()).hexdigest(), "password": wifi.wifi_password(case["text"]),
                "iso": program.iso(case["at"])}
    raise ValueError(op)


class Writer:
    def __init__(self):
        self.data = b""

    def write(self, data):
        self.data += data

    async def drain(self):
        pass

    def close(self):
        pass


def python_page(case: dict) -> dict:
    import asyncio

    async def ask():
        setup = wifi.Setup("", link=None, wifi=object())
        for name in ("networks", "current", "linked", "notice", "linking", "code"):
            setattr(setup, name, case[name])
        body = case["body"].encode()
        reader = asyncio.StreamReader()
        reader.feed_data(f"{case['method']} {case['path']} HTTP/1.1\r\nAccept-Language: {case['accept']}\r\n"
                         f"Content-Length: {len(body)}\r\n\r\n".encode() + body)
        reader.feed_eof()
        writer = Writer()
        await setup.handle(reader, writer)
        return {"html": writer.data.split(b"\r\n\r\n", 1)[1].decode(), "leaving": setup.leaving,
                "pending": list(setup.pending) if setup.pending else None,
                "code": setup.pending_code, "notice": setup.notice}

    return asyncio.run(ask())


def python_base(case: dict) -> dict:
    clock = {"now": 0.0}
    updates, restarts, asked, wifi_requests = [], [], [], 0
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        toml = Path(folder) / "base.toml"
        toml.write_text('api_url = "https://ejemplo.test"\ntoken = "vtl_ejemplo"\n'
                        'data_path = ":memory:"\n')
        with mock.patch.object(program.time, "time", lambda: clock["now"]), mock.patch.object(program, "Api"), \
                mock.patch.object(program, "network_password"):
            base = program.Base(str(toml))
            base.synced = case.get("synced", True)
            base.software = types.SimpleNamespace(
                request_update=updates.append, available=lambda: clock["available"],
                record=lambda kind, at, *_: restarts.append(at))
            for e in case["events"]:
                clock["now"] = e.get("at", 0.0)
                op, address, name = e["op"], e.get("address", ""), e.get("name", "")
                if op == "config":
                    base.apply(e["config"])
                elif op == "connect":
                    base.connected[address] = {"type": e["kind"], "address": address, "name": name}
                    base.names[address] = name
                elif op == "disconnect":
                    base.connected.pop(address, None)
                elif op == "heart":
                    for i in range(e.get("seconds", 1)):
                        clock["now"] = e["at"] + i
                        base.on_heart_data(address, bytes.fromhex(e["data"]))
                elif op == "tick":
                    if base.synced:
                        for key, monitor in base.monitors.items():
                            base.save(key, monitor.tick(e["at"]))
                elif op == "measure":
                    base.on_measurement(e["kind"], address, bytes.fromhex(e["data"]) if e.get("data") else None,
                                        bytes.fromhex(e["body"]) if e.get("body") else None, e.get("sending", False))
                elif op == "auto":
                    clock["available"] = e["available"]
                    base.auto_update(e["at"], e["hour"])
                elif op == "wanted":
                    asked += [base.wanted(address, name), base.searching()]
                wifi_requests += base.wifi_requested
                base.wifi_requested = False
            queue = [json.loads(body) for (body,) in base.store.db.execute("SELECT body FROM queue ORDER BY rowid")]
            base.store.db.close()
    return {"queue": queue, "updates": updates, "restarts": restarts, "asked": asked, "wifi": wifi_requests}


# --- Los casos -----------------------------------------------------------------------------

def random_bytes(low: int, high: int) -> bytes:
    # Muchos ceros y valores bajos: al azar puro casi nada sería una medición válida.
    pick = lambda: rng.choice([0, 0, rng.randrange(256), rng.randrange(256), rng.randrange(16), 0xF0, 0xFF, 0x07])
    return bytes(pick() for _ in range(rng.randint(low, high)))


def sfloat(mantissa: int, exponent: int) -> bytes:
    return ((mantissa & 0xFFF) | (exponent & 0xF) << 12).to_bytes(2, "little")


def plausible(kind: str) -> bytes:
    """Un paquete como los de un dispositivo de verdad."""
    date = bytes([0xEA, 0x07, 12, rng.randint(1, 28), rng.randint(0, 23), rng.randint(0, 59), 0])
    if kind == "blood_pressure":
        flags = rng.randrange(8)
        exponent = rng.choice([0, 0, -1])
        scale = (10 if exponent else 1) / (7.50062 if flags & 1 else 1)
        value = lambda low, high: sfloat(min(2045, int(rng.randint(low, high) * scale)), exponent)
        return bytes([flags]) + value(80, 200) + value(40, 130) + value(60, 150) + (date if flags & 2 else b"") \
            + (sfloat(rng.randint(30, 260), 0) if flags & 4 else b"")
    if kind == "oximeter":
        return bytes([rng.randrange(2)]) + sfloat(rng.randint(60, 1010), rng.choice([0, -1])) + sfloat(rng.randint(0, 260), 0)
    if kind == "scale":
        return bytes([rng.randrange(8)]) + rng.randrange(0x10000).to_bytes(2, "little")
    if kind == "glucose":
        flags = rng.randrange(8)
        return bytes([flags, 1, 0]) + date + (b"\x05\x00" if flags & 1 else b"") \
            + (sfloat(rng.randint(10, 700), rng.choice([-3, -4, -5])) + b"\x11" if flags & 2 else b"")
    flags = rng.randrange(8)
    degrees = rng.uniform(28, 47) * (1.8 if flags & 1 else 1) + (32 if flags & 1 else 0)
    exponent = rng.choice([-1, -2])
    return bytes([flags]) + round(degrees * 10 ** -exponent).to_bytes(3, "little") + bytes([exponent & 0xFF])


def body_composition() -> bytes:
    flags = rng.randrange(0x800)
    out = flags.to_bytes(2, "little") + rng.choice([rng.randint(0, 900), 0xFFFF]).to_bytes(2, "little")
    for bit, size in ((2, 7), (4, 1), (8, 2), (0x10, 2), (0x20, 2), (0x40, 2), (0x80, 2), (0x100, 2), (0x200, 2), (0x400, 2)):
        if flags & bit:
            out += bytes(rng.randrange(256) for _ in range(size))
    return out[:rng.choice([len(out)] * 4 + [rng.randint(0, len(out))])]


def config(**changes) -> dict:
    return {
        "thresholds": {"pulse": {"type": "both", "warning": {"min": 60, "max": 100}, "danger": {"min": 45, "max": 120}}},
        "measures": ["bloodPressure", "pulse", "spo2", "weight", "glucose", "temperature", "bodyFat", "muscleMass"],
        "options": {"historyMinutes": 15, "sustainedMinutes": 5, "alertPauseMinutes": 120},
        "peripherals": [{"type": "heart", "address": "AA:01", "name": "Banda"}],
        "command": None, "autoUpdate": False, "wifiRequest": None, "wifiCode": None,
    } | changes


START = 1_798_500_000.0


def surveillance_cases() -> list[dict]:
    """Los mismos ejemplos que la Raspberry y Android, de punta a punta."""
    data = json.loads((BASE_APP / "tests/data/vigilancia.json").read_text("utf-8"))
    s = data["settings"]
    level = lambda name: {"min": s[name][0], "max": s[name][1]}
    remote = config(thresholds={"pulse": {"warning": level("warning"), "danger": level("danger")}},
                    options={"historyMinutes": s["history_minutes"], "sustainedMinutes": s["sustained_minutes"]})
    cases = []
    for scenario in data["scenarios"]:
        at = 0
        events = [{"op": "config", "config": remote}, {"op": "connect", "kind": "heart", "address": "AA:01", "name": "Banda"}]
        for segment in scenario["segments"]:
            seconds = segment["minutes"] * 60
            if segment["bpm"] is None:
                events.append({"op": "tick", "at": at + seconds - 1})
            else:
                flags = 0x06 if segment.get("contact", True) else 0x04
                events.append({"op": "heart", "address": "AA:01", "at": at, "seconds": seconds,
                               "data": bytes([flags, segment["bpm"]]).hex()})
            at += seconds
        events.append({"op": "tick", "at": at})
        cases.append({"op": "base", "events": events, "expected": scenario["expected"]})
    return cases


def random_day() -> dict:
    """Unas horas cualquiera: dispositivos que van y vienen, pulsos que cambian y ajustes que llegan."""
    now = START + rng.randrange(3600)
    names = {"AA:01": ("heart", "Banda"), "AA:02": ("heart", "Pulsó Ñ"), "BB:01": ("blood_pressure", "Tensiómetro"),
             "BB:02": ("oximeter", "Oxi"), "BB:03": ("scale", "Báscula"), "BB:04": ("glucose", "Gluco"),
             "BB:05": ("thermometer", "Termo 😀")}
    events = [{"op": "connect", "kind": kind, "address": a, "name": n} for a, (kind, n) in names.items()]
    events.append({"op": "config", "at": now, "config": config()})
    recent: list[dict] = []
    for _ in range(rng.randint(40, 120)):
        action = rng.random()
        if action < 0.55:
            seconds = rng.choice([5, 25, 60, 120, 300, 900])
            bpm = rng.choice([40, 50, 58, 72, 72, 95, 99, 101, 110, 130])
            events.append({"op": "heart", "address": rng.choice(["AA:01", "AA:01", "AA:02"]), "at": now,
                           "seconds": seconds, "data": bytes([rng.choice([0, 6, 6, 4]), bpm]).hex()})
            now += seconds
        elif action < 0.85:
            address = rng.choice(["BB:01", "BB:02", "BB:02", "BB:03", "BB:04", "BB:05"])
            if recent and rng.random() < 0.3:
                event = dict(rng.choice(recent), at=now)
            else:
                kind = names[address][0]
                event = {"op": "measure", "kind": kind, "address": address, "at": now, "data": plausible(kind).hex(),
                         "sending": rng.random() < 0.6}
                if kind == "scale" and rng.random() < 0.6:
                    event["body"] = body_composition().hex()
                    if rng.random() < 0.3:
                        event["data"] = ""
                recent.append(event)
            events.append(event)
            now += rng.choice([1, 60, 200, 700])
        elif action < 0.93:
            limit = lambda low, high: rng.choice([None, rng.randint(low, high)])
            measures = [m for m in config()["measures"] if rng.random() < 0.85]
            events.append({"op": "config", "at": now, "config": config(
                measures=measures,
                thresholds={"pulse": {"warning": {"min": limit(45, 65), "max": limit(90, 110)},
                                      "danger": {"min": limit(30, 50), "max": limit(105, 135)}}},
                options={"historyMinutes": rng.choice([5, 15, 30, 60]), "sustainedMinutes": rng.choice([1, 3, 5, 10])},
                autoUpdate=rng.random() < 0.5,
                wifiRequest=rng.choice([None, None, "2026-12-29T10:00:00.000Z", "2026-12-29T11:00:00.000Z"]),
                command=rng.choice([None, None, {"kind": "update", "at": "2026-12-29T12:00:00.000Z"},
                                    {"kind": "restart", "at": "2026-12-29T13:00:00.000Z"}]))})
        else:
            events.append({"op": "auto", "available": rng.choice(["", "0.2.0", "0.3.0"]), "hour": rng.randrange(24), "at": now})
            now += rng.choice([30, 400])
        events.append({"op": "tick", "at": now})
    return {"op": "base", "events": events}


def matching_cases() -> list[dict]:
    peripherals = [{"address": "AA:01", "name": "Banda"}, {"address": None, "name": "omron"},
                   {"address": None, "name": "cc:03"}, {"address": "DD:04", "name": "BÁSCULA Ñ"}]
    seen = [("AA:01", "Otra"), ("AA:09", "banda"), ("AA:09", "Banda 2"), ("BB:02", "OMRON M4"), ("CC:03", "x"),
            ("CC:04", "x"), ("DD:05", "Báscula ñ"), ("", "")]
    events = [{"op": "config", "config": config(peripherals=peripherals)}]
    for address, name in seen:
        events += [{"op": "wanted", "address": address, "name": name},
                   {"op": "connect", "kind": "heart", "address": address, "name": name}]
    events.append({"op": "wanted", "address": "AA:01", "name": "Banda"})
    events += [{"op": "disconnect", "address": a} for a, _ in seen]
    events.append({"op": "wanted", "address": "AA:01", "name": "Banda"})
    return [{"op": "base", "events": events}, {"op": "base", "events": [{"op": "wanted", "address": "A", "name": "B"}]}]


def page_cases() -> list[dict]:
    from urllib.parse import quote_plus, urlencode
    networks = [[], ["Casa"], ["Casa de l'àvia", 'Mala "><script>alert(1)</script>', "A&B=C 100%", "Ñandú 😀"]]
    accepts = ["", "es-ES,es;q=0.9", "en-US,en;q=0.8, es;q=0.5", "ca", "fr"]
    # Cómo estaba la base: con enlace o sin él, con wifi o sin ella, y lo que falló la última vez.
    states = [{"linked": linked, "current": current, "notice": notice, "linking": linking, "code": code}
              for linked in (True, False) for current in ("", "Casa de l'àvia <b>")
              for notice, linking, code in (("", False, ""), ("failed", False, ""), ("failed", True, "K7MQ-3XPD"),
                                            ("bad_code", True, ""), ("no_api", True, 'a"<b>'))]
    paths = ("/", "/menu", "/menu?lang=ca", "/wifi", "/wifi?lang=es", "/enlazar", "/enlazar?lang=es", "/?lang=ca",
             "/?lang=xx", "/generate_204", "/wifi?a=1&lang=es&lang=ca")
    wifis = ({"ssid": "Casa", "password": "a b+c%&=ñ"}, {"ssid": "__other__", "other": " Otra ñ ", "password": ""},
             {"other": "Sin lista", "password": "12345678"}, {"ssid": "__other__", "other": "  "}, {"ssid": ""})
    codes = ("K7MQ-3XPD", " k7mq3xpd ", "K7MQ", "", "K7MQ-3XPD-otra-cosa", "ñ7MQ-3XPD", '"><script>')
    cases = []
    for nets in networks:
        for state in states:
            for accept in accepts:
                cases += [{"method": "GET", "path": path, "body": "", "accept": accept, "networks": nets} | state for path in paths]
            for lang in ("es", "ca", ""):
                forms = [("/conectar", form) for form in wifis] + [("/salir", {})]
                forms += [("/enlazar", form | {"code": code}) for form in ({}, *wifis) for code in codes]
                cases += [{"method": "POST", "path": path, "body": urlencode(form | {"lang": lang}, quote_via=quote_plus),
                           "accept": "es", "networks": nets} | state for path, form in forms]
    return [{"op": "page"} | case for case in cases]


def all_cases() -> list[dict]:
    cases = [{"op": "heart", "data": random_bytes(0, 6).hex()} for _ in range(2000)]
    for kind in KINDS:
        cases += [{"op": "parse", "kind": kind, "data": random_bytes(0, 20).hex()} for _ in range(2000)]
        cases += [{"op": "parse", "kind": kind, "data": plausible(kind).hex()} for _ in range(3000)]
    # Todos los pesos posibles: el redondeo a un decimal es donde más fácil es equivocarse.
    cases += [{"op": "parse", "kind": "scale", "data": bytes([flag, raw & 255, raw >> 8]).hex()}
              for flag in (0, 1) for raw in range(0, 0x10000, 7)]
    cases += [{"op": "body", "data": body_composition().hex()} for _ in range(6000)]
    cases += [{"op": "text", "text": t, "at": START + 0.25} for t in ("", "vtl_ejemplo", "a" * 55, "b" * 56, "ñ" * 64, "c" * 200)]
    cases += surveillance_cases() + matching_cases() + page_cases()
    cases += [random_day() for _ in range(150)]
    # Sin saber la hora no se guarda nada.
    cases.append(random_day() | {"synced": False})
    return cases


def seconds_only(result: dict) -> dict:
    """Las fechas, sin decimales: Python no los pone si son cero."""
    trim = lambda text: text.split(".")[0].rstrip("Z") if isinstance(text, str) else text
    if "queue" in result:
        result["queue"] = [{k: v for k, v in item.items() if k != "clientId"} | {"createdAt": trim(item["createdAt"])}
                           for item in result["queue"]]
        # Dos dispositivos que cierran el mismo minuto: da igual cuál va antes.
        result["queue"].sort(key=lambda item: (item["createdAt"], item["address"]))
        result["updates"] = [trim(u) for u in result["updates"]]
        result["restarts"] = [trim(u) for u in result["restarts"]]
    if "iso" in result:
        result["iso"] = trim(result["iso"])
    return result


def show_difference(expected: dict, got: dict) -> None:
    for key in sorted(expected.keys() | got.keys()):
        a, b = expected.get(key), got.get(key)
        if a == b:
            continue
        if key == "queue":
            at = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
            print(f"  cola: {len(a)} y {len(b)} mediciones; distinta la {at}")
            a, b = a[at:at + 1], b[at:at + 1]
        print(f"  {key}\n    Raspberry: {str(a)[:500]}\n    ESP32:     {str(b)[:500]}")


def main() -> None:
    cases = all_cases()
    # A la vez: lo de la Raspberry, repartido, y lo de la placa.
    with ProcessPoolExecutor(max_workers=max(1, min(6, (os.cpu_count() or 2) - 2))) as pool:
        expected_results = pool.map(python_result, cases, chunksize=50)
        results = run_cpp(cases)
        expected_results = list(expected_results)
    if len(results) != len(cases):
        sys.exit(f"Faltan resultados: {len(results)} de {len(cases)}")
    different, counts, queued, valid = 0, {}, 0, 0
    for case, got, expected in zip(cases, results, expected_results):
        counts[case["op"]] = counts.get(case["op"], 0) + 1
        expected, got = seconds_only(expected), seconds_only(got)
        queued += len(expected.get("queue", []))
        valid += bool(expected.get("result"))
        if "expected" in case:
            simple = [{"minute": round((program_time(i["createdAt"])) / 60), "pulse": i["pulse"], "alert": i["alert"]}
                      for i in got["queue"]]
            if simple != case["expected"]:
                different += 1
                print("VIGILANCIA:", case["expected"], simple)
        if got != expected:
            different += 1
            if different <= 5:
                print("DISTINTO:", json.dumps(case, ensure_ascii=False)[:300])
                show_difference(expected, got)
    print(", ".join(f"{op}: {n}" for op, n in counts.items()))
    print(f"{valid} paquetes válidos y {queued} mediciones en cola comparados")
    if different:
        sys.exit(f"{different} casos distintos de {len(cases)}")
    print(f"Los {len(cases)} casos dan lo mismo que en la Raspberry")


def program_time(text: str) -> float:
    from datetime import datetime, timezone
    return datetime.fromisoformat(text).replace(tzinfo=timezone.utc).timestamp()


if __name__ == "__main__":
    main()
