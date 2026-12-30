#include "portal.h"

#include "text.h"
#include "wifi_page_text.h"

namespace vital {
namespace {

using namespace page_text;

/** Valor de la opción «otra red» de la lista. */
constexpr const char* OTHER = "__other__";

/** El idioma elegido y, si no, el del móvil (catalán si no se sabe, como la web). */
std::string pickLang(const std::string& chosen, const std::string& acceptLanguage = "") {
  if (chosen == "ca" || chosen == "es") return chosen;
  const std::string accept = lower(acceptLanguage);
  for (size_t start = 0; start <= accept.size();) {
    size_t end = accept.find(',', start);
    if (end == std::string::npos) end = accept.size();
    const std::string part = accept.substr(start, end - start);
    const std::string code = trim(part.substr(0, part.find(';'))).substr(0, 2);
    if (code == "ca" || code == "es") return code;
    start = end + 1;
  }
  return "ca";
}

std::string valueOf(const std::map<std::string, std::string>& form, const char* key) {
  const auto found = form.find(key);
  return found == form.end() ? "" : found->second;
}

}  // namespace

std::string Portal::handle(const std::string& method, const std::string& path, const std::string& acceptLanguage,
                           const std::string& body) {
  if (method != "POST") {
    const size_t mark = path.find('?');
    const auto query = parseForm(mark == std::string::npos ? "" : path.substr(mark + 1));
    const std::string lang = pickLang(valueOf(query, "lang"), acceptLanguage);
    return page(path.rfind("/wifi", 0) == 0 || failed ? View::Form : View::Menu, lang);
  }

  const auto form = parseForm(body);
  const std::string lang = pickLang(valueOf(form, "lang"));
  if (path.rfind("/salir", 0) == 0) {
    leaving = true;
    return page(View::Bye, lang);
  }
  failed = false;  // el del intento anterior ya se vio
  // Elegida de la lista o, con «otra red» (o sin lista), escrita a mano.
  const std::string chosen = trim(valueOf(form, "ssid"));
  const std::string ssid = chosen.empty() || chosen == OTHER ? trim(valueOf(form, "other")) : chosen;
  if (ssid.empty()) return page(View::Missing, lang);
  pending = Wifi{ssid, valueOf(form, "password")};
  return page(View::Connecting, lang);
}

std::string Portal::page(View view, const std::string& lang) const {
  const auto t = [&](std::string_view key) {
    const Text& text = TEXTS.at(key);
    return escapeHtml(lang == "es" ? text.es : text.ca);
  };
  const bool menu = view == View::Menu;
  const auto link = [&](const std::string& code, const char* label) {
    return std::string("<a href=\"") + (menu ? "/" : "/wifi") + "?lang=" + code + "\"" +
           (code == lang ? " aria-current=\"true\"" : "") + ">" + label + "</a>";
  };

  std::string body;
  if (view == View::Bye) {
    body = "<div class=\"wait\"><h1>" + t("bye") + "</h1><p>" + t("bye_hint") + "</p></div>";
  } else if (menu) {
    body = "<div class=\"head\"><div><h1>" + t("options") + "</h1><p>" + t("options_intro") + "</p></div></div>\n" +
           "<a class=\"option\" href=\"/wifi?lang=" + lang + "\"><span class=\"icon\">" + std::string(WIFI) +
           "</span>\n<span><strong>" + t("wifi_option") + "</strong><small>" + t("wifi_option_hint") +
           "</small></span>" + std::string(CHEVRON) +
           "</a>\n<form method=\"post\" action=\"/salir\"><input type=\"hidden\" name=\"lang\" value=\"" + lang +
           "\"><button class=\"exit\">" + t("exit") + "</button></form>";
  } else if (view == View::Connecting) {
    body = "<div class=\"wait\"><div class=\"spinner\" role=\"status\"></div>\n<h1>" + t("connecting") + "</h1><p>" +
           t("connecting_hint") + "</p></div>";
  } else {
    std::string chooser;
    if (networks.empty()) {
      chooser = "<label>" + t("ssid") +
                "<input name=\"other\" autocomplete=\"off\" autocapitalize=\"off\" maxlength=\"32\" required>"
                "</label>\n<p class=\"hint\">" + t("none") + "</p>";
    } else {
      chooser = "<label>" + t("ssid") + "<select name=\"ssid\"><option value=\"\">" + t("choose") + "</option>";
      for (const auto& network : networks) {
        const std::string name = escapeHtml(network);
        chooser += "<option value=\"" + name + "\">" + name + "</option>";
      }
      // Sin JavaScript el campo del nombre se ve siempre; con él, solo al elegir «otra red».
      chooser += std::string("<option value=\"") + OTHER + "\">" + t("other_option") +
                 "</option></select></label>\n<label id=\"other\">" + t("other") +
                 "<input name=\"other\" autocomplete=\"off\" autocapitalize=\"off\" maxlength=\"32\"></label>\n"
                 "<script>var s=document.querySelector(\"select[name=ssid]\"),o=document.getElementById(\"other\");\n"
                 "if(s&&o){var f=function(){o.hidden=s.value!==\"" + OTHER + "\"};s.onchange=f;f()}</script>";
    }
    const std::string notice = view == View::Missing ? t("missing") : failed ? t("failed") : "";
    body = "<div class=\"head\"><span class=\"icon\">" + std::string(WIFI) + "</span><div><h1>" + t("title") +
           "</h1>\n<p>" + t("intro") + "</p></div></div>" +
           (notice.empty() ? "" : "<div class=\"error\" role=\"alert\">" + std::string(ALERT) + "<div>" + notice +
                                      "</div></div>") +
           "\n<form method=\"post\" action=\"/conectar\"><input type=\"hidden\" name=\"lang\" value=\"" + lang +
           "\">\n" + chooser + "\n<label for=\"password\">" + t("password") + "</label>\n"
           "<div class=\"pass\"><input id=\"password\" name=\"password\" type=\"password\" autocomplete=\"off\" "
           "autocapitalize=\"off\" spellcheck=\"false\" maxlength=\"63\">\n"
           "<button type=\"button\" class=\"eye\" hidden aria-pressed=\"false\" aria-label=\"" + t("show") +
           "\" data-show=\"" + t("show") + "\" data-hide=\"" + t("hide") + "\">" + std::string(EYE) + "</button></div>\n" +
           std::string(EYE_SCRIPT) + "\n"
           "<div class=\"actions end\"><a class=\"back\" href=\"/?lang=" + lang + "\">" + t("back") +
           "</a><button class=\"short\">" + t("send") + "</button></div></form>";
  }
  return "<!doctype html><html lang=\"" + lang + "\"><head><meta charset=\"utf-8\">\n"
         "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
         "<meta name=\"color-scheme\" content=\"light dark\">\n<title>Vitalai · " +
         t(menu ? "options" : "title") + "</title><style>" + std::string(STYLE) + "</style></head>\n" +
         "<body><main><div class=\"brand\">" + std::string(LOGO) + "<span class=\"word\"><b>Vital</b><i>ai</i></span>\n" +
         "<nav class=\"lang\" aria-label=\"Idioma\">" + link("es", "ES") + link("ca", "CA") + "</nav></div>\n" +
         "<div class=\"card\">" + body + "</div></main></body></html>";
}

}  // namespace vital
