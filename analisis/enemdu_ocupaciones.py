"""Ocupaciones, instrucción e ingresos en Cotopaxi con los microdatos de la ENEMDU anual 2025.

Uso:
    python3 enemdu_ocupaciones.py BDDenemdu_personas_2025_anual.csv [carpeta_salida] [codigo_provincia]

Entrada: base de personas de la ENEMDU anual (CSV abierto del INEC, separador ';',
coma decimal). Descarga:
    https://www.ecuadorencifras.gob.ec/documentos/web-inec/EMPLEO/2025/anual/2_BDD_DATOS_ABIERTOS_ENEMDU_2025_CSV.zip
Códigos de provincia: 5 = Cotopaxi (etiquetas del archivo SPSS del INEC).

Todo se pondera con `fexp`. Antes de calcular nada se verifica que la base
reproduce las tasas publicadas (condición de actividad). Las categorías de
rama (CIIU 4.0) se agrupan en las 14 actividades del VAB del Banco Central
para poder compararlas con matriz_productiva.py.

Limitaciones: la base solo trae el grupo de ocupación (un dígito de la CIUO-08),
no la ocupación específica; por eso no se puede aislar a los economistas.
Los intervalos usan el tamaño efectivo de Kish y NO incorporan estrato ni UPM:
son orientativos. Las celdas con menos de 30 casos se marcan como poco confiables.
"""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

COLS = ["prov", "area", "p02", "p03", "p10a", "p42", "p47a", "fexp", "nnivins", "ingrl",
        "condact", "empleo", "secemp", "grupo1", "rama1"]

# rama1 (CIIU 4.0, 1 a 22) -> actividad del VAB del BCE
RAMA_A_BCE = {1: "A", 2: "B", 3: "C-J", 4: "D-E", 5: "D-E", 6: "F", 7: "G", 8: "H-J", 9: "I",
              10: "H-J", 11: "K", 12: "L-M-N", 13: "L-M-N", 14: "L-M-N", 15: "O", 16: "P", 17: "Q",
              18: "R-S-T-U", 19: "R-S-T-U", 20: "R-S-T-U", 21: "R-S-T-U"}
BCE_NOMBRE = {
    "A": "Agricultura, ganadería y pesca", "B": "Minas y canteras", "C-J": "Manufactura",
    "D-E": "Electricidad y agua", "F": "Construcción", "G": "Comercio", "I": "Alojamiento y comida",
    "H-J": "Transporte, información y comunicación", "K": "Actividades financieras y de seguros",
    "L-M-N": "Actividades profesionales e inmobiliarias", "O": "Administración pública",
    "P": "Enseñanza", "Q": "Salud", "R-S-T-U": "Otros servicios",
}
GRUPO = {1: "Directores y gerentes", 2: "Profesionales científicos e intelectuales",
         3: "Técnicos y profesionales de nivel medio", 4: "Empleados de oficina",
         5: "Servicios y comerciantes", 6: "Agropecuarios y pesqueros calificados",
         7: "Oficiales, operarios y artesanos", 8: "Operadores de maquinaria",
         9: "Ocupaciones elementales", 10: "Fuerzas Armadas"}
CATEGORIA = {1: "Empleado de gobierno", 2: "Empleado privado", 3: "Empleado tercerizado",
             4: "Jornalero o peón", 5: "Patrono", 6: "Cuenta propia", 7: "No remunerado del hogar",
             8: "No remunerado fuera del hogar", 9: "Ayudante no remunerado", 10: "Empleado doméstico"}
INSTRUCCION = {1: "Ninguno", 2: "Alfabetización", 3: "Jardín", 4: "Primaria", 5: "Básica", 6: "Secundaria",
               7: "Media/Bachillerato", 8: "Superior no universitario", 9: "Superior universitario", 10: "Posgrado"}
PUBLICADO_COTOPAXI_2025 = {1: 25.7, "sub": 20.5, 4: 29.0, 5: 22.4, "des": 2.1}  # INEC, tablas 5 a 8 y 3
C_PROV, C_PAIS = "#2a6f97", "#9aa5b1"


