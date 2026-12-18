"""Demanda potencial de profesionales con tres ponderaciones: VAB, empleo y empleo con educación superior.

Uso (desde la carpeta analisis, después de correr matriz_productiva.py y enemdu_ocupaciones.py):
    python3 demanda_combinada.py [carpeta_salida]

Para cada familia profesional se calcula la razón Cotopaxi / Ecuador de la intensidad
de demanda con la matriz sector-perfil (perfiles_por_sector.csv), ponderando por:
  1. el peso de cada actividad en el VAB (Banco Central, 2020);
  2. el peso de cada actividad en el empleo (ENEMDU 2025);
  3. el peso de cada actividad en el empleo de las personas con educación superior (ENEMDU 2025).
La tercera es la más cercana a la demanda de profesionales: mide dónde trabajan hoy
quienes tienen título. Para cada ponderación se repite la prueba de sensibilidad de los
pesos de la matriz (5.000 simulaciones de ±1 punto). Una familia es "robusta" si queda
del mismo lado del promedio nacional en las tres ponderaciones.
Los pesos de la matriz siguen siendo hipótesis del autor.
"""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import matriz_productiva as mp

AQUI = Path(__file__).parent
ETIQ = {"vab": "VAB (BCE 2020)", "empleo": "Empleo (ENEMDU 2025)", "superior": "Empleo con educación superior"}
COLOR = {"vab": "#9aa5b1", "empleo": "#2a6f97", "superior": "#c1121f"}


def serie_norm(d):
    s = pd.Series(d).reindex(mp.CODIGOS).drop("B").fillna(0.0)
    return s / s.sum()


def ponderaciones():
    vab = json.loads((AQUI / "resultados_matriz" / "resumen_matriz.json").read_text(encoding="utf-8"))
    en = json.loads((AQUI / "resultados_enemdu" / "resumen_enemdu.json").read_text(encoding="utf-8"))
    p_vab = {s["codigo"]: s["peso_prov_sin_minas"] for s in vab["tabla_sectores"] if s["peso_prov_sin_minas"] is not None}
    n_vab = {s["codigo"]: s["peso_pais_sin_minas"] for s in vab["tabla_sectores"] if s["peso_pais_sin_minas"] is not None}
    p_emp = {a["codigo"]: a["emp_prov"] for a in en["tabla_actividad"]}
    n_emp = {a["codigo"]: a["emp_pais"] for a in en["tabla_actividad"]}
    p_sup = {a["codigo"]: a["pct_de_los_con_superior_prov"] for a in en["tabla_superior"]}
    n_sup = {a["codigo"]: a["pct_de_los_con_superior_pais"] for a in en["tabla_superior"]}
    return {"vab": (p_vab, n_vab), "empleo": (p_emp, n_emp), "superior": (p_sup, n_sup)}


def main(salida="resultados_demanda"):
    out = Path(salida); out.mkdir(parents=True, exist_ok=True)
    ruta_matriz = AQUI / "perfiles_por_sector.csv"
    res = {}
    for clave, (p, n) in ponderaciones().items():
        ind = {"estructura_prov_sin_minas": serie_norm(p), "estructura_pais_sin_minas": serie_norm(n)}
        res[clave] = mp.sensibilidad(ind, ruta_matriz)

    familias = res["vab"].index
    t = pd.DataFrame(index=familias)
    for k, r in res.items():
        t[f"razon_{k}"] = r["razon_base"].reindex(familias)
        t[f"mediana_{k}"] = r["mediana"].reindex(familias)
        t[f"p5_{k}"] = r["p5"].reindex(familias)
        t[f"p95_{k}"] = r["p95"].reindex(familias)
        t[f"pct_sobre_1_{k}"] = r["pct_sobre_1"].reindex(familias)
        t[f"clase_{k}"] = r["clasificacion"].reindex(familias)
    clases = t[[f"clase_{k}" for k in res]]
    t["consistencia"] = np.where((clases == "por encima del país").all(axis=1), "por encima en las tres",
                         np.where((clases == "por debajo del país").all(axis=1), "por debajo en las tres",
                         np.where((clases == "incierta").all(axis=1), "incierta en las tres", "depende de la ponderación")))
    t = t.sort_values("mediana_superior", ascending=False)
    t.to_csv(out / "demanda_tres_ponderaciones.csv", encoding="utf-8-sig")

    # gráfico: razón mediana con rango, por ponderación
    d = t.sort_values("mediana_superior")
    fig, ax = plt.subplots(figsize=(9.5, 6.5))
    y = np.arange(len(d))
    for j, k in enumerate(("vab", "empleo", "superior")):
        off = (j - 1) * 0.25
        ax.hlines(y + off, d[f"p5_{k}"], d[f"p95_{k}"], color=COLOR[k], lw=4, alpha=0.5)
        ax.plot(d[f"mediana_{k}"], y + off, "o", color=COLOR[k], ms=5, label=ETIQ[k])
    ax.axvline(1, color="black", lw=1, ls="--")
    ax.set_yticks(y, d.index)
    ax.set_xlabel("Razón Cotopaxi / Ecuador (mediana y rango de 5 % a 95 %)")
    ax.set_title("Demanda potencial por familia según tres ponderaciones")
    ax.legend(loc="lower right")
    fig.tight_layout(); fig.savefig(out / "demanda_tres_ponderaciones.png", dpi=150); plt.close(fig)

    reg = t.reset_index().rename(columns={"index": "familia"}).to_dict(orient="records")
    (out / "resumen_demanda.json").write_text(json.dumps({"tabla": reg, "etiquetas": ETIQ}, ensure_ascii=False, indent=2), encoding="utf-8")

    num = mp.num
    L = ["# Demanda de profesionales con tres ponderaciones", "",
         "| Familia | VAB | Empleo | Empleo con educación superior | Consistencia |", "|---|---|---|---|---|"]
    for f, r in t.iterrows():
        L.append(f"| {f} | {num(r['mediana_vab'])} ({r['clase_vab']}) | {num(r['mediana_empleo'])} ({r['clase_empleo']}) | "
                 f"{num(r['mediana_superior'])} ({r['clase_superior']}) | {r['consistencia']} |")
    (out / "resumen_demanda.md").write_text("\n".join(L), encoding="utf-8")
    print("\n".join(L))
    print(f"\nArchivos escritos en {out.resolve()}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "resultados_demanda")
