"""Análisis de la matriz productiva de Cotopaxi y de la demanda potencial de profesionales.

Uso:
    python3 matriz_productiva.py [carpeta_datos_bce] [carpeta_salida] [provincia]

Entrada: libros Can20XX.xlsx del Banco Central del Ecuador (VAB cantonal por 14
actividades, miles de USD corrientes). Descarga:
    https://contenido.bce.fin.ec/documentos/Estadisticas/SectorReal/CuentasProvinciales/Can2020.xlsx

Indicadores:
  - Participación de la provincia en el VAB nacional.
  - Estructura productiva y cociente de localización (LQ = peso del sector en
    la provincia / peso en el país). Se calcula SIN minas y canteras, porque el
    petróleo distorsiona la estructura nacional.
  - Índice de especialización de Krugman (0 = igual al país, 1 = totalmente distinto).
  - Índice de Herfindahl (HHI) de concentración sectorial.
  - Peso de cada cantón y de Latacunga en la provincia.
  - Crecimiento nominal entre el primer y el último año disponibles.
  - Demanda potencial de familias profesionales: promedio del peso de cada
    sector, ponderado por una matriz sector-perfil (perfiles_por_sector.csv).
    Esa matriz es una HIPÓTESIS de trabajo, no un dato: hay que validarla con la
    encuesta y las entrevistas.
"""
import json
import re
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import openpyxl
import pandas as pd

ACTIVIDADES = {
    "A": "Agricultura, ganadería y pesca",
    "B": "Minas y canteras",
    "C-J": "Manufactura",
    "D-E": "Electricidad y agua",
    "F": "Construcción",
    "G": "Comercio",
    "I": "Alojamiento y comida",
    "H-J": "Transporte, información y comunicación",
    "K": "Actividades financieras y de seguros",
    "L-M-N": "Actividades profesionales e inmobiliarias",
    "O": "Administración pública",
    "P": "Enseñanza",
    "Q": "Salud",
    "R-S-T-U": "Otros servicios",
}
CODIGOS = list(ACTIVIDADES)
COLOR_PROV, COLOR_PAIS, COLOR_ALERTA = "#2a6f97", "#9aa5b1", "#c1121f"


# --------------------------------------------------------------------------
# Carga
# --------------------------------------------------------------------------
def leer_libro(ruta):
    """Devuelve un DataFrame cantonal: provincia, canton, cod_canton + 14 actividades + total."""
    wb = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
    hoja = next(ws for ws in wb.worksheets if re.search("cantonal", ws.title, re.I))
    filas = list(hoja.iter_rows(values_only=True))
    ini = next(i for i, r in enumerate(filas) if r and str(r[0]).strip().upper() == "PROVINCIA")
    datos = []
    for r in filas[ini + 1:]:
        if not r or r[0] is None or r[3] is None:
            continue
        if not isinstance(r[4], (int, float)):
            continue
        datos.append([str(r[0]).strip().upper(), str(r[2]).strip(), str(r[3])] + [float(x or 0) for x in r[4:19]])
    df = pd.DataFrame(datos, columns=["provincia", "canton", "cod_canton"] + CODIGOS + ["total"])
    desvio = (df[CODIGOS].sum(axis=1) - df["total"]).abs().max()
    if desvio > 1:  # tolerancia de 1 mil USD por redondeo
        raise SystemExit(f"{ruta}: las 14 actividades no suman el total (desvío máximo {desvio:.1f})")
    return df


def cargar(carpeta):
    libros = {}
    for f in sorted(Path(carpeta).glob("Can*.xlsx")):
        m = re.search(r"(\d{4})", f.stem)
        if m:
            libros[int(m.group(1))] = leer_libro(f)
    if not libros:
        raise SystemExit(f"No hay archivos Can20XX.xlsx en {carpeta}")
    return libros


# --------------------------------------------------------------------------
# Indicadores
# --------------------------------------------------------------------------
def estructura(serie):
    return serie / serie.sum()


def sin_minas(v):
    return v.drop("B")


