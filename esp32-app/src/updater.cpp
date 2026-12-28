#include "updater.h"

#include <Arduino.h>  // antes que las de Espressif: si no, chocan
#include <ArduinoJson.h>
#include <esp_crt_bundle.h>
#include <esp_https_ota.h>
#include <esp_ota_ops.h>

#include "board.h"
#include "http.h"
#include "text.h"
#include "version.h"

// La versión nueva no se da por buena al arrancar, sino cuando la API contesta.
extern "C" bool verifyRollbackLater() { return true; }

namespace updater {
namespace {

using board::say;

/** Una «release» propia, que no es la última: esa lleva la app de Android. */
constexpr const char* RELEASE = "https://github.com/JordiGL/sistema-salud/releases/download/esp32";
constexpr double CHECK_SECONDS = 24 * 3600;
constexpr double RETRY_SECONDS = 3600;
/** Tiempo para que una versión nueva hable con la API. */
constexpr double PROOF_SECONDS = 15 * 60;
constexpr const char* PENDING = "actualizando.json";

double nextCheck = 0;
std::string latest;
bool onTrial = false;

void record(const std::string& at, bool ok, const std::string& message = "") {
  board::with([&](vital::Base& base) { base.record("update", at, ok, VERSION, message); });
  say("Actualización: %s", ok ? "hecha" : message.c_str());
}

}  // namespace

void begin() {
  esp_ota_img_states_t state;
  onTrial = esp_ota_get_state_partition(esp_ota_get_running_partition(), &state) == ESP_OK &&
            state == ESP_OTA_IMG_PENDING_VERIFY;
  JsonDocument pending;
  if (deserializeJson(pending, board::with([](vital::Base& base) { return base.store.read(PENDING); }))) return;
  if (onTrial) {
    say("Versión %s a prueba", VERSION);
  } else {
    // Si es la que se instaló, solo faltaba apuntarlo: se cortó la luz justo después de confirmarla.
    const bool ok = pending["version"] == VERSION;
    record(pending["at"] | "", ok, ok ? "" : "La versión nueva no arrancó: se ha vuelto a la anterior");
    board::with([](vital::Base& base) { base.store.erase(PENDING); });
  }
}

void check() {
  if (board::uptime() < nextCheck) return;
  nextCheck = board::uptime() + RETRY_SECONDS;
  const auto response = http::request(std::string(RELEASE) + "/esp32.json");
  JsonDocument doc;
  if (!response || response->status != 200 || deserializeJson(doc, response->body)) return;
  latest = doc["version"] | "";
  nextCheck = board::uptime() + CHECK_SECONDS;
}

std::string available() { return vital::isNewer(latest, VERSION) ? latest : ""; }

void update(const std::string& at) {
  nextCheck = 0;
  check();
  if (available().empty()) return record(at, !latest.empty(), latest.empty() ? "No se ha podido descargar" : "");

  say("Bajando la versión %s", latest.c_str());
  const std::string url = std::string(RELEASE) + "/esp32.bin";
  esp_http_client_config_t http{};
  http.url = url.c_str();
  http.timeout_ms = 20'000;
  http.crt_bundle_attach = esp_crt_bundle_attach;
  http.buffer_size = 4096;
  http.buffer_size_tx = 4096;
  http.keep_alive_enable = true;
  esp_https_ota_config_t config{};
  config.http_config = &http;

  esp_https_ota_handle_t handle = nullptr;
  esp_err_t error = esp_https_ota_begin(&config, &handle);
  if (error == ESP_OK) {
    while ((error = esp_https_ota_perform(handle)) == ESP_ERR_HTTPS_OTA_IN_PROGRESS) board::alive();
    if (error == ESP_OK && !esp_https_ota_is_complete_data_received(handle)) error = ESP_ERR_INVALID_SIZE;
    if (error != ESP_OK) esp_https_ota_abort(handle);
  }
  if (error != ESP_OK) return record(at, false, std::string("No se ha podido descargar: ") + esp_err_to_name(error));

  // Antes de cambiar de versión: si la nueva no arranca, la anterior sabrá qué ha pasado.
  JsonDocument pending;
  pending["at"] = at;
  pending["version"] = latest;
  std::string text;
  serializeJson(pending, text);
  board::with([&](vital::Base& base) { base.store.write(PENDING, text); });
  error = esp_https_ota_finish(handle);  // comprueba que el programa está entero
  if (error != ESP_OK) {
    board::with([](vital::Base& base) { base.store.erase(PENDING); });
    return record(at, false, std::string("El programa descargado no vale: ") + esp_err_to_name(error));
  }
  say("Reiniciando con la versión %s", latest.c_str());
  delay(200);
  esp_restart();
}

void confirm() {
  if (!onTrial) return;
  onTrial = false;
  esp_ota_mark_app_valid_cancel_rollback();
  JsonDocument pending;
  if (deserializeJson(pending, board::with([](vital::Base& base) { return base.store.read(PENDING); }))) return;
  record(pending["at"] | "", true);
  board::with([](vital::Base& base) { base.store.erase(PENDING); });
}

void watch() {
  if (!onTrial || board::uptime() < PROOF_SECONDS) return;
  say("La versión nueva no consigue hablar con la API: se vuelve a la anterior");
  delay(200);
  esp_ota_mark_app_invalid_rollback_and_reboot();
}

}  // namespace updater
