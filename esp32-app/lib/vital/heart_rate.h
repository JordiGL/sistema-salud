// Lectura de Heart Rate Measurement (0x2A37). Igual que base-app/vitalai_base/heart_rate.py.
#pragma once
#include <cstddef>
#include <cstdint>
#include <optional>

namespace vital {

struct Reading {
  int bpm;
  /** false: no toca la piel. Vacío: el dispositivo no informa del contacto. */
  std::optional<bool> contact;
};

inline std::optional<Reading> parseHeartRate(const uint8_t* data, size_t size) {
  if (size < 2) return std::nullopt;
  const uint8_t flags = data[0];
  const bool wide = flags & 0x01;
  if (wide && size < 3) return std::nullopt;
  Reading reading{wide ? data[1] | data[2] << 8 : data[1], std::nullopt};
  if (flags & 0x04) reading.contact = (flags & 0x02) != 0;
  return reading;
}

inline bool isUsable(const Reading& r) { return r.contact != false && r.bpm > 0 && r.bpm <= 250; }

}  // namespace vital
