// La lectura de los dispositivos por Bluetooth: busca lo añadido en la web, se conecta y escucha.
// Como `connect_devices` y `read_device` de base-app/vitalai_base/__main__.py.
#pragma once
#include <optional>
#include <string>
#include <vector>

#include "base.h"

namespace bluetooth {

/** Arranca la tarea. */
void begin();

/** Los dispositivos de salud que hay cerca (busca 10 segundos). Vacío si no ha podido. */
std::optional<std::vector<vital::Seen>> nearby();

/** Lecturas de pulso recibidas desde que se encendió. */
uint32_t readings();

}  // namespace bluetooth
