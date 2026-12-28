// La página con la que se cambia la wifi desde el móvil. Como `Setup` y wifi_page.py de base-app,
// sin la red: recibe peticiones y devuelve HTML.
#pragma once
#include <optional>
#include <string>
#include <vector>

namespace vital {

class Portal {
 public:
  struct Wifi {
    std::string ssid, password;
  };

  /** Responde a una petición. Cualquier dirección da una página: así el móvil la abre solo. */
  std::string handle(const std::string& method, const std::string& path, const std::string& acceptLanguage,
                     const std::string& body);

  /** Las redes que se ven, de más a menos señal. */
  std::vector<std::string> networks;
  /** La última no ha funcionado: la página lo dice. */
  bool failed = false;
  /** Lo que se acaba de elegir. */
  std::optional<Wifi> pending;
  /** Se ha pulsado «Salir». */
  bool leaving = false;

 private:
  enum class View { Menu, Form, Missing, Connecting, Bye };
  std::string page(View view, const std::string& lang) const;
};

}  // namespace vital
