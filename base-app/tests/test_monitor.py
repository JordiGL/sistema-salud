import json
import unittest
from pathlib import Path

from vitalai_base.heart_rate import Reading, parse
from vitalai_base.monitor import Monitor, Settings

DATA = json.loads((Path(__file__).parent / "data" / "vigilancia.json").read_text("utf-8"))


def run(scenario):
    raw = DATA["settings"]
    monitor = Monitor(Settings(raw["history_minutes"], raw["sustained_minutes"],
                               tuple(raw["warning"]), tuple(raw["danger"])))
    sent, second = [], 0
    for segment in scenario["segments"]:
        for _ in range(segment["minutes"] * 60):
            if segment["bpm"] is None:
                sent += monitor.tick(second)
            else:
                sent += monitor.add(Reading(segment["bpm"], segment.get("contact", True)), second)
            second += 1
    sent += monitor.tick(second)
    return [{"minute": int(m.at // 60), "pulse": m.pulse, "alert": m.alert} for m in sent]


class MonitorTest(unittest.TestCase):
    def test_scenarios(self):
        for scenario in DATA["scenarios"]:
            with self.subTest(scenario["name"]):
                self.assertEqual(run(scenario), scenario["expected"])


class ParseTest(unittest.TestCase):
    """Los mismos casos que heart-rate.test.ts de la web."""

    def test_formats(self):
        self.assertEqual(parse(bytes([0x00, 72])), Reading(72, None))
        self.assertEqual(parse(bytes([0x06, 80])), Reading(80, True))
        self.assertEqual(parse(bytes([0x04, 80])), Reading(80, False))
        self.assertEqual(parse(bytes([0x01, 0x2C, 0x01])), Reading(300, None))
        self.assertIsNone(parse(bytes([0x00])))
        self.assertIsNone(parse(bytes([0x01, 0x2C])))


if __name__ == "__main__":
    unittest.main()
