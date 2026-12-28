#include "store.h"

#include <ArduinoJson.h>
#include <dirent.h>
#include <sys/stat.h>
#include <unistd.h>

#include <algorithm>
#include <cstdio>
#include <set>

#include "text.h"

namespace vital {
namespace {

constexpr size_t SEGMENT_SIZE = 100;
/** 10 000 mediciones: más de tres meses sin internet con una banda. Después se pierden las más antiguas. */
constexpr size_t MAX_SEGMENTS = 100;
constexpr size_t MAX_RECEIVED = 200;
constexpr const char* CONFIG = "config.json";
constexpr const char* RECEIVED = "recibido.json";
constexpr std::string_view ID_START = "{\"clientId\":\"";
constexpr size_t ID_SIZE = 36;

bool isBody(const std::string& line) {
  return line.size() > ID_START.size() + ID_SIZE && line.compare(0, ID_START.size(), ID_START) == 0 &&
         line.back() == '}';
}

}  // namespace

std::string clientIdOf(const std::string& body) { return body.substr(ID_START.size(), ID_SIZE); }

std::string Store::segmentName(uint32_t number) {
  char name[24];
  snprintf(name, sizeof name, "cola%08u.txt", static_cast<unsigned>(number));
  return name;
}

Store::Store(std::string folder, std::function<uint32_t()> random)
    : folder_(std::move(folder)), random_(std::move(random)) {
  if (DIR* dir = opendir(folder_.c_str())) {
    while (const dirent* entry = readdir(dir)) {
      unsigned number;
      char extra;
      if (sscanf(entry->d_name, "cola%8u.tx%c", &number, &extra) == 2 && segmentName(number) == entry->d_name) {
        segments_.push_back({number, 0});
      }
    }
    closedir(dir);
  }
  std::sort(segments_.begin(), segments_.end(), [](auto& a, auto& b) { return a.number < b.number; });
  for (auto& segment : segments_) segment.count = lines(segment.number).size();
  std::erase_if(segments_, [&](const Segment& s) {
    if (s.count == 0) erase(segmentName(s.number));
    return s.count == 0;
  });
  loadReceived();
}

std::vector<std::string> Store::lines(uint32_t number) const {
  std::vector<std::string> out;
  const std::string text = read(segmentName(number));
  for (size_t start = 0; start < text.size();) {
    size_t end = text.find('\n', start);
    if (end == std::string::npos) end = text.size();
    std::string line = text.substr(start, end - start);
    // Una línea a medias, de un corte de luz, no vale.
    if (isBody(line)) out.push_back(std::move(line));
    start = end + 1;
  }
  return out;
}

std::string Store::newId() {
  const uint32_t a = random_(), b = random_(), c = random_(), d = random_();
  char id[ID_SIZE + 1];
  snprintf(id, sizeof id, "%08x-%04x-4%03x-%04x-%04x%08x", static_cast<unsigned>(a), static_cast<unsigned>(b >> 16),
           static_cast<unsigned>(b & 0x0FFF), static_cast<unsigned>(0x8000 | (c >> 16 & 0x3FFF)),
           static_cast<unsigned>(c & 0xFFFF), static_cast<unsigned>(d));
  return id;
}

bool Store::queue(double at, const std::string& fields, const std::string& name, const std::string& address) {
  JsonDocument extra;
  extra["createdAt"] = iso(at);
  extra["sourceName"] = cleanName(name);
  if (!address.empty()) extra["address"] = cleanName(address, 64);
  std::string text;
  serializeJson(extra, text);
  // El identificador, siempre el primero: así se encuentra sin leer el JSON entero.
  const std::string line =
      std::string(ID_START) + newId() + "\"," + text.substr(1, text.size() - 2) + "," + fields.substr(1) + "\n";

  if (!opened_ || segments_.empty() || segments_.back().count >= SEGMENT_SIZE || (sending_ && segments_.size() == 1)) {
    opened_ = true;
    segments_.push_back({segments_.empty() ? 1 : segments_.back().number + 1, 0});
  }
  while (segments_.size() > MAX_SEGMENTS) {
    erase(segmentName(segments_.front().number));
    segments_.pop_front();
    sending_ = false;
  }
  FILE* file = fopen(path(segmentName(segments_.back().number)).c_str(), "a");
  bool ok = file && fwrite(line.data(), 1, line.size(), file) == line.size();
  if (file) ok = fclose(file) == 0 && ok;
  if (ok) ++segments_.back().count;
  return ok;
}

bool Store::add(double at, int pulse, bool alert, const std::string& name, const std::string& address) {
  JsonDocument doc;
  doc["pulse"] = pulse;
  doc["continuous"] = true;
  doc["alert"] = alert;
  std::string fields;
  serializeJson(doc, fields);
  return queue(at, fields, name, address);
}

bool Store::addMeasurement(double at, const Values& values, const std::string& name, const std::string& address) {
  JsonDocument doc;
  if (!values.bloodPressure.empty()) doc["bloodPressure"] = values.bloodPressure;
  if (values.pulse) doc["pulse"] = *values.pulse;
  if (values.spo2) doc["spo2"] = *values.spo2;
  if (values.weight) doc["weight"] = *values.weight;
  for (const auto& [key, value] : values.extra) doc["values"][key] = value;
  std::string fields;
  serializeJson(doc, fields);
  return queue(at, fields, name, address);
}

std::vector<std::string> Store::pending() {
  while (!segments_.empty()) {
    auto batch = lines(segments_.front().number);
    if (!batch.empty()) {
      sending_ = true;
      return batch;
    }
    erase(segmentName(segments_.front().number));
    segments_.pop_front();
  }
  sending_ = false;
  return {};
}

void Store::remove(const std::vector<std::string>& clientIds) {
  if (!sending_ || segments_.empty()) return;
  sending_ = false;
  const std::set<std::string> done(clientIds.begin(), clientIds.end());
  std::string rest;
  size_t count = 0;
  for (const auto& line : lines(segments_.front().number)) {
    if (done.count(clientIdOf(line))) continue;
    rest += line + "\n";
    ++count;
  }
  const std::string name = segmentName(segments_.front().number);
  if (count == 0) {
    erase(name);
    segments_.pop_front();
  } else if (write(name, rest)) {
    segments_.front().count = count;
  }
}

size_t Store::size() const {
  size_t total = 0;
  for (const auto& segment : segments_) total += segment.count;
  return total;
}

bool Store::isRepeated(const std::string& key, double at, double seconds) {
  const std::string id = sha256Hex(key).substr(0, 24);
  const auto found = received_.find(id);
  if (found != received_.end() && at - found->second < seconds) return true;
  received_[id] = at;
  while (received_.size() > MAX_RECEIVED) {
    received_.erase(std::min_element(received_.begin(), received_.end(),
                                     [](auto& a, auto& b) { return a.second < b.second; }));
  }
  JsonDocument doc;
  for (const auto& [name, time] : received_) doc[name] = static_cast<int64_t>(time);
  std::string text;
  serializeJson(doc, text);
  write(RECEIVED, text);
  return false;
}

void Store::loadReceived() {
  JsonDocument doc;
  if (deserializeJson(doc, read(RECEIVED))) return;
  for (const JsonPairConst item : doc.as<JsonObjectConst>()) received_[item.key().c_str()] = item.value().as<double>();
}

void Store::saveConfig(const std::string& json) {
  // Llega cada 2 minutos y casi siempre igual: no se gasta la memoria reescribiéndola.
  if (json != loadConfig()) write(CONFIG, json);
}

std::string Store::loadConfig() const { return read(CONFIG); }

bool Store::write(const std::string& name, const std::string& text) {
  const std::string temp = path(name + ".tmp");
  FILE* file = fopen(temp.c_str(), "w");
  if (!file) return false;
  bool ok = fwrite(text.data(), 1, text.size(), file) == text.size();
  ok = fclose(file) == 0 && ok;
  return ok && rename(temp.c_str(), path(name).c_str()) == 0;
}

std::string Store::read(const std::string& name) const {
  std::string text;
  if (FILE* file = fopen(path(name).c_str(), "r")) {
    char buffer[1024];
    while (const size_t size = fread(buffer, 1, sizeof buffer, file)) text.append(buffer, size);
    fclose(file);
  }
  return text;
}

void Store::erase(const std::string& name) { unlink(path(name).c_str()); }

}  // namespace vital
