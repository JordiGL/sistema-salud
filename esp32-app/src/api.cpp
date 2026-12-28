#include "api.h"

#include <ArduinoJson.h>

#include "board.h"
#include "http.h"

namespace api {
namespace {

using board::say;

constexpr const char* URL = "https://sistema-salud-api-app.vercel.app";

std::optional<std::string> ask(const std::string& path, const std::string& token, const std::string* body = nullptr) {
  auto response = http::request(URL + path, token, body);
  if (!response) return std::nullopt;
  if (response->status == 401) {
    say("La API no acepta el token: ¿se ha revocado la base?");
    return std::nullopt;
  }
  if (response->status < 200 || response->status >= 300) {
    say("La API ha respondido %d a %s", response->status, path.c_str());
    return std::nullopt;
  }
  return std::move(response->body);
}

}  // namespace

std::string pair(const std::string& code, std::string& error) {
  JsonDocument doc;
  doc["code"] = code;
  std::string body;
  serializeJson(doc, body);
  const auto response = http::request(std::string(URL) + "/devices/pair", "", &body);
  if (!response) {
    error = "No se ha podido hablar con la API.";
  } else if (response->status == 400) {
    error = "El código no vale: puede haber caducado (15 minutos) o ya estar usado. Pide otro en la web.";
  } else if (response->status == 429) {
    error = "Demasiados intentos: espera un minuto.";
  } else if (response->status != 200) {
    error = "La API ha respondido " + std::to_string(response->status) + ".";
  } else if (deserializeJson(doc, response->body) || !doc["token"].is<const char*>()) {
    error = "La API ha respondido algo que no se entiende.";
  } else {
    return doc["token"];
  }
  return "";
}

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
