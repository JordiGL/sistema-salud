#include "text.h"

#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <ctime>

namespace vital {
namespace {

using Digest = std::array<uint8_t, 32>;

/** Implementación propia para que las pruebas del ordenador no dependan de mbedTLS. */
Digest sha256(std::string_view text) {
  static constexpr uint32_t K[64] = {
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
      0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
      0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
      0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
      0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
      0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
      0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
      0xc67178f2};
  uint32_t h[8] = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
  const auto rotate = [](uint32_t x, int n) { return x >> n | x << (32 - n); };

  std::string message(text);
  message += static_cast<char>(0x80);
  while (message.size() % 64 != 56) message += '\0';
  const uint64_t bits = static_cast<uint64_t>(text.size()) * 8;
  for (int i = 7; i >= 0; --i) message += static_cast<char>(bits >> (i * 8));

  for (size_t block = 0; block < message.size(); block += 64) {
    uint32_t w[64];
    for (int i = 0; i < 16; ++i) {
      w[i] = 0;
      for (int b = 0; b < 4; ++b) w[i] = w[i] << 8 | static_cast<uint8_t>(message[block + i * 4 + b]);
    }
    for (int i = 16; i < 64; ++i) {
      const uint32_t s0 = rotate(w[i - 15], 7) ^ rotate(w[i - 15], 18) ^ w[i - 15] >> 3;
      const uint32_t s1 = rotate(w[i - 2], 17) ^ rotate(w[i - 2], 19) ^ w[i - 2] >> 10;
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    uint32_t v[8];
    for (int i = 0; i < 8; ++i) v[i] = h[i];
    for (int i = 0; i < 64; ++i) {
      const uint32_t s1 = rotate(v[4], 6) ^ rotate(v[4], 11) ^ rotate(v[4], 25);
      const uint32_t t1 = v[7] + s1 + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[i] + w[i];
      const uint32_t s0 = rotate(v[0], 2) ^ rotate(v[0], 13) ^ rotate(v[0], 22);
      const uint32_t t2 = s0 + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]));
      for (int j = 7; j > 0; --j) v[j] = v[j - 1];
      v[4] += t1;
      v[0] = t1 + t2;
    }
    for (int i = 0; i < 8; ++i) h[i] += v[i];
  }

  Digest digest;
  for (int i = 0; i < 32; ++i) digest[i] = h[i / 4] >> (24 - i % 4 * 8);
  return digest;
}

int hexDigit(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}

std::string decodeUrl(std::string_view text) {
  std::string out;
  for (size_t i = 0; i < text.size(); ++i) {
    if (text[i] == '+') {
      out += ' ';
    } else if (text[i] == '%' && i + 2 < text.size() && hexDigit(text[i + 1]) >= 0 && hexDigit(text[i + 2]) >= 0) {
      out += static_cast<char>(hexDigit(text[i + 1]) * 16 + hexDigit(text[i + 2]));
      i += 2;
    } else {
      out += text[i];
    }
  }
  return out;
}

/** Bytes de la letra UTF-8 que empieza en `text`; 0 si no es válida. */
size_t letterSize(std::string_view text) {
  const auto byte = [&](size_t i) { return static_cast<uint8_t>(text[i]); };
  const uint8_t first = byte(0);
  const size_t size = first < 0x80 ? 1 : first >= 0xC2 && first < 0xE0 ? 2 : (first & 0xF0) == 0xE0 ? 3
                      : first >= 0xF0 && first < 0xF5 ? 4 : 0;
  if (size == 0 || text.size() < size) return 0;
  for (size_t i = 1; i < size; ++i) {
    if ((byte(i) & 0xC0) != 0x80) return 0;
  }
  // Formas repetidas, sustitutos de UTF-16 y fuera de rango.
  if (size == 3 && ((first == 0xE0 && byte(1) < 0xA0) || (first == 0xED && byte(1) >= 0xA0))) return 0;
  if (size == 4 && ((first == 0xF0 && byte(1) < 0x90) || (first == 0xF4 && byte(1) >= 0x90))) return 0;
  return size;
}

}  // namespace

