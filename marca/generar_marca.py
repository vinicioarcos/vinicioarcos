"""Genera el kit de marca de ARCDATA: logos, tokens y manual en PDF.

Uso:  python generar_marca.py
Requiere: fonttools, playwright (Chromium) y la familia Lato instalada.
"""
import base64
import os
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).parent
FUENTES = Path(os.environ.get("LATO_DIR", "/usr/share/fonts/truetype/lato"))
CHROMIUM = "/opt/pw-browsers/chromium"

NEGRO, BLANCO, NARANJA, AMARILLO = "#000000", "#FFFFFF", "#FF6A00", "#FFC000"
# Apoyos propuestos (no estaban en el encargo)
NARANJA_OSCURO, GRAFITO, GRIS = "#B34700", "#14171A", "#8A939B"


# ---------- Utilidades ----------
def luminancia(hex_):
    canales = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in canales]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contraste(a, b):
    alto, bajo = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (alto + 0.05) / (bajo + 0.05)


def texto_a_path(texto, peso, tam, x, y, color, tracking=0.0):
    """Convierte texto en trazados (el SVG no depende de tener Lato instalada)."""
    fuente = TTFont(FUENTES / f"Lato-{peso}.ttf")
    glifos, mapa = fuente.getGlyphSet(), fuente.getBestCmap()
    escala = tam / fuente["head"].unitsPerEm
    partes, avance = [], x
    for letra in texto:
        nombre = mapa[ord(letra)]
        pluma = SVGPathPen(glifos)
        glifos[nombre].draw(pluma)
        partes.append(f'<path fill="{color}" transform="translate({avance:.2f},{y}) '
                      f'scale({escala:.5f},{-escala:.5f})" d="{pluma.getCommands()}"/>')
        avance += glifos[nombre].width * escala + tracking
    return "".join(partes), avance - x


# ---------- Logo ----------
# Isotipo "monograma": ficha redondeada con una A geométrica y un dato en su interior.
# En las versiones monocromas la A y el dato se calan (son transparentes).
def isotipo(ficha, nodo, x=0, y=0, escala=1.0):
    def letra(color):
        return (f'<path d="M28 94 L60 26 L92 94" fill="none" stroke="{color}" stroke-width="14" '
                f'stroke-linecap="round" stroke-linejoin="round"/>')

    def cuadro(relleno, extra=""):
        return f'<rect x="4" y="4" width="112" height="112" rx="28" fill="{relleno}"{extra}/>'

    if ficha == nodo:
        cuerpo = (f'<mask id="calado" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">'
                  f'{cuadro("#fff")}{letra("#000")}<circle cx="60" cy="82" r="10" fill="#000"/></mask>'
                  + cuadro(ficha, ' mask="url(#calado)"'))
    else:
        cuerpo = cuadro(ficha) + letra(NEGRO) + f'<circle cx="60" cy="82" r="10" fill="{nodo}"/>'
    return f'<g transform="translate({x},{y}) scale({escala})">{cuerpo}</g>'


def logotipo(x, y, tam, c_max, c_data):
    a, w1 = texto_a_path("ARC", "Black", tam, x, y, c_max)
    b, w2 = texto_a_path("DATA", "Light", tam, x + w1 + 1, y, c_data)
    return a + b, w1 + w2 + 1


def svg(ancho, alto, cuerpo, fondo=None):
    rect = f'<rect width="100%" height="100%" fill="{fondo}"/>' if fondo else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ancho:.0f} {alto:.0f}" '
            f'width="{ancho:.0f}" height="{alto:.0f}">{rect}{cuerpo}</svg>')


def horizontal(c_linea, c_nodo, c_max, c_data, fondo=None):
    marca, w = logotipo(150, 89, 72, c_max, c_data)
    return svg(150 + w + 24, 128, isotipo(c_linea, c_nodo, 14, 4) + marca, fondo)


def vertical(c_linea, c_nodo, c_max, c_data, fondo=None):
    _, w = logotipo(0, 0, 72, c_max, c_data)
    ancho = w + 60
    marca, _ = logotipo(30, 278, 72, c_max, c_data)
    return svg(ancho, 310, isotipo(c_linea, c_nodo, ancho / 2 - 90, 30, 1.5) + marca, fondo)


