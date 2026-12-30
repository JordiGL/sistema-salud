// Las decisiones de la base, sin Bluetooth ni red: qué se lee, qué se guarda y qué órdenes se
// atienden. Como la clase `Base` de base-app/vitalai_base/__main__.py.
#pragma once
#include <map>
#include <optional>
#include <string>
#include <vector>

#include "config.h"
#include "health.h"
#include "monitor.h"
#include "store.h"
#include "oximeter_stream.h"

namespace vital {

/** Un dispositivo de salud que se anuncia cerca. */
struct Seen {
  Kind kind;
  std::string address, name;
};

/** Lo que se cuenta del programa en cada aviso. */
struct Software {
  std::string version, available;
  /** La de su red «Vitalai base»: la web la enseña. */
  std::string networkPassword;
};

class Base {
 public:
  explicit Base(Store& store);

  /** La configuración que llega de la API. false: no lo es, y se sigue con la que había. */
  bool apply(const std::string& json, double now);

  /** Solo se lee lo que se haya añadido en la web. */
  bool wanted(const std::string& address, const std::string& name) const;
  /** Si falta por conectar algo de lo añadido. */
  bool searching() const;

  void connected(const Seen& device);
  void disconnected(const std::string& address);
  bool isConnected(const std::string& address) const { return connected_.count(address) > 0; }

  void onHeartData(const std::string& address, const uint8_t* data, size_t size, double now);
  /**
   * La medición final de los demás dispositivos (y la composición corporal de una báscula).
   * `sending`: se ha soltado cuando aún enviaba (un pulsioxímetro que se deja puesto).
   */
  void onMeasurement(Kind kind, const std::string& address, const Bytes& data, const Bytes& body, bool sending,
                     double now);
  void onBattery(const std::string& address, int level);
  /** Cierra los minutos de la vigilancia aunque no lleguen lecturas. */
  void tick(double now);

  /** Con la actualización automática, la pide de madrugada y una sola vez por versión. */
  void autoUpdate(const std::string& available, int hour, double now);

  /** El cuerpo de «sigo viva». `nearby` vacío: no se ha podido buscar. */
  std::string heartbeat(const Software& software, const std::optional<std::vector<Seen>>& nearby) const;
  /** Apunta cómo salió una orden, para contarlo en el próximo aviso. */
  void record(const std::string& kind, const std::string& at, bool ok, const std::string& version,
              const std::string& message = "");

  Store& store;
  /** Hasta que no se sabe la hora no se guarda nada. */
  bool synced = false;
  /** Pedidos desde la web: la fecha de la orden. */
  std::optional<std::string> updateRequested, restartRequested;
  bool wifiRequested = false;

 private:
  std::string nameOf(const std::string& address) const;
  void save(const std::string& address, const std::vector<Measurement>& measurements);
  void obey(const Command& command, double now);

  Config config_;
  std::map<std::string, Seen> connected_;
  std::map<std::string, std::string> names_;
  std::map<std::string, Monitor> monitors_;
  std::map<std::string, Stream> streams_;
  std::map<std::string, int> batteries_;
  std::optional<double> lastReading_;
};

}  // namespace vital