def indicadores(df, provincia):
    prov = df[df["provincia"] == provincia]
    if prov.empty:
        raise SystemExit(f"Provincia no encontrada: {provincia}")
    v_prov = prov[CODIGOS].sum()
    v_pais = df[CODIGOS].sum()
    e_prov, e_pais = estructura(v_prov), estructura(v_pais)
    e_prov_nm, e_pais_nm = estructura(sin_minas(v_prov)), estructura(sin_minas(v_pais))
    lq = (e_prov_nm / e_pais_nm)
    krugman = 0.5 * (e_prov_nm - e_pais_nm).abs().sum()
    return {
        "vab_prov": float(v_prov.sum()), "vab_pais": float(v_pais.sum()),
        "participacion_pais": float(v_prov.sum() / v_pais.sum()),
        "v_prov": v_prov, "v_pais": v_pais,
        "estructura_prov": e_prov, "estructura_pais": e_pais,
        "estructura_prov_sin_minas": e_prov_nm, "estructura_pais_sin_minas": e_pais_nm,
        "lq": lq, "krugman": float(krugman),
        "hhi_prov": float((e_prov_nm ** 2).sum()), "hhi_pais": float((e_pais_nm ** 2).sum()),
        "cantones": prov.set_index("canton")[CODIGOS + ["total"]],
    }


def tabla_sectores(ind):
    t = pd.DataFrame({
        "actividad": [ACTIVIDADES[c] for c in CODIGOS],
        "vab_prov_miles_usd": ind["v_prov"].values,
        "peso_prov": ind["estructura_prov"].values,
        "peso_pais": ind["estructura_pais"].values,
        "peso_prov_sin_minas": ind["estructura_prov_sin_minas"].reindex(CODIGOS).values,
        "peso_pais_sin_minas": ind["estructura_pais_sin_minas"].reindex(CODIGOS).values,
        "lq_sin_minas": ind["lq"].reindex(CODIGOS).values,
    }, index=CODIGOS)
    t["clasificacion"] = np.where(t["lq_sin_minas"] >= 1.25, "especializada",
                          np.where(t["lq_sin_minas"] >= 0.8, "similar al país",
                          np.where(t["lq_sin_minas"].isna(), "—", "poco presente")))
    return t


def tabla_cantones(ind):
    c = ind["cantones"]
    total = c["total"].sum()
    t = pd.DataFrame({"vab_miles_usd": c["total"], "peso_provincial": c["total"] / total})
    principal = c[CODIGOS].idxmax(axis=1)
    t["actividad_principal"] = principal.map(ACTIVIDADES)
    t["peso_actividad_principal"] = [c.loc[i, principal[i]] / c.loc[i, "total"] for i in c.index]
    return t.sort_values("vab_miles_usd", ascending=False)


def crecimiento(libros, provincia):
    anios = sorted(libros)
    a0, a1 = anios[0], anios[-1]
    def serie(df, prov=None):
        d = df if prov is None else df[df["provincia"] == prov]
        return d[CODIGOS].sum()
    p0, p1 = serie(libros[a0], provincia), serie(libros[a1], provincia)
    n0, n1 = serie(libros[a0]), serie(libros[a1])
    t = pd.DataFrame({
        "actividad": [ACTIVIDADES[c] for c in CODIGOS],
        "var_prov": (p1 / p0 - 1).values,
        "var_pais": (n1 / n0 - 1).values,
    }, index=CODIGOS)
    t["diferencia_pp"] = (t["var_prov"] - t["var_pais"]) * 100
    tot = {"var_prov_total": float(p1.sum() / p0.sum() - 1), "var_pais_total": float(n1.sum() / n0.sum() - 1),
           "anio0": a0, "anio1": a1}
    return t, tot


def demanda_profesionales(ind, ruta_matriz):
    """Intensidad de demanda potencial por familia profesional (0 a 1).

    Para cada familia: suma de (peso del sector en la provincia, sin minas) por
    el peso asignado (0 a 3) dividida por la suma de pesos del sector por 3.
    Es decir, el porcentaje de la economía provincial que, según la matriz,
    requeriría esa familia con la máxima intensidad. Se compara con el país.
    """
    m = pd.read_csv(ruta_matriz, index_col="codigo").reindex(CODIGOS)
    if m.isna().any().any():
        raise SystemExit("La matriz de perfiles tiene celdas vacías o códigos de sector faltantes")
    if not m.stack().between(0, 3).all():
        raise SystemExit("Los pesos de la matriz de perfiles deben estar entre 0 y 3")
    w_prov = ind["estructura_prov"].reindex(CODIGOS)
    w_pais = ind["estructura_pais"].reindex(CODIGOS)
    # sin minas para ser coherentes con el resto del análisis
    w_prov = w_prov.drop("B"); w_prov /= w_prov.sum()
    w_pais = w_pais.drop("B"); w_pais /= w_pais.sum()
    mm = m.drop("B")
    prov = (mm.mul(w_prov, axis=0).sum() / 3)
    pais = (mm.mul(w_pais, axis=0).sum() / 3)
    t = pd.DataFrame({"intensidad_prov": prov, "intensidad_pais": pais})
    t["razon_prov_pais"] = t["intensidad_prov"] / t["intensidad_pais"]
    # sectores que más aportan a cada familia en la provincia
    aporte = mm.mul(w_prov, axis=0)
    t["sector_que_mas_aporta"] = [ACTIVIDADES[aporte[f].idxmax()] for f in t.index]
    return t.sort_values("intensidad_prov", ascending=False)


