import unittest

from vitalai_base.health import (kind_of, parse_blood_pressure, parse_body_composition, parse_glucose, parse_oximeter,
                                 parse_temperature, parse_weight, sfloat, float32, has_timestamp,
                                 GLUCOSE, THERMOMETER, KINDS)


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

    def test_body_composition(self):
        packet = bytes([0x28, 0x05]) + (215).to_bytes(2, "little") + (7000).to_bytes(2, "little") \
            + (8000).to_bytes(2, "little") + (10000).to_bytes(2, "little") + (14000).to_bytes(2, "little")
        self.assertEqual(parse_body_composition(packet), {
            "values": {"bodyFat": 21.5, "muscleMass": 40.0, "bodyWater": 50.0, "basalMetabolism": 1673},
            "weight": 70.0,
        })
        # Cada báscula da lo que da: solo la grasa.
        self.assertEqual(parse_body_composition(bytes([0x00, 0x00, 0xC8, 0x00])), {"values": {"bodyFat": 20.0}})
        # La medición fallida no da nada.
        self.assertIsNone(parse_body_composition(bytes([0x00, 0x00, 0xFF, 0xFF])))

    def test_weight(self):
        self.assertEqual(parse_weight(bytes([0x00, 0xF4, 0x36])), {"weight": 70.3})
        self.assertEqual(parse_weight(bytes([0x01, 0x30, 0x3C])), {"weight": 69.9})
        self.assertIsNone(parse_weight(bytes([0x00, 0xFF, 0xFF])))

    def test_glucose_in_kg_per_litre_and_mol_per_litre(self):
        base = bytes([0xEA, 0x07, 12, 15, 9, 30, 0])
        # 0,001 kg/L = 100 mg/dL (SFLOAT: mantisa 100, exponente -5)
        kg = bytes([0x02, 1, 0]) + base + bytes([100, 0xB0, 0x11])
        self.assertEqual(parse_glucose(kg), {"values": {"glucose": 100}})
        # 0,0055 mol/L = 5,5 mmol/L = 99 mg/dL (mantisa 55, exponente -4)
        mol = bytes([0x06, 1, 0]) + base + bytes([55, 0xC0, 0x11])
        self.assertEqual(parse_glucose(mol), {"values": {"glucose": 99}})

    def test_glucose_without_concentration_or_out_of_range(self):
        base = bytes([0xEA, 0x07, 12, 15, 9, 30, 0])
        self.assertIsNone(parse_glucose(bytes([0x00, 1, 0]) + base))
        self.assertIsNone(parse_glucose(bytes([0x02, 1, 0]) + base + bytes([1, 0xB0, 0x11])))

    def test_temperature_in_celsius_and_fahrenheit(self):
        # 36,6 = 366 × 10⁻¹
        self.assertEqual(float32(bytes([110, 1, 0, 0xFF])), 36.6)
        self.assertEqual(parse_temperature(bytes([0x00, 110, 1, 0, 0xFF])), {"values": {"temperature": 36.6}})
        # 98,6 °F = 37 °C
        self.assertEqual(parse_temperature(bytes([0x01, 0xDA, 0x03, 0, 0xFF])), {"values": {"temperature": 37.0}})
        self.assertIsNone(parse_temperature(bytes([0x00, 0xFF, 0xFF, 0x7F, 0x00])))
        self.assertIsNone(parse_temperature(bytes([0x00, 0x64, 0, 0, 0x00])))  # 100 °C

    def test_only_the_glucose_always_has_a_date(self):
        self.assertTrue(has_timestamp(GLUCOSE, bytes([0x00])))
        self.assertFalse(has_timestamp(THERMOMETER, bytes([0x00])))
        self.assertTrue(has_timestamp(THERMOMETER, bytes([0x02])))

    def test_the_type_comes_from_the_advertised_service(self):
        for kind, definition in KINDS.items():
            self.assertEqual(kind_of([definition.service]), kind)
        self.assertIsNone(kind_of(["0000180f-0000-1000-8000-00805f9b34fb"]))


if __name__ == "__main__":
    unittest.main()
