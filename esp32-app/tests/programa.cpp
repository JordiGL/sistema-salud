// Ejecuta en el ordenador la lógica de la placa (lib/vital). Lo usa comparar.py: lee un caso por
// línea, en JSON, y escribe una línea con el resultado.
#include <ArduinoJson.h>

#include <filesystem>
#include <iostream>
#include <random>
#include <set>

#include "base.h"
#include "portal.h"
#include "text.h"

using namespace vital;
namespace fs = std::filesystem;

static Bytes bytes(const std::string& hex) {
  Bytes out;
  for (size_t i = 0; i + 1 < hex.size(); i += 2) out.push_back(std::stoi(hex.substr(i, 2), nullptr, 16));
  return out;
}

static Kind kindOf(const std::string& key) {
  for (const auto& kind : KINDS) {
    if (key == kind.key) return kind.kind;
  }
  throw std::runtime_error("tipo desconocido: " + key);
}

static uint32_t randomNumber() {
  static std::random_device device;
  return device();
}

struct Folder {
  std::string path = (fs::temp_directory_path() / ("vital" + std::to_string(randomNumber()))).string();
  Folder() { fs::create_directories(path); }
  ~Folder() { fs::remove_all(path); }
};

static void write(JsonVariant out, const std::optional<Values>& values) {
  if (!values) return;
  if (!values->bloodPressure.empty()) out["bloodPressure"] = values->bloodPressure;
  if (values->pulse) out["pulse"] = *values->pulse;
  if (values->spo2) out["spo2"] = *values->spo2;
  if (values->weight) out["weight"] = *values->weight;
  for (const auto& [key, value] : values->extra) out["values"][key] = value;
}

/** Una base entera: se le cuenta lo que pasa y se mira qué deja en la cola. */
static void runBase(JsonObjectConst in, JsonObject out) {
  Folder folder;
  Store store(folder.path, randomNumber);
  Base base(store);
  base.synced = in["synced"] | true;
  const JsonArray updates = out["updates"].to<JsonArray>(), restarts = out["restarts"].to<JsonArray>();
  const JsonArray asked = out["asked"].to<JsonArray>();
  int wifi = 0;
  for (const JsonObjectConst e : in["events"].as<JsonArrayConst>()) {
    const std::string op = e["op"], address = e["address"] | "", name = e["name"] | "";
    const double at = e["at"] | 0.0;
    if (op == "config") {
      std::string json;
      serializeJson(e["config"], json);
      base.apply(json, at);
    } else if (op == "connect") {
      base.connected({kindOf(e["kind"]), address, name});
    } else if (op == "disconnect") {
      base.disconnected(address);
    } else if (op == "heart") {
      const Bytes data = bytes(e["data"]);
      for (int i = 0; i < (e["seconds"] | 1); ++i) base.onHeartData(address, data.data(), data.size(), at + i);
    } else if (op == "tick") {
      base.tick(at);
    } else if (op == "measure") {
      base.onMeasurement(kindOf(e["kind"]), address, bytes(e["data"] | ""), bytes(e["body"] | ""),
                         e["sending"] | false, at);
    } else if (op == "auto") {
      base.autoUpdate(e["available"], e["hour"], at);
    } else if (op == "wanted") {
      asked.add(base.wanted(address, name));
      asked.add(base.searching());
    }
    if (base.updateRequested) updates.add(*base.updateRequested);
    if (base.restartRequested) restarts.add(*base.restartRequested);
    wifi += base.wifiRequested;
    base.updateRequested.reset();
    base.restartRequested.reset();
    base.wifiRequested = false;
  }
  out["wifi"] = wifi;
  const JsonArray queue = out["queue"].to<JsonArray>();
  for (auto batch = store.pending(); !batch.empty(); batch = store.pending()) {
    std::vector<std::string> ids;
    for (const auto& body : batch) {
      JsonDocument item;
      if (deserializeJson(item, body)) throw std::runtime_error("la cola no es JSON: " + body);
      ids.push_back(clientIdOf(body));
      if (item["clientId"] != ids.back()) throw std::runtime_error("identificador mal: " + body);
      queue.add(serialized(body));  // tal cual lo recibiría la API
    }
    store.remove(ids);
  }
}

