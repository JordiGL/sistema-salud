"""Las tres llamadas que puede hacer una base."""

import logging

import httpx

from .store import Store

log = logging.getLogger("vitalai")


class Api:
    def __init__(self, url: str, token: str, transport: httpx.AsyncBaseTransport | None = None):
        self.client = httpx.AsyncClient(base_url=url, timeout=20, transport=transport,
                                        headers={"Authorization": f"Bearer {token}"})
        #: Veces seguidas que no ha aceptado el token.
        self.rejections = 0

    async def _request(self, method: str, path: str, **kwargs) -> httpx.Response | None:
        """None si no hay conexión o la API no lo acepta: se reintenta más tarde."""
        try:
            response = await self.client.request(method, path, **kwargs)
        except httpx.HTTPError as error:
            log.warning("Sin conexión con la API: %s", type(error).__name__)
            return None
        if response.status_code == 401:
            self.rejections += 1
            log.error("La API no acepta el token: ¿se ha revocado la base?")
            return None
        self.rejections = 0
        if response.status_code >= 300:
            log.warning("La API ha respondido %s a %s", response.status_code, path)
            return None
        return response

    async def config(self) -> dict | None:
        response = await self._request("GET", "/devices/config")
        return response.json() if response else None

    async def heartbeat(self, body: dict) -> dict | None:
        """La respuesta trae la configuración (una API antigua no responde nada)."""
        response = await self._request("POST", "/devices/heartbeat", json=body)
        return response.json() if response and response.content else None

    async def flush(self, store: Store) -> None:
        """Vacía la cola por lotes. Lo aceptado y lo rechazado sale de ella."""
        while batch := store.pending():
            response = await self._request("POST", "/devices/metrics", json={"measurements": batch})
            if not response:
                return
            result = response.json()
            for rejected in result["rejected"]:
                log.warning("Medición descartada: %s", rejected["reason"])
            done = result["accepted"] + [r["clientId"] for r in result["rejected"] if r["clientId"]]
            if not done:
                return
            store.remove(done)
