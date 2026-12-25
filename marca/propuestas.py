"""Genera conceptos alternativos de logo y una lámina comparativa.

Uso:  python propuestas.py
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

from generar_marca import (AMARILLO, NARANJA, NARANJA_OSCURO, BLANCO, CHROMIUM, GRIS, NEGRO,
                           logotipo, svg, uri)

SALIDA = Path(__file__).parent / "propuestas"


# Cada símbolo se dibuja en un cuadro de 120 x 120.
def orbitas(color, acento, hueco):
    """Cuartos de arco concéntricos: señal que se expande desde un dato."""
    arcos = "".join(f'<path d="M12 {108 - r} A{r} {r} 0 0 1 {12 + r} 108" fill="none" '
                    f'stroke="{color}" stroke-width="13" stroke-linecap="round"/>' for r in (40, 68, 96))
    return arcos + f'<circle cx="18" cy="102" r="13" fill="{acento}"/>'


def barras(color, acento, hueco):
    """Histograma cuya envolvente es un arco; la barra central es el dato clave."""
    return "".join(f'<rect x="{8 + i * 22}" y="{110 - h}" width="16" height="{h}" rx="8" '
                   f'fill="{acento if i == 2 else color}"/>' for i, h in enumerate((42, 76, 100, 76, 42)))


def monograma(color, acento, hueco):
    """Ficha con una A geométrica recortada: sirve de icono de aplicación."""
    return (f'<rect x="4" y="4" width="112" height="112" rx="28" fill="{color}"/>'
            f'<path d="M28 94 L60 26 L92 94" fill="none" stroke="{hueco}" stroke-width="14" '
            f'stroke-linecap="round" stroke-linejoin="round"/>'
            f'<circle cx="60" cy="82" r="10" fill="{acento}"/>')


def arco(color, acento, hueco):
    """Un arco que forma la A, con tres datos y la cima marcada."""
    datos = "".join(f'<circle cx="{x}" cy="84" r="7" fill="{color}"/>' for x in (40, 60, 80))
    return (f'<path d="M14 110 C28 -10 92 -10 106 110" fill="none" stroke="{color}" '
            f'stroke-width="12" stroke-linecap="round"/>{datos}'
            f'<circle cx="60" cy="20" r="14" fill="{acento}"/>')


CONCEPTOS = [("A_arco", "A · Arco de datos", arco),
             ("B_orbitas", "B · Órbitas", orbitas),
             ("C_barras", "C · Arco de barras", barras),
             ("D_monograma", "D · Monograma (elegido)", monograma)]


def horizontal(dibujo, c_arc, c_data, hueco, fondo):
    marca, ancho = logotipo(150, 86, 72, c_arc, c_data)
    cuerpo = f'<g transform="translate(14,4)">{dibujo(NARANJA, AMARILLO, hueco)}</g>{marca}'
    return svg(150 + ancho + 24, 128, cuerpo, fondo)


def lamina():
    SALIDA.mkdir(exist_ok=True)
    partes = []
    for i, (clave, titulo, dibujo) in enumerate(CONCEPTOS):
        oscuro = horizontal(dibujo, BLANCO, NARANJA, NEGRO, NEGRO)
        claro = horizontal(dibujo, NEGRO, NARANJA_OSCURO, NEGRO, BLANCO)
        icono = svg(120, 120, dibujo(NARANJA, AMARILLO, NEGRO))
        (SALIDA / f"{clave}_negro.svg").write_text(oscuro, encoding="utf-8")
        (SALIDA / f"{clave}_blanco.svg").write_text(claro, encoding="utf-8")
        partes.append(
            f'<h2>{titulo}</h2><p>{dibujo.__doc__}</p><div class="f">'
            f'<img src="{uri(oscuro)}" width="620"><img src="{uri(claro)}" width="620">'
            f'<img src="{uri(icono)}" width="120"><img src="{uri(icono)}" width="32"></div>')
    return (f"<!doctype html><meta charset='utf-8'><style>body{{margin:0;padding:50px 60px;width:1700px;"
            f"background:{NEGRO};color:{BLANCO};font-family:Lato}}h2{{font-weight:900;color:{NARANJA};"
            f"margin:30px 0 4px}}p{{color:{GRIS};margin:0 0 16px}}.f{{display:flex;gap:40px;"
            f"align-items:center}}.f img:nth-child(-n+2){{border:1px solid {GRIS}}}</style>" + "".join(partes))


def main():
    html = lamina()
    with sync_playwright() as pw:
        navegador = pw.chromium.launch(executable_path=CHROMIUM if Path(CHROMIUM).exists() else None)
        pagina = navegador.new_page(viewport={"width": 1820, "height": 600})
        pagina.set_content(html, wait_until="load")
        pagina.screenshot(path=str(SALIDA / "comparativa.png"), full_page=True)
        navegador.close()


if __name__ == "__main__":
    main()
