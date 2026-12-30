"""Las opciones de la base (la wifi y enlazarla): el mismo aspecto que la web de Vitalai, sin depender de internet.

Todo va dentro del propio HTML (estilos, logo e iconos) porque la base la sirve sin conexión.
Catalán o castellano, con el mismo selector ES/CA que la web.
"""

import html

# (catalán, castellano). Cada texto se muestra en el idioma elegido en la página.
TEXT = {
    "options": ("Opcions de la base", "Opciones de la base"),
    "options_intro": ("Tria què vols canviar.", "Elige qué quieres cambiar."),
    "wifi_option": ("Wifi", "Wifi"),
    "wifi_option_hint": ("Canvia la xarxa a la qual es connecta la base.", "Cambia la red a la que se conecta la base."),
    "link_option": ("Enllaçar", "Enlazar"),
    "link_option_hint": ("Torna-la a enllaçar amb un codi de la web.", "Vuelve a enlazarla con un código de la web."),
    "exit": ("Sortir", "Salir"),
    "bye": ("Xarxa tancada", "Red cerrada"),
    "bye_hint": (
        "La base tanca la seva xarxa i torna a la wifi de sempre. Ja pots tornar a la teva wifi.",
        "La base cierra su red y vuelve a la wifi de siempre. Ya puedes volver a tu wifi.",
    ),
    "back": ("Enrere", "Atrás"),
    "title": ("Wifi de la base", "Wifi de la base"),
    "intro": ("Tria la wifi de la casa on estarà la base.", "Elige la wifi de la casa donde estará la base."),
    "ssid": ("Xarxa wifi", "Red wifi"),
    "choose": ("Tria una xarxa", "Elige una red"),
    "other_option": ("Una altra xarxa…", "Otra red…"),
    "other": ("Nom de la xarxa", "Nombre de la red"),
    "none": ("No s'ha trobat cap xarxa: escriu-ne el nom.", "No se ha encontrado ninguna red: escribe su nombre."),
    "password": ("Contrasenya", "Contraseña"),
    "show": ("Veure el que has escrit", "Ver lo escrito"),
    "hide": ("Amagar el que has escrit", "Ocultar lo escrito"),
    "send": ("Connectar", "Conectar"),
    "failed": ("No s'ha pogut connectar. Revisa la contrasenya.", "No se ha podido conectar. Revisa la contraseña."),
    "missing": ("Falta la xarxa wifi.", "Falta la red wifi."),
    "connecting": ("Connectant…", "Conectando…"),
    "connecting_hint": (
        "Espera un minut. Si la xarxa «Vitalai base» torna a aparèixer, no s'ha pogut connectar: "
        "connecta-t'hi un altre cop i veuràs el motiu. Si no apareix, ja està.",
        "Espera un minuto. Si la red «Vitalai base» vuelve a aparecer, no se ha podido conectar: "
        "conéctate otra vez y verás el motivo. Si no aparece, ya está.",
    ),
    "link_title": ("Enllaçar la base", "Enlazar la base"),
    "link_intro": ("Escriu el codi que surt a la web, a Bases.", "Escribe el código que sale en la web, en Bases."),
    "link_wifi_intro": (
        "Tria la wifi de la casa i escriu el codi que surt a la web, a Bases.",
        "Elige la wifi de la casa y escribe el código que sale en la web, en Bases.",
    ),
    "link_same": ("Farà servir la wifi que ja té:", "Usará la wifi que ya tiene:"),
    "code": ("Codi", "Código"),
    "short_code": ("El codi té 8 lletres i números.", "El código tiene 8 letras y números."),
    "bad_code": (
        "El codi no val: pot haver caducat. Crea'n un altre a la web.",
        "El código no vale: puede haber caducado. Crea otro en la web.",
    ),
    "no_api": (
        "Ara mateix no es pot enllaçar. Torna-ho a provar d'aquí a una estona.",
        "Ahora mismo no se puede enlazar. Vuelve a probar dentro de un rato.",
    ),
    "linking": ("Enllaçant…", "Enlazando…"),
    "linking_hint": (
        "Espera un minut. Si la xarxa «Vitalai base» torna a aparèixer, no s'ha pogut: "
        "connecta-t'hi un altre cop i veuràs el motiu. Si no apareix, ja està.",
        "Espera un minuto. Si la red «Vitalai base» vuelve a aparecer, no se ha podido: "
        "conéctate otra vez y verás el motivo. Si no aparece, ya está.",
    ),
}