static void run(JsonObjectConst in, JsonObject out) {
  const std::string op = in["op"];
  if (op == "heart") {
    const Bytes data = bytes(in["data"]);
    if (const auto reading = parseHeartRate(data.data(), data.size())) {
      out["bpm"] = reading->bpm;
      if (reading->contact) out["contact"] = *reading->contact; else out["contact"] = nullptr;
      out["usable"] = isUsable(*reading);
    }
  } else if (op == "parse") {
    const Bytes data = bytes(in["data"]);
    write(out["result"].to<JsonObject>(), parse(kindOf(in["kind"]), data));
    out["stamp"] = hasTimestamp(kindOf(in["kind"]), data);
  } else if (op == "body") {
    write(out["result"].to<JsonObject>(), parseBodyComposition(bytes(in["data"])));
  } else if (op == "page") {
    Portal portal;
    for (const JsonVariantConst name : in["networks"].as<JsonArrayConst>()) portal.networks.push_back(name);
    portal.current = in["current"] | "";
    portal.linked = in["linked"] | true;
    portal.notice = in["notice"] | "";
    portal.linking = in["linking"] | false;
    portal.code = in["code"] | "";
    out["html"] = portal.handle(in["method"], in["path"], in["accept"], in["body"]);
    out["leaving"] = portal.leaving;
    if (portal.pending) {
      out["pending"][0] = portal.pending->ssid;
      out["pending"][1] = portal.pending->password;
    } else {
      out["pending"] = nullptr;
    }
    out["code"] = portal.pendingCode;
    out["notice"] = portal.notice;
  } else if (op == "base") {
    runBase(in, out);
  } else if (op == "text") {
    const std::string text = in["text"];
    out["sha"] = sha256Hex(text);
    out["password"] = wifiPassword(text);
    out["iso"] = iso(in["at"]);
  }
}

// --- Lo que la Raspberry no tiene: la cola en archivos y los textos que llegan por Bluetooth ---

static int failures = 0;

static void check(bool ok, const char* what) {
  if (ok) return;
  ++failures;
  std::cerr << "FALLA: " << what << "\n";
}

static std::vector<std::string> idsOf(const std::vector<std::string>& batch) {
  std::vector<std::string> ids;
  for (const auto& body : batch) ids.push_back(clientIdOf(body));
  return ids;
}