def sensibilidad(ind, ruta_matriz, n_sim=5000, p_cambio=0.5, semilla=2026):
    """Prueba de robustez de la razón Cotopaxi / país frente a los pesos de la matriz.

    En cada simulación, cada celda de la matriz cambia con probabilidad `p_cambio`
    (la mitad sube un punto y la otra mitad baja un punto), respetando el rango
    0 a 3. Se recalcula la razón de cada familia y se resume su distribución.

    Clasificación (con umbral de 90 % de las simulaciones):
      - "por encima del país": la razón supera 1 en al menos el 90 % de los casos;
      - "por debajo del país": la razón es menor que 1 en al menos el 90 %;
      - "incierta": en los demás casos.
    """
    m = pd.read_csv(ruta_matriz, index_col="codigo").reindex(CODIGOS).drop("B")
    w_p = ind["estructura_prov_sin_minas"].reindex(m.index).values
    w_n = ind["estructura_pais_sin_minas"].reindex(m.index).values
    rng = np.random.default_rng(semilla)
    base = m.values.astype(float)
    cambia = rng.random((n_sim,) + base.shape) < p_cambio
    signo = np.where(rng.random((n_sim,) + base.shape) < 0.5, -1.0, 1.0)
    sim = np.clip(base + cambia * signo, 0, 3)
    num = np.einsum("i,sif->sf", w_p, sim)
    den = np.einsum("i,sif->sf", w_n, sim)
    razon = num / den
    base_razon = (w_p @ base) / (w_n @ base)
    t = pd.DataFrame({
        "razon_base": base_razon,
        "mediana": np.median(razon, axis=0),
        "p5": np.percentile(razon, 5, axis=0),
        "p95": np.percentile(razon, 95, axis=0),
        "pct_sobre_1": (razon > 1).mean(axis=0),
    }, index=m.columns)
    t["clasificacion"] = np.where(t["pct_sobre_1"] >= 0.9, "por encima del país",
                          np.where(t["pct_sobre_1"] <= 0.1, "por debajo del país", "incierta"))
    ranking = (-razon).argsort(axis=1).argsort(axis=1) + 1  # 1 = mayor razón
    t["rango_mediano"] = np.median(ranking, axis=0)
    t["en_top3"] = (ranking <= 3).mean(axis=0)
    return t.sort_values("mediana", ascending=False)


# --------------------------------------------------------------------------
# Gráficos
# --------------------------------------------------------------------------
def g_estructura(t, anio, prov, ruta):
    d = t.drop("B").sort_values("peso_prov_sin_minas")
    fig, ax = plt.subplots(figsize=(9, 6))
    y = np.arange(len(d))
    ax.barh(y + 0.2, d["peso_prov_sin_minas"] * 100, 0.4, color=COLOR_PROV, label=prov.title())
    ax.barh(y - 0.2, d["peso_pais_sin_minas"] * 100, 0.4, color=COLOR_PAIS, label="Ecuador")
    ax.set_yticks(y, d["actividad"])
    ax.set_xlabel("% del VAB (sin minas y canteras)")
    ax.set_title(f"Estructura productiva, {anio}")
    ax.legend(loc="lower right")
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


def g_lq(t, anio, ruta):
    d = t.drop("B").sort_values("lq_sin_minas")
    fig, ax = plt.subplots(figsize=(9, 6))
    cols = [COLOR_ALERTA if v >= 1.25 else COLOR_PROV if v >= 0.8 else COLOR_PAIS for v in d["lq_sin_minas"]]
    ax.barh(d["actividad"], d["lq_sin_minas"], color=cols)
    ax.axvline(1, color="black", lw=1, ls="--")
    ax.set_xlabel("Cociente de localización (1 = igual al país)")
    ax.set_title(f"Especialización relativa, {anio}")
    for i, v in enumerate(d["lq_sin_minas"]):
        ax.text(v + 0.03, i, f"{v:.2f}", va="center", fontsize=8)
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


