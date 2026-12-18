"""Análisis de la encuesta de demanda de economistas en Latacunga.

Uso:
    python3 analisis_demanda.py datos.csv [carpeta_salida]

Entrada: CSV con las columnas definidas en esquema.py. Si existe una columna
`peso` (factor de expansión por estrato), se usa en las proporciones.

Definiciones (iguales a las de la encuesta):
  - Alta necesidad en una función: C1 >= 4.
  - Demanda potencial: (C3 = Sí, seguro o Tal vez, o alta necesidad en al
    menos dos funciones) y C4 distinto de "No lo incorporaría".
  - Demanda efectiva: demanda potencial y C7 en 900 USD o más.
  - Brecha por función: alta necesidad y la función no la hace nadie ni un
    economista o analista (B_quien = 1).
"""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

import esquema as E

N_MIN_GRUPO = 10  # grupos más pequeños se marcan como poco confiables


# --------------------------------------------------------------------------
# Carga y validación
# --------------------------------------------------------------------------
def cargar(ruta):
    df = pd.read_csv(ruta)
    faltan = [c for c in E.COLUMNAS_OBLIGATORIAS if c not in df.columns]
    if faltan:
        raise SystemExit(f"Faltan columnas en el CSV: {faltan}")
    if "peso" not in df.columns:
        df["peso"] = 1.0
    df["peso"] = df["peso"].fillna(1.0).astype(float)
    problemas = []
    for c in E.COLUMNAS_C1:
        if not df[c].between(1, 5).all():
            problemas.append(f"{c} fuera del rango 1-5")
    for c in E.COLUMNAS_B_FREC:
        if not df[c].between(0, 3).all():
            problemas.append(f"{c} fuera del rango 0-3")
    for c in E.COLUMNAS_B_QUIEN:
        if not df[c].isin(E.QUIEN).all():
            problemas.append(f"{c} con códigos no válidos")
    for col, validos in [("C3", E.C3_OPC), ("C4", E.C4_OPC), ("C7", E.C7_OPC)]:
        if not df[col].isin(validos).all():
            problemas.append(f"{col} con etiquetas no válidas")
    if problemas:
        raise SystemExit("Datos inválidos:\n  - " + "\n  - ".join(problemas))
    return df


# --------------------------------------------------------------------------
# Indicadores por empresa
# --------------------------------------------------------------------------
def calcular_indicadores(df):
    df = df.copy()
    df["n_alta_necesidad"] = (df[E.COLUMNAS_C1] >= 4).sum(axis=1)
    quiere = df["C3"].isin(["Sí, seguro", "Tal vez"]) | (df["n_alta_necesidad"] >= 2)
    df["demanda_potencial"] = quiere & (df["C4"] != "No lo incorporaría")
    df["demanda_efectiva"] = df["demanda_potencial"] & df["C7"].isin(E.C7_EFECTIVA)
    df["salario_punto_medio"] = df["C7"].map(E.C7_PUNTO_MEDIO)
    return df


# --------------------------------------------------------------------------
# Estadística
# --------------------------------------------------------------------------
def prop_ponderada(x, w):
    return float(np.average(x.astype(float), weights=w))


def wilson(p, n_ef, z=1.96):
    """Intervalo de Wilson al 95 % con tamaño efectivo (Kish)."""
    if n_ef <= 0:
        return (np.nan, np.nan)
    d = 1 + z**2 / n_ef
    centro = (p + z**2 / (2 * n_ef)) / d
    mitad = z * np.sqrt(p * (1 - p) / n_ef + z**2 / (4 * n_ef**2)) / d
    return (max(0.0, centro - mitad), min(1.0, centro + mitad))


def resumen_prop(serie, pesos):
    n = len(serie)
    n_ef = pesos.sum() ** 2 / (pesos**2).sum()
    p = prop_ponderada(serie, pesos)
    lo, hi = wilson(p, n_ef)
    return pd.Series({"n": n, "proporcion": p, "ic95_inf": lo, "ic95_sup": hi,
                      "poco_confiable": n < N_MIN_GRUPO})


def por_grupo(df, col, indicador):
    filas = {g: resumen_prop(d[indicador], d["peso"]) for g, d in df.groupby(col)}
    return pd.DataFrame(filas).T.astype({"n": int, "poco_confiable": bool})