# Los colores y formas de web-app/src/app/globals.css (claro y oscuro según el móvil).
STYLE = """
:root{--bg:#f8fafc;--fg:#0f172a;--card:#fff;--border:#cbd5e1;--input:#a9b6c8;--muted:#5b697e;--soft:#f1f5f9;
--primary:#2563eb;--on-primary:#fff;--from:#2563eb;--to:#0e7490;--bad:#b91c1c;--bad-bg:#fef2f2}
@media (prefers-color-scheme:dark){:root{--bg:#020617;--fg:#f8fafc;--card:#121c30;--border:#2c3a54;--input:#45556f;
--muted:#94a3b8;--soft:#25324a;--bad:#f87171;--bad-bg:#2a1620}}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;min-height:100vh;background:var(--bg);color:var(--fg);font:16px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:440px;margin:0 auto;padding:24px 16px 40px}
.brand{display:flex;align-items:center;gap:8px;margin:8px 0 20px}
.lang{display:flex;margin-left:auto;border:1px solid var(--border);border-radius:8px;overflow:hidden;font-size:13px;font-weight:600}
.lang a{padding:6px 10px;color:var(--muted);text-decoration:none}
.lang a[aria-current]{background:var(--primary);color:var(--on-primary)}
.brand svg{width:36px;height:36px}
.word{font-size:24px;font-weight:900;letter-spacing:-.05em;display:flex;align-items:center}
.word b{background:linear-gradient(90deg,var(--from),var(--to));-webkit-background-clip:text;background-clip:text;color:transparent}
.word i{margin-left:4px;padding:4px 6px;border-radius:4px;background:var(--to);color:#fff;font-size:14px;font-style:normal;font-weight:700;line-height:1}
.card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px;box-shadow:0 1px 3px rgba(15,23,42,.08)}
.head{display:flex;gap:12px;align-items:flex-start;margin-bottom:16px}
.icon{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:10px;background:color-mix(in srgb,var(--primary) 12%,transparent);color:var(--primary)}
.icon svg{width:20px;height:20px}
h1{margin:0;font-size:18px;line-height:1.3}
.head p{margin:2px 0 0;font-size:14px}
label{display:block;margin-top:16px;font-size:14px;font-weight:500}
input,select{display:block;width:100%;height:42px;margin-top:6px;padding:0 12px;border:1px solid var(--input);border-radius:6px;background:var(--bg);color:var(--fg);font:inherit;font-size:16px}
input:focus,select:focus{outline:2px solid var(--primary);outline-offset:1px}
.pass{position:relative}
.pass input{padding-right:46px}
.eye{position:absolute;right:0;bottom:0;display:grid;place-items:center;width:44px;height:42px;margin:0;padding:0;background:transparent;color:var(--muted)}
.eye svg{width:18px;height:18px}
.eye .off,.eye[aria-pressed="true"] .on{display:none}
.eye[aria-pressed="true"] .off{display:block}
/* La flecha, separada del borde como en los selectores de la web: la del sistema no se puede mover. */
select{-webkit-appearance:none;appearance:none;padding-right:40px;background:var(--bg) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center/16px}
.hint{margin:4px 0 0;font-size:12px;color:var(--muted)}
.note{margin:12px 0 0;font-size:14px;color:var(--muted)}
.code{font-family:ui-monospace,Consolas,monospace;letter-spacing:.05em}
button{display:block;width:100%;height:44px;margin-top:24px;border:0;border-radius:6px;background:var(--primary);color:var(--on-primary);font:inherit;font-weight:600;cursor:pointer}
button:active{opacity:.9}
button.short{width:auto;min-width:96px;padding:0 20px}
.end{justify-content:flex-end}
button.exit{width:auto;min-width:96px;margin-left:auto;padding:0 20px;background:transparent;color:var(--fg);border:1px solid var(--input)}
.option{display:flex;gap:12px;align-items:center;padding:14px;border:1px solid var(--border);border-radius:10px;color:inherit;text-decoration:none}
.option+.option{margin-top:12px}
.option:active{background:var(--soft)}
.option strong{display:block}
.option small{color:var(--muted);font-size:13px}
.option .go{margin-left:auto;flex:none;width:20px;height:20px;color:var(--muted)}
.actions{display:flex;gap:12px;margin-top:24px}
.actions button,.actions a{margin-top:0}
.back{display:grid;place-items:center;flex:none;min-width:96px;padding:0 20px;height:44px;border:1px solid var(--input);border-radius:6px;color:var(--fg);font-weight:600;text-decoration:none}
.back:active{background:var(--soft)}
.error{display:flex;gap:10px;margin:0 0 4px;padding:12px;border:1px solid var(--bad);border-radius:10px;background:var(--bad-bg);color:var(--bad);font-size:14px}
.error svg{flex:none;width:18px;height:18px;margin-top:2px}
.wait{text-align:center;padding:12px 0}
.spinner{width:36px;height:36px;margin:4px auto 16px;border:3px solid var(--soft);border-top-color:var(--primary);border-radius:50%;animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.wait p{margin:12px 0 0;font-size:14px}
"""