# --------------------------------------------------------------------------
# Carga
# --------------------------------------------------------------------------
def cargar(ruta):
    df = pd.read_csv(ruta, sep=";", encoding="utf-8-sig", usecols=COLS, dtype=str)
    for c in COLS:
        df[c] = pd.to_numeric(df[c].str.strip().str.replace(",", ".", regex=False), errors="coerce")
    df = df[df["fexp"].notna() & (df["fexp"] > 0)].copy()
    df["bce"] = df["rama1"].map(RAMA_A_BCE)
    df["superior"] = df["nnivins"] == 5
    df["empleado"] = df["empleo"] == 1
    df["alta_calif"] = df["grupo1"].isin([1, 2, 3])
    return df


# --------------------------------------------------------------------------
# Estadística
# --------------------------------------------------------------------------
def kish(w):
    return w.sum() ** 2 / (w ** 2).sum()


def prop(mask, w, base=None):
    """Proporción ponderada de `mask` dentro de `base` (por defecto, todo)."""
    if base is None:
        base = pd.Series(True, index=mask.index)
    wb = w[base]
    if wb.sum() == 0:
        return np.nan, np.nan, np.nan, 0
    p = float((wb * mask[base]).sum() / wb.sum())
    n_ef = kish(wb)
    z = 1.96
    d = 1 + z ** 2 / n_ef
    c = (p + z ** 2 / (2 * n_ef)) / d
    h = z * np.sqrt(p * (1 - p) / n_ef + z ** 2 / (4 * n_ef ** 2)) / d
    return p, max(0, c - h), min(1, c + h), int(base.sum())


def mediana_pond(x, w):
    o = np.argsort(x.values)
    xs, ws = x.values[o], w.values[o]
    c = np.cumsum(ws)
    return float(xs[np.searchsorted(c, c[-1] / 2)])


def distribucion(df, col, etiquetas):
    """Distribución porcentual de los ocupados por categoría, en la provincia y en el país."""
    e = df[df["empleado"]]
    filas = []
    for k, nombre in etiquetas.items():
        fila = {"codigo": k, "categoria": nombre}
        for nom, sub in (("prov", e[e["prov"] == PROV]), ("pais", e)):
            p, lo, hi, n = prop(sub[col] == k, sub["fexp"])
            fila.update({f"{nom}_pct": p, f"{nom}_lo": lo, f"{nom}_hi": hi, f"{nom}_n": n})
        filas.append(fila)
    return pd.DataFrame(filas)


# --------------------------------------------------------------------------
# Análisis
# --------------------------------------------------------------------------
def validar(df):
    """Reproduce la composición de la PEA de Cotopaxi y la compara con lo publicado por el INEC."""
    d = df[(df["prov"] == PROV) & df["condact"].between(1, 8)]
    w = d["fexp"]
    comp = {
        "Empleo adecuado": d["condact"] == 1,
        "Subempleo": d["condact"].isin([2, 3]),
        "Otro empleo no pleno": d["condact"] == 4,
        "Empleo no remunerado": d["condact"] == 5,
        "Desempleo": d["condact"].isin([7, 8]),
    }
    pub = {"Empleo adecuado": 25.7, "Subempleo": 20.5, "Otro empleo no pleno": 29.0,
           "Empleo no remunerado": 22.4, "Desempleo": 2.1}
    filas = [{"indicador": k, "calculado": 100 * float((w * m).sum() / w.sum()), "publicado_inec": pub[k]}
             for k, m in comp.items()]
    t = pd.DataFrame(filas)
    t["diferencia_pp"] = t["calculado"] - t["publicado_inec"]
    return t, int(len(d))


