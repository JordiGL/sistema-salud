#include "config.h"

#include <ArduinoJson.h>

#include <algorithm>

#include "text.h"

namespace vital {
namespace {

Limits limitsOf(JsonObjectConst level) {
  Limits limits;
  if (level["min"].is<double>()) limits.low = level["min"].as<double>();
  if (level["max"].is<double>()) limits.high = level["max"].as<double>();
  return limits;
}

}  // namespace

std::optional<Config> parseConfig(const std::string& json) {
  JsonDocument doc;
  if (deserializeJson(doc, json)) return std::nullopt;
  const JsonObjectConst options = doc["options"], pulse = doc["thresholds"]["pulse"];
  if (!options["historyMinutes"].is<int>() || !options["sustainedMinutes"].is<int>()) return std::nullopt;

  Config config;
  config.settings.historyMinutes = std::max(1, options["historyMinutes"].as<int>());
  config.settings.sustainedMinutes = std::max(1, options["sustainedMinutes"].as<int>());
  if (doc["measures"].is<JsonArrayConst>()) {
    config.measures.emplace();
    for (const JsonVariantConst key : doc["measures"].as<JsonArrayConst>()) {
      if (key.is<const char*>()) config.measures->push_back(key.as<std::string>());
    }
    if (std::count(config.measures->begin(), config.measures->end(), "pulse")) {
      config.settings.warning = limitsOf(pulse["warning"]);
      config.settings.danger = limitsOf(pulse["danger"]);
    }
  }
  for (const JsonVariantConst entry : doc["peripherals"].as<JsonArrayConst>()) {
    config.peripherals.push_back({entry["address"] | "", entry["name"] | ""});
  }
  config.autoUpdate = doc["autoUpdate"] | false;
  if (doc["command"]["at"].is<const char*>()) config.command = Command{doc["command"]["kind"] | "", doc["command"]["at"]};
  config.wifiRequest = doc["wifiRequest"] | "";
  return config;
}

bool matches(const Peripheral& entry, const std::string& address, const std::string& name) {
  const std::string text = lower(entry.name);
  if (!entry.address.empty()) return address == entry.address || lower(name) == text;
  return lower(name).find(text) != std::string::npos || text == lower(address);
}

}  // namespace vital
