#include "wifi_link.h"

#include <DNSServer.h>
#include <WiFi.h>

#include <algorithm>
#include <map>
#include <optional>

#include "portal.h"
#include "text.h"

namespace network {
namespace {

using board::say;

constexpr const char* SSID_BASE = "Vitalai base";
const IPAddress PORTAL_IP(10, 42, 0, 1);
/** Sin wifi durante este tiempo, la base abre su red. */
constexpr double NO_WIFI_SECONDS = 90;
constexpr double SETUP_SECONDS = 10 * 60;
constexpr double JOIN_SECONDS = 45;
constexpr double JOIN_WAIT_SECONDS = 90;
constexpr double KNOWN_SECONDS = 15;
constexpr size_t MAX_BODY = 2000, MAX_HEAD = 8000, MAX_NETWORKS = 30;
constexpr uint32_t REQUEST_MILLISECONDS = 5000;

std::mutex lock;
std::optional<board::Wifi> joinRequested;
std::optional<bool> joinResult;

bool joinPending() {
  std::lock_guard<std::mutex> guard(lock);
  return joinRequested.has_value();
}

bool tryNetwork(const board::Wifi& wifi, double seconds) {
  WiFi.disconnect();
  WiFi.begin(wifi.ssid.c_str(), wifi.password.empty() ? nullptr : wifi.password.c_str());
  const double limit = board::uptime() + seconds;
  while (!WiFi.isConnected() && board::uptime() < limit) board::rest(250);
  return WiFi.isConnected();
}

bool join(const board::Wifi& wifi) {
  WiFi.mode(WIFI_STA);
  if (!tryNetwork(wifi, JOIN_SECONDS)) {
    say("No se ha podido conectar a «%s»", wifi.ssid.c_str());
    WiFi.disconnect();
    return false;
  }
  board::saveNetwork(wifi);
  say("Conectada a la wifi «%s»", wifi.ssid.c_str());
  return true;
}

/** Las wifis que se ven, de más a menos señal y sin repetir. */
std::vector<std::string> visible() {
  board::alive();
  std::map<std::string, int> found;
  const int count = WiFi.scanNetworks();
  for (int i = 0; i < count; ++i) {
    const std::string name = WiFi.SSID(i).c_str();
    if (name.empty() || name == SSID_BASE) continue;
    const auto [item, isNew] = found.emplace(name, WiFi.RSSI(i));
    if (!isNew) item->second = std::max<int>(item->second, WiFi.RSSI(i));
  }
  WiFi.scanDelete();
  board::alive();
  std::vector<std::string> names;
  for (const auto& [name, _] : found) names.push_back(name);
  std::stable_sort(names.begin(), names.end(), [&](auto& a, auto& b) { return found[a] > found[b]; });
  if (names.size() > MAX_NETWORKS) names.resize(MAX_NETWORKS);
  say("Redes wifi vistas: %u", static_cast<unsigned>(names.size()));
  return names;
}

bool openNetwork() {
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(PORTAL_IP, PORTAL_IP, IPAddress(255, 255, 255, 0));
  // Con WPA2: la contraseña es la que enseña la web en Ajustes → Bases.
  return WiFi.softAP(SSID_BASE, vital::wifiPassword(board::token()).c_str());
}

std::string headerOf(const std::string& head, const std::string& name) {
  const std::string small = vital::lower(head);
  const size_t at = small.find("\r\n" + name + ":");
  if (at == std::string::npos) return "";
  const size_t start = at + name.size() + 3;
  return vital::trim(head.substr(start, head.find("\r\n", start) - start));
}

/** Lee del móvil hasta tener `enough`, con un límite de tiempo. */
template <typename F>
bool receive(WiFiClient& client, std::string& text, F enough) {
  const uint32_t start = millis();
  while (!enough()) {
    if (millis() - start > REQUEST_MILLISECONDS || text.size() > MAX_HEAD + MAX_BODY) return false;
    if (client.available()) {
      text += static_cast<char>(client.read());
    } else if (!client.connected()) {
      return false;
    } else {
      delay(5);
    }
  }
  return true;
}

void answer(WiFiClient& client, vital::Portal& portal) {
  std::string text;
  if (!receive(client, text, [&] { return text.size() >= 4 && text.compare(text.size() - 4, 4, "\r\n\r\n") == 0; })) return;
  const std::string head = text;
  const size_t space = head.find(' ');
  if (space == std::string::npos) return;
  const std::string method = head.substr(0, space);
  const std::string path = head.substr(space + 1, head.find_first_of(" \r", space + 1) - space - 1);
  const size_t length = std::min<size_t>(strtoul(headerOf(head, "content-length").c_str(), nullptr, 10), MAX_BODY);
  if (!receive(client, text, [&] { return text.size() >= head.size() + length; })) return;

  const std::string page = portal.handle(method, path, headerOf(head, "accept-language"), text.substr(head.size()));
  client.printf("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n"
                "Connection: close\r\nContent-Length: %u\r\n\r\n", static_cast<unsigned>(page.size()));
  client.write(reinterpret_cast<const uint8_t*>(page.data()), page.size());
}

/** Abre la red y la página hasta que se conecta a una wifi o se acaba el tiempo. */
bool session() {
  vital::Portal portal;
  WiFi.mode(WIFI_STA);
  portal.networks = visible();  // antes de abrir la red: abierta no puede buscar bien
  if (!openNetwork()) {
    say("No se ha podido abrir la red de la base");
    return false;
  }
  say("Red «%s» abierta para cambiar la wifi", SSID_BASE);
  // Cualquier nombre lleva a la base: así el móvil abre la página solo.
  DNSServer dns;
  dns.start(53, "*", PORTAL_IP);
  WiFiServer server(PORTAL_IP, 80);
  server.begin();

  bool joined = false;
  const double limit = board::uptime() + SETUP_SECONDS;
  while (board::uptime() < limit && !joined && !portal.leaving && !joinPending()) {
    board::alive();
    dns.processNextRequest();
    if (WiFiClient client = server.accept()) {
      answer(client, portal);
      client.stop();
    }
    if (portal.pending) {
      const board::Wifi chosen{portal.pending->ssid, portal.pending->password};
      portal.pending.reset();
      board::rest(2000);  // que le llegue la respuesta al móvil
      say("Cerrando la red de la base para conectar a «%s»", chosen.ssid.c_str());
      WiFi.softAPdisconnect(true);
      joined = join(chosen);
      if (!joined) {
        portal.failed = true;
        openNetwork();
      }
    }
    delay(10);
  }
  if (portal.leaving) board::rest(2000);
  server.end();
  dns.stop();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  say("Red de la base cerrada");
  return joined;
}

void run(void*) {
  board::watchThisTask();
  double offlineSince = -1;
  size_t next = 0;
  while (true) {
    std::optional<board::Wifi> wanted;
    {
      std::lock_guard<std::mutex> guard(lock);
      std::swap(wanted, joinRequested);
    }
    if (wanted) {
      const bool joined = join(*wanted);
      std::lock_guard<std::mutex> guard(lock);
      joinResult = joined;
    }

    if (!WiFi.isConnected()) {
      if (offlineSince < 0) offlineSince = board::uptime();
      const auto known = board::networks();
      if (!known.empty()) {
        const auto& wifi = known[next++ % known.size()];
        if (tryNetwork(wifi, KNOWN_SECONDS)) say("Conectada a la wifi «%s»", wifi.ssid.c_str());
      }
    }
    if (WiFi.isConnected()) {
      offlineSince = -1;
      next = 0;
    }

    const bool requested = board::with([](vital::Base& base) { return std::exchange(base.wifiRequested, false); });
    const bool lost = offlineSince >= 0 && board::uptime() - offlineSince > NO_WIFI_SECONDS;
    // Sin enlazar no tiene contraseña para su red: la wifi se pone por el cable.
    if ((requested || lost) && !board::token().empty()) {
      say(lost ? "Sin wifi" : "Cambio de wifi pedido desde la web");
      session();
      offlineSince = -1;
    }
    board::rest(WiFi.isConnected() ? 5000 : 1000);
  }
}

}  // namespace

void begin() {
  WiFi.persistent(false);
  WiFi.setHostname("vitalai-base");
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  xTaskCreatePinnedToCore(run, "wifi", 10 * 1024, nullptr, 1, nullptr, 0);
}

bool connected() { return WiFi.isConnected(); }

void requestJoin(const board::Wifi& wifi) {
  std::lock_guard<std::mutex> guard(lock);
  joinRequested = wifi;
}

bool joinAndWait(const board::Wifi& wifi) {
  {
    std::lock_guard<std::mutex> guard(lock);
    joinResult.reset();
    joinRequested = wifi;
  }
  const double limit = board::uptime() + JOIN_WAIT_SECONDS;
  while (board::uptime() < limit) {
    board::rest(200);
    std::lock_guard<std::mutex> guard(lock);
    if (joinResult) return *joinResult;
  }
  return false;
}

}  // namespace network
