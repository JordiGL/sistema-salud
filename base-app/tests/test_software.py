import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from vitalai_base.software import Software


class SoftwareTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.software = Software(folder.name)

    def with_version(self, version: str):
        return mock.patch("subprocess.run", return_value=mock.Mock(stdout=f"{version}\n"))

    def test_the_version_is_the_last_change_of_the_base_folder(self):
        with self.with_version("3f2a1c0") as run:
            self.assertEqual(self.software.version(), "3f2a1c0")
            self.software.version()
        self.assertEqual(run.call_count, 1)  # una vez: cambia al actualizar, y entonces se reinicia
        self.assertIn("--", run.call_args.args[0])

    def test_without_git_there_is_no_version(self):
        with mock.patch("subprocess.run", side_effect=FileNotFoundError):
            self.assertIsNone(self.software.version())

    def test_a_newer_version_is_only_reported_when_it_differs(self):
        (self.folder / "disponible").write_text("9b7e4d2\n")
        with self.with_version("3f2a1c0"):
            self.assertEqual(self.software.available(), "9b7e4d2")
        (self.folder / "disponible").write_text("3f2a1c0\n")
        self.assertIsNone(self.software.available())

    def test_an_older_version_than_the_one_it_carries_is_not_a_new_one(self):
        # Se apuntó cuando llevaba otra y luego se actualizó a mano: la «disponible» ya está incluida.
        (self.folder / "disponible").write_text("6d3afe7\n")

        def git(command, **kwargs):
            if "merge-base" in command:
                return mock.Mock(returncode=0)
            return mock.Mock(stdout="f27cc92\n")

        with mock.patch("subprocess.run", side_effect=git):
            self.assertIsNone(self.software.available())

        def newer(command, **kwargs):
            return mock.Mock(returncode=1) if "merge-base" in command else mock.Mock(stdout="f27cc92\n")

        with mock.patch("subprocess.run", side_effect=newer):
            self.assertEqual(self.software.available(), "6d3afe7")

    def test_the_status_leaves_out_what_is_unknown(self):
        with mock.patch("subprocess.run", side_effect=FileNotFoundError):
            self.assertEqual(self.software.status(), {})
            self.assertEqual(Software(self.folder, network_password="abcdefghjkmn").status(), {"networkPassword": "abcdefghjkmn"})

    def test_the_result_of_the_last_order(self):
        self.assertIsNone(self.software.last())
        order = {"kind": "update", "at": "2026-12-22T10:00:00.000Z", "ok": False, "version": "abc", "message": "Sin red", "extra": 1}
        (self.folder / "orden.json").write_text(json.dumps(order))
        last = self.software.last()
        self.assertEqual(last, {key: order[key] for key in ("kind", "at", "ok", "version", "message")})
        (self.folder / "orden.json").write_text('{"kind": "apagar", "at": "x", "ok": true}')
        self.assertIsNone(self.software.last())
        (self.folder / "orden.json").write_text("no es json")
        self.assertIsNone(self.software.last())

    def test_asking_for_an_update_leaves_the_date_of_the_order(self):
        self.software.request_update("2026-12-22T10:00:00.000Z")
        self.assertEqual((self.folder / "actualizar").read_text().strip(), "2026-12-22T10:00:00.000Z")
        self.assertEqual([p.name for p in self.folder.iterdir()], ["actualizar"])  # sin restos

    def test_a_restart_is_recorded_as_done(self):
        with self.with_version("abc"):
            self.software.record("restart", "2026-12-22T10:00:00.000Z")
        self.assertEqual(self.software.last(), {"kind": "restart", "at": "2026-12-22T10:00:00.000Z", "ok": True, "version": "abc"})


if __name__ == "__main__":
    unittest.main()