def simbolo(c_linea, c_nodo, fondo=None):
    return svg(160, 160, isotipo(c_linea, c_nodo, 20, 20), fondo)


VERSIONES = {  # nombre: (línea, nodo, "ARC", "DATA", fondo)
    "negativo": (NARANJA, AMARILLO, BLANCO, NARANJA, NEGRO),
    "transparente_oscuro": (NARANJA, AMARILLO, BLANCO, NARANJA, None),
    "positivo": (NARANJA, AMARILLO, NEGRO, NARANJA_OSCURO, None),
    "mono_blanco": (BLANCO, BLANCO, BLANCO, BLANCO, None),
    "mono_negro": (NEGRO, NEGRO, NEGRO, NEGRO, None),
}


def construir_logos():
    carpeta = RAIZ / "logos"
    carpeta.mkdir(exist_ok=True)
    logos = {}
    for nombre, (l, n, m, d, f) in VERSIONES.items():
        logos[f"horizontal_{nombre}"] = horizontal(l, n, m, d, f)
        logos[f"vertical_{nombre}"] = vertical(l, n, m, d, f)
        logos[f"simbolo_{nombre}"] = simbolo(l, n, f)
    for nombre, codigo in logos.items():
        (carpeta / f"{nombre}.svg").write_text(codigo, encoding="utf-8")
    # Icono de pestaña para la web: el símbolo sin márgenes
    icono = svg(120, 120, isotipo(NARANJA, AMARILLO))
    (carpeta / "favicon.svg").write_text(icono, encoding="utf-8")
    return logos


def construir_tokens():
    colores = {"negro": NEGRO, "blanco": BLANCO, "naranja": NARANJA, "amarillo": AMARILLO,
               "naranja-oscuro": NARANJA_OSCURO, "grafito": GRAFITO, "gris": GRIS}
    css = ":root {\n" + "".join(f"  --arc-{k}: {v};\n" for k, v in colores.items())
    css += "  --arc-fuente: 'Lato', Arial, sans-serif;\n}\n"
    (RAIZ / "tokens.css").write_text(css, encoding="utf-8")
    estilo = (f"figure.facecolor: {NEGRO[1:]}\naxes.facecolor: {NEGRO[1:]}\n"
              f"savefig.facecolor: {NEGRO[1:]}\ntext.color: {BLANCO[1:]}\n"
              f"axes.labelcolor: {BLANCO[1:]}\nxtick.color: {GRIS[1:]}\nytick.color: {GRIS[1:]}\n"
              f"axes.edgecolor: {GRIS[1:]}\ngrid.color: {GRAFITO[1:]}\naxes.grid: True\n"
              "axes.spines.top: False\naxes.spines.right: False\nfont.family: Lato\n"
              f"axes.prop_cycle: cycler('color', ['{NARANJA[1:]}', '{AMARILLO[1:]}', "
              f"'{BLANCO[1:]}', '{GRIS[1:]}'])\n")
    (RAIZ / "arcdata.mplstyle").write_text(estilo, encoding="utf-8")


# ---------- Manual ----------
def uri(codigo):
    return "data:image/svg+xml;base64," + base64.b64encode(codigo.encode()).decode()


def img(codigo, estilo):
    return f'<img src="{uri(codigo)}" style="{estilo}">'


def pos(x, y, w, contenido, extra=""):
    return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;{extra}">{contenido}</div>'


def caja(x, y, w, h, fondo, contenido="", extra=""):
    return pos(x, y, w, contenido, f"height:{h}px;background:{fondo};overflow:hidden;{extra}")


def pagina(num, seccion, titulo, cuerpo, fondo=NEGRO, tinta=BLANCO):
    return (f'<section style="background:{fondo};color:{tinta}">'
            + pos(100, 70, 900, f"{num:02d} · {seccion}", f"font-weight:900;letter-spacing:4px;font-size:20px;color:{NARANJA}")
            + pos(100, 108, 1500, titulo, "font-weight:300;font-size:62px")
            + cuerpo
            + pos(100, 1022, 800, "ARCDATA · Manual de identidad corporativa", f"font-size:17px;color:{GRIS}")
            + "</section>")