LOGO = """<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#2563eb"/><stop offset="100%" stop-color="#0e7490"/></linearGradient></defs>
<path d="M2 12h3l2-3 3 10 4-14 3 7h5" stroke="url(#g)"/></svg>"""

WIFI = """<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/></svg>"""

LINK = """<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><path d="M8 12h8"/></svg>"""

CHEVRON = """<svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>"""

ALERT = """<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>"""


EYE = """<svg class="on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/></svg>
<svg class="off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.73 5.08a10.74 10.74 0 0 1 11.21 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49"/><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24"/><path d="M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14"/><path d="m2 2 20 20"/></svg>"""


# El botón sale escondido: sin JavaScript no haría nada.
EYE_SCRIPT = """<script>var p=document.getElementById("password"),b=document.querySelector(".eye");
if(p&&b){b.hidden=false;b.onclick=function(){var v=p.type==="password";p.type=v?"text":"password";b.setAttribute("aria-pressed",v);b.setAttribute("aria-label",v?b.getAttribute("data-hide"):b.getAttribute("data-show"))}}</script>"""


LANGS = ("ca", "es")
#: Valor de la opción «otra red» de la lista.
OTHER = "__other__"


def pick_lang(chosen: str | None, accept_language: str = "") -> str:
    """El idioma elegido y, si no, el del móvil (catalán si no se sabe, como la web)."""
    if chosen in LANGS:
        return chosen
    for part in accept_language.lower().split(","):
        code = part.split(";")[0].strip()[:2]
        if code in LANGS:
            return code
    return "ca"


