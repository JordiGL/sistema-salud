#include "base.h"

#include <ArduinoJson.h>

#include <algorithm>
#include <cstdio>
#include <limits>

#include "text.h"

namespace vital {
namespace {

/** Sin fecha, un paquete idéntico dentro de este tiempo es la misma medición. */
constexpr double REPEAT_SECONDS = 10 * 60;
constexpr double FOREVER = std::numeric_limits<double>::infinity();
constexpr size_t MAX_LIST = 20;
constexpr int LAST_AUTO_UPDATE_HOUR = 4, FIRST_AUTO_UPDATE_HOUR = 3;
constexpr const char* ORDER = "orden.json";

std::string hex(const Bytes& data) {
  std::string out;
  char pair[3];
  for (const uint8_t byte : data) {
    snprintf(pair, sizeof pair, "%02x", byte);
    out += pair;
  }
  return out;
}

}  // namespace

Base::Base(Store& store) : store(store) {
  if (auto saved = parseConfig(store.loadConfig())) config_ = std::move(*saved);
}

bool Base::apply(const std::string& json, double now) {
  auto config = parseConfig(json);
  if (!config) return false;
  config_ = std::move(*config);
  store.saveConfig(json);
  for (auto& [address, monitor] : monitors_) monitor.settings = config_.settings;
  if (config_.command) obey(*config_.command, now);
  // Cada petición lleva su fecha: cada una abre la red una sola vez, aunque se reinicie.
  if (!config_.wifiRequest.empty() && !store.isRepeated("wifi " + config_.wifiRequest, now, FOREVER)) {
    wifiRequested = true;
  }
  return true;
}

/** Cada orden lleva su fecha y se atiende una vez. */
void Base::obey(const Command& command, double now) {
  if (store.isRepeated("command " + command.at, now, FOREVER)) return;
  if (command.kind == "update") updateRequested = command.at;
  if (command.kind == "restart") restartRequested = command.at;
}

bool Base::wanted(const std::string& address, const std::string& name) const {
  return std::any_of(config_.peripherals.begin(), config_.peripherals.end(),
                     [&](const Peripheral& entry) { return matches(entry, address, name); });
}

bool Base::searching() const {
  return std::any_of(config_.peripherals.begin(), config_.peripherals.end(), [&](const Peripheral& entry) {
    return std::none_of(connected_.begin(), connected_.end(),
                        [&](const auto& item) { return matches(entry, item.second.address, item.second.name); });
  });
}

void Base::connected(const Seen& device) {
  connected_.insert_or_assign(device.address, device);
  names_[device.address] = device.name;
}

void Base::disconnected(const std::string& address) { connected_.erase(address); }

std::string Base::nameOf(const std::string& address) const {
  const auto found = names_.find(address);
  return found == names_.end() ? "" : found->second;
}

void Base::save(const std::string& address, const std::vector<Measurement>& measurements) {
  for (const auto& m : measurements) store.add(m.at, m.pulse, m.alert, nameOf(address), address);
}

void Base::onHeartData(const std::string& address, const uint8_t* data, size_t size, double now) {
  const auto reading = parseHeartRate(data, size);
  if (!reading || !synced) return;
  if (isUsable(*reading)) lastReading_ = now;
  save(address, monitors_.try_emplace(address, config_.settings).first->second.add(*reading, now));
}

void Base::onMeasurement(Kind kind, const std::string& address, const Bytes& data, const Bytes& body, bool sending,
                         double now) {
  auto values = parse(kind, data);
  if (auto composition = parseBodyComposition(body)) {
    // El peso de la báscula manda; el del paquete de composición, si falta.
    if (values && values->weight) composition->weight = values->weight;
    values = std::move(composition);
  }
  if (!values || !synced) return;
  if (config_.measures) values->keepOnly(*config_.measures);
  if (values->empty()) return;
  if (kind == Kind::Oximeter &&
      !streams_[address].keep(now, sending, values->spo2, config_.settings.historyMinutes * 60)) {
    return;
  }
  // Muchos vuelven a enviar la última que guardan cada vez que se conectan.
  const double seconds = hasTimestamp(kind, data) ? FOREVER : REPEAT_SECONDS;
  if (store.isRepeated(address + " " + hex(data) + " " + hex(body), now, seconds)) return;
  lastReading_ = now;
  store.addMeasurement(now, *values, nameOf(address), address);
}

void Base::onBattery(const std::string& address, int level) {
  if (level >= 0 && level <= 100) batteries_[address] = level;
}

void Base::tick(double now) {
  if (!synced) return;
  for (auto& [address, monitor] : monitors_) save(address, monitor.tick(now));
}

void Base::autoUpdate(const std::string& available, int hour, double now) {
  if (!config_.autoUpdate || available.empty()) return;
  if (hour < FIRST_AUTO_UPDATE_HOUR || hour > LAST_AUTO_UPDATE_HOUR) return;
  // Si una versión falla (y se vuelve atrás) no se reintenta cada noche.
  if (store.isRepeated("auto " + available, now, FOREVER)) return;
  updateRequested = iso(now);
}

std::string Base::heartbeat(const Software& software, const std::optional<std::vector<Seen>>& nearby) const {
  JsonDocument doc;
  doc["software"]["platform"] = "esp32";
  if (!software.version.empty()) doc["software"]["version"] = software.version;
  if (!software.available.empty()) doc["software"]["available"] = software.available;
  JsonDocument last;
  if (!deserializeJson(last, store.read(ORDER)) && last["at"].is<const char*>()) doc["software"]["last"] = last;
  // Su red «Vitalai base» lleva contraseña: la web enseña esa.
  doc["software"]["wifiPassword"] = true;

  if (lastReading_) doc["lastReadingAt"] = iso(*lastReading_);
  size_t count = 0;
  for (const auto& [address, level] : batteries_) {
    if (count++ == MAX_LIST) break;
    const JsonObject item = doc["batteries"].add<JsonObject>();
    item["address"] = address;
    item["name"] = nameOf(address);
    item["level"] = level;
  }
  if (nearby) {
    // Los conectados dejan de anunciarse, pero se están viendo.
    std::map<std::string, Seen> all = connected_;
    for (const auto& device : *nearby) all.try_emplace(device.address, device);
    const JsonArray list = doc["nearby"].to<JsonArray>();
    for (const auto& [address, device] : all) {
      if (list.size() == MAX_LIST) break;
      const JsonObject item = list.add<JsonObject>();
      item["type"] = infoOf(device.kind).key;
      item["address"] = address;
      item["name"] = device.name;
    }
  }
  std::string body;
  serializeJson(doc, body);
  return body;
}

void Base::record(const std::string& kind, const std::string& at, bool ok, const std::string& version,
                  const std::string& message) {
  JsonDocument doc;
  doc["kind"] = kind;
  doc["at"] = at;
  doc["ok"] = ok;
  if (!version.empty()) doc["version"] = version;
  if (!message.empty()) doc["message"] = cleanName(message, 180);
  std::string text;
  serializeJson(doc, text);
  store.write(ORDER, text);
}

}  // namespace vital
