"""Genera una base SIMULADA para probar el análisis. No son datos reales.

Uso: python3 generar_datos_simulados.py salida.csv [n] [semilla]
"""
import sys
import numpy as np
import pandas as pd
from esquema import (SECTORES, TAMANOS, QUIEN, C3_OPC, C4_OPC, C7_OPC, FUNCIONES)


def generar(n=200, semilla=42):
    rng = np.random.default_rng(semilla)
    sector = rng.choice(SECTORES, n, p=[.18, .12, .14, .10, .20, .06, .06, .04, .04, .03, .03])
    tam = rng.choice(TAMANOS, n, p=[.55, .30, .11, .04])
    grande = np.isin(tam, ["50-199", "200 o más"]).astype(int)
    financiero = (sector == "Servicios financieros").astype(int)
    df = pd.DataFrame({"id": np.arange(1, n + 1), "A1_sector": sector, "A2_tamano": tam})
    for i in FUNCIONES:
        df[f"B{i}_frec"] = np.clip(rng.integers(0, 3, n) + grande, 0, 3)
        quien = rng.choice(list(QUIEN), n, p=[.30, .25, .22, .10, .06, .04, .03])
        quien = np.where(grande == 1, rng.choice(list(QUIEN), n, p=[.10, .10, .20, .20, .10, .25, .05]), quien)
        df[f"B{i}_quien"] = quien
        base = 2.4 + 0.6 * grande + 0.4 * financiero
        df[f"C1_{i}"] = np.clip(np.round(rng.normal(base, 1.0, n)), 1, 5).astype(int)
    df["C2"] = np.where(grande == 1, rng.choice(["Sí, tiempo completo", "Sí, medio tiempo", "No"], n, p=[.25, .1, .65]), "No")
    p_c3 = 0.10 + 0.25 * grande + 0.15 * financiero
    u = rng.random(n)
    df["C3"] = np.where(u < p_c3, "Sí, seguro", np.where(u < p_c3 + 0.30, "Tal vez", "No"))
    df["C4"] = np.where(df["C3"] == "No", "No lo incorporaría",
                        rng.choice(C4_OPC[:4], n, p=[.25, .15, .50, .10]))
    sal = rng.choice(C7_OPC[:5], n, p=[.20, .30, .30, .15, .05])
    df["C7"] = np.where(df["C4"] == "No lo incorporaría", "No lo contrataría", sal)
    df["B8_gasto"] = rng.choice(["Nada", "Hasta 500", "501-2 000", "2 001-10 000", "Más de 10 000"], n, p=[.55, .2, .15, .07, .03])
    df["simulado"] = 1  # marca para que el informe avise que no son datos reales
    df["E3_pasantes"] = rng.choice(["Sí", "Tal vez", "No"], n, p=[.35, .35, .30])
    return df


if __name__ == "__main__":
    salida = sys.argv[1] if len(sys.argv) > 1 else "datos_simulados.csv"
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 200
    semilla = int(sys.argv[3]) if len(sys.argv) > 3 else 42
    generar(n, semilla).to_csv(salida, index=False)
    print(f"Base simulada escrita en {salida} ({n} filas). NO son datos reales.")
