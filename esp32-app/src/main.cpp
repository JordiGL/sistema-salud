// Base de Vitalai para ESP32-S3 (MEJORAS-33): hace lo mismo que la de la Raspberry (base-app).
// Aquí, el arranque, la conversación con la API y las órdenes por el cable USB.
#include <Arduino.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <esp_heap_caps.h>
#include <esp_random.h>
#include <esp_task_wdt.h>

#include "api.h"
#include "bluetooth.h"
#include "board.h"
#include "wifi_link.h"
#include "text.h"
#include "updater.h"
#include "version.h"
#include "wifi_page_text.h"

using board::say;

namespace {

constexpr double SEND_SECONDS = 20;
constexpr double HEARTBEAT_SECONDS = 2 * 60;
/** Mientras falte algo por conectar se informa más a menudo: al añadirlo en la web, llega enseguida. */
constexpr double SEARCHING_SECONDS = 60;
constexpr double STATUS_SECONDS = 10 * 60;
constexpr uint32_t WATCHDOG_MILLISECONDS = 120'000;

void showStatus() {
  const auto [queue, size] = board::with(
      [](vital::Base& base) { return std::pair(base.store.size(), base.synced); });
  say("Versión %s · enlazada: %s · wifi: %s · hora: %s", VERSION, board::token().empty() ? "no" : "sí",
      network::connected() ? "sí" : "no", size ? "sí" : "no");
  say("Cola: %u · lecturas de pulso: %u · memoria interna libre: %u (mínima %u) · reinicios por fallo: %u",
      static_cast<unsigned>(queue), static_cast<unsigned>(bluetooth::readings()),
      static_cast<unsigned>(heap_caps_get_free_size(MALLOC_CAP_INTERNAL)),
      static_cast<unsigned>(heap_caps_get_minimum_free_size(MALLOC_CAP_INTERNAL)),
      static_cast<unsigned>(board::crashes()));
}

/** Atiende lo pedido desde la web. Se cuenta antes de reiniciar: al volver, ya consta. */
void obeyOrders() {
  const auto [update, restart] = board::with([](vital::Base& base) {
    return std::pair(std::exchange(base.updateRequested, {}), std::exchange(base.restartRequested, {}));
  });
  if (update) updater::update(*update);
  if (restart) {
    say("Reinicio pedido desde la web");
    board::with([&](vital::Base& base) { base.record("restart", *restart, true, VERSION); });
    delay(200);
    esp_restart();
  }
}

void talkToApi(void*) {
  board::watchThisTask();
  bool configured = false;
  double nextHeartbeat = 0, nextStatus = 0;
  std::string reported, lastToken;
  while (true) {
    const double now = board::uptime();
    if (now >= nextStatus) {
      showStatus();
      nextStatus = now + STATUS_SECONDS;
    }
    if (board::clockIsSynced()) {
      board::with([](vital::Base& base) {
        if (!base.synced) say("Hora sincronizada");
        base.synced = true;
      });
    }
    updater::watch();
    const std::string token = board::token();
    if (token != lastToken) {  // recién enlazada: se presenta sin esperar al siguiente aviso
      lastToken = token;
      configured = false;
      nextHeartbeat = 0;
    }
    if (network::connected() && !token.empty()) {
      const auto apply = [](const std::optional<std::string>& answer) {
        if (!answer) return false;
        updater::confirm();
        return board::with([&](vital::Base& base) { return base.apply(*answer, board::now()); });
      };
      updater::check();
      if (board::clockIsSynced()) {
        const time_t time = static_cast<time_t>(board::now());
        tm local{};
        localtime_r(&time, &local);
        board::with([&](vital::Base& base) { base.autoUpdate(updater::available(), local.tm_hour, board::now()); });
      }
      // Al arrancar; después llega con cada aviso de «sigo viva».
      if (!configured) configured = apply(api::config(token));
      // También en cuanto se sabe cómo salió una orden, sin esperar al siguiente aviso.
      const std::string order = board::with([](vital::Base& base) { return base.store.read("orden.json"); });
      if (now >= nextHeartbeat || order != reported) {
        reported = order;
        const auto nearby = bluetooth::nearby();
        apply(api::heartbeat(token, board::with([&](vital::Base& base) {
          return base.heartbeat({VERSION, updater::available(), board::networkPassword()}, nearby);
        })));
        const bool searching = board::with([](vital::Base& base) { return base.searching(); });
        nextHeartbeat = now + (searching ? SEARCHING_SECONDS : HEARTBEAT_SECONDS);
      }
      api::flush(token);
      obeyOrders();
    }
    board::rest(SEND_SECONDS * 1000);
  }
}

// --- Órdenes por el cable: solo hacen falta para prepararla ---

std::string ask(const char* question, bool secret = false) {
  static bool afterReturn = false;  // el «\n» de un «\r\n» no es otra línea
  Serial.print(question);
  std::string line;
  bool arrow = false;
  while (true) {
    const int c = Serial.read();
    if (c < 0) {
      board::rest(20);
    } else if (c == '\n' && std::exchange(afterReturn, false)) {
      continue;
    } else if (c == '\n' || c == '\r') {
      afterReturn = c == '\r';
      Serial.println();
      return line;
    } else if (c == 8 || c == 127) {
      if (!line.empty()) line.pop_back();
    } else if (c == 27) {
      arrow = true;
    } else if (arrow) {  // una flecha llega como «ESC [ D»: se descarta hasta su letra
      arrow = c == '[' || c == 'O' || c < '@';
    } else if (c >= ' ') {  // al encender puede colarse algún carácter que no se ve
      afterReturn = false;
      line += static_cast<char>(c);
      // Lo que manda la web («@…») tampoco se repite: puede llevar la contraseña de la wifi.
      if (!secret && line[0] != '@') Serial.write(c);
    }
  }
}

/** Una línea «@{…}», que es lo que busca la web entre lo demás que sale por el cable. */
void reply(const JsonDocument& doc) {
  std::string text;
  serializeJson(doc, text);
  Serial.printf("\n@%s\n", text.c_str());
}

/** Enlazarla por el cable: si tenía su red abierta, antes tiene que volver a la wifi. */
bool pair(const std::string& code) {
  network::waitConnected();
  const std::string notice = api::pair(code);
  if (!notice.empty()) say("%s", std::string(vital::page_text::TEXTS.at(notice).es).c_str());
  return notice.empty();
}

/** Lo que pide la web cuando la prepara por el cable (web-app/src/lib/esp32/board.ts). */
void obeyWeb(const std::string& order, const std::string& value) {
  network::useCable();
  JsonDocument doc;
  if (order == "@wifi") {
    JsonDocument wifi;
    if (deserializeJson(wifi, value)) return;
    const std::string ssid = wifi["ssid"] | "", password = wifi["password"] | "";
    doc["joined"] = !ssid.empty() && network::joinAndWait({ssid, password});
  } else if (order == "@enlazar") {
    doc["paired"] = pair(value);
    // Para la etiqueta de la caja: la web la enseña al terminar.
    doc["password"] = board::networkPassword();
  } else {
    doc["version"] = VERSION;
    doc["online"] = network::connected();
    doc["known"] = !board::networks().empty();
  }
  reply(doc);
}

void obeyCable(const std::string& line) {
  const size_t space = line.find(' ');
  const std::string order = vital::lower(line.substr(0, space));
  const std::string value = space == std::string::npos ? "" : vital::trim(line.substr(space + 1));
  if (order.starts_with('@')) {
    obeyWeb(order, value);
  } else if (order == "wifi") {
    const std::string ssid = vital::trim(ask("Nombre de la wifi: "));
    const std::string password = ask("Contraseña (no se ve al escribir): ", true);
    if (!ssid.empty()) network::requestJoin({ssid, password});
  } else if (order == "enlazar" && !value.empty()) {
    network::useCable();
    if (pair(value)) say("Enlazada. En la web aparece en Ajustes → Bases.");
  } else if (order == "estado") {
    showStatus();
  } else if (order == "borrar") {
    if (ask("Se borran la wifi, el enlace y lo que falte por enviar. Escribe SI: ") != "SI") return;
    board::forgetEverything();
    LittleFS.format();
    esp_restart();
  } else if (order == "reiniciar") {
    esp_restart();
  } else {
    Serial.println("Órdenes: wifi · enlazar CODIGO · estado · reiniciar · borrar");
  }
}

}  // namespace