def empleo_por_actividad(df, vab_share):
    e = df[df["empleado"] & df["bce"].notna()]
    ep, en = e[e["prov"] == PROV], e
    filas = []
    for cod, nombre in BCE_NOMBRE.items():
        pp = prop(ep["bce"] == cod, ep["fexp"])
        pn = prop(en["bce"] == cod, en["fexp"])
        fila = {"codigo": cod, "actividad": nombre, "emp_prov": pp[0], "emp_prov_lo": pp[1], "emp_prov_hi": pp[2],
                "n_prov": pp[3], "emp_pais": pn[0]}
        if cod in vab_share:
            fila["vab_prov"] = vab_share[cod]
            fila["vab_sobre_empleo"] = vab_share[cod] / pp[0] if pp[0] else np.nan
        # nivel de instrucción y calificación dentro de la actividad
        sub = ep[ep["bce"] == cod]
        sp = prop(sub["superior"], sub["fexp"]) if len(sub) else (np.nan,) * 4
        fila.update({"pct_superior_en_actividad": sp[0], "n_actividad": sp[3],
                     "pct_alta_calif_en_actividad": prop(sub["alta_calif"], sub["fexp"])[0] if len(sub) else np.nan})
        filas.append(fila)
    return pd.DataFrame(filas)


def donde_trabajan_superior(df):
    """Reparto por actividad de los ocupados con educación superior, y peso de ellos en cada actividad."""
    e = df[df["empleado"] & df["bce"].notna()]
    filas = []
    for nom, sub in (("prov", e[e["prov"] == PROV]), ("pais", e)):
        s = sub[sub["superior"]]
        tot = s["fexp"].sum()
        for cod in BCE_NOMBRE:
            filas.append({"ambito": nom, "codigo": cod, "actividad": BCE_NOMBRE[cod],
                          "pct_de_los_con_superior": s.loc[s["bce"] == cod, "fexp"].sum() / tot,
                          "n_con_superior": int((s["bce"] == cod).sum())})
    t = pd.DataFrame(filas).pivot(index=["codigo", "actividad"], columns="ambito",
                                  values=["pct_de_los_con_superior", "n_con_superior"])
    t.columns = [f"{a}_{b}" for a, b in t.columns]
    return t.reset_index()


def sobrecalificacion(df):
    e = df[df["empleado"] & df["superior"] & df["grupo1"].notna()]
    out = {}
    for nom, sub in (("prov", e[e["prov"] == PROV]), ("pais", e)):
        p_alta = prop(sub["alta_calif"], sub["fexp"])
        p_baja = prop(sub["grupo1"].isin([4, 5, 6, 7, 8, 9]), sub["fexp"])
        p_elem = prop(sub["grupo1"].isin([6, 7, 8, 9]), sub["fexp"])
        out[nom] = {"n": p_alta[3], "en_ocupaciones_alta_calif": p_alta[0], "alta_lo": p_alta[1], "alta_hi": p_alta[2],
                    "en_ocupaciones_4_a_9": p_baja[0], "en_manuales_o_elementales_6_a_9": p_elem[0]}
    return out


def categoria_superior(df):
    e = df[df["empleado"] & df["superior"]]
    out = []
    for k, nom in CATEGORIA.items():
        fila = {"categoria": nom}
        for amb, sub in (("prov", e[e["prov"] == PROV]), ("pais", e)):
            p = prop(sub["p42"] == k, sub["fexp"])
            fila[f"{amb}_pct"], fila[f"{amb}_n"] = p[0], p[3]
        out.append(fila)
    return pd.DataFrame(out)


def ingresos(df):
    e = df[df["empleado"] & df["ingrl"].notna() & (df["ingrl"] > 0) & (df["ingrl"] < 99999)]
    filas = []
    for amb, sub in (("Cotopaxi", e[e["prov"] == PROV]), ("Ecuador", e)):
        for nom, m in (("Con educación superior", sub["superior"]), ("Sin educación superior", ~sub["superior"]),
                       ("Alta calificación (grupos 1 a 3)", sub["alta_calif"]), ("Todos los ocupados", sub["superior"] | ~sub["superior"])):
            s = sub[m]
            if len(s) >= 30:
                filas.append({"ambito": amb, "grupo": nom, "n": len(s), "mediana_usd": mediana_pond(s["ingrl"], s["fexp"]),
                              "media_usd": float((s["ingrl"] * s["fexp"]).sum() / s["fexp"].sum())})
    return pd.DataFrame(filas)


