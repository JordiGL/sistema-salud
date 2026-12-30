// La página con la que se cambia la wifi o se enlaza la base desde el móvil. Como `Setup` y wifi_page.py de base-app,
// sin la red: recibe peticiones y devuelve HTML.
#pragma once
#include <map>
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
  /** La wifi que tenía al abrir su red: con ella se enlaza sin preguntar por otra. */
  std::string current;
  /** Si tiene enlace y la API lo acepta. Si no, lo único que se ofrece es enlazarla. */
  bool linked = true;
  /** Lo que falló la última vez (su texto, de wifi_page_text.h), y si fue al enlazar o al poner la wifi. */
  std::string notice;
  bool linking = false;
  /** El código escrito, para no repetirlo si lo que falla es la wifi. */
  std::string code;
  /** Lo que se acaba de elegir: una wifi, un código o las dos cosas. */
  std::optional<Wifi> pending;
  std::string pendingCode;
  /** Se ha pulsado «Salir». */
  bool leaving = false;

 private:
  enum class View { Menu, Wifi, Link, Connecting, Linking, Bye };
  View viewOf(const std::string& path) const;
  std::string submit(const std::map<std::string, std::string>& form, bool toLink);
  std::string show(View view, const std::string& lang) const;
};

}  // namespace vital
