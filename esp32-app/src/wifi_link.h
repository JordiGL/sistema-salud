// La wifi: conectarse a las conocidas y, si no hay, si está sin enlazar o si se pide desde la web,
// abrir la red «Vitalai base» para poner otra o enlazarla desde el móvil. Como base-app/vitalai_base/wifi.py.
#pragma once
#include <string>

#include "board.h"

namespace network {

/** Arranca la tarea. */
void begin();
bool connected();

/**
 * Se está usando el cable: durante un par de minutos no abre su red por estar sin enlazar, y si la
 * tenía abierta la cierra, porque con ella no hay internet.
 */
void useCable();
/** Espera a tener wifi, un rato. */
bool waitConnected();

/** Prueba una wifi y, si funciona, la guarda. Las que ya había se conservan. */
void requestJoin(const board::Wifi& wifi);
/** Lo mismo, esperando a saber si ha podido (un minuto y medio como mucho). */
bool joinAndWait(const board::Wifi& wifi);

}  // namespace network