# --------------------------------------------------------------------------
# Tablas
# --------------------------------------------------------------------------
def tabla_funciones(df):
    """Por función: necesidad alta, quién la hace hoy y brecha."""
    filas = []
    for i, nombre in E.FUNCIONES.items():
        alta = df[f"C1_{i}"] >= 4
        quien = df[f"B{i}_quien"]
        brecha = alta & (quien == 1)
        filas.append({
            "funcion": f"B{i} {nombre}",
            "necesidad_media_C1": np.average(df[f"C1_{i}"], weights=df["peso"]),
            "pct_alta_necesidad": prop_ponderada(alta, df["peso"]),
            "pct_la_hace_economista": prop_ponderada(quien == 6, df["peso"]),
            "pct_la_hace_contador_o_admin": prop_ponderada(quien.isin([3, 4]), df["peso"]),
            "pct_tercerizada": prop_ponderada(quien == 5, df["peso"]),
            "pct_nadie_la_hace": prop_ponderada(quien == 1, df["peso"]),
            "pct_brecha_necesaria_y_sin_responsable": prop_ponderada(brecha, df["peso"]),
        })
    return pd.DataFrame(filas).round(3)


def tabla_salario(df):
    """Salario de reserva (punto medio) entre quienes contratarían."""
    d = df[df["salario_punto_medio"].notna()]
    if d.empty:
        return pd.DataFrame()
    def resumen(g):
        return pd.Series({"n": len(g), "mediana": g["salario_punto_medio"].median(),
                          "promedio_ponderado": np.average(g["salario_punto_medio"], weights=g["peso"])})
    por_tam = d.groupby("A2_tamano").apply(resumen, include_groups=False)
    por_tam.loc["Total"] = resumen(d)
    return por_tam.round(0)


def modalidades(df):
    d = df[df["demanda_potencial"]]
    t = d.groupby("C4")["peso"].sum()
    return (t / t.sum()).round(3).rename("proporcion").to_frame() if len(t) else pd.DataFrame()


# --------------------------------------------------------------------------
# Gráficos
# --------------------------------------------------------------------------
COLOR_POT, COLOR_EFE = "#2a6f97", "#c1121f"


def grafico_sector(tab_pot, tab_efe, ruta):
    sectores = tab_pot.sort_values("proporcion").index
    fig, ax = plt.subplots(figsize=(8, 5))
    y = np.arange(len(sectores))
    ax.barh(y + 0.2, tab_pot.loc[sectores, "proporcion"] * 100, 0.4, label="Demanda potencial", color=COLOR_POT)
    ax.barh(y - 0.2, tab_efe.loc[sectores, "proporcion"] * 100, 0.4, label="Demanda efectiva", color=COLOR_EFE)
    ax.set_yticks(y, [f"{s} (n={int(tab_pot.loc[s, 'n'])})" for s in sectores])
    ax.set_xlabel("% de empresas")
    ax.set_title("Demanda de economistas por sector")
    ax.legend(loc="lower right")
    fig.tight_layout()
    fig.savefig(ruta, dpi=150)
    plt.close(fig)


def grafico_funciones(tab, ruta):
    t = tab.sort_values("pct_alta_necesidad")
    fig, ax = plt.subplots(figsize=(8, 5))
    y = np.arange(len(t))
    ax.barh(y + 0.2, t["pct_alta_necesidad"] * 100, 0.4, label="Alta necesidad (C1 ≥ 4)", color=COLOR_POT)
    ax.barh(y - 0.2, t["pct_brecha_necesaria_y_sin_responsable"] * 100, 0.4,
            label="Necesaria y sin responsable", color=COLOR_EFE)
    ax.set_yticks(y, t["funcion"])
    ax.set_xlabel("% de empresas")
    ax.set_title("Funciones económicas: necesidad y brecha")
    ax.legend(loc="lower right")
    fig.tight_layout()
    fig.savefig(ruta, dpi=150)
    plt.close(fig)


# --------------------------------------------------------------------------
# Ejecución
# --------------------------------------------------------------------------
def pct(x):
    return f"{100 * x:.1f} %"


def tabla_md(t):
    """Tabla de grupos (n, proporción, IC) en formato Markdown."""
    filas = ["| Grupo | n | Proporción | IC 95 % | Aviso |", "|---|---|---|---|---|"]
    for g, r in t.iterrows():
        aviso = "poco confiable" if r["poco_confiable"] else ""
        filas.append(f"| {g} | {int(r['n'])} | {pct(r['proporcion'])} | "
                     f"{pct(r['ic95_inf'])} a {pct(r['ic95_sup'])} | {aviso} |")
    return "\n".join(filas)


