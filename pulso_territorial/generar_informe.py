"""Uso:
  python generar_informe.py --muestra                  # prueba con datos simulados
  python generar_informe.py --csv sri.csv Latacunga    # datos reales del SRI
  python generar_informe.py --muestra --ia             # redacción con Claude (ANTHROPIC_API_KEY)
"""
import argparse

from pulso import datos
from pulso.analisis import indicadores
from pulso.informe import generar_html

ap = argparse.ArgumentParser()
ap.add_argument("canton", nargs="?", default="Latacunga")
ap.add_argument("--muestra", action="store_true")
ap.add_argument("--csv")
ap.add_argument("--ia", action="store_true")
a = ap.parse_args()

if a.muestra:
    df, simulado = datos.generar_muestra(), True
elif a.csv:
    df, simulado = datos.leer_csv_sri(a.csv), False
else:
    df, simulado = datos.leer_ventas()
datos.cargar_duckdb(df, simulado=simulado)
print(generar_html(indicadores(df, a.canton), simulado, a.ia, f"salida/{a.canton.lower()}.html"))
