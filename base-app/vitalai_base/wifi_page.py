"""Las opciones de la base (hoy, la wifi): el mismo aspecto que la web de Vitalai, sin depender de internet.

Todo va dentro del propio HTML (estilos, logo e iconos) porque la base la sirve sin conexión.
Catalán o castellano, con el mismo selector ES/CA que la web.
"""

import html

# (catalán, castellano). Cada texto se muestra en el idioma elegido en la página.
TEXT = {
    "options": ("Opcions de la base", "Opciones de la base"),
    "options_intro": ("Tria què vols canviar.", "Elige qué quieres cambiar."),
    "gate_intro": ("Escriu el codi de la base per veure què pots canviar.", "Escribe el código de la base para ver qué puedes cambiar."),
    "enter": ("Entrar", "Entrar"),
    "wifi_option": ("Wifi", "Wifi"),
    "wifi_option_hint": ("Canvia la xarxa a la qual es connecta la base.", "Cambia la red a la que se conecta la base."),
    "exit": ("Sortir", "Salir"),
    "bye": ("Xarxa tancada", "Red cerrada"),
    "bye_hint": (
        "La base tanca la seva xarxa i torna a la wifi de sempre. Ja pots tornar a la teva wifi.",
        "La base cierra su red y vuelve a la wifi de siempre. Ya puedes volver a tu wifi.",
    ),
    "back": ("Enrere", "Atrás"),
    "title": ("Wifi de la base", "Wifi de la base"),
    "intro": ("Tria la wifi de la casa on estarà la base.", "Elige la wifi de la casa donde estará la base."),
    "code": ("Codi de la base", "Código de la base"),
    "code_hint": ("El veus a Vitalai: Configuració → Bases.", "Lo ves en Vitalai: Ajustes → Bases."),
    "ssid": ("Xarxa wifi", "Red wifi"),
    "choose": ("Tria una xarxa", "Elige una red"),
    "other_option": ("Una altra xarxa…", "Otra red…"),
    "other": ("Nom de la xarxa", "Nombre de la red"),
    "none": ("No s'ha trobat cap xarxa: escriu-ne el nom.", "No se ha encontrado ninguna red: escribe su nombre."),
    "password": ("Contrasenya", "Contraseña"),
    "send": ("Connectar", "Conectar"),
    "wrong": ("Codi incorrecte.", "Código incorrecto."),
    "locked": ("Massa intents. Espera uns minuts.", "Demasiados intentos. Espera unos minutos."),
    "failed": ("No s'ha pogut connectar. Revisa la contrasenya.", "No se ha podido conectar. Revisa la contraseña."),
    "missing": ("Falta el codi o la xarxa wifi.", "Falta el código o la red wifi."),
    "connecting": ("Connectant…", "Conectando…"),
    "connecting_hint": (
        "Espera un minut. Si la xarxa «Vitalai base» torna a aparèixer, no s'ha pogut connectar: "
        "connecta-t'hi un altre cop i veuràs el motiu. Si no apareix, ja està.",
        "Espera un minuto. Si la red «Vitalai base» vuelve a aparecer, no se ha podido conectar: "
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
.hint{margin:4px 0 0;font-size:12px;color:var(--muted)}
button{display:block;width:100%;height:44px;margin-top:24px;border:0;border-radius:6px;background:var(--primary);color:var(--on-primary);font:inherit;font-weight:600;cursor:pointer}
button:active{opacity:.9}
button.short{width:auto;min-width:96px;padding:0 20px}
.end{justify-content:flex-end}
button.exit{width:auto;min-width:96px;margin-left:auto;padding:0 20px;background:transparent;color:var(--fg);border:1px solid var(--input)}
.option{display:flex;gap:12px;align-items:center;padding:14px;border:1px solid var(--border);border-radius:10px;color:inherit;text-decoration:none}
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

CHEVRON = """<svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>"""

ALERT = """<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>"""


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


def page(networks: list[str], message: tuple[str, str] | str = "", connecting: bool = False,
         lang: str = "ca", menu: bool = False, bye: bool = False, gate: bool = False,
         key: str = "") -> str:
    """`gate`: pide el código; `menu`: la lista de opciones; si no, la de la wifi. `key`: la clave que
    se da al acertar el código y que llevan los enlaces y formularios."""
    with_key = f"&key={html.escape(key)}" if key else ""
    key_field = f'<input type="hidden" name="key" value="{html.escape(key)}">'
    is_options = menu or gate
    e = html.escape
    n = LANGS.index(lang)

    def t(key: str) -> str:
        return e(TEXT[key][n])

    switch = "".join(
        f'<a href="{"/" if is_options else "/wifi"}?lang={code}{with_key}"{" aria-current=\"true\"" if code == lang else ""}>{code.upper()}</a>'
        for code in ("es", "ca"))
    notice = f'<div class="error" role="alert">{ALERT}<div>{e(message[n])}</div></div>' if message else ""
    if gate:
        body = f"""<div class="head"><div><h1>{t('options')}</h1><p>{t('gate_intro')}</p></div></div>{notice}
<form method="post" action="/entrar"><input type="hidden" name="lang" value="{lang}">
<label>{t('code')}<input name="code" autocomplete="off" autocapitalize="characters" maxlength="12" required autofocus></label>
<p class="hint">{t('code_hint')}</p>
<div class="actions end"><button class="short exit" formaction="/salir" formnovalidate style="margin-left:0">{t('exit')}</button>
<button class="short">{t('enter')}</button></div></form>"""
    elif bye:
        body = f"""<div class="wait"><h1>{t('bye')}</h1><p>{t('bye_hint')}</p></div>"""
    elif menu:
        body = f"""<div class="head"><div><h1>{t('options')}</h1><p>{t('options_intro')}</p></div></div>
<a class="option" href="/wifi?lang={lang}{with_key}"><span class="icon">{WIFI}</span>
<span><strong>{t('wifi_option')}</strong><small>{t('wifi_option_hint')}</small></span>{CHEVRON}</a>
<form method="post" action="/salir"><input type="hidden" name="lang" value="{lang}"><button class="exit">{t('exit')}</button></form>"""
    elif connecting:
        body = f"""<div class="wait"><div class="spinner" role="status"></div>
<h1>{t('connecting')}</h1><p>{t('connecting_hint')}</p></div>"""
    else:
        options = "".join(f'<option value="{e(name)}">{e(name)}</option>' for name in networks)
        # Sin JavaScript el campo del nombre se ve siempre; con él, solo al elegir «otra red».
        chooser = (f"""<label>{t('ssid')}<select name="ssid"><option value="">{t('choose')}</option>{options}<option value="{OTHER}">{t('other_option')}</option></select></label>
<label id="other">{t('other')}<input name="other" autocomplete="off" autocapitalize="off" maxlength="32"></label>
<script>var s=document.querySelector("select[name=ssid]"),o=document.getElementById("other");
if(s&&o){{var f=function(){{o.hidden=s.value!=="{OTHER}"}};s.onchange=f;f()}}</script>"""
                   if networks else f"""<label>{t('ssid')}<input name="other" autocomplete="off" autocapitalize="off" maxlength="32" required></label>
<p class="hint">{t('none')}</p>""")
        body = f"""<div class="head"><span class="icon">{WIFI}</span><div><h1>{t('title')}</h1>
<p>{t('intro')}</p></div></div>{notice}
<form method="post" action="/conectar"><input type="hidden" name="lang" value="{lang}">{key_field}
{chooser}
<label>{t('password')}<input name="password" type="password" autocomplete="off" maxlength="63"></label>
<div class="actions end"><a class="back" href="/?lang={lang}{with_key}">{t('back')}</a><button class="short">{t('send')}</button></div></form>"""
    return f"""<!doctype html><html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Vitalai · {t('options' if menu else 'title')}</title><style>{STYLE}</style></head>
<body><main><div class="brand">{LOGO}<span class="word"><b>Vital</b><i>ai</i></span>
<nav class="lang" aria-label="Idioma">{switch}</nav></div>
<div class="card">{body}</div></main></body></html>"""