static void ownTests() {
  {
    Folder folder;
    std::vector<std::string> sent;
    {
      Store store(folder.path, randomNumber);
      for (int i = 0; i < 250; ++i) store.add(i, 60 + i % 40, false, "Banda", "AA");
      check(store.size() == 250, "la cola cuenta lo que guarda");
      sent = idsOf(store.pending());
      check(sent.size() == 100, "un lote son 100 como mucho");
      store.add(999, 70, false, "Banda", "AA");
      check(idsOf(store.pending()) == sent, "lo nuevo no entra en el lote que se está enviando");
    }
    // Se va la luz: con la línea a medias de lo último que se escribía.
    std::string last;
    for (const auto& file : fs::directory_iterator(folder.path)) last = std::max(last, file.path().string());
    FILE* file = fopen(last.c_str(), "a");
    fputs("{\"clientId\":\"0000", file);
    fclose(file);

    Store store(folder.path, randomNumber);
    check(store.size() == 251, "al arrancar sigue todo en la cola, sin la línea a medias");
    check(idsOf(store.pending()) == sent, "y se envía lo mismo, con el mismo identificador");
    store.add(1000, 71, false, "Banda", "AA");
    store.remove({sent.begin(), sent.begin() + 99});
    check(idsOf(store.pending()) == std::vector<std::string>{sent[99]}, "lo no contestado se queda");
    store.remove({sent[99]});
    std::set<std::string> rest;
    for (auto batch = store.pending(); !batch.empty(); batch = store.pending()) {
      const auto ids = idsOf(batch);
      rest.insert(ids.begin(), ids.end());
      store.remove(ids);
    }
    check(rest.size() == 152, "no se pierde ni se repite ninguna");
    check(store.size() == 0 && store.pending().empty(), "y la cola queda vacía");
  }
  {
    Folder folder;
    Store store(folder.path, randomNumber);
    for (int i = 0; i < 10'050; ++i) store.add(i, 70, false, "Banda", "AA");
    check(store.size() <= 10'000 && store.size() > 9'900, "la cola tiene límite");
    JsonDocument first;
    deserializeJson(first, store.pending().front());
    check(first["createdAt"] == iso(100), "y se pierden las más antiguas");
  }
  {
    Folder folder;
    {
      Store store(folder.path, randomNumber);
      check(!store.isRepeated("a", 100, 60) && store.isRepeated("a", 130, 60), "repetido dentro del plazo");
      check(!store.isRepeated("a", 200, 60), "y no después");
    }
    Store store(folder.path, randomNumber);
    check(store.isRepeated("a", 230, 60), "se recuerda al reiniciar");
    for (int i = 0; i < 300; ++i) store.isRepeated("k" + std::to_string(i), 1000 + i, 60);
    check(store.isRepeated("k299", 1300, 60) && !store.isRepeated("a", 1300, 1e9), "se olvidan las más antiguas");
  }
  {
    Folder folder;
    Store store(folder.path, randomNumber);
    Base base(store);
    check(!base.apply("<html>error</html>", 0) && store.loadConfig().empty(), "lo que no es configuración se ignora");
    base.record("update", "2026-12-29T03:00:00.000Z", false, "0.1.0", "No \"arranca\"");
    base.connected({Kind::Heart, "AA:BB", "Banda"});
    base.onBattery("AA:BB", 80);
    base.onBattery("AA:BB", 200);
    JsonDocument body;
    deserializeJson(body, base.heartbeat({"0.1.0", "", "abcdefghjkmn"}, std::vector<Seen>{{Kind::Scale, "CC", "Báscula"}}));
    check(body["software"]["last"]["ok"] == false && body["software"]["last"]["message"] == "No \"arranca\"",
          "el aviso cuenta cómo salió la última orden");
    check(body["software"]["platform"] == "esp32", "dice qué placa es");
    check(body["software"]["available"].isNull() && body["software"]["networkPassword"] == "abcdefghjkmn",
          "la versión y la contraseña de su red");
    check(body["nearby"].size() == 2 && body["batteries"][0]["level"] == 80, "lo cercano, lo conectado y la batería");
  }
  const std::string password = randomPassword(randomNumber);
  check(password.size() == 12 && password.find_first_not_of("abcdefghjkmnpqrstuvwxyz") == std::string::npos &&
            password != randomPassword(randomNumber), "la contraseña de su red, al azar y con las letras de siempre");
  check(cleanName("Tensi\xC3\xB3metro\x01\n") == "Tensiómetro", "sin caracteres de control");
  check(cleanName("Ban\xFF\xC3") == "Ban", "sin UTF-8 roto");
  check(cleanName(std::string(80, 'a')).size() == 60, "60 letras como mucho");
  check(cleanName("😀😀😀", 4) == "😀😀", "un emoji cuenta por dos, como en la API");
  check(isNewer("0.10.0", "0.9.9") && !isNewer("0.1.0", "0.1.0") && !isNewer("0.1.0", "1.0.0"), "versiones");
  check(!isNewer("nada", "0.1.0") && !isNewer("", "0.1.0"), "una versión rara no es más nueva");
}

int main(int count, char**) {
  if (count > 1) {
    ownTests();
    std::cout << (failures ? "con fallos\n" : "bien\n");
    return failures ? 1 : 0;
  }
  std::string line;
  while (std::getline(std::cin, line)) {
    JsonDocument in, out;
    if (deserializeJson(in, line)) throw std::runtime_error("caso mal escrito");
    run(in.as<JsonObjectConst>(), out.to<JsonObject>());
    serializeJson(out, std::cout);
    std::cout << "\n";
  }
}
