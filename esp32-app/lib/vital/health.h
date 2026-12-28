// Los dispositivos que sabe leer la base y sus formatos Bluetooth estándar.
// Igual que base-app/vitalai_base/health.py: tests/comparar.py lo comprueba con los mismos datos.
#pragma once
#include <cstddef>
#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace vital {

using Bytes = std::vector<uint8_t>;

enum class Kind { Heart, BloodPressure, Oximeter, Scale, Glucose, Thermometer };

struct KindInfo {
  Kind kind;
  /** Como lo llama la API. */
  const char* key;
  uint16_t service;
  /** Se usa la primera que tenga el dispositivo (0: no hay segunda). */
  uint16_t characteristics[2];
};

/** En este orden: si anuncia varios servicios, manda el primero. */
inline constexpr KindInfo KINDS[] = {
    {Kind::Heart, "heart", 0x180D, {0x2A37, 0}},
    {Kind::BloodPressure, "blood_pressure", 0x1810, {0x2A35, 0}},
    // Medición suelta o, si no la tiene, la continua: empiezan igual.
    {Kind::Oximeter, "oximeter", 0x1822, {0x2A5E, 0x2A5F}},
    {Kind::Scale, "scale", 0x181D, {0x2A9D, 0}},
    {Kind::Glucose, "glucose", 0x1808, {0x2A18, 0}},
    {Kind::Thermometer, "thermometer", 0x1809, {0x2A1C, 0}},
};
inline constexpr uint16_t BATTERY_SERVICE = 0x180F, BATTERY_LEVEL = 0x2A19;
/** Muchas básculas dan la composición corporal junto al peso, en otro servicio. */
inline constexpr uint16_t BODY_COMPOSITION_SERVICE = 0x181B, BODY_COMPOSITION = 0x2A9C;
inline constexpr uint16_t RECORD_ACCESS_CONTROL_POINT = 0x2A52;

const KindInfo& infoOf(Kind kind);

/** Lo que trae una medición; solo se envía lo que tiene valor. */
struct Values {
  std::string bloodPressure;
  std::optional<int> pulse, spo2;
  std::optional<double> weight;
  /** Las medidas nuevas (glucosa, temperatura…): van juntas en `values`. */
  std::map<std::string, double> extra;

  bool empty() const { return bloodPressure.empty() && !pulse && !spo2 && !weight && extra.empty(); }
  /** Quita lo que el perfil no apunta: la API rechazaría la medición entera. */
  void keepOnly(const std::vector<std::string>& measures);
};

/** Números de IEEE 11073, de 16 y 32 bits. Vacío: el dispositivo dice que no hay valor. */
std::optional<double> sfloat(const uint8_t* data);
std::optional<double> float32(const uint8_t* data);

/** Lee un paquete del tipo dado. Vacío: no es una medición válida. */
std::optional<Values> parse(Kind kind, const Bytes& data);
std::optional<Values> parseBodyComposition(const Bytes& data);

/** Con fecha, dos paquetes iguales son la misma medición guardada en el dispositivo. */
bool hasTimestamp(Kind kind, const Bytes& data);

}  // namespace vital