def main(ruta_csv, salida="resultados"):
    out = Path(salida)
    out.mkdir(parents=True, exist_ok=True)
    df = calcular_indicadores(cargar(ruta_csv))

    g_pot = resumen_prop(df["demanda_potencial"], df["peso"])
    g_efe = resumen_prop(df["demanda_efectiva"], df["peso"])

    t_sector_pot = por_grupo(df, "A1_sector", "demanda_potencial")
    t_sector_efe = por_grupo(df, "A1_sector", "demanda_efectiva")
    t_tam_pot = por_grupo(df, "A2_tamano", "demanda_potencial")
    t_tam_efe = por_grupo(df, "A2_tamano", "demanda_efectiva")
    t_func = tabla_funciones(df)
    t_sal = tabla_salario(df)
    t_mod = modalidades(df)

    tablas = {
        "demanda_por_sector_potencial": t_sector_pot, "demanda_por_sector_efectiva": t_sector_efe,
        "demanda_por_tamano_potencial": t_tam_pot, "demanda_por_tamano_efectiva": t_tam_efe,
        "funciones": t_func, "salario_reserva": t_sal, "modalidades": t_mod,
    }
    for nombre, t in tablas.items():
        t.to_csv(out / f"{nombre}.csv", encoding="utf-8-sig")
    df.to_csv(out / "base_con_indicadores.csv", index=False, encoding="utf-8-sig")

    grafico_sector(t_sector_pot, t_sector_efe, out / "demanda_por_sector.png")
    grafico_funciones(t_func, out / "funciones_brecha.png")

    top = t_func.sort_values("pct_brecha_necesaria_y_sin_responsable", ascending=False).iloc[0]
    sec = t_sector_pot[~t_sector_pot["poco_confiable"]].sort_values("proporcion", ascending=False)
    ya_tiene = df["C2"].str.startswith("Sí").mean()

    lineas = [
        "# Resultados de la encuesta de demanda de economistas en Latacunga",
        "",
        f"Empresas encuestadas: {len(df)}. Ponderación: {'sí' if df['peso'].nunique() > 1 else 'no (todas pesan 1)'}.",
        "",
        "## Resultado central",
        f"- **Demanda potencial:** {pct(g_pot['proporcion'])} (IC 95 %: {pct(g_pot['ic95_inf'])} a {pct(g_pot['ic95_sup'])}).",
        f"- **Demanda efectiva** (paga USD 900 o más): {pct(g_efe['proporcion'])} (IC 95 %: {pct(g_efe['ic95_inf'])} a {pct(g_efe['ic95_sup'])}).",
        f"- Empresas que ya tienen un economista o analista: {pct(ya_tiene)} (sin ponderar).",
        f"- Función con mayor brecha (necesaria y sin responsable): **{top['funcion']}**, {pct(top['pct_brecha_necesaria_y_sin_responsable'])}.",
    ]
    if len(sec):
        lineas.append(f"- Sector con mayor demanda potencial (n ≥ {N_MIN_GRUPO}): **{sec.index[0]}**, {pct(sec.iloc[0]['proporcion'])}.")
    lineas += [
        "",
        "## Por tamaño de empresa (demanda potencial)",
        tabla_md(t_tam_pot),
        "",
        "## Advertencias",
        f"- Los grupos con menos de {N_MIN_GRUPO} empresas están marcados como poco confiables.",
        "- La demanda *declarada* no es demanda *observada*: confirmar con vacantes publicadas y entrevistas.",
        "- Si la muestra no es probabilística, los intervalos de confianza son solo orientativos.",
    ]
    (out / "resumen.md").write_text("\n".join(lineas), encoding="utf-8")

    def tabla_grupos(t):
        return [{"grupo": g, "n": int(r["n"]), "p": float(r["proporcion"]),
                 "lo": float(r["ic95_inf"]), "hi": float(r["ic95_sup"]),
                 "poco_confiable": bool(r["poco_confiable"])} for g, r in t.iterrows()]

    resumen = {
        "simulado": bool("simulado" in df.columns and (df["simulado"] == 1).all()),
        "n": int(len(df)),
        "ponderado": bool(df["peso"].nunique() > 1),
        "potencial": {"p": g_pot["proporcion"], "lo": g_pot["ic95_inf"], "hi": g_pot["ic95_sup"]},
        "efectiva": {"p": g_efe["proporcion"], "lo": g_efe["ic95_inf"], "hi": g_efe["ic95_sup"]},
        "ya_tiene_economista": float(ya_tiene),
        "sector_potencial": tabla_grupos(t_sector_pot),
        "sector_efectiva": tabla_grupos(t_sector_efe),
        "tamano_potencial": tabla_grupos(t_tam_pot),
        "tamano_efectiva": tabla_grupos(t_tam_efe),
        "funciones": t_func.to_dict(orient="records"),
        "salario": [{"grupo": g, **{k: float(v) for k, v in r.items()}} for g, r in t_sal.iterrows()],
        "modalidades": [{"modalidad": g, "p": float(r["proporcion"])} for g, r in t_mod.iterrows()],
        "n_min_grupo": N_MIN_GRUPO,
    }
    (out / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n".join(lineas))
    print(f"\nArchivos escritos en {out.resolve()}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "resultados")
