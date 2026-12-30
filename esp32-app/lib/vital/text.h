// Utilidades de texto, sin nada de la placa.
#pragma once
#include <cstdint>
#include <map>
#include <string>
#include <string_view>

namespace vital {

/** Hora en ISO 8601, en UTC y con milisegundos. */
std::string iso(double timestamp);

/** En minúsculas, también las letras con acento del español y el catalán. */
std::string lower(std::string_view text);

std::string trim(std::string_view text);

/**
 * Un nombre que llega por Bluetooth, listo para JSON: UTF-8 válido, sin caracteres de control
 * y con `max` letras como mucho.
 */
std::string cleanName(std::string_view text, size_t max = 60);

/** Texto para HTML, como `html.escape` de Python. */
std::string escapeHtml(std::string_view text);

/** Un formulario (`a=1&b=2`). Como `parse_qs`: sin los vacíos y, si se repite, el primero. */
std::map<std::string, std::string> parseForm(std::string_view text);

/** SHA-256 en hexadecimal. */
std::string sha256Hex(std::string_view text);

/** Contraseña de la red «Vitalai base» que usaban las bases antes de tener una fija: sale del token. */
std::string wifiPassword(const std::string& token);
/** Una al azar, para una placa nueva. */
std::string randomPassword(uint32_t (*random)());

/** Si la versión `a` (1.2.3) es más nueva que `b`. */
bool isNewer(const std::string& a, const std::string& b);

}  // namespace vital
