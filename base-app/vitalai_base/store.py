"""Lo que la base guarda en la tarjeta: la cola de envío y la última configuración."""

import json
import sqlite3
import uuid
from datetime import datetime, timezone


def iso(timestamp: float) -> str:
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat().replace("+00:00", "Z")


class Store:
    def __init__(self, path: str):
        self.db = sqlite3.connect(path)
        self.db.execute("CREATE TABLE IF NOT EXISTS queue (id TEXT PRIMARY KEY, body TEXT NOT NULL)")
        self.db.execute("CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY, body TEXT NOT NULL)")
        self.db.execute("CREATE TABLE IF NOT EXISTS received (key TEXT PRIMARY KEY, at REAL NOT NULL)")
        self.db.commit()

    def add(self, at: float, pulse: int, alert: bool, source_name: str, address: str = "") -> None:
        """Una lectura de la banda, que solo avisa con `alert`."""
        self._queue(at, {"pulse": pulse, "continuous": True, "alert": alert}, source_name, address)

    def add_measurement(self, at: float, values: dict, source_name: str, address: str) -> None:
        """Una medición suelta (tensión, oxígeno o peso): avisa como una hecha a mano."""
        self._queue(at, values, source_name, address)

    def _queue(self, at: float, values: dict, source_name: str, address: str) -> None:
        client_id = str(uuid.uuid4())
        body = {"clientId": client_id, "createdAt": iso(at), "sourceName": source_name[:60], **values}
        if address:
            body["address"] = address[:64]
        with self.db:
            self.db.execute("INSERT INTO queue VALUES (?, ?)", (client_id, json.dumps(body)))

    def is_repeated(self, key: str, at: float, seconds: float) -> bool:
        """Si `key` ya se recibió hace menos de `seconds`; si no, queda apuntada."""
        row = self.db.execute("SELECT at FROM received WHERE key = ?", (key,)).fetchone()
        if row and at - row[0] < seconds:
            return True
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO received VALUES (?, ?)", (key, at))
        return False

    def pending(self, limit: int = 100) -> list[dict]:
        rows = self.db.execute("SELECT body FROM queue ORDER BY rowid LIMIT ?", (limit,))
        return [json.loads(body) for (body,) in rows]

    def remove(self, client_ids: list[str]) -> None:
        with self.db:
            self.db.executemany("DELETE FROM queue WHERE id = ?", [(i,) for i in client_ids])

    def save_config(self, config: dict) -> None:
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO config VALUES (1, ?)", (json.dumps(config),))

    def load_config(self) -> dict | None:
        row = self.db.execute("SELECT body FROM config WHERE id = 1").fetchone()
        return json.loads(row[0]) if row else None
