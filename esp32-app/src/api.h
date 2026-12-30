// Lo que la base puede pedir a la API de Vitalai. Como base-app/vitalai_base/api.py.
#pragma once
#include <optional>
#include <string>

#include "store.h"

namespace api {

/**
 * Canjea el código que da la web por el token, y lo guarda. Vacío si ha ido bien; si no, qué decir: el
 * nombre de un texto de wifi_page_text.h.
 */
std::string pair(const std::string& code);

/** Si la API ya no acepta el token: la han revocado, o se ha enlazado otra en su lugar. */
bool rejected();
/** Que vuelva a preguntar: con que la rechace una vez más, basta. */
void askAgain();

/** La configuración del perfil, en JSON. Vacío si no se puede: se reintenta más tarde. */
std::optional<std::string> config(const std::string& token);
/** «Sigo viva». La respuesta trae la configuración. */
std::optional<std::string> heartbeat(const std::string& token, const std::string& body);

/** Vacía la cola por lotes. Lo aceptado y lo rechazado sale de ella. */
void flush(const std::string& token);

}  // namespace api
