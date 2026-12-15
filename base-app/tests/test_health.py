import unittest

from vitalai_base.health import (kind_of, parse_blood_pressure, parse_oximeter, parse_weight,
                                 sfloat, KINDS)


class HealthFormatsTest(unittest.TestCase):
    def test_sfloat(self):
        self.assertEqual(sfloat(bytes([120, 0])), 120)
        self.assertEqual(sfloat(bytes([0xB0, 0xF4])), 120.0)  # 1200 × 10⁻¹
        self.assertIsNone(sfloat(bytes([0xFF, 0x07])))

    def test_blood_pressure_with_date_and_pulse(self):
        data = bytes([0x06, 118, 0, 76, 0, 90, 0, 0xEA, 0x07, 12, 15, 9, 30, 0, 64, 0])
        self.assertEqual(parse_blood_pressure(data), {"bloodPressure": "118/76", "pulse": 64})

    def test_blood_pressure_in_kpa(self):
        # 16,0 / 10,7 kPa
        data = bytes([0x01, 160, 0xF0, 107, 0xF0, 120, 0xF0])
        self.assertEqual(parse_blood_pressure(data), {"bloodPressure": "120/80"})

    def test_oximeter(self):
        self.assertEqual(parse_oximeter(bytes([0x00, 97, 0, 71, 0])), {"spo2": 97, "pulse": 71})
        self.assertIsNone(parse_oximeter(bytes([0x00, 0xFF, 0x07, 71, 0])))

    def test_weight(self):
        self.assertEqual(parse_weight(bytes([0x00, 0xF4, 0x36])), {"weight": 70.3})
        self.assertEqual(parse_weight(bytes([0x01, 0x30, 0x3C])), {"weight": 69.9})
        self.assertIsNone(parse_weight(bytes([0x00, 0xFF, 0xFF])))

    def test_the_type_comes_from_the_advertised_service(self):
        for kind, definition in KINDS.items():
            self.assertEqual(kind_of([definition.service]), kind)
        self.assertIsNone(kind_of(["0000180f-0000-1000-8000-00805f9b34fb"]))


if __name__ == "__main__":
    unittest.main()