# --------------------------------------------------------------------------
# Gráficos
# --------------------------------------------------------------------------
def g_empleo_vab(t, ruta):
    d = t[t["codigo"] != "B"].sort_values("emp_prov")
    fig, ax = plt.subplots(figsize=(9, 6))
    y = np.arange(len(d))
    ax.barh(y + 0.2, d["emp_prov"] * 100, 0.4, color=C_PROV, label="Empleo (ENEMDU 2025)")
    ax.barh(y - 0.2, d["vab_prov"].fillna(0) * 100, 0.4, color=C_PAIS, label="VAB (BCE 2020)")
    ax.set_yticks(y, d["actividad"])
    ax.set_xlabel("% del total de Cotopaxi")
    ax.set_title("Empleo y valor agregado por actividad, Cotopaxi")
    ax.legend(loc="lower right")
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


def g_superior(t, ruta):
    d = t.sort_values("pct_de_los_con_superior_prov")
    fig, ax = plt.subplots(figsize=(9, 6))
    y = np.arange(len(d))
    ax.barh(y + 0.2, d["pct_de_los_con_superior_prov"] * 100, 0.4, color=C_PROV, label="Cotopaxi")
    ax.barh(y - 0.2, d["pct_de_los_con_superior_pais"] * 100, 0.4, color=C_PAIS, label="Ecuador")
    ax.set_yticks(y, d["actividad"])
    ax.set_xlabel("% de los ocupados con educación superior")
    ax.set_title("¿Dónde trabajan los ocupados con educación superior?")
    ax.legend(loc="lower right")
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


def g_ocupaciones(t, ruta):
    d = t.iloc[::-1]
    fig, ax = plt.subplots(figsize=(9, 5.5))
    y = np.arange(len(d))
    ax.barh(y + 0.2, d["prov_pct"] * 100, 0.4, color=C_PROV, label="Cotopaxi")
    ax.barh(y - 0.2, d["pais_pct"] * 100, 0.4, color=C_PAIS, label="Ecuador")
    ax.set_yticks(y, d["categoria"])
    ax.set_xlabel("% de los ocupados")
    ax.set_title("Grupos de ocupación (CIUO-08), 2025")
    ax.legend(loc="lower right")
    fig.tight_layout(); fig.savefig(ruta, dpi=150); plt.close(fig)


# --------------------------------------------------------------------------
def pct(x, d=1):
    return f"{100 * x:.{d}f} %".replace(".", ",")


