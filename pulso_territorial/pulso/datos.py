"""Carga de datos a DuckDB.

Formato esperado de ventas del SRI (CSV): anio, mes, canton, ciiu, ventas_usd.
Mientras no se descarguen los datos reales, `generar_muestra` crea una serie
SIMULADA (marcada como tal en el informe) para probar todo el flujo.
"""
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

SECTORES = {
    "G": "Comercio",
    "C": "Manufactura",
    "A": "Agricultura y ganadería",
    "F": "Construcción",
    "I": "Alojamiento y comidas",
    "H": "Transporte",
}


def generar_muestra(cantones=("Latacunga", "Ambato", "Salcedo", "Pujilí"),
                    inicio="2019-01", fin="2026-10", semilla=7) -> pd.DataFrame:
    rng = np.random.default_rng(semilla)
    fechas = pd.period_range(inicio, fin, freq="M")
    filas = []
    for c in cantones:
        escala_c = rng.uniform(0.4, 2.5)
        for cod in SECTORES:
            base = rng.uniform(5e6, 6e7) * escala_c
            tend = rng.uniform(0.0, 0.004)
            fase = rng.uniform(0, 2 * np.pi)
            for i, f in enumerate(fechas):
                est = 1 + 0.12 * np.sin(2 * np.pi * f.month / 12 + fase)
                ruido = rng.normal(1, 0.04)
                filas.append((f.year, f.month, c, cod,
                              base * (1 + tend) ** i * est * ruido))
    df = pd.DataFrame(filas, columns=["anio", "mes", "canton", "ciiu", "ventas_usd"])
    # Choque simulado: comercio de Latacunga cae en los últimos 3 meses
    m = (df.canton == "Latacunga") & (df.ciiu == "G") & (df.anio == 2026) & (df.mes >= 8)
    df.loc[m, "ventas_usd"] *= 0.85
    return df


def cargar_duckdb(df: pd.DataFrame, ruta="datos/pulso.duckdb", simulado=True):
    Path(ruta).parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(ruta))
    con.execute("CREATE OR REPLACE TABLE ventas AS SELECT * FROM df")
    con.execute("CREATE OR REPLACE TABLE meta AS SELECT ? AS simulado", [simulado])
    con.close()


def leer_ventas(ruta="datos/pulso.duckdb"):
    con = duckdb.connect(str(ruta), read_only=True)
    df = con.execute("SELECT * FROM ventas").df()
    simulado = bool(con.execute("SELECT simulado FROM meta").fetchone()[0])
    con.close()
    return df, simulado


def leer_csv_sri(ruta) -> pd.DataFrame:
    df = pd.read_csv(ruta)
    faltan = {"anio", "mes", "canton", "ciiu", "ventas_usd"} - set(df.columns)
    if faltan:
        raise ValueError(f"Faltan columnas en el CSV del SRI: {sorted(faltan)}")
    return df
