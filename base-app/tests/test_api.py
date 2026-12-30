import json
import tempfile
import unittest
from pathlib import Path

try:
    import httpx
except ImportError:  # sin las dependencias solo se prueba la lógica
    httpx = None


@unittest.skipIf(httpx is None, "hace falta httpx (requirements.txt)")
class FlushTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from vitalai_base.store import Store

        folder = tempfile.TemporaryDirectory()
        self.store = Store(str(Path(folder.name) / "cola.db"))
        self.addCleanup(folder.cleanup)
        self.addCleanup(self.store.db.close)
        for pulse in (70, 400):
            self.store.add(1_800_000_000, pulse, False, "H6M 123")

    def api(self, handler):
        from vitalai_base.api import Api

        api = Api("https://api.test", "vtl_x", httpx.MockTransport(handler))
        self.addAsyncCleanup(api.client.aclose)
        return api

    async def test_accepted_and_rejected_leave_the_queue(self):
        def handler(request):
            self.assertEqual(request.headers["Authorization"], "Bearer vtl_x")
            good, bad = json.loads(request.content)["measurements"]
            self.assertEqual(good["createdAt"], "2027-01-15T08:00:00Z")
            return httpx.Response(200, json={
                "accepted": [good["clientId"]],
                "rejected": [{"clientId": bad["clientId"], "reason": "INVALID: pulse"}]})

        await self.api(handler).flush(self.store)
        self.assertEqual(self.store.pending(), [])

    async def test_failures_keep_the_queue(self):
        def offline(request):
            raise httpx.ConnectError("sin red")

        for handler in (offline, lambda r: httpx.Response(500), lambda r: httpx.Response(401)):
            await self.api(handler).flush(self.store)
            self.assertEqual(len(self.store.pending()), 2)

    async def test_it_counts_the_rejections_in_a_row(self):
        answers = [401, 401, 500, 401]
        api = self.api(lambda r: httpx.Response(answers.pop(0)))
        counted = []
        for _ in range(4):
            await api.config()
            counted.append(api.rejections)
        self.assertEqual(counted, [1, 2, 0, 1])


if __name__ == "__main__":
    unittest.main()
