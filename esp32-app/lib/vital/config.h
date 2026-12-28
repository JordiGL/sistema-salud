// La configuración del perfil, que llega de la API. Como base-app/vitalai_base/config.py.
#pragma once
#include <optional>
#include <string>
#include <vector>

#include "monitor.h"

namespace vital {

/** Lo añadido en la web. Escrito a mano no tiene dirección. */
struct Peripheral {
  std::string address, name;
};

/** Actualizar o reiniciar, pedido desde la web. */
struct Command {
  std::string kind, at;
};

struct Config {
  Settings settings;
  std::vector<Peripheral> peripherals;
  /** Lo que el perfil apunta. Vacío: aún no se sabe. */
  std::optional<std::vector<std::string>> measures;
  bool autoUpdate = false;
  std::optional<Command> command;
  /** Fecha de la petición de cambiar la wifi. */
  std::string wifiRequest;
};

/** Vacío si no es una configuración. */
std::optional<Config> parseConfig(const std::string& json);

/**
 * Si un dispositivo es el añadido en la web, por dirección o por nombre (algunos cambian de
 * dirección). Escrito a mano vale una parte del nombre, o la dirección. La API usa la misma regla.
 */
bool matches(const Peripheral& entry, const std::string& address, const std::string& name);

}  // namespace vital
