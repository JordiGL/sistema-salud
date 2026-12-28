#include "bluetooth.h"

#include <NimBLEDevice.h>

#include <algorithm>
#include <array>
#include <atomic>
#include <cctype>
#include <map>

#include "board.h"
#include "text.h"

namespace bluetooth {
namespace {

using board::say;
using vital::Bytes;
using vital::Kind;
using vital::Seen;

constexpr uint32_t NEARBY_SECONDS = 10;
/** Cada búsqueda para conectar: corta, porque un tensiómetro se anuncia poco rato. */
constexpr uint32_t SEARCH_SECONDS = 5;
constexpr double SEARCH_PAUSE_SECONDS = 5;
/** Banda conectada pero sin ninguna notificación: se vuelve a conectar. */
constexpr double SILENCE_SECONDS = 60;
constexpr double BATTERY_SECONDS = 30 * 60;
constexpr double RETRY_SECONDS = 10;
/** Una medición se da por terminada tras este silencio... */
constexpr double SETTLED_SECONDS = 5;
/** ...o, si no calla (pulsioxímetro), tras este rato de lectura. */
constexpr double STABLE_SECONDS = 30;
/** Sin ninguna medición, se suelta. */
constexpr double IDLE_SECONDS = 5 * 60;
constexpr double COOLDOWN_SECONDS = 60;
constexpr uint32_t CONNECT_MILLISECONDS = 15'000;
constexpr size_t MAX_SESSIONS = CONFIG_BT_NIMBLE_MAX_CONNECTIONS;

/** Un dispositivo conectado. */
struct Session {
  uint32_t id = 0;
  NimBLEClient* client = nullptr;
  Seen device;
  /** La última medición válida y, en una báscula, su composición corporal. */
  Bytes last, body;
  double started = 0, lastData = 0, batteryAt = 0;
};

/** Lo que llega de un dispositivo. Se atiende fuera de la tarea del Bluetooth, que no puede esperar. */
struct Packet {
  uint32_t session;
  bool body;
  uint8_t size;
  /** Las dos horas: la real, para la medición, y la de encendido, para medir ratos. */
  double at, uptime;
  std::array<uint8_t, 64> data;
};

QueueHandle_t packets;
std::vector<Session> sessions;
uint32_t nextSession = 1;
/** Los que se acaban de soltar: un rato sin volver a conectar. */
std::map<std::string, double> waiting;
std::atomic<uint32_t> heartReadings{0};

// La tarea de la API pide la lista de lo cercano y espera a que esta la deje.
std::atomic<bool> nearbyWanted{false};
SemaphoreHandle_t nearbyReady;
std::vector<Seen> nearbyFound;

/** Como las da la Raspberry, en mayúsculas: es la misma dirección en las dos bases. */
std::string addressOf(const NimBLEAddress& address) {
  std::string text = address.toString();
  for (char& c : text) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
  return text;
}

std::optional<Kind> kindOf(const NimBLEAdvertisedDevice& device) {
  for (const auto& kind : vital::KINDS) {
    if (device.isAdvertisingService(NimBLEUUID(kind.service))) return kind.kind;
  }
  return std::nullopt;
}

/** La primera de estas características que tenga el dispositivo. */
NimBLERemoteCharacteristic* find(NimBLEClient* client, uint16_t service, uint16_t characteristic) {
  if (characteristic == 0) return nullptr;
  board::alive();  // cada paso puede tardar hasta 30 segundos
  auto* found = client->getService(NimBLEUUID(service));
  return found ? found->getCharacteristic(NimBLEUUID(characteristic)) : nullptr;
}

bool listen(const NimBLERemoteCharacteristic* characteristic, uint32_t session, bool body) {
  const auto onData = [session, body](NimBLERemoteCharacteristic*, uint8_t* data, size_t size, bool) {
    Packet packet{session, body, 0, board::now(), board::uptime(), {}};
    packet.size = static_cast<uint8_t>(std::min(size, packet.data.size()));
    std::copy_n(data, packet.size, packet.data.begin());
    xQueueSend(packets, &packet, 0);
  };
  board::alive();
  // Notificaciones o, si no las tiene, indicaciones (tensiómetros y básculas).
  return characteristic->subscribe(characteristic->canNotify(), onData);
}

void readBattery(const Session& session) {
  auto* level = find(session.client, vital::BATTERY_SERVICE, vital::BATTERY_LEVEL);
  if (!level || !level->canRead()) return;  // no todos la informan
  const NimBLEAttValue value = level->readValue();
  if (value.size() < 1) return;
  board::with([&](vital::Base& base) { base.onBattery(session.device.address, value[0]); });
}

bool subscribe(const Session& session) {
  const auto& info = vital::infoOf(session.device.kind);
  auto* measurement = find(session.client, info.service, info.characteristics[0]);
  if (!measurement) measurement = find(session.client, info.service, info.characteristics[1]);
  if (!measurement) return false;
  if (!listen(measurement, session.id, false)) {
    if (session.device.kind == Kind::Heart) return false;
    // Algunos tensiómetros exigen emparejarse antes.
    if (!session.client->secureConnection() || !listen(measurement, session.id, false)) return false;
  }
  if (session.device.kind == Kind::Glucose) {
    // Un glucómetro guarda sus lecturas: se le pide la última. Algunos solo envían al medir.
    auto* control = find(session.client, info.service, vital::RECORD_ACCESS_CONTROL_POINT);
    const uint8_t lastRecord[] = {0x01, 0x06};
    if (control && control->subscribe(false)) control->writeValue(lastRecord, sizeof lastRecord, true);
  }
  if (session.device.kind == Kind::Scale) {
    auto* body = find(session.client, vital::BODY_COMPOSITION_SERVICE, vital::BODY_COMPOSITION);
    if (!body) body = find(session.client, info.service, vital::BODY_COMPOSITION);
    if (body) listen(body, session.id, true);
  }
  return true;
}

void release(Session& session, bool sending) {
  const auto& device = session.device;
  if (session.client->isConnected()) session.client->disconnect();
  NimBLEDevice::deleteClient(session.client);
  board::with([&](vital::Base& base) {
    if (!session.last.empty() || !session.body.empty()) {
      base.onMeasurement(device.kind, device.address, session.last, session.body, sending, board::now());
    }
    base.disconnected(device.address);
  });
  waiting[device.address] = board::uptime() + (device.kind == Kind::Heart ? RETRY_SECONDS : COOLDOWN_SECONDS);
  say("Desconectado: %s", device.name.c_str());
}

void connect(const NimBLEAdvertisedDevice& advertised, const Seen& device) {
  Session session;
  session.id = nextSession++;
  session.device = device;
  session.client = NimBLEDevice::createClient();
  if (!session.client) return;
  session.client->setConnectTimeout(CONNECT_MILLISECONDS);
  board::with([&](vital::Base& base) { base.connected(device); });
  board::alive();
  const bool ok = session.client->connect(&advertised) && subscribe(session);
  board::alive();
  if (!ok) {
    say("No se ha podido conectar: %s", device.name.c_str());
    return release(session, false);
  }
  say("Conectado: %s", device.name.c_str());
  readBattery(session);
  session.started = session.lastData = session.batteryAt = board::uptime();
  sessions.push_back(std::move(session));
}

void handle(const Packet& packet) {
  const auto found = std::find_if(sessions.begin(), sessions.end(),
                                  [&](const Session& session) { return session.id == packet.session; });
  if (found == sessions.end()) return;
  Session& session = *found;
  const Bytes data(packet.data.begin(), packet.data.begin() + packet.size);
  if (packet.body) {
    if (vital::parseBodyComposition(data)) session.body = data;
    return;
  }
  session.lastData = packet.uptime;
  if (session.device.kind == Kind::Heart) {
    ++heartReadings;
    board::with([&](vital::Base& base) {
      base.onHeartData(session.device.address, data.data(), data.size(), packet.at);
    });
  } else if (vital::parse(session.device.kind, data)) {
    // De las que lleguen seguidas, la última: antes van las que tenía guardadas
    // o, en el pulsioxímetro, las de mientras se estabiliza.
    session.last = data;
  }
}

/** Atiende lo que ha llegado y suelta los dispositivos que ya han terminado. */
void attend() {
  board::alive();
  Packet packet;
  while (xQueueReceive(packets, &packet, 0)) handle(packet);
  // Después de lo recibido: si no, contaría en el minuto siguiente.
  board::with([](vital::Base& base) { base.tick(board::now()); });

  for (size_t i = 0; i < sessions.size();) {
    Session& session = sessions[i];
    const double now = board::uptime(), quiet = now - session.lastData;
    const bool heart = session.device.kind == Kind::Heart;
    const bool measured = !session.last.empty() || !session.body.empty();
    // También se suelta si en la web se quita.
    const bool wanted = board::with(
        [&](vital::Base& base) { return base.wanted(session.device.address, session.device.name); });
    const bool finished = heart ? quiet >= SILENCE_SECONDS
                                : quiet >= IDLE_SECONDS || (measured && (quiet >= SETTLED_SECONDS ||
                                                                         now - session.started >= STABLE_SECONDS));
    if (!session.client->isConnected() || !wanted || finished) {
      release(session, !heart && finished && quiet < SETTLED_SECONDS);
      sessions.erase(sessions.begin() + i);
      continue;
    }
    if (heart && now - session.batteryAt >= BATTERY_SECONDS) {
      session.batteryAt = now;
      readBattery(session);
    }
    ++i;
  }
}

/** Busca un rato, sin dejar de atender lo conectado. */
bool scan(uint32_t seconds) {
  auto* scanner = NimBLEDevice::getScan();
  scanner->clearResults();
  if (!scanner->start(seconds * 1000)) {
    say("No se ha podido buscar por Bluetooth");
    return false;
  }
  while (scanner->isScanning()) {
    attend();
    delay(100);
  }
  return true;
}

std::vector<std::pair<const NimBLEAdvertisedDevice*, Seen>> found() {
  std::vector<std::pair<const NimBLEAdvertisedDevice*, Seen>> devices;
  for (const auto* device : NimBLEDevice::getScan()->getResults()) {
    const auto kind = kindOf(*device);
    if (!kind) continue;  // no es de salud
    const std::string address = addressOf(device->getAddress());
    const std::string name = vital::cleanName(device->getName());
    devices.push_back({device, {*kind, address, name.empty() ? address : name}});
  }
  return devices;
}

void search() {
  if (!scan(SEARCH_SECONDS)) return;
  for (const auto& [advertised, device] : found()) {
    if (sessions.size() >= MAX_SESSIONS) break;
    const auto wait = waiting.find(device.address);
    if (wait != waiting.end() && board::uptime() < wait->second) continue;
    const bool wanted = board::with([&](vital::Base& base) {
      return base.wanted(device.address, device.name) && !base.isConnected(device.address);
    });
    if (wanted) connect(*advertised, device);
    attend();
  }
  std::erase_if(waiting, [](const auto& item) { return item.second < board::uptime(); });
}

void run(void*) {
  board::watchThisTask();
  double nextSearch = 0;
  while (true) {
    attend();
    if (nearbyWanted) {
      nearbyFound.clear();
      if (scan(NEARBY_SECONDS)) {
        for (auto& [_, device] : found()) nearbyFound.push_back(std::move(device));
      }
      nearbyWanted = false;
      xSemaphoreGive(nearbyReady);
    } else if (board::uptime() >= nextSearch && board::with([](vital::Base& base) { return base.searching(); })) {
      search();
      nextSearch = board::uptime() + SEARCH_PAUSE_SECONDS;
    }
    delay(200);
  }
}

}  // namespace

void begin() {
  packets = xQueueCreate(128, sizeof(Packet));
  nearbyReady = xSemaphoreCreateBinary();
  NimBLEDevice::init("");
  // Emparejarse sin clave, para los tensiómetros que lo piden.
  NimBLEDevice::setSecurityAuth(true, false, true);
  NimBLEDevice::setSecurityIOCap(BLE_HS_IO_NO_INPUT_OUTPUT);
  auto* scanner = NimBLEDevice::getScan();
  scanner->setActiveScan(true);  // el nombre suele venir en la respuesta
  // Escucha la mitad del tiempo: la otra es para la wifi, que usa la misma antena.
  scanner->setInterval(100);
  scanner->setWindow(50);
  xTaskCreatePinnedToCore(run, "bluetooth", 12 * 1024, nullptr, 2, nullptr, 1);
}

std::optional<std::vector<Seen>> nearby() {
  xSemaphoreTake(nearbyReady, 0);  // la de una petición anterior que no se esperó
  nearbyWanted = true;
  for (int i = 0; i < 60; ++i) {
    board::alive();
    if (xSemaphoreTake(nearbyReady, pdMS_TO_TICKS(1000))) return nearbyFound;
  }
  return std::nullopt;
}

uint32_t readings() { return heartReadings; }

}  // namespace bluetooth
