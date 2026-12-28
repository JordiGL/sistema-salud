#include "monitor.h"

#include <algorithm>
#include <cmath>

namespace vital {
namespace {

/** Lecturas válidas que hacen falta para dar por bueno un minuto. */
constexpr size_t MIN_SAMPLES = 20;
/** Sin contacto más de estos minutos: no la lleva puesta. */
constexpr int OFF_MINUTES = 5;

double median(std::vector<double> values) {
  std::sort(values.begin(), values.end());
  const size_t half = values.size() / 2;
  return values.size() % 2 ? values[half] : (values[half - 1] + values[half]) / 2;
}

/** Como `round` de Python: el ,5 va al par. */
int rounded(double value) { return static_cast<int>(std::nearbyint(value)); }

}  // namespace

void Monitor::reset() {
  period_.clear();
  periodStart_.reset();
  out_.clear();
  outDanger_.clear();
  sustained_ = false;
  lastGood_.reset();
}

std::vector<Measurement> Monitor::add(const Reading& reading, double now) {
  auto sent = tick(now);
  if (isUsable(reading)) samples_.push_back(reading.bpm);
  return sent;
}

std::vector<Measurement> Monitor::tick(double now) {
  const auto minute = static_cast<int64_t>(std::floor(now / 60));
  std::vector<Measurement> sent;
  if (!minute_) minute_ = minute;
  while (*minute_ < minute) {
    close(*minute_, sent);
    ++*minute_;
  }
  return sent;
}

void Monitor::close(int64_t minute, std::vector<Measurement>& sent) {
  std::vector<double> samples;
  samples.swap(samples_);
  if (samples.size() < MIN_SAMPLES) {
    // Un hueco corta la racha fuera de rango.
    out_.clear();
    outDanger_.clear();
    sustained_ = false;
    if (lastGood_ && minute - *lastGood_ > OFF_MINUTES) reset();
    return;
  }

  const double value = median(std::move(samples));
  const double end = (minute + 1) * 60.0;
  lastGood_ = minute;
  if (!periodStart_) periodStart_ = minute;
  period_.push_back(value);

  const bool danger = settings.danger.outside(value);
  const bool out = danger || settings.warning.outside(value);
  if (out) out_.push_back(value); else out_.clear();
  if (danger) outDanger_.push_back(value); else outDanger_.clear();
  if (!out) sustained_ = false;

  const size_t needed = settings.sustainedMinutes;
  // Al momento: al cumplir el tiempo fuera de rango, y otra vez si pasa a peligro.
  const bool crossed = out_.size() == needed || outDanger_.size() == needed;
  if (crossed) {
    sustained_ = true;
    const auto& recent = outDanger_.size() == needed ? outDanger_ : out_;
    sent.push_back({end, rounded(median({recent.end() - needed, recent.end()})), true});
  }

  if (minute - *periodStart_ + 1 >= settings.historyMinutes) {
    // La del historial también lleva `alert` mientras siga fuera: la API decide la pausa.
    if (!crossed) sent.push_back({end, rounded(median(period_)), sustained_});
    period_.clear();
    periodStart_.reset();
  }
}

}  // namespace vital