def construir_manual(L):
    p = []
    portada = (img(L["horizontal_transparente_oscuro"], "position:absolute;left:100px;top:360px;width:1100px")
               + pos(108, 665, 1200, "Manual de identidad corporativa", "font-weight:300;font-size:46px")
               + pos(108, 735, 1200, "ECONOMÍA · DATOS · SOFTWARE", f"font-weight:900;letter-spacing:8px;font-size:24px;color:{AMARILLO}")
               + img(L["simbolo_transparente_oscuro"], "position:absolute;right:-90px;bottom:-60px;width:720px;opacity:.14"))
    p.append(f'<section style="background:{NEGRO};color:{BLANCO}">{portada}</section>')

    bloques = [("Qué hacemos", "Investigación económica, econometría, ciencia de datos y desarrollo de aplicaciones."),
               ("Qué prometemos", "Convertir problemas complejos en evidencia, decisiones y productos digitales."),
               ("Personalidad", "Tecnológica, precisa, cercana y sobria. Experta sin arrogancia.")]
    c = "".join(pos(100 + i * 590, 320, 520, f'<b style="font-size:34px;color:{NARANJA}">{t}</b><p style="font-size:28px;line-height:1.5;font-weight:300">{d}</p>')
                for i, (t, d) in enumerate(bloques))
    c += pos(100, 720, 1700, "Evidencia que se usa.", f"font-weight:900;font-size:120px;color:{BLANCO}")
    c += pos(105, 880, 1200, "Lema propuesto, a partir del principio de utilidad publicado en www.arcdata.app.", f"font-size:22px;color:{GRIS}")
    p.append(pagina(1, "LA MARCA", "Esencia", c))

    c = caja(100, 260, 1000, 520, GRAFITO, img(L["horizontal_transparente_oscuro"], "width:820px;margin:175px 90px"))
    c += caja(1140, 260, 680, 520, GRAFITO, img(L["vertical_transparente_oscuro"], "width:460px;margin:80px 110px"))
    c += pos(100, 820, 1700, "<b>El monograma.</b> La «A» de ARC, recortada en una ficha naranja, guarda en su interior un punto amarillo: el dato. La ficha funciona también como icono de aplicación y avatar. Versión horizontal de uso preferente; vertical para formatos estrechos.", "font-size:27px;line-height:1.5;font-weight:300")
    p.append(pagina(2, "LOGOTIPO", "Logotipo principal", c))

    c = ""
    muestras = [("negativo", NEGRO, "Preferente · sobre negro"), ("positivo", BLANCO, "Sobre blanco"),
                ("mono_blanco", NARANJA_OSCURO, "Monocromo blanco"), ("mono_negro", AMARILLO, "Monocromo negro")]
    for i, (v, fondo, rotulo) in enumerate(muestras):
        x, y = 100 + (i % 2) * 870, 240 + (i // 2) * 380
        c += caja(x, y, 850, 310, fondo, img(L[f"horizontal_{v}"], "width:660px;margin:85px 95px"), f"border:1px solid {GRIS}")
        c += pos(x, y + 322, 800, rotulo, f"font-size:20px;color:{GRIS}")
    p.append(pagina(3, "LOGOTIPO", "Versiones de color", c))

    c = caja(100, 260, 820, 600, GRAFITO, img(L["horizontal_transparente_oscuro"], "position:absolute;left:110px;top:245px;width:600px")
             + f'<div style="position:absolute;left:60px;top:195px;width:700px;height:210px;border:2px dashed {AMARILLO}"></div>')
    c += pos(980, 260, 840, f'<b style="color:{NARANJA}">Área de protección.</b> Margen libre alrededor igual a la mitad de la altura del símbolo.<br><br><b style="color:{NARANJA}">Tamaño mínimo.</b> Horizontal: 30 mm / 140 px de ancho. Símbolo solo: 8 mm / 32 px.<br><br><b style="color:{AMARILLO}">No hacer:</b><br>✕ Deformar, inclinar o rotar<br>✕ Cambiar colores o tipografía<br>✕ Añadir sombras, degradados o contornos<br>✕ Poner el naranja sobre amarillo<br>✕ Colocarlo sobre fotos sin velo negro', "font-size:28px;line-height:1.6;font-weight:300")
    p.append(pagina(4, "LOGOTIPO", "Reglas de uso", c))

    paleta = [("Negro", NEGRO, "Fondo", 100, 420), ("Naranja", NARANJA, "Principal", 540, 420),
              ("Blanco", BLANCO, "Texto", 980, 420), ("Amarillo", AMARILLO, "Secundario / acento", 1420, 400)]
    c = ""
    for nombre, col, rol, x, w in paleta:
        t = BLANCO if col == NEGRO else NEGRO
        rgb = " · ".join(str(int(col[i:i + 2], 16)) for i in (1, 3, 5))
        c += caja(x, 240, w, 470, col, f'<div style="padding:30px;color:{t};position:absolute;bottom:0"><b style="font-size:38px">{nombre}</b><br><span style="font-size:22px">{rol}<br>{col}<br>RGB {rgb}</span></div>', f"border:1px solid {GRIS}")
    barra = [(NEGRO, 60), (BLANCO, 22), (NARANJA, 13), (AMARILLO, 5)]
    x = 100
    for col, pct in barra:
        c += caja(x, 750, 17 * pct, 70, col, f'<b style="color:{BLANCO if col == NEGRO else NEGRO};font-size:22px;line-height:70px;padding-left:14px">{pct}%</b>', f"border:1px solid {GRIS}")
        x += 17 * pct
    c += pos(100, 840, 1720, f"Proporción recomendada. Apoyos propuestos: naranja oscuro {NARANJA_OSCURO} (texto naranja sobre blanco), grafito {GRAFITO} (paneles) y gris {GRIS} (texto secundario).", "font-size:24px;font-weight:300")
    p.append(pagina(5, "COLOR", "Paleta corporativa", c))

    pares = [(BLANCO, NEGRO), (NARANJA, NEGRO), (AMARILLO, NEGRO), (NEGRO, NARANJA), (NEGRO, AMARILLO),
             (NARANJA_OSCURO, BLANCO), (BLANCO, NARANJA), (NARANJA, BLANCO)]
    c = ""
    for i, (t, f) in enumerate(pares):
        r = contraste(t, f)
        ok = "✓ Texto normal" if r >= 4.5 else ("Solo texto grande" if r >= 3 else "✕ No usar en texto")
        x, y = 100 + (i % 4) * 435, 250 + (i // 4) * 340
        c += caja(x, y, 415, 300, f, f'<div style="color:{t};padding:30px"><b style="font-size:80px">Aa</b><br><span style="font-size:30px">{r:.1f} : 1</span><br><span style="font-size:22px">{ok}</span></div>', f"border:1px solid {GRIS}")
    c += pos(100, 940, 1700, "Contraste según WCAG 2.1. Regla práctica: sobre naranja y amarillo, el texto va en negro.", "font-size:24px")
    p.append(pagina(6, "COLOR", "Legibilidad", c))

    pesos = [(900, "Black", "Titulares y cifras destacadas"), (700, "Bold", "Subtítulos y botones"),
             (400, "Regular", "Texto corrido"), (300, "Light", "Entradillas y textos grandes"), (100, "Thin", "Decorativo, desde 48 pt")]
    c = "".join(pos(100, 250 + i * 120, 1000, f'<span style="font-weight:{w};font-size:72px">Lato {n}</span>')
                + pos(760, 280 + i * 120, 500, uso, f"font-size:24px;color:{GRIS}") for i, (w, n, uso) in enumerate(pesos))
    c += pos(1320, 250, 520, f'<div style="font-weight:900;font-size:200px;color:{NARANJA}">Aa</div><div style="font-size:26px;line-height:1.6;font-weight:300">ABCDEFGHIJKLMNÑOPQRSTUVWXYZ<br>abcdefghijklmnñopqrstuvwxyz<br>0123456789 ¿? ¡! € %</div><p style="font-size:22px;color:{AMARILLO}">Si Lato no está disponible: Arial.</p>', "overflow-wrap:anywhere")
    p.append(pagina(7, "TIPOGRAFÍA", "Lato", c))

    def tarjeta(x, contenido, fondo):
        return caja(x, 290, 850, 550, fondo, contenido, f"border:1px solid {GRIS}")
    c = tarjeta(100, img(L["vertical_transparente_oscuro"], "width:520px;margin:105px 165px"), NEGRO)
    c += tarjeta(970, img(L["horizontal_positivo"], "position:absolute;left:55px;top:50px;width:430px")
                 + f'<div style="position:absolute;left:65px;top:240px;color:{NEGRO};font-size:28px;line-height:1.5"><b style="font-size:36px">Econ. Edwin Vinicio Arcos</b><br><span style="color:{NARANJA_OSCURO};font-weight:700">Economista · Científico de datos</span><br><br>contacto@arcdataconsulting.com<br>+593 99 253 5336<br>www.arcdata.app · Ecuador</div>'
                 + f'<div style="position:absolute;left:0;bottom:0;width:100%;height:16px;background:{AMARILLO}"></div>', BLANCO)
    c += pos(100, 865, 1400, "Tarjeta 85 × 55 mm: anverso y reverso. Datos de contacto publicados en www.arcdata.app.", f"font-size:22px;color:{GRIS}")
    p.append(pagina(8, "APLICACIONES", "Tarjeta de visita", c))

    diapo = img(L["horizontal_transparente_oscuro"], "position:absolute;left:40px;top:30px;width:230px")
    diapo += f'<div style="position:absolute;left:45px;top:170px;font-size:56px;font-weight:900;line-height:1.1">Predicción de<br><span style="color:{NARANJA}">demanda</span></div>'
    diapo += f'<div style="position:absolute;left:45px;top:330px;width:90px;height:8px;background:{AMARILLO}"></div>'
    for i, h in enumerate((90, 140, 120, 200, 260)):
        diapo += f'<div style="position:absolute;left:{480 + i * 68}px;bottom:60px;width:46px;height:{h}px;background:{AMARILLO if i == 4 else NARANJA}"></div>'
    c = caja(100, 250, 900, 506, GRAFITO, diapo)
    post = img(L["simbolo_transparente_oscuro"], "position:absolute;left:30px;top:30px;width:110px")
    post += f'<div style="position:absolute;left:45px;top:190px;font-size:130px;font-weight:900;color:{NEGRO}">+38%</div><div style="position:absolute;left:50px;top:350px;font-size:32px;color:{NEGRO};width:420px">precisión en la previsión (cifra de ejemplo)</div>'
    c += caja(1040, 250, 506, 506, NARANJA, post.replace(uri(L["simbolo_transparente_oscuro"]), uri(L["simbolo_mono_negro"])))
    c += caja(1590, 250, 230, 230, NEGRO, img(L["simbolo_transparente_oscuro"], "width:230px"), f"border:2px solid {GRIS};border-radius:50%")
    c += pos(100, 780, 900, "Presentaciones: fondo negro, una idea por diapositiva, amarillo solo para el dato clave.", "font-size:24px")
    c += pos(1040, 780, 506, "Redes sociales: bloque naranja, cifra grande en Black.", "font-size:24px")
    c += pos(1590, 500, 230, "Avatar", "font-size:24px;text-align:center")
    p.append(pagina(9, "APLICACIONES", "Presentaciones y redes", c))

    caras = "".join(f"@font-face{{font-family:L;font-weight:{w};src:local('Lato {n}'),local('Lato-{n}')}}"
                    for w, n in ((100, "Thin"), (300, "Light"), (400, "Regular"), (700, "Bold"), (900, "Black")))
    return (f"<!doctype html><meta charset='utf-8'><style>{caras}@page{{size:1920px 1080px;margin:0}}"
            "body{margin:0;font-family:L,Lato;-webkit-print-color-adjust:exact}*{box-sizing:border-box}"
            "section{position:relative;width:1920px;height:1080px;overflow:hidden;break-after:page}"
            "b{font-weight:700}</style>" + "".join(p))


def main():
    logos = construir_logos()
    construir_tokens()
    html = construir_manual(logos)
    with sync_playwright() as pw:
        navegador = pw.chromium.launch(executable_path=CHROMIUM if Path(CHROMIUM).exists() else None)
        pag = navegador.new_page(viewport={"width": 1920, "height": 1080})
        pag.set_content(html, wait_until="load")
        pag.evaluate("document.fonts.ready")
        pag.pdf(path=str(RAIZ / "manual_marca_arcdata.pdf"), prefer_css_page_size=True, print_background=True)
        # PNG transparentes para Office y redes
        for nombre, codigo in logos.items():
            pag.set_content(f"<body style='margin:0'><img id='l' src='{uri(codigo)}' style='width:{1200 if 'horizontal' in nombre else 800}px'>")
            pag.locator("#l").screenshot(path=str(RAIZ / "logos" / f"{nombre}.png"), omit_background=True)
        navegador.close()


if __name__ == "__main__":
    main()
