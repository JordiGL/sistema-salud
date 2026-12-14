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
        self.db.commit()

    def add(self, at: float, pulse: int, alert: bool, source_name: str) -> None:
        client_id = str(uuid.uuid4())
        body = {"clientId": client_id, "createdAt": iso(at), "pulse": pulse,
                "sourceName": source_name[:60], "continuous": True, "alert": alert}
        with self.db:
            self.db.execute("INSERT INTO queue VALUES (?, ?)", (client_id, json.dumps(body)))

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
