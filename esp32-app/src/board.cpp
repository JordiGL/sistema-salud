#include "board.h"

#include <ArduinoJson.h>
#include <Preferences.h>
#include <esp_random.h>
#include <esp_sntp.h>
#include <esp_task_wdt.h>
#include <esp_timer.h>
#include <sys/time.h>

#include <algorithm>
#include <atomic>
#include <cstdarg>

#include "text.h"

namespace board {
namespace {

constexpr const char* SPACE = "vitalai";
constexpr size_t MAX_NETWORKS = 5;
/** La de casa, para actualizarse de madrugada. Lo que se envía va siempre en UTC. */
constexpr const char* TIME_ZONE = "CET-1CEST,M3.5.0,M10.5.0/3";

std::atomic<bool> synced{false};
std::mutex sayLock, passwordLock;

}  // namespace

vital::Base* base = nullptr;
std::mutex baseLock;

double now() {
  timeval time{};
  gettimeofday(&time, nullptr);
  return time.tv_sec + time.tv_usec / 1e6;
}

double uptime() { return esp_timer_get_time() / 1e6; }

void startClock() {
  sntp_set_time_sync_notification_cb([](timeval*) { synced = true; });
  configTzTime(TIME_ZONE, "pool.ntp.org", "time.google.com", "time.cloudflare.com");
}

bool clockIsSynced() { return synced; }

void say(const char* format, ...) {
  char text[256];
  va_list args;
  va_start(args, format);
  vsnprintf(text, sizeof text, format, args);
  va_end(args);
  std::lock_guard<std::mutex> guard(sayLock);
  Serial.printf("[%8.1f] %s\n", uptime(), text);
}

void watchThisTask() { esp_task_wdt_add(nullptr); }

void alive() { esp_task_wdt_reset(); }

void rest(uint32_t milliseconds) {
  while (milliseconds > 0) {
    const uint32_t step = std::min<uint32_t>(milliseconds, 1000);
    alive();
    delay(step);
    milliseconds -= step;
  }
  alive();
}

/** Un ajuste guardado, o vacío. No se abre en «solo leer»: en una placa nueva los ajustes aún no existen y fallaría. */
static std::string saved(const char* key) {
  Preferences store;
  if (!store.begin(SPACE) || !store.isKey(key)) return "";
  return store.getString(key).c_str();
}

std::string token() { return saved("token"); }

void saveToken(const std::string& token) {
  Preferences store;
  store.begin(SPACE);
  store.putString("token", token.c_str());
}

std::vector<Wifi> networks() {
  std::vector<Wifi> found;
  JsonDocument doc;
  if (deserializeJson(doc, saved("wifi"))) return found;
  for (const JsonVariantConst item : doc.as<JsonArrayConst>()) found.push_back({item[0] | "", item[1] | ""});
  return found;
}

void saveNetwork(const Wifi& wifi) {
  auto all = networks();
  std::erase_if(all, [&](const Wifi& known) { return known.ssid == wifi.ssid; });
  all.insert(all.begin(), wifi);
  if (all.size() > MAX_NETWORKS) all.resize(MAX_NETWORKS);
  JsonDocument doc;
  for (const auto& [ssid, password] : all) {
    const JsonArray item = doc.add<JsonArray>();
    item.add(ssid);
    item.add(password);
  }
  String text;
  serializeJson(doc, text);
  Preferences store;
  store.begin(SPACE);
  store.putString("wifi", text);
}

std::string networkPassword() {
  std::lock_guard<std::mutex> guard(passwordLock);
  std::string password = saved("red");
  if (!password.empty()) return password;
  // Una placa ya enlazada se queda con la que tenía, que es la que enseña la web.
  const std::string old = token();
  password = old.empty() ? vital::randomPassword(esp_random) : vital::wifiPassword(old);
  Preferences store;
  store.begin(SPACE);
  store.putString("red", password.c_str());
  return password;
}

void forgetEverything() {
  const std::string password = networkPassword();
  Preferences store;
  store.begin(SPACE);
  store.clear();
  store.putString("red", password.c_str());
}

uint32_t crashes() {
  Preferences store;
  return store.begin(SPACE) ? store.getUInt("crashes", 0) : 0;
}

void countCrash() {
  Preferences store;
  store.begin(SPACE);
  store.putUInt("crashes", store.getUInt("crashes", 0) + 1);
}

}  // namespace board
