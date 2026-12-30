#include "portal.h"

#include <algorithm>

#include "text.h"
#include "wifi_page_text.h"

namespace vital {
namespace {

using namespace page_text;

/** Valor de la opción «otra red» de la lista. */
constexpr const char* OTHER = "__other__";
/** Las letras de un código de enlace, sin contar el guion. */
constexpr int CODE_LENGTH = 8;
constexpr size_t MAX_CODE = 12;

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

Portal::View Portal::viewOf(const std::string& path) const {
  if (!linked) return View::Link;
  if (path.starts_with("/menu")) return View::Menu;
  if (path.starts_with("/wifi")) return View::Wifi;
  if (path.starts_with("/enlazar")) return View::Link;
  // Cualquier otra dirección: el fallo que haya que enseñar o, si no, las opciones.
  return notice.empty() ? View::Menu : linking ? View::Link : View::Wifi;
}

std::string Portal::handle(const std::string& method, const std::string& path, const std::string& acceptLanguage,
                           const std::string& body) {
  if (method != "POST") {
    const size_t mark = path.find('?');
    const auto query = parseForm(mark == std::string::npos ? "" : path.substr(mark + 1));
    return show(viewOf(path), pickLang(valueOf(query, "lang"), acceptLanguage));
  }
  const auto form = parseForm(body);
  if (path.starts_with("/salir")) {
    leaving = true;
    return show(View::Bye, pickLang(valueOf(form, "lang")));
  }
  return submit(form, path.starts_with("/enlazar"));
}

/** Lo que llega del formulario de la wifi o del de enlazar. */
std::string Portal::submit(const std::map<std::string, std::string>& form, bool toLink) {
  notice.clear();  // el del intento anterior ya se vio
  linking = toLink;
  const std::string lang = pickLang(valueOf(form, "lang"));
  // Elegida de la lista o, con «otra red» (o sin lista), escrita a mano.
  const std::string chosen = trim(valueOf(form, "ssid"));
  const std::string ssid = chosen.empty() || chosen == OTHER ? trim(valueOf(form, "other")) : chosen;
  const auto isCode = [](char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'); };
  if (linking) code = trim(valueOf(form, "code")).substr(0, MAX_CODE);
  if (ssid.empty() && !(linking && !current.empty())) {
    notice = "missing";
  } else if (linking && std::count_if(code.begin(), code.end(), isCode) != CODE_LENGTH) {
    notice = "short_code";
  }
  if (!notice.empty()) return show(linking ? View::Link : View::Wifi, lang);
  pending.reset();
  if (!ssid.empty()) pending = Wifi{ssid, valueOf(form, "password")};
  pendingCode = linking ? code : "";
  return show(linking ? View::Linking : View::Connecting, lang);
}

std::string Portal::show(View view, const std::string& lang) const {
  const auto t = [&](std::string_view key) {
    const Text& text = TEXTS.at(key);
    return escapeHtml(lang == "es" ? text.es : text.ca);
  };
  const bool menu = view == View::Menu, link = view == View::Link || view == View::Linking;
  const auto language = [&](const std::string& each, const char* label) {
    return std::string("<a href=\"") + (menu ? "/menu" : link ? "/enlazar" : "/wifi") + "?lang=" + each + "\"" +
           (each == lang ? " aria-current=\"true\"" : "") + ">" + label + "</a>";
  };
  const std::string alert =
      !notice.empty() && view == (linking ? View::Link : View::Wifi)
          ? "<div class=\"error\" role=\"alert\">" + std::string(ALERT) + "<div>" + t(notice) + "</div></div>"
          : "";
  const std::string back =
      linked ? "<a class=\"back\" href=\"/menu?lang=" + lang + "\">" + t("back") + "</a>" : std::string();
  const std::string hiddenLang = "<input type=\"hidden\" name=\"lang\" value=\"" + lang + "\">";
  const auto option = [&](const char* path, std::string_view icon, const std::string& key) {
    return std::string("<a class=\"option\" href=\"") + path + "?lang=" + lang + "\"><span class=\"icon\">" +
           std::string(icon) + "</span>\n<span><strong>" + t(key) + "</strong><small>" + t(key + "_hint") +
           "</small></span>" + std::string(CHEVRON) + "</a>\n";
  };
  const auto head = [&](std::string_view icon, const char* title, const char* intro) {
    return "<div class=\"head\"><span class=\"icon\">" + std::string(icon) + "</span><div><h1>" + t(title) +
           "</h1>\n<p>" + t(intro) + "</p></div></div>" + alert;
  };
  const auto wifiFields = [&] {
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
    return chooser + "\n<label for=\"password\">" + t("password") + "</label>\n"
           "<div class=\"pass\"><input id=\"password\" name=\"password\" type=\"password\" autocomplete=\"off\" "
           "autocapitalize=\"off\" spellcheck=\"false\" maxlength=\"63\">\n"
           "<button type=\"button\" class=\"eye\" hidden aria-pressed=\"false\" aria-label=\"" + t("show") +
           "\" data-show=\"" + t("show") + "\" data-hide=\"" + t("hide") + "\">" + std::string(EYE) + "</button></div>\n" +
           std::string(EYE_SCRIPT);
  };
  const auto actions = [&](const char* send) {
    return "\n<div class=\"actions end\">" + back + "<button class=\"short\">" + t(send) + "</button></div></form>";
  };

  std::string body;
  if (view == View::Bye) {
    body = "<div class=\"wait\"><h1>" + t("bye") + "</h1><p>" + t("bye_hint") + "</p></div>";
  } else if (menu) {
    body = "<div class=\"head\"><div><h1>" + t("options") + "</h1><p>" + t("options_intro") + "</p></div></div>\n" +
           option("/wifi", WIFI, "wifi_option") + option("/enlazar", LINK, "link_option") +
           "<form method=\"post\" action=\"/salir\">" + hiddenLang + "<button class=\"exit\">" + t("exit") +
           "</button></form>";
  } else if (view == View::Connecting || view == View::Linking) {
    const std::string key = link ? "linking" : "connecting";
    body = "<div class=\"wait\"><div class=\"spinner\" role=\"status\"></div>\n<h1>" + t(key) + "</h1><p>" +
           t(key + "_hint") + "</p></div>";
  } else if (link) {
    body = head(LINK, "link_title", current.empty() ? "link_wifi_intro" : "link_intro") +
           "\n<form method=\"post\" action=\"/enlazar\">" + hiddenLang + "\n" +
           (current.empty() ? wifiFields() : std::string()) + "\n<label>" + t("code") +
           "<input class=\"code\" name=\"code\" value=\"" + escapeHtml(code) +
           "\" placeholder=\"XXXX-XXXX\" autocomplete=\"off\" autocapitalize=\"characters\" spellcheck=\"false\" "
           "maxlength=\"12\" required></label>" +
           (current.empty() ? ""
                            : "\n<p class=\"note\">" + t("link_same") + " <b>" + escapeHtml(current) + "</b>.</p>") +
           actions("link_option");
  } else {
    body = head(WIFI, "title", "intro") + "\n<form method=\"post\" action=\"/conectar\">" + hiddenLang + "\n" +
           wifiFields() + actions("send");
  }
  return "<!doctype html><html lang=\"" + lang + "\"><head><meta charset=\"utf-8\">\n"
         "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
         "<meta name=\"color-scheme\" content=\"light dark\">\n<title>Vitalai · " +
         t(menu ? "options" : link ? "link_title" : "title") + "</title><style>" + std::string(STYLE) +
         "</style></head>\n" + "<body><main><div class=\"brand\">" + std::string(LOGO) +
         "<span class=\"word\"><b>Vital</b><i>ai</i></span>\n" + "<nav class=\"lang\" aria-label=\"Idioma\">" +
         language("es", "ES") + language("ca", "CA") + "</nav></div>\n" + "<div class=\"card\">" + body +
         "</div></main></body></html>";
}

}  // namespace vital
