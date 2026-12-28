// Lo que la base puede pedir a la API de Vitalai. Como base-app/vitalai_base/api.py.
#pragma once
#include <optional>
#include <string>

#include "store.h"

namespace api {

/** Canjea el código que da la web por el token. Vacío si no vale; `error` dice por qué. */
std::string pair(const std::string& code, std::string& error);

/** La configuración del perfil, en JSON. Vacío si no se puede: se reintenta más tarde. */
std::optional<std::string> config(const std::string& token);
/** «Sigo viva». La respuesta trae la configuración. */
std::optional<std::string> heartbeat(const std::string& token, const std::string& body);

/** Vacía la cola por lotes. Lo aceptado y lo rechazado sale de ella. */
void flush(const std::string& token);

}  // namespace api
