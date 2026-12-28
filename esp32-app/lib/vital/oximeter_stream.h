// Qué guardar de un pulsioxímetro que se deja puesto. Igual que base-app/vitalai_base/stream.py.
#pragma once
#include <optional>

namespace vital {

class Stream {
 public:
  /** Si se guarda esta lectura. `sending`: se cortó cuando aún enviaba. */
  bool keep(double now, bool sending, std::optional<int> spo2, double everySeconds) {
    const bool worn = sending && seen_ && now - *seen_ <= GAP_SECONDS;
    seen_ = sending ? std::optional(now) : std::nullopt;
    const bool dropped = spo2 && spo2_ && *spo2 <= *spo2_ - DROP;
    if (worn && !dropped && now - savedAt_ < everySeconds) return false;
    savedAt_ = now;
    spo2_ = spo2;
    return true;
  }

 private:
  /** Si vuelve antes de esto, es que sigue puesto. */
  static constexpr double GAP_SECONDS = 5 * 60;
  /** Bajada del oxígeno, en puntos, que se guarda sin esperar. */
  static constexpr int DROP = 3;

  std::optional<double> seen_;
  double savedAt_ = 0;
  std::optional<int> spo2_;
};

}  // namespace vital
