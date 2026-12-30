// La wifi: conectarse a las conocidas y, si no hay o se pide desde la web, abrir la red
// «Vitalai base» para poner otra desde el móvil. Como base-app/vitalai_base/wifi.py.
#pragma once
#include <string>

#include "board.h"

namespace network {

/** Arranca la tarea. */
void begin();
bool connected();

/** Prueba una wifi y, si funciona, la guarda. Las que ya había se conservan. */
void requestJoin(const board::Wifi& wifi);
/** Lo mismo, esperando a saber si ha podido (un minuto y medio como mucho). */
bool joinAndWait(const board::Wifi& wifi);

}  // namespace network
