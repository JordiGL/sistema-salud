// Qué enviar de lo que lee la banda. Igual que base-app/vitalai_base/monitor.py (y Monitor.kt):
// los tres se prueban con base-app/tests/data/vigilancia.json. Sin Bluetooth, red ni reloj propio.
#pragma once
#include <cstdint>
#include <optional>
#include <vector>

#include "heart_rate.h"

namespace vital {

struct Limits {
  std::optional<double> low, high;
  bool outside(double value) const { return (low && value < *low) || (high && value > *high); }
};

struct Settings {
  int historyMinutes = 15;
  int sustainedMinutes = 5;
  /** Límites del pulso. Sin límites no avisa. */
  Limits warning, danger;
};

struct Measurement {
  double at;
  int pulse;
  /** El pulso lleva fuera de rango el tiempo elegido. */
  bool alert;
};

class Monitor {
 public:
  explicit Monitor(const Settings& settings = {}) : settings(settings) {}

  Settings settings;

  std::vector<Measurement> add(const Reading& reading, double now);
  /** Cierra los minutos que hayan pasado (también si no llega ninguna lectura). */
  std::vector<Measurement> tick(double now);

 private:
  void reset();
  void close(int64_t minute, std::vector<Measurement>& sent);

  std::optional<int64_t> minute_;
  std::vector<double> samples_;
  std::vector<double> period_;  // medianas desde la última del historial
  std::optional<int64_t> periodStart_;
  std::vector<double> out_;  // medianas seguidas fuera de rango
  std::vector<double> outDanger_;
  bool sustained_ = false;
  std::optional<int64_t> lastGood_;
};

}  // namespace vital
