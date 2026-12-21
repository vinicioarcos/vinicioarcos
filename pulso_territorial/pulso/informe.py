from html import escape
from pathlib import Path

from .formato import pct, usd
from .redaccion import narrativa


def _grafico_svg(serie, pron, w=640, h=200):
    vals = list(serie.iloc[-36:]) + list(pron)
    lo, hi = min(vals), max(vals)
    xs = lambda i: 40 + i * (w - 60) / (len(vals) - 1)
    ys = lambda v: h - 25 - (v - lo) / (hi - lo) * (h - 50)
    n = len(serie.iloc[-36:])
    real = " ".join(f"{xs(i):.1f},{ys(v):.1f}" for i, v in enumerate(vals[:n]))
    prop = " ".join(f"{xs(i):.1f},{ys(v):.1f}" for i, v in enumerate(vals[n - 1:], n - 1))
    return (f'<svg viewBox="0 0 {w} {h}" width="100%" role="img" aria-label="Ventas mensuales y pronóstico">'
            f'<polyline fill="none" stroke="#9b1c31" stroke-width="2" points="{real}"/>'
            f'<polyline fill="none" stroke="#9b1c31" stroke-width="2" stroke-dasharray="5 4" points="{prop}"/>'
            f'<text x="40" y="{h-6}" font-size="11" fill="#555">Últimos 36 meses y pronóstico a 3 meses (línea punteada)</text></svg>')


def generar_html(ind: dict, simulado: bool, usar_ia=False, ruta="salida/informe.html") -> str:
    texto = narrativa(ind, usar_ia)
    filas = "".join(
        f"<tr><td>{escape(r.sector)}</td><td>{usd(r.ventas_3m_usd)}</td><td>{pct(r.var_interanual_pct)}</td>"
        f"<td>{pct(r.desvio_tendencia_pct)}</td><td>{pct(r.participacion_pct, signo=False)}</td></tr>"
        for _, r in ind["ranking"].iterrows())
    aviso = ('<p class="aviso"><b>DATOS SIMULADOS:</b> este informe es una prueba del flujo; '
             'no refleja cifras reales del SRI.</p>') if simulado else ""
    html = f"""<!DOCTYPE html><html lang="es"><meta charset="utf-8">
<title>Pulso Territorial: {escape(ind['canton'])}</title>
<style>body{{font:16px/1.5 Georgia,serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#222}}
h1{{color:#9b1c31}}table{{border-collapse:collapse;width:100%}}td,th{{border-bottom:1px solid #ddd;padding:.4rem;text-align:right}}
td:first-child,th:first-child{{text-align:left}}.aviso{{background:#fff3cd;padding:.6rem;border-left:4px solid #c90}}
footer{{color:#666;font-size:.85rem;margin-top:2rem}}</style>
<h1>Pulso Territorial · {escape(ind['canton'])}</h1><p>Datos hasta {ind['ultimo_mes']} · ARCDATA</p>{aviso}
<h2>Lectura</h2>{''.join(f'<p>{escape(p)}</p>' for p in texto.split(chr(10)*2))}
<h2>Ranking de sectores</h2><table><tr><th>Sector</th><th>Ventas 3 meses</th><th>Var. interanual</th><th>Frente a tendencia</th><th>Participación</th></tr>{filas}</table>
<h2>Evolución y pronóstico</h2>{_grafico_svg(ind['serie'], ind['pronostico'])}
<footer>Fuente: ventas declaradas al SRI. Cálculos en Python; pronóstico Holt-Winters. Todas las cifras del texto se verifican automáticamente contra las tablas.</footer></html>"""
    Path(ruta).parent.mkdir(parents=True, exist_ok=True)
    Path(ruta).write_text(html, encoding="utf-8")
    return ruta
