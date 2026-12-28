#include "health.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>

namespace vital {
namespace {

constexpr double POUND = 0.45359237;

int le16(const uint8_t* d) { return d[0] | d[1] << 8; }

/** Como `round(x)` de Python: el ,5 va al par. */
int whole(double value) { return static_cast<int>(std::nearbyint(value)); }

/** Como `round(x, 1)` de Python. */
double tenth(double value) {
  char text[32];
  snprintf(text, sizeof text, "%.1f", value);
  return strtod(text, nullptr);
}

void setPulse(Values& values, std::optional<double> value) {
  if (value && *value > 0 && *value <= 250) values.pulse = whole(*value);
}

/** Blood Pressure Measurement (0x2A35): sistólica, diastólica, media y, quizá, pulso. */
std::optional<Values> bloodPressure(const Bytes& d) {
  if (d.size() < 7) return std::nullopt;
  auto systolic = sfloat(&d[1]), diastolic = sfloat(&d[3]);
  if (!systolic || !diastolic) return std::nullopt;
  if (d[0] & 0x01) {  // en kPa
    *systolic *= 7.50062;
    *diastolic *= 7.50062;
  }
  if (!(*diastolic > 0 && *diastolic <= *systolic && *systolic < 400)) return std::nullopt;
  Values values;
  values.bloodPressure = std::to_string(whole(*systolic)) + "/" + std::to_string(whole(*diastolic));
  const size_t at = 7 + (d[0] & 0x02 ? 7 : 0);  // tras la fecha, si la lleva
  if (d[0] & 0x04 && d.size() >= at + 2) setPulse(values, sfloat(&d[at]));
  return values;
}

/** PLX (0x2A5E y 0x2A5F): oxígeno y pulso. */
std::optional<Values> oximeter(const Bytes& d) {
  if (d.size() < 5) return std::nullopt;
  const auto spo2 = sfloat(&d[1]);
  if (!spo2 || *spo2 <= 0 || *spo2 > 100) return std::nullopt;
  Values values;
  values.spo2 = whole(*spo2);
  setPulse(values, sfloat(&d[3]));
  return values;
}

/** Weight Measurement (0x2A9D). 0xFFFF: la pesada ha fallado. */
std::optional<Values> weight(const Bytes& d) {
  if (d.size() < 3) return std::nullopt;
  const int raw = le16(&d[1]);
  if (raw == 0 || raw == 0xFFFF) return std::nullopt;
  // Libras de 0,01 en 0,01, o kilos de 0,005 en 0,005.
  const double kilos = d[0] & 0x01 ? raw * 0.01 * POUND : raw * 0.005;
  if (kilos > 500) return std::nullopt;
  Values values;
  values.weight = tenth(kilos);
  return values;
}

/** Glucose Measurement (0x2A18), en mg/dL. */
std::optional<Values> glucose(const Bytes& d) {
  if (d.size() < 10) return std::nullopt;
  const size_t at = 10 + (d[0] & 0x01 ? 2 : 0);  // tras la fecha y, si lo lleva, el desfase
  if (!(d[0] & 0x02) || d.size() < at + 3) return std::nullopt;  // sin concentración
  const auto concentration = sfloat(&d[at]);
  if (!concentration) return std::nullopt;
  // kg/L (×100 000) o mol/L (×18 016, a mg/dL).
  const double mgDl = *concentration * (d[0] & 0x04 ? 18016 : 100000);
  if (!(mgDl >= 10 && mgDl <= 1000)) return std::nullopt;
  Values values;
  values.extra["glucose"] = whole(mgDl);
  return values;
}

/** Temperature Measurement (0x2A1C), en °C. */
std::optional<Values> temperature(const Bytes& d) {
  if (d.size() < 5) return std::nullopt;
  auto degrees = float32(&d[1]);
  if (!degrees) return std::nullopt;
  if (d[0] & 0x01) *degrees = (*degrees - 32) * 5 / 9;  // en °F
  if (!(*degrees >= 30 && *degrees <= 45)) return std::nullopt;
  Values values;
  values.extra["temperature"] = tenth(*degrees);
  return values;
}

}  // namespace

const KindInfo& infoOf(Kind kind) {
  return *std::find_if(std::begin(KINDS), std::end(KINDS), [&](const KindInfo& k) { return k.kind == kind; });
}

void Values::keepOnly(const std::vector<std::string>& measures) {
  const auto has = [&](const std::string& key) {
    return std::find(measures.begin(), measures.end(), key) != measures.end();
  };
  if (!has("bloodPressure")) bloodPressure.clear();
  if (!has("pulse")) pulse.reset();
  if (!has("spo2")) spo2.reset();
  if (!has("weight")) weight.reset();
  std::erase_if(extra, [&](const auto& item) { return !has(item.first); });
}

std::optional<double> sfloat(const uint8_t* data) {
  const int raw = le16(data);
  int mantissa = raw & 0x0FFF, exponent = raw >> 12;
  if (mantissa >= 0x07FE && mantissa <= 0x0802) return std::nullopt;
  if (mantissa >= 0x0800) mantissa -= 0x1000;
  if (exponent >= 8) exponent -= 16;
  return mantissa * std::pow(10.0, exponent);
}

std::optional<double> float32(const uint8_t* data) {
  int mantissa = data[0] | data[1] << 8 | data[2] << 16;
  const int exponent = static_cast<int8_t>(data[3]);
  if (mantissa >= 0x7FFFFE && mantissa <= 0x800002) return std::nullopt;
  if (mantissa >= 0x800000) mantissa -= 0x1000000;
  return mantissa * std::pow(10.0, exponent);
}

std::optional<Values> parse(Kind kind, const Bytes& data) {
  switch (kind) {
    case Kind::BloodPressure: return bloodPressure(data);
    case Kind::Oximeter: return oximeter(data);
    case Kind::Scale: return weight(data);
    case Kind::Glucose: return glucose(data);
    case Kind::Thermometer: return temperature(data);
    case Kind::Heart: break;  // lleva su propia vigilancia
  }
  return std::nullopt;
}

/** Body Composition Measurement (0x2A9C). Cada báscula da lo que da: solo sale lo que el paquete trae. */
std::optional<Values> parseBodyComposition(const Bytes& d) {
  if (d.size() < 4) return std::nullopt;
  const int flags = le16(&d[0]);
  const bool imperial = flags & 0x0001;
  const int fat = le16(&d[2]);
  size_t at = 4;

  // -1: no viene, o el paquete se corta antes.
  const auto take = [&](int bit, size_t size = 2) {
    if (!(flags & bit) || d.size() < at + size) return -1;
    const int value = size >= 2 ? le16(&d[at]) : d[at];
    at += size;
    return value;
  };
  // Kilos de 0,005 en 0,005, o libras de 0,01 en 0,01.
  const auto mass = [&](int raw) -> std::optional<double> {
    if (raw == -1 || raw == 0 || raw == 0xFFFF) return std::nullopt;
    return imperial ? raw * 0.01 * POUND : raw * 0.005;
  };

  take(0x0002, 7);  // fecha
  take(0x0004, 1);  // usuario
  const int kilojoules = take(0x0008);
  take(0x0010);  // músculo en %
  const int muscle = take(0x0020);
  take(0x0040);  // masa libre de grasa
  take(0x0080);  // masa magra blanda
  const int water = take(0x0100);
  take(0x0200);  // impedancia
  const int total = take(0x0400);

  Values values;
  if (fat != 0 && fat != 0xFFFF && fat / 10.0 >= 1 && fat / 10.0 <= 80) values.extra["bodyFat"] = tenth(fat / 10.0);
  const auto setMass = [&](const char* key, int raw) {
    const auto kilos = mass(raw);
    if (kilos && *kilos >= 1 && *kilos <= 200) values.extra[key] = tenth(*kilos);
  };
  setMass("muscleMass", muscle);
  setMass("bodyWater", water);
  if (kilojoules > 0 && kilojoules != 0xFFFF) {
    const int kcal = whole(kilojoules / 4.184);
    if (kcal >= 300 && kcal <= 5000) values.extra["basalMetabolism"] = kcal;
  }
  const auto kilos = mass(total);
  if (kilos && *kilos <= 500) values.weight = tenth(*kilos);
  if (values.empty()) return std::nullopt;
  return values;
}

bool hasTimestamp(Kind kind, const Bytes& data) {
  if (kind == Kind::Glucose) return true;  // la fecha es obligatoria
  return !data.empty() && data[0] & (kind == Kind::Oximeter ? 0x01 : 0x02);
}

}  // namespace vital