def g_demanda(t, ruta):
    d = t.sort_values("intensidad_prov")
    fig, ax = plt.subplots(figsize=(9, 6))
    y = np.arange(len(d))
    ax.barh(y + 0.2, d["intensidad_prov"] * 100, 0.4, color=COLOR_PROV, label="Cotopaxi")
    ax.barh(y - 0.2, d["intensidad_pais"] * 100, 0.4, color=COLOR_PAIS, label="Ecuador")
    ax.set_yticks(y, d.index)
    ax.set_xlabel("Intensidad de demanda potencial (0 a 100)")
    ax.set_title("Demanda potencial por familia profesional (hipótesis a validar)")
    ax.legend(loc="lower right")
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


def g_sensibilidad(t, ruta):
    d = t.sort_values("mediana")
    fig, ax = plt.subplots(figsize=(9, 6))
    colores = {"por encima del país": COLOR_PROV, "por debajo del país": COLOR_ALERTA, "incierta": COLOR_PAIS}
    for i, (f, r) in enumerate(d.iterrows()):
        c = colores[r["clasificacion"]]
        ax.hlines(i, r["p5"], r["p95"], color=c, lw=6, alpha=0.55)
        ax.plot(r["mediana"], i, "o", color=c, ms=7)
    ax.axvline(1, color="black", lw=1, ls="--")
    ax.set_yticks(range(len(d)), d.index)
    ax.set_xlabel("Razón Cotopaxi / Ecuador (mediana y rango de 5 % a 95 %)")
    ax.set_title("Robustez frente a cambios de un punto en los pesos de la matriz")
    from matplotlib.lines import Line2D
    ax.legend(handles=[Line2D([0], [0], color=c, lw=6, alpha=0.55, label=k) for k, c in colores.items()], loc="lower right")
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


# --------------------------------------------------------------------------
# Ejecución
# --------------------------------------------------------------------------
def pct(x, d=1):
    return f"{100 * x:.{d}f} %".replace(".", ",")


def num(x, d=2):
    return f"{x:.{d}f}".replace(".", ",")


