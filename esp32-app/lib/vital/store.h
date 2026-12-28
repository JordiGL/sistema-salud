// Lo que la base guarda en su memoria: la cola de envío, la configuración y lo ya recibido.
// Como base-app/vitalai_base/store.py, pero en archivos: la placa no tiene SQLite.
//
// La cola son archivos de hasta 100 mediciones, una por línea. Se envía siempre el más antiguo,
// entero, y lo nuevo va a otro: así, un corte de luz no puede estropear lo que espera.
#pragma once
#include <cstdint>
#include <deque>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include "health.h"

namespace vital {

class Store {
 public:
  /** `random`: 32 bits al azar, para los identificadores. */
  Store(std::string folder, std::function<uint32_t()> random);

  /** Una lectura de la banda, que solo avisa con `alert`. */
  bool add(double at, int pulse, bool alert, const std::string& name, const std::string& address);
  /** Una medición suelta (tensión, oxígeno, peso…): avisa como una hecha a mano. */
  bool addMeasurement(double at, const Values& values, const std::string& name, const std::string& address);

  /** Las más antiguas, 100 como mucho. Cada una es el JSON que espera la API. */
  std::vector<std::string> pending();
  void remove(const std::vector<std::string>& clientIds);
  size_t size() const;

  /** Si `key` ya se recibió hace menos de `seconds`; si no, queda apuntada. */
  bool isRepeated(const std::string& key, double at, double seconds);

  void saveConfig(const std::string& json);
  std::string loadConfig() const;

  /** Archivos sueltos (el resultado de la última orden…). Entero o nada. */
  bool write(const std::string& name, const std::string& text);
  std::string read(const std::string& name) const;
  void erase(const std::string& name);

 private:
  struct Segment {
    uint32_t number;
    size_t count;
  };

  std::string path(const std::string& name) const { return folder_ + "/" + name; }
  static std::string segmentName(uint32_t number);
  std::vector<std::string> lines(uint32_t number) const;
  std::string newId();
  bool queue(double at, const std::string& fields, const std::string& name, const std::string& address);
  void loadReceived();

  std::string folder_;
  std::function<uint32_t()> random_;
  std::deque<Segment> segments_;
  /** El primero se está enviando: lo nuevo va a otro. */
  bool sending_ = false;
  /** Tras arrancar se empieza un archivo nuevo: el último pudo quedar con una línea a medias. */
  bool opened_ = false;
  std::map<std::string, double> received_;
};

/** El identificador de una medición de la cola. */
std::string clientIdOf(const std::string& body);

}  // namespace vital