std::string iso(double timestamp) {
  const auto millis = static_cast<int64_t>(std::floor(timestamp * 1000));
  const time_t seconds = millis / 1000;
  tm parts{};
  gmtime_r(&seconds, &parts);
  char date[32], out[48];
  strftime(date, sizeof date, "%Y-%m-%dT%H:%M:%S", &parts);
  snprintf(out, sizeof out, "%s.%03dZ", date, static_cast<int>(millis % 1000));
  return out;
}

std::string lower(std::string_view text) {
  std::string out(text);
  for (size_t i = 0; i < out.size(); ++i) {
    const auto c = static_cast<uint8_t>(out[i]);
    if (c >= 'A' && c <= 'Z') {
      out[i] = static_cast<char>(c + 32);
    } else if (c == 0xC3 && i + 1 < out.size()) {  // À–Þ
      const auto next = static_cast<uint8_t>(out[++i]);
      if (next >= 0x80 && next <= 0x9E && next != 0x97) out[i] = static_cast<char>(next + 0x20);
    }
  }
  return out;
}

std::string trim(std::string_view text) {
  constexpr std::string_view SPACES = " \t\r\n\f\v";
  const size_t start = text.find_first_not_of(SPACES);
  if (start == std::string_view::npos) return "";
  return std::string(text.substr(start, text.find_last_not_of(SPACES) - start + 1));
}

std::string cleanName(std::string_view text, size_t max) {
  std::string out;
  size_t letters = 0;
  while (!text.empty() && letters < max) {
    const size_t size = letterSize(text);
    const auto first = static_cast<uint8_t>(text[0]);
    if (size > 0 && first >= 0x20 && first != 0x7F) {
      // La API cuenta las de 4 bytes (emojis) como dos.
      letters += size == 4 ? 2 : 1;
      if (letters > max) break;
      out += text.substr(0, size);
    }
    text.remove_prefix(size ? size : 1);
  }
  return trim(out);
}

std::string escapeHtml(std::string_view text) {
  std::string out;
  for (const char c : text) {
    switch (c) {
      case '&': out += "&amp;"; break;
      case '<': out += "&lt;"; break;
      case '>': out += "&gt;"; break;
      case '"': out += "&quot;"; break;
      case '\'': out += "&#x27;"; break;
      default: out += c;
    }
  }
  return out;
}

std::map<std::string, std::string> parseForm(std::string_view text) {
  std::map<std::string, std::string> form;
  while (!text.empty()) {
    const size_t end = text.find('&');
    const std::string_view field = text.substr(0, end);
    const size_t equals = field.find('=');
    if (equals != std::string_view::npos && equals + 1 < field.size()) {
      form.emplace(decodeUrl(field.substr(0, equals)), decodeUrl(field.substr(equals + 1)));
    }
    if (end == std::string_view::npos) break;
    text.remove_prefix(end + 1);
  }
  return form;
}

std::string sha256Hex(std::string_view text) {
  std::string out;
  for (const uint8_t byte : sha256(text)) {
    char pair[3];
    snprintf(pair, sizeof pair, "%02x", byte);
    out += pair;
  }
  return out;
}

/** Minúsculas, y sin las que se confunden (i, l, o): se teclean en el móvil. */
constexpr std::string_view LETTERS = "abcdefghjkmnpqrstuvwxyz";
constexpr int PASSWORD_LENGTH = 12;

std::string wifiPassword(const std::string& token) {
  const Digest digest = sha256("wifi:" + sha256Hex(token));
  std::string password;
  for (int i = 0; i < PASSWORD_LENGTH; ++i) password += LETTERS[digest[i] % LETTERS.size()];
  return password;
}

std::string randomPassword(uint32_t (*random)()) {
  std::string password;
  for (int i = 0; i < PASSWORD_LENGTH; ++i) password += LETTERS[random() % LETTERS.size()];
  return password;
}

bool isNewer(const std::string& a, const std::string& b) {
  int x[3] = {}, y[3] = {};
  if (sscanf(a.c_str(), "%d.%d.%d", &x[0], &x[1], &x[2]) != 3) return false;
  if (sscanf(b.c_str(), "%d.%d.%d", &y[0], &y[1], &y[2]) != 3) return false;
  for (int i = 0; i < 3; ++i) {
    if (x[i] != y[i]) return x[i] > y[i];
  }
  return false;
}

}  // namespace vital