def main(carpeta="datos_bce", salida="resultados_matriz", provincia="COTOPAXI"):
    out = Path(salida); out.mkdir(parents=True, exist_ok=True)
    libros = cargar(carpeta)
    anio = max(libros)
    por_anio = {a: indicadores(d, provincia) for a, d in libros.items()}
    ind = por_anio[anio]

    t_sec = tabla_sectores(ind)
    t_can = tabla_cantones(ind)
    t_cre, tot_cre = crecimiento(libros, provincia)
    t_dem = demanda_profesionales(ind, Path(__file__).parent / "perfiles_por_sector.csv")
    t_sen = sensibilidad(ind, Path(__file__).parent / "perfiles_por_sector.csv")
    serie = pd.DataFrame({a: {"vab_prov_miles_usd": i["vab_prov"], "participacion_pais": i["participacion_pais"],
                              "krugman": i["krugman"], "hhi_prov": i["hhi_prov"], "hhi_pais": i["hhi_pais"]}
                          for a, i in por_anio.items()}).T

    for nombre, t in {"sectores": t_sec, "cantones": t_can, "crecimiento": t_cre,
                      "demanda_profesionales": t_dem, "sensibilidad": t_sen, "serie_anual": serie}.items():
        t.to_csv(out / f"{nombre}.csv", encoding="utf-8-sig")
    g_estructura(t_sec, anio, provincia, out / "estructura_productiva.png")
    g_lq(t_sec, anio, out / "cociente_localizacion.png")
    g_demanda(t_dem, out / "demanda_profesionales.png")
    g_sensibilidad(t_sen, out / "sensibilidad_pesos.png")

    espec = t_sec[t_sec["clasificacion"] == "especializada"].sort_values("lq_sin_minas", ascending=False)
    pobre = t_sec[(t_sec["clasificacion"] == "poco presente")].sort_values("lq_sin_minas")
    top3 = t_sec.drop("B").sort_values("peso_prov_sin_minas", ascending=False).head(3)
    lat = t_can.loc["Latacunga"] if "Latacunga" in t_can.index else None

    resumen = {
        "provincia": provincia, "anio": int(anio), "anios_disponibles": sorted(int(a) for a in libros),
        "vab_miles_usd": ind["vab_prov"], "participacion_pais": ind["participacion_pais"],
        "krugman": ind["krugman"], "hhi_prov": ind["hhi_prov"], "hhi_pais": ind["hhi_pais"],
        "top3_sectores": [{"actividad": r["actividad"], "peso": float(r["peso_prov_sin_minas"]), "lq": float(r["lq_sin_minas"])}
                          for _, r in top3.iterrows()],
        "especializada": [{"actividad": r["actividad"], "lq": float(r["lq_sin_minas"])} for _, r in espec.iterrows()],
        "poco_presente": [{"actividad": r["actividad"], "lq": float(r["lq_sin_minas"])} for _, r in pobre.iterrows()],
        "peso_latacunga": float(lat["peso_provincial"]) if lat is not None else None,
        "crecimiento": tot_cre,
        "demanda_top": [{"familia": f, "intensidad": float(r["intensidad_prov"]), "razon": float(r["razon_prov_pais"])}
                        for f, r in t_dem.head(6).iterrows()],
        "tabla_sectores": t_sec.reset_index().rename(columns={"index": "codigo"}).replace({np.nan: None}).to_dict(orient="records"),
        "tabla_cantones": t_can.reset_index().to_dict(orient="records"),
        "tabla_crecimiento": t_cre.reset_index().rename(columns={"index": "codigo"}).to_dict(orient="records"),
        "tabla_demanda": t_dem.reset_index().rename(columns={"index": "familia"}).to_dict(orient="records"),
        "sensibilidad": t_sen.reset_index().rename(columns={"index": "familia"}).to_dict(orient="records"),
        "serie_anual": serie.reset_index().rename(columns={"index": "anio"}).to_dict(orient="records"),
        "advertencia": "La matriz sector-perfil es una hipótesis de trabajo; validar con encuesta y entrevistas.",
    }
    (out / "resumen_matriz.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")

    L = [f"# Matriz productiva de {provincia.title()} ({anio}, miles de USD corrientes)", "",
         f"- VAB provincial: USD {f"{ind['vab_prov'] / 1000:,.0f}".replace(',', '.')} millones, {pct(ind['participacion_pais'], 2)} del VAB nacional.",
         f"- Tres mayores actividades (sin minas): " + "; ".join(f"{r['actividad']} ({pct(r['peso_prov_sin_minas'])})" for _, r in top3.iterrows()) + ".",
         f"- Especializada frente al país (LQ ≥ 1,25): " + (", ".join(f"{r['actividad']} ({num(r['lq_sin_minas'])})" for _, r in espec.iterrows()) or "ninguna") + ".",
         f"- Poco presente (LQ < 0,8): " + (", ".join(f"{r['actividad']} ({num(r['lq_sin_minas'])})" for _, r in pobre.iterrows()) or "ninguna") + ".",
         f"- Índice de especialización de Krugman: {num(ind['krugman'])}. HHI provincial {num(ind['hhi_prov'], 3)} frente a {num(ind['hhi_pais'], 3)} del país.",
         (f"- Latacunga concentra el {pct(lat['peso_provincial'])} del VAB provincial." if lat is not None else ""),
         f"- Crecimiento nominal {tot_cre['anio0']}-{tot_cre['anio1']}: provincia {pct(tot_cre['var_prov_total'])}, país {pct(tot_cre['var_pais_total'])}.",
         "", "## Demanda potencial por familia profesional (hipótesis)",
         *[f"- {f}: {pct(r['intensidad_prov'])} (razón frente al país {num(r['razon_prov_pais'])})" for f, r in t_dem.head(6).iterrows()],
         "", "## Robustez frente a los pesos (5.000 simulaciones, cambios de ±1 punto)",
         *[f"- {f}: {r['clasificacion']} (mediana {num(r['mediana'])}, rango {num(r['p5'])} a {num(r['p95'])}; supera 1 en {pct(r['pct_sobre_1'], 0)} de los casos)" for f, r in t_sen.iterrows()],
         "", "La matriz sector-perfil es una hipótesis de trabajo; validar con la encuesta y las entrevistas."]
    (out / "resumen_matriz.md").write_text("\n".join(l for l in L), encoding="utf-8")
    print("\n".join(L))
    print(f"\nArchivos escritos en {out.resolve()}")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0] if len(a) > 0 else "datos_bce",
         a[1] if len(a) > 1 else "resultados_matriz",
         a[2].upper() if len(a) > 2 else "COTOPAXI")
