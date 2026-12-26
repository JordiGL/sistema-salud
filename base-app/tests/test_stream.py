import unittest

from vitalai_base.stream import Stream

EVERY = 15 * 60


class StreamTest(unittest.TestCase):
    def saved(self, readings):
        """Los segundos en que se guarda. Cada lectura: (segundo, oxígeno, sigue enviando)."""
        stream = Stream()
        return [at for at, spo2, sending in readings if stream.keep(at, sending, spo2, EVERY)]

    def test_left_on_it_saves_one_every_history_period(self):
        self.assertEqual(self.saved((at, 97, True) for at in range(0, 3601, 90)), [0, 900, 1800, 2700, 3600])

    def test_a_drop_is_saved_at_once_and_only_once(self):
        self.assertEqual(self.saved([(0, 97, True), (90, 95, True), (180, 94, True), (270, 93, True), (360, 94, True)]),
                         [0, 180])

    def test_separate_measurements_are_all_saved(self):
        # Se quita el dedo antes de cortar, o se vuelve a poner pasado un rato.
        self.assertEqual(self.saved([(0, 97, False), (120, 97, False), (240, 97, True), (700, 97, True)]),
                         [0, 120, 240, 700])


if __name__ == "__main__":
    unittest.main()
