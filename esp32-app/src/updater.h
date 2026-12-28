// Actualizarse desde GitHub. Como base-app/actualizar/actualizar.sh: baja la versión nueva, la
// instala y, si no consigue hablar con la API, vuelve a la anterior.
#pragma once
#include <string>

namespace updater {

/** Al arrancar: mira cómo salió la actualización que estuviera a medias. */
void begin();
/** Una vez al día, mira cuál es la última versión. */
void check();
/** La última publicada, si es más nueva que la que lleva. */
std::string available();
/** La baja y reinicia. Si algo falla, lo apunta y sigue con la que hay. `at`: la fecha de la orden. */
void update(const std::string& at);
/** La API ha contestado: la versión nueva funciona y se queda. */
void confirm();
/** Si la versión nueva lleva un rato sin poder confirmarse, vuelve a la anterior. */
void watch();

}  // namespace updater
