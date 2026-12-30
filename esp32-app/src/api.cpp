#include "api.h"

#include <ArduinoJson.h>

#include <algorithm>
#include <atomic>

#include "board.h"
#include "http.h"

namespace api {
namespace {

using board::say;

constexpr const char* URL = "https://sistema-salud-api-app.vercel.app";
/** Veces seguidas que no acepta el token para darlo por perdido. */
constexpr int REJECTIONS = 2;
/** Recién conectada a una wifi puede que aún no llegue a la API. */
constexpr int PAIR_TRIES = 3;
constexpr uint32_t PAIR_RETRY_MILLISECONDS = 5000;

std::atomic<int> rejections{0};

std::optional<std::string> ask(const std::string& path, const std::string& token, const std::string* body = nullptr) {
  auto response = http::request(URL + path, token, body);
  if (!response) return std::nullopt;
  if (response->status == 401) {
    ++rejections;
    say("La API no acepta el token: ¿se ha revocado la base?");
    return std::nullopt;
  }
  rejections = 0;
  if (response->status < 200 || response->status >= 300) {
    say("La API ha respondido %d a %s", response->status, path.c_str());
    return std::nullopt;
  }
  return std::move(response->body);
}

}  // namespace

std::string pair(const std::string& code) {
  JsonDocument doc;
  doc["code"] = code;
  std::string body;
  serializeJson(doc, body);
  for (int i = 0; i < PAIR_TRIES; ++i) {
    if (i) board::rest(PAIR_RETRY_MILLISECONDS);
    const auto response = http::request(std::string(URL) + "/devices/pair", "", &body);
    if (!response) continue;
    if (response->status == 400) return "bad_code";
    if (response->status == 200 && !deserializeJson(doc, response->body) && doc["token"].is<const char*>()) {
      board::saveToken(doc["token"]);
      rejections = 0;
      return "";
    }
    say("La API ha respondido %d al enlazar", response->status);
    break;  // usado o no, repetirlo no lo arregla
  }
  return "no_api";
}

bool rejected() { return rejections >= REJECTIONS; }

void askAgain() { rejections = std::min<int>(rejections, REJECTIONS - 1); }

std::optional<std::string> config(const std::string& token) { return ask("/devices/config", token); }

std::optional<std::string> heartbeat(const std::string& token, const std::string& body) {
  return ask("/devices/heartbeat", token, &body);
}

void flush(const std::string& token) {
  while (true) {
    const auto batch = board::with([](vital::Base& base) { return base.store.pending(); });
    if (batch.empty()) return;
    std::string body = "{\"measurements\":[";
    for (size_t i = 0; i < batch.size(); ++i) body += (i ? "," : "") + batch[i];
    body += "]}";

    const auto answer = ask("/devices/metrics", token, &body);
    JsonDocument result;
    if (!answer || deserializeJson(result, *answer)) return;
    std::vector<std::string> done;
    for (const JsonVariantConst id : result["accepted"].as<JsonArrayConst>()) done.push_back(id | "");
    for (const JsonVariantConst item : result["rejected"].as<JsonArrayConst>()) {
      say("Medición descartada: %s", item["reason"] | "");
      if (item["clientId"].is<const char*>()) done.push_back(item["clientId"]);
    }
    if (done.empty()) return;
    say("Enviadas %u mediciones", static_cast<unsigned>(done.size()));
    board::with([&](vital::Base& base) { base.store.remove(done); });
    board::alive();
  }
}

}  // namespace api
