#include "http.h"

#include <Arduino.h>  // antes que las de Espressif: si no, chocan
#include <esp_crt_bundle.h>
#include <esp_http_client.h>

#include "board.h"

namespace http {
namespace {

/** Más que cualquier respuesta de la API. */
constexpr size_t MAX_BODY = 64 * 1024;

esp_err_t onEvent(esp_http_client_event_t* event) {
  auto& body = *static_cast<std::string*>(event->user_data);
  if (event->event_id == HTTP_EVENT_ON_CONNECTED || event->event_id == HTTP_EVENT_REDIRECT) body.clear();
  if (event->event_id == HTTP_EVENT_ON_DATA) {
    if (body.size() + event->data_len > MAX_BODY) return ESP_FAIL;
    body.append(static_cast<const char*>(event->data), event->data_len);
  }
  return ESP_OK;
}

}  // namespace

std::optional<Response> request(const std::string& url, const std::string& token, const std::string* body) {
  Response response{0, ""};
  esp_http_client_config_t config{};
  config.url = url.c_str();
  config.timeout_ms = 20'000;
  config.crt_bundle_attach = esp_crt_bundle_attach;
  config.event_handler = onEvent;
  config.user_data = &response.body;
  // GitHub contesta con direcciones muy largas.
  config.buffer_size = 4096;
  config.buffer_size_tx = 4096;
  const auto client = esp_http_client_init(&config);
  if (!client) return std::nullopt;

  const std::string authorization = "Bearer " + token;
  if (!token.empty()) esp_http_client_set_header(client, "Authorization", authorization.c_str());
  if (body) {
    esp_http_client_set_method(client, HTTP_METHOD_POST);
    esp_http_client_set_header(client, "Content-Type", "application/json");
    esp_http_client_set_post_field(client, body->data(), static_cast<int>(body->size()));
  }
  board::alive();
  const esp_err_t error = esp_http_client_perform(client);
  board::alive();
  response.status = esp_http_client_get_status_code(client);
  esp_http_client_cleanup(client);
  if (error != ESP_OK) {
    board::say("Sin conexión con el servidor: %s", esp_err_to_name(error));
    return std::nullopt;
  }
  return response;
}

}  // namespace http