def main(ruta, salida="resultados_enemdu", prov=5):
    global PROV
    PROV = int(prov)
    out = Path(salida); out.mkdir(parents=True, exist_ok=True)
    df = cargar(ruta)
    val, n_pea = validar(df)
    if val["diferencia_pp"].abs().max() > 0.6:
        print("AVISO: la base no reproduce las tasas publicadas (diferencia máxima "
              f"{val['diferencia_pp'].abs().max():.1f} pp). Revise la provincia o el año.")
    n_emp = int((df["empleado"] & (df["prov"] == PROV)).sum())

    # participación del VAB (BCE 2020), si está disponible el JSON de matriz_productiva.py
    vab = {}
    jm = Path(__file__).parent / "resultados_matriz" / "resumen_matriz.json"
    if jm.exists():
        for s in json.loads(jm.read_text(encoding="utf-8"))["tabla_sectores"]:
            vab[s["codigo"]] = s["peso_prov"]

    t_act = empleo_por_actividad(df, vab)
    t_grp = distribucion(df, "grupo1", GRUPO)
    t_ins = distribucion(df, "p10a", INSTRUCCION)
    t_sup = donde_trabajan_superior(df)
    sobre = sobrecalificacion(df)
    t_cat = categoria_superior(df)
    t_ing = ingresos(df)

    e = df[df["empleado"]]
    ep = e[e["prov"] == PROV]
    sup_prov = prop(ep["superior"], ep["fexp"]); sup_pais = prop(e["superior"], e["fexp"])
    alta_prov = prop(ep["alta_calif"], ep["fexp"]); alta_pais = prop(e["alta_calif"], e["fexp"])
    prof_prov = prop(ep["grupo1"] == 2, ep["fexp"]); prof_pais = prop(e["grupo1"] == 2, e["fexp"])
    inf_prov = prop(ep["secemp"] == 2, ep["fexp"]); inf_pais = prop(e["secemp"] == 2, e["fexp"])

    for nombre, t in {"validacion": val, "empleo_por_actividad": t_act, "grupos_ocupacion": t_grp,
                      "instruccion": t_ins, "superior_por_actividad": t_sup, "categoria_superior": t_cat,
                      "ingresos": t_ing}.items():
        t.to_csv(out / f"{nombre}.csv", index=False, encoding="utf-8-sig")
    g_empleo_vab(t_act, out / "empleo_vs_vab.png")
    g_superior(t_sup, out / "superior_por_actividad.png")
    g_ocupaciones(t_grp, out / "grupos_ocupacion.png")

    resumen = {
        "provincia_codigo": PROV, "n_personas_pea": n_pea, "n_ocupados": n_emp,
        "poblacion_ocupada_expandida": float(ep["fexp"].sum()),
        "validacion": val.to_dict(orient="records"),
        "pct_superior": {"prov": sup_prov[0], "prov_lo": sup_prov[1], "prov_hi": sup_prov[2], "pais": sup_pais[0]},
        "pct_alta_calificacion": {"prov": alta_prov[0], "prov_lo": alta_prov[1], "prov_hi": alta_prov[2], "pais": alta_pais[0]},
        "pct_profesionales_grupo2": {"prov": prof_prov[0], "pais": prof_pais[0]},
        "pct_informal": {"prov": inf_prov[0], "pais": inf_pais[0]},
        "sobrecalificacion": sobre,
        "tabla_actividad": t_act.replace({np.nan: None}).to_dict(orient="records"),
        "tabla_grupos": t_grp.to_dict(orient="records"),
        "tabla_instruccion": t_ins.to_dict(orient="records"),
        "tabla_superior": t_sup.to_dict(orient="records"),
        "tabla_categoria_superior": t_cat.to_dict(orient="records"),
        "tabla_ingresos": t_ing.to_dict(orient="records"),
        "advertencia": "Intervalos orientativos (Kish, sin estrato ni UPM). Celdas con menos de 30 casos son poco confiables.",
    }
    (out / "resumen_enemdu.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")

    L = [f"# ENEMDU anual 2025: ocupados de la provincia {PROV}", "",
         f"- PEA en la muestra: {n_pea} personas; ocupados: {n_emp}; ocupados expandidos: {ep['fexp'].sum():,.0f}.".replace(",", "."),
         "", "## Verificación contra las tasas publicadas por el INEC (% de la PEA)",
         *[("- {}: calculado {} %, publicado {} % (diferencia {} pp)".format(r["indicador"], f"{r['calculado']:.1f}".replace(".", ","), f"{r['publicado_inec']:.1f}".replace(".", ","), f"{abs(r['diferencia_pp']):.1f}".replace(".", ","))) for _, r in val.iterrows()],
         "", "## Resultados",
         f"- Ocupados con educación superior: {pct(sup_prov[0])} (IC {pct(sup_prov[1])} a {pct(sup_prov[2])}) frente a {pct(sup_pais[0])} en el país.",
         f"- Ocupados en grupos de alta calificación (gerentes, profesionales, técnicos): {pct(alta_prov[0])} frente a {pct(alta_pais[0])}.",
         f"- Profesionales científicos e intelectuales (grupo 2): {pct(prof_prov[0])} frente a {pct(prof_pais[0])}.",
         f"- Sector informal: {pct(inf_prov[0])} frente a {pct(inf_pais[0])}.",
         f"- De los ocupados con educación superior de Cotopaxi, {pct(sobre['prov']['en_ocupaciones_alta_calif'])} trabaja en ocupaciones de alta calificación ({pct(sobre['pais']['en_ocupaciones_alta_calif'])} en el país); {pct(sobre['prov']['en_manuales_o_elementales_6_a_9'])} en ocupaciones manuales o elementales (grupos 6 a 9).",
         "", "Los intervalos son orientativos. La base no permite aislar a los economistas (solo trae el grupo de ocupación)."]
    (out / "resumen_enemdu.md").write_text("\n".join(L), encoding="utf-8")
    print("\n".join(L))
    print(f"\nArchivos escritos en {out.resolve()}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    main(a[0], a[1] if len(a) > 1 else "resultados_enemdu", a[2] if len(a) > 2 else 5)
