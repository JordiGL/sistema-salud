// Peticiones HTTPS. Siempre se comprueba el certificado del servidor.
#pragma once
#include <optional>
#include <string>

namespace http {

struct Response {
  int status;
  std::string body;
};

/** Vacío si no hay conexión, o si el certificado no es de fiar. `token` y `body`, si hacen falta. */
std::optional<Response> request(const std::string& url, const std::string& token = "",
                                const std::string* body = nullptr);

}  // namespace http