def page(view: str, lang: str = "ca", networks: list[str] | tuple = (), notice: str = "", linked: bool = True,
         current: str = "", code: str = "") -> str:
    """`view`: menu, wifi, link, connecting, linking o bye. `notice`: el texto (de TEXT) de lo que ha ido mal.

    `current`: la wifi que ya tiene, con la que se enlaza sin preguntar por otra. Sin enlazar no hay menú al que volver.
    """
    e = html.escape
    n = LANGS.index(lang)

    def t(key: str) -> str:
        return e(TEXT[key][n])

    own_path = {"menu": "/menu", "link": "/enlazar", "linking": "/enlazar"}.get(view, "/wifi")
    switch = "".join(
        f'<a href="{own_path}?lang={each}"{" aria-current=\"true\"" if each == lang else ""}>{each.upper()}</a>'
        for each in ("es", "ca"))
    alert = f'<div class="error" role="alert">{ALERT}<div>{t(notice)}</div></div>' if notice else ""
    back = f'<a class="back" href="/menu?lang={lang}">{t("back")}</a>' if linked else ""

    def wifi_fields() -> str:
        options = "".join(f'<option value="{e(name)}">{e(name)}</option>' for name in networks)
        # Sin JavaScript el campo del nombre se ve siempre; con él, solo al elegir «otra red».
        chooser = (f"""<label>{t('ssid')}<select name="ssid"><option value="">{t('choose')}</option>{options}<option value="{OTHER}">{t('other_option')}</option></select></label>
<label id="other">{t('other')}<input name="other" autocomplete="off" autocapitalize="off" maxlength="32"></label>
<script>var s=document.querySelector("select[name=ssid]"),o=document.getElementById("other");
if(s&&o){{var f=function(){{o.hidden=s.value!=="{OTHER}"}};s.onchange=f;f()}}</script>"""
                   if networks else f"""<label>{t('ssid')}<input name="other" autocomplete="off" autocapitalize="off" maxlength="32" required></label>
<p class="hint">{t('none')}</p>""")
        return f"""{chooser}
<label for="password">{t('password')}</label>
<div class="pass"><input id="password" name="password" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="63">
<button type="button" class="eye" hidden aria-pressed="false" aria-label="{t('show')}" data-show="{t('show')}" data-hide="{t('hide')}">{EYE}</button></div>
{EYE_SCRIPT}"""

    if view == "bye":
        body = f"""<div class="wait"><h1>{t('bye')}</h1><p>{t('bye_hint')}</p></div>"""
    elif view == "menu":
        body = f"""<div class="head"><div><h1>{t('options')}</h1><p>{t('options_intro')}</p></div></div>
<a class="option" href="/wifi?lang={lang}"><span class="icon">{WIFI}</span>
<span><strong>{t('wifi_option')}</strong><small>{t('wifi_option_hint')}</small></span>{CHEVRON}</a>
<a class="option" href="/enlazar?lang={lang}"><span class="icon">{LINK}</span>
<span><strong>{t('link_option')}</strong><small>{t('link_option_hint')}</small></span>{CHEVRON}</a>
<form method="post" action="/salir"><input type="hidden" name="lang" value="{lang}"><button class="exit">{t('exit')}</button></form>"""
    elif view in ("connecting", "linking"):
        body = f"""<div class="wait"><div class="spinner" role="status"></div>
<h1>{t(view)}</h1><p>{t(view + '_hint')}</p></div>"""
    elif view == "link":
        same = f"""\n<p class="note">{t('link_same')} <b>{e(current)}</b>.</p>""" if current else ""
        body = f"""<div class="head"><span class="icon">{LINK}</span><div><h1>{t('link_title')}</h1>
<p>{t('link_intro' if current else 'link_wifi_intro')}</p></div></div>{alert}
<form method="post" action="/enlazar"><input type="hidden" name="lang" value="{lang}">
{'' if current else wifi_fields()}
<label>{t('code')}<input class="code" name="code" value="{e(code)}" placeholder="XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required></label>{same}
<div class="actions end">{back}<button class="short">{t('link_option')}</button></div></form>"""
    else:
        body = f"""<div class="head"><span class="icon">{WIFI}</span><div><h1>{t('title')}</h1>
<p>{t('intro')}</p></div></div>{alert}
<form method="post" action="/conectar"><input type="hidden" name="lang" value="{lang}">
{wifi_fields()}
<div class="actions end">{back}<button class="short">{t('send')}</button></div></form>"""
    title = {"menu": "options", "link": "link_title", "linking": "link_title"}.get(view, "title")
    return f"""<!doctype html><html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Vitalai · {t(title)}</title><style>{STYLE}</style></head>
<body><main><div class="brand">{LOGO}<span class="word"><b>Vital</b><i>ai</i></span>
<nav class="lang" aria-label="Idioma">{switch}</nav></div>
<div class="card">{body}</div></main></body></html>"""
