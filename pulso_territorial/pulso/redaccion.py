"""Redacción de la narrativa y verificación de cifras.

La IA (o la plantilla) solo recibe cifras ya calculadas. `verificar_cifras`
comprueba que cada número del texto exista en la tabla de cifras permitidas.
"""
import json
import os
import re

from .formato import num, pct, usd


def cifras_permitidas(ind: dict) -> set[str]:
    c = {usd(ind["ventas_3m_usd"]), pct(ind["var_interanual_pct"])}
    for _, r in ind["ranking"].iterrows():
        c |= {usd(r.ventas_3m_usd), pct(r.var_interanual_pct),
              pct(r.desvio_tendencia_pct), pct(abs(r.desvio_tendencia_pct), signo=False),
              pct(r.participacion_pct, signo=False)}
    for v in ind["pronostico"]:
        c.add(usd(v))
    return c


def narrativa_plantilla(ind: dict) -> str:
    r = ind["ranking"]
    top = r.iloc[0]
    p = [f"En los últimos tres meses hasta {ind['ultimo_mes']}, las ventas declaradas "
         f"en {ind['canton']} sumaron {usd(ind['ventas_3m_usd'])}, "
         f"{pct(ind['var_interanual_pct'])} frente al mismo tramo del año anterior. "
         f"{top.sector} es el sector más grande, con {pct(top.participacion_pct, signo=False)} del total."]
    if len(ind["alertas"]):
        for _, a in ind["alertas"].iterrows():
            sentido = "por debajo" if a.desvio_tendencia_pct < 0 else "por encima"
            p.append(f"Alerta: las ventas de {a.sector.lower()} están {pct(abs(a.desvio_tendencia_pct), signo=False)} "
                     f"{sentido} de su tendencia.")
    else:
        p.append("Ningún sector se aparta de su tendencia en más de 5 %.")
    return "\n\n".join(p)


def narrativa_ia(ind: dict, modelo="claude-sonnet-5-5") -> str:
    import anthropic  # requiere ANTHROPIC_API_KEY
    datos = {"canton": ind["canton"], "ultimo_mes": ind["ultimo_mes"],
             "ventas_3m": usd(ind["ventas_3m_usd"]), "var_interanual": pct(ind["var_interanual_pct"]),
             "sectores": [{"sector": r.sector, "ventas_3m": usd(r.ventas_3m_usd),
                           "var_interanual": pct(r.var_interanual_pct),
                           "desvio_tendencia": pct(r.desvio_tendencia_pct),
                           "participacion": pct(r.participacion_pct, signo=False)}
                          for _, r in ind["ranking"].iterrows()]}
    msg = anthropic.Anthropic().messages.create(
        model=modelo, max_tokens=900,
        system="Eres analista económico. Redacta en español, claro y breve (3 párrafos). "
               "Usa EXCLUSIVAMENTE las cifras del JSON, copiadas tal cual. No inventes números.",
        messages=[{"role": "user", "content": json.dumps(datos, ensure_ascii=False)}])
    return msg.content[0].text


def verificar_cifras(texto: str, ind: dict) -> list[str]:
    """Devuelve los números del texto que no están entre las cifras calculadas."""
    permitidas = cifras_permitidas(ind)
    fechas = {ind["ultimo_mes"], ind["ultimo_mes"][:4]}
    halladas = re.findall(r"[+\-−]?\d+(?:,\d+)?\s%|\$\d+(?:\s\d{3})*(?:,\d+)?(?:\sM)?", texto)
    return [h for h in halladas if h.strip() not in permitidas and h.strip() not in fechas]


def narrativa(ind: dict, usar_ia=False) -> str:
    if usar_ia and os.environ.get("ANTHROPIC_API_KEY"):
        t = narrativa_ia(ind)
        malas = verificar_cifras(t, ind)
        if malas:
            raise ValueError(f"La IA incluyó cifras no verificadas: {malas}")
        return t
    return narrativa_plantilla(ind)