// Al enlazar se abre una conexión cifrada desde aquí: la pila normal se queda corta.
SET_LOOP_TASK_STACK_SIZE(16 * 1024);

void setup() {
  Serial.begin(115200);
  delay(300);
  say("Base de Vitalai %s", VERSION);

  const esp_reset_reason_t reason = esp_reset_reason();
  if (reason == ESP_RST_PANIC || reason == ESP_RST_INT_WDT || reason == ESP_RST_TASK_WDT || reason == ESP_RST_WDT) {
    board::countCrash();
    say("La placa se ha reiniciado por un fallo (%d)", reason);
  }
  if (!psramFound()) say("No se encuentra la PSRAM: ¿es una placa N16R8?");
  // La primera vez prepara la memoria: tarda unos segundos.
  if (!LittleFS.begin(true, "/littlefs", 10, "littlefs")) say("No se puede usar la memoria de la placa");

  static vital::Store store("/littlefs", esp_random);
  static vital::Base base(store);
  board::base = &base;

  const esp_task_wdt_config_t watchdog{WATCHDOG_MILLISECONDS, 0, true};
  esp_task_wdt_reconfigure(&watchdog);
  updater::begin();
  network::begin();
  board::startClock();
  bluetooth::begin();
  xTaskCreatePinnedToCore(talkToApi, "api", 16 * 1024, nullptr, 1, nullptr, 1);
  board::watchThisTask();
  if (board::token().empty()) say("Sin enlazar: en la web, Ajustes → Bases → Nueva base");
}

void loop() { obeyCable(vital::trim(ask(""))); }
