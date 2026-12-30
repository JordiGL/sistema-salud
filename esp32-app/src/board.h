// Lo común a las tareas de la placa: la base compartida, la hora, el registro y los ajustes.
#pragma once
#include <Arduino.h>

#include <mutex>
#include <string>
#include <utility>
#include <vector>

#include "base.h"

namespace board {

// --- La base, que usan a la vez la tarea del Bluetooth y la de la API ---

extern vital::Base* base;
extern std::mutex baseLock;

/** Usa la base sin que otra tarea la toque. No se debe esperar nada dentro. */
template <typename F>
auto with(F&& use) {
  std::lock_guard<std::mutex> guard(baseLock);
  return use(*base);
}

// --- Hora y registro ---

/** Hora real, en segundos. Solo vale cuando `clockIsSynced()`. */
double now();
/** Segundos desde que se encendió: para medir ratos, que la hora puede cambiar de golpe. */
double uptime();
void startClock();
bool clockIsSynced();

/** Una línea por el cable USB. Nunca el token ni la contraseña de una wifi. */
void say(const char* format, ...) __attribute__((format(printf, 1, 2)));

/** Sigo vivo: si una tarea deja de decirlo dos minutos, la placa se reinicia. */
void alive();
void watchThisTask();
/** Espera sin que la placa crea que se ha colgado. */
void rest(uint32_t milliseconds);

// --- Ajustes: aparte de la cola, en la memoria de ajustes de la placa (NVS) ---

struct Wifi {
  std::string ssid, password;
};

std::string token();
void saveToken(const std::string& token);
/** Las wifis conocidas; la primera es la última que se puso. */
std::vector<Wifi> networks();
void saveNetwork(const Wifi& wifi);
/** La contraseña de la red «Vitalai base»: siempre la misma, aunque se vuelva a enlazar (va en la etiqueta). */
std::string networkPassword();
/** Todo menos la contraseña de su red, que está en la etiqueta de la caja. */
void forgetEverything();
/** Reinicios por un fallo desde que se instaló. */
uint32_t crashes();
void countCrash();

}  // namespace board
